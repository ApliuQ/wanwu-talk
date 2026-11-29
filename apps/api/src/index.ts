import { serve } from '@hono/node-server';
import { z } from 'zod';
import { createApp } from './app';
import { createOpenAIUpstream } from './upstream';

const positive = z.coerce.number().int().positive();
const env = z.object({
  HOST: z.string().default('127.0.0.1'),
  PORT: positive.max(65535).default(3080),
  UPSTREAM_BASE_URL: z.url({ protocol: /^https?$/ }).default('https://api.deepseek.com/v1'),
  UPSTREAM_API_KEY: z.string().min(1),
  VISION_MODEL: z.string().default('deepseek-flash'),
  MAX_IMAGE_BYTES: positive.max(5242880).default(5242880),
  UPSTREAM_TIMEOUT_MS: positive.default(30000),
  RATE_LIMIT_DEVICE_DAILY: positive.default(30),
  RATE_LIMIT_IP_PER_MINUTE: positive.default(10),
}).safeParse(process.env);
if (!env.success) throw new Error('配置无效: ' + env.error.issues.map((issue) => issue.path.join('.')).join(', '));

const config = env.data;
const app = createApp(createOpenAIUpstream({
  baseUrl: config.UPSTREAM_BASE_URL, key: config.UPSTREAM_API_KEY, model: config.VISION_MODEL,
}), {
  maxImageBytes: config.MAX_IMAGE_BYTES, timeoutMs: config.UPSTREAM_TIMEOUT_MS,
  daily: config.RATE_LIMIT_DEVICE_DAILY, perMinute: config.RATE_LIMIT_IP_PER_MINUTE,
  getClientIp: (request) => request.headers.get('x-real-ip') ?? 'local',
});
serve({ fetch: app.fetch, hostname: config.HOST, port: config.PORT }, (address) => console.log('Wanwu API port:', address.port));
