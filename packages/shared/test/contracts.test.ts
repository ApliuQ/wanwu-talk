import assert from 'node:assert/strict';
import test from 'node:test';
import { createSseParser, identifySchema, sourceSchema, type IdentifyEvent } from '../src';

test('SSE 支持分块 CRLF、多行 data 与注释', () => {
  const events: IdentifyEvent[] = [];
  const parser = createSseParser((event) => events.push(event));
  for (const chunk of [': ping\r', '\nevent: sta', 'ge\r\ndata: {\r\ndata: "step":"identifying"}\r', '\n\r\n']) parser.push(chunk);
  parser.finish();
  assert.deepEqual(events, [{ event: 'stage', data: { step: 'identifying' } }]);
});

test('SSE 忽略扩展事件，但拒绝不符合契约的已知事件', () => {
  const parser = createSseParser(() => assert.fail('不应派发事件'));
  parser.push('event: extension\ndata: not-json\n\n');
  assert.throws(() => parser.push('event: identity\ndata: {"status":"matched"}\n\n'));
});

test('无结果不需要主身份；来源必须包含声明和真实网页格式', () => {
  assert.ok(identifySchema.safeParse({ status: 'unrecognized' }).success);
  const source = { institution: '大学', title: '资料', claim: '名称释义', checkedAt: null, uncertainty: null };
  assert.ok(sourceSchema.safeParse({ ...source, url: 'https://example.org/reference' }).success);
  assert.equal(sourceSchema.safeParse({ ...source, url: 'file:///tmp/private' }).success, false);
  assert.equal(sourceSchema.safeParse('某机构').success, false);
});
