import assert from 'node:assert/strict';
import test from 'node:test';
import { createSseParser, safetyWarning, type IdentifyEvent } from '@wanwu/shared';
import { createApp } from '../src/app';
import { createOpenAIUpstream, type Upstream } from '../src/upstream';

const headers = { 'X-Device-Id': '152c138a-edac-4bac-9b0b-8e7cd836af2c', 'X-App-Platform': 'ios', 'X-App-Version': '1.0.0' };
const identity = {
  name: '橘子', category: 'food', categoryPath: ['食物', '水果'], evidence: ['橙色果皮'], confusableWith: [],
  confidenceLevel: 'high', confidenceSource: 'model_self',
} as const;
const profile = { summary: '柑橘类水果。', namingOrigin: {
  chineseOrigin: '橘是旧称。', scientificOrigin: null, sources: ['某机构'], certainty: 'documented',
}, traits: [], extraNote: null, safetyNotice: null };

const fake = createOpenAIUpstream({ baseUrl: 'https://example.org/v1', key: 'test', model: 'test-vision' }, async (input, request) => {
  assert.equal(input, 'https://example.org/v1/chat/completions');
  assert.ok(request?.signal);
  const body = JSON.parse(String(request?.body));
  if (Array.isArray(body.messages[1].content)) {
    assert.match(body.messages[1].content[1].image_url.url, /^data:image\/jpeg;base64,/);
  }
  const content = Array.isArray(body.messages[1].content)
    ? { status: 'matched', primary: identity, candidates: [] }
    : profile;
  return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
});

function upload(bytes = [255, 216, 255, 224, 0, 1]) {
  const body = new FormData();
  body.set('image', new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }), 'photo.jpg');
  body.set('task_id', '42a55fdb-b433-4622-be18-80b4a6de579e');
  return { method: 'POST', headers, body };
}

test('分阶段识别、来源不编造、食用安全提示', async () => {
  const app = createApp(fake);
  const res = await app.request('/api/v1/identify', upload());
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/);
  const events: IdentifyEvent[] = [];
  createSseParser((event) => events.push(event)).push(await res.text());
  assert.deepEqual(events.map((event) => event.event), ['stage', 'identity', 'stage', 'profile', 'done']);
  assert.equal(events[3].event, 'profile');
  assert.equal(events[3].data.namingOrigin, null);
  assert.equal(events[3].data.safetyNotice, safetyWarning);
});

test('health、JSON profile、图片魔数和字节上限、限流', async () => {
  const app = createApp(fake, { maxImageBytes: 6, daily: 3 });
  const health = await app.request('/api/v1/health');
  assert.equal((await health.json()).limits.maxImageBytes, 6);
  assert.equal((await app.request('/api/v1/identify', upload([1, 2, 3]))).status, 400);
  assert.equal((await app.request('/api/v1/identify', upload([255, 216, 255, 0, 0, 0, 0]))).status, 413);
  const request = { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(identity) };
  const res = await app.request('/api/v1/profile', request);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).summary, profile.summary);
  const limited = await app.request('/api/v1/profile', request);
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get('Retry-After'));
});

test('关闭 SSE 后取消上游信号', async () => {
  let started!: () => void;
  let canceled!: () => void;
  const ready = new Promise<void>((resolve) => { started = resolve; });
  const aborted = new Promise<void>((resolve) => { canceled = resolve; });
  const waiting: Upstream = {
    profile: fake.profile,
    identify: (_, __, signal) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => { canceled(); reject(signal.reason); });
      started();
    }),
  };
  const app = createApp(waiting);
  const res = await app.request('/api/v1/identify', upload());
  const reader = res.body!.getReader();
  assert.match(new TextDecoder().decode((await reader.read()).value), /event: stage/);
  await ready;
  await reader.cancel();
  await aborted;
});

test('多候选先结束识别流，等待客户端确认后另行请求资料', async () => {
  const upstream: Upstream = {
    identify: async () => ({
      status: 'matched', primary: { ...identity, categoryPath: [...identity.categoryPath], evidence: [...identity.evidence], confusableWith: [] },
      candidates: [{ name: '橙子', category: 'food', distinguishingPoint: '外皮较厚' }],
    }),
    profile: () => assert.fail('尚未确认身份'),
  };
  const res = await createApp(upstream).request('/api/v1/identify', upload());
  const events: string[] = [];
  createSseParser(({ event }) => events.push(event)).push(await res.text());
  assert.deepEqual(events, ['stage', 'identity', 'done']);
});
