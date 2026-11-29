import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { streamSSE } from 'hono/streaming';
import { errorInfo, limits, profileRequestSchema, type ErrorCode, type IdentifyEvent } from '@wanwu/shared';
import { z } from 'zod';
import type { Upstream } from './upstream';

const headerSchema = z.object({ device: z.uuid(), platform: z.enum(['ios', 'android']), version: z.string().min(1).max(32) });
const formSchema = z.object({ task: z.uuid(), locale: z.string().min(1).max(20).default('zh-CN') });
const signature = (bytes: Uint8Array, values: number[], start = 0) =>
  values.every((value, index) => bytes[start + index] === value);

function validImage(mime: string, bytes: Uint8Array) {
  if (mime === 'image/jpeg') return signature(bytes, [255, 216, 255]);
  if (mime === 'image/png') return signature(bytes, [137, 80, 78, 71, 13, 10, 26, 10]);
  if (mime === 'image/webp') return signature(bytes, [82, 73, 70, 70]) && signature(bytes, [87, 69, 66, 80], 8);
  return false;
}

function problem(code: ErrorCode) {
  const [, message, retryable] = errorInfo[code];
  return { code, message, retryable };
}

function createLimiter() {
  const windows = new Map<string, number[]>();
  let nextCleanup = 0;
  return (device: string, ip: string, daily: number, perMinute: number) => {
    const now = Date.now();
    const day = 86400000;
    const minute = 60000;
    if (now >= nextCleanup) {
      for (const [key, times] of windows) {
        if (times[times.length - 1] <= now - (key.startsWith('ip:') ? minute : day)) windows.delete(key);
      }
      nextCleanup = now + minute;
    }
    const deviceKey = 'device:' + device;
    const ipKey = 'ip:' + ip;
    const devices = (windows.get(deviceKey) ?? []).filter((time) => time > now - day);
    const ips = (windows.get(ipKey) ?? []).filter((time) => time > now - minute);
    const delay = Math.max(devices.length >= daily ? devices[0] + day - now : 0, ips.length >= perMinute ? ips[0] + minute - now : 0);
    if (delay) return Math.ceil(delay / 1000);
    windows.set(deviceKey, [...devices, now]);
    windows.set(ipKey, [...ips, now]);
    return 0;
  };
}

export function createApp(upstream: Upstream, options: {
  timeoutMs?: number; maxImageBytes?: number; daily?: number; perMinute?: number;
  getClientIp?: (request: Request) => string;
} = {}) {
  const app = new Hono();
  const limit = createLimiter();
  const runningTasks = new Set<string>();
  const serviceLimits = {
    ...limits,
    timeoutMs: options.timeoutMs ?? limits.timeoutMs,
    maxImageBytes: options.maxImageBytes ?? limits.maxImageBytes,
  };
  app.onError((_, c) => c.json(problem('UPSTREAM_ERROR'), 500));
  app.get('/api/v1/health', (c) => c.json({ ok: true, version: '1.0.0', limits: serviceLimits }));

  app.use('/api/v1/*', async (c, next) => {
    if (c.req.method !== 'POST') return next();
    const headers = headerSchema.safeParse({
      device: c.req.header('X-Device-Id'), platform: c.req.header('X-App-Platform'), version: c.req.header('X-App-Version'),
    });
    if (!headers.success) return c.json(problem('INVALID_REQUEST'), 400);
    const wait = limit(headers.data.device, options.getClientIp?.(c.req.raw) ?? 'local', options.daily ?? 30, options.perMinute ?? 10);
    if (wait) {
      c.header('Retry-After', String(wait));
      return c.json(problem('RATE_LIMITED'), 429);
    }
    return next();
  });

  app.post('/api/v1/identify', bodyLimit({
    maxSize: serviceLimits.maxImageBytes + 16384,
    onError: (c) => c.json(problem('IMAGE_TOO_LARGE'), 413),
  }), async (c) => {
    if (!c.req.header('content-type')?.startsWith('multipart/form-data')) return c.json(problem('INVALID_IMAGE'), 400);
    const form = await c.req.formData().catch(() => null);
    if (!form) return c.json(problem('INVALID_IMAGE'), 400);
    const file = form.get('image');
    if (!file || typeof file === 'string' || file.size === 0) return c.json(problem('INVALID_IMAGE'), 400);
    if (file.size > serviceLimits.maxImageBytes) return c.json(problem('IMAGE_TOO_LARGE'), 413);
    const info = formSchema.safeParse({ task: form.get('task_id'), locale: form.get('locale') ?? undefined });
    if (!info.success) return c.json(problem('INVALID_REQUEST'), 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!validImage(file.type, bytes)) return c.json(problem('INVALID_IMAGE'), 400);
    const task = c.req.header('X-Device-Id') + ':' + info.data.task;
    if (runningTasks.has(task)) return c.json(problem('INVALID_REQUEST'), 400);
    runningTasks.add(task);
    const requestId = crypto.randomUUID();
    const start = Date.now();
    c.header('Cache-Control', 'no-cache, no-transform');
    c.header('X-Accel-Buffering', 'no');
    return streamSSE(c, async (stream) => {
      const abort = new AbortController();
      stream.onAbort(() => abort.abort());
      const timeout = AbortSignal.timeout(serviceLimits.timeoutMs);
      const signal = AbortSignal.any([abort.signal, c.req.raw.signal, timeout]);
      const send = ({ event, data }: IdentifyEvent) => stream.writeSSE({ event, data: JSON.stringify(data) });
      try {
        await send({ event: 'stage', data: { step: 'identifying' } });
        const result = await upstream.identify('data:' + file.type + ';base64,' + Buffer.from(bytes).toString('base64'), info.data.locale, signal);
        signal.throwIfAborted();
        await send({ event: 'identity', data: result });
        if (result.status === 'matched' && result.primary.confidenceLevel !== 'low' && result.candidates.length === 0) {
          await send({ event: 'stage', data: { step: 'writing_profile' } });
          const profile = await upstream.profile({
            ...result.primary, locale: info.data.locale, broad: result.primary.confidenceLevel === 'broad',
          }, signal);
          signal.throwIfAborted();
          await send({ event: 'profile', data: profile });
        }
        await send({ event: 'done', data: { requestId, latencyMs: Date.now() - start } });
      } catch (error) {
        if (!abort.signal.aborted && !c.req.raw.signal.aborted) {
          await send({ event: 'error', data: problem(timeout.aborted || (error instanceof Error && error.name === 'TimeoutError') ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR') });
        }
      } finally {
        runningTasks.delete(task);
      }
    });
  });

  app.post('/api/v1/profile', bodyLimit({
    maxSize: 16384, onError: (c) => c.json(problem('INVALID_REQUEST'), 400),
  }), async (c) => {
    const input = profileRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json(problem('INVALID_REQUEST'), 400);
    const timeout = AbortSignal.timeout(serviceLimits.timeoutMs);
    try {
      return c.json(await upstream.profile(input.data, AbortSignal.any([timeout, c.req.raw.signal])));
    } catch (error) {
      if (timeout.aborted || (error instanceof Error && error.name === 'TimeoutError')) return c.json(problem('UPSTREAM_TIMEOUT'), 504);
      return c.json(problem('UPSTREAM_ERROR'), 500);
    }
  });
  return app;
}
