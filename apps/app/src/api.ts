import { fetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { createSseParser, errorSchema, limits, profileSchema, type IdentifyEvent, type ProfileRequest } from '@wanwu/shared';
import { getRepository } from './storage/native';

const base = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/+$/, '');
let deviceId: Promise<string> | undefined;

async function device() {
  const db = await getRepository();
  const stored = await db.getSetting('device_id');
  if (stored) return stored;
  const id = randomUUID();
  await db.setSetting('device_id', id);
  return id;
}

async function headers() {
  deviceId ??= device().catch((error: unknown) => { deviceId = undefined; throw error; });
  return {
    'X-Device-Id': await deviceId,
    'X-App-Platform': Platform.OS,
    'X-App-Version': '1.0.0',
  };
}

export class ServiceError extends Error {
  constructor(message: string, readonly retryable = true) { super(message); }
}

function url(path: string) {
  if (!base) throw new ServiceError('本安装包尚未配置识别服务地址，已保存的图鉴仍可使用。', false);
  return base + '/api/v1/' + path;
}

async function request(path: string, body: FormData | string, signal: AbortSignal) {
  let response: Awaited<ReturnType<typeof fetch>>;
  const service = url(path);
  const requestHeaders = await headers();
  try {
    response = await fetch(service, {
      method: 'POST', signal, body,
      headers: typeof body === 'string' ? { ...requestHeaders, 'Content-Type': 'application/json' } : requestHeaders,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ServiceError('无法连接识别服务，请检查网络后重试。');
  }
  if (!response.ok) {
    const error = errorSchema.safeParse(await response.json().catch(() => null));
    throw new ServiceError(error.success ? error.data.message : '识别服务暂不可用，请重试。', error.success ? error.data.retryable : true);
  }
  return response;
}

async function timed<T>(signal: AbortSignal, run: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) abort();
  signal.addEventListener('abort', abort);
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; abort(); }, limits.timeoutMs + 3000);
  try {
    return await run(controller.signal);
  } catch (error) {
    if (timedOut) throw new ServiceError('识别服务响应超时，你的照片已保留。');
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

export function identify(uri: string, taskId: string, signal: AbortSignal, receive: (event: IdentifyEvent) => void) {
  return timed(signal, async (requestSignal) => {
    const form = new FormData();
    form.append('image', new File(uri) as unknown as Blob, 'observation.jpg');
    form.append('task_id', taskId);
    form.append('locale', 'zh-CN');
    const response = await request('identify', form, requestSignal);
    const reader = response.body?.getReader();
    if (!reader) throw new ServiceError('未收到识别结果，请重试。');
    const parser = createSseParser(receive);
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parser.push(decoder.decode(value, { stream: true }));
      }
      parser.push(decoder.decode());
      parser.finish();
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  });
}

export function fetchProfile(input: ProfileRequest, signal: AbortSignal) {
  return timed(signal, async (requestSignal) => {
    const response = await request('profile', JSON.stringify(input), requestSignal);
    return profileSchema.parse(await response.json());
  });
}
