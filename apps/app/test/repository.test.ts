import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createRepository, emptyProfile, type Observation, type Sql } from '../src/storage/repository';

function database() {
  const sqlite = new DatabaseSync(':memory:');
  const sql: Sql = {
    exec: async (statement) => sqlite.exec(statement),
    write: async (statement, params) => Number(sqlite.prepare(statement).run(...params).changes),
    read: async <T,>(statement: string, params: (string | number | null)[]) => sqlite.prepare(statement).all(...params) as T[],
  };
  return { db: createRepository(sql), close: () => sqlite.close() };
}
function observation(id: string, name = '龟背竹'): Observation {
  return {
    id, imagePath: 'wanwu-images/' + id + '.jpg', thumbPath: 'wanwu-images/' + id + '_thumb.jpg',
    identity: { name, alias: '蓬莱蕉', scientificName: 'Monstera deliciosa', category: 'plant', categoryPath: ['植物'], confidenceLevel: 'high', confidenceSource: 'model_self', evidence: ['大叶'], confusableWith: [] },
    candidates: [], identityVersion: 1, profile: emptyProfile(), favorite: false, createdAt: Date.now(),
  };
}

test('SQLite 本地存储、去重、组合筛选、收藏、删除和设置', async (context) => {
  const { db, close } = database();
  context.after(close);
  await db.migrate();
  await db.insert(observation('a'));
  await db.insert(observation('a'));
  await db.insert(observation('b', '果实 100%'));
  assert.equal(await db.count(), 2);
  assert.equal((await db.list({ query: '%' }))[0].id, 'b');
  assert.equal((await db.list({ query: 'Monstera' })).length, 2);
  assert.equal((await db.list({ query: '蓬莱蕉', category: 'animal' })).length, 0);
  assert.ok(await db.favorite('a', true));
  assert.deepEqual((await db.list({ query: '蓬莱蕉', category: 'plant', favorite: true })).map((value) => value.id), ['a']);
  await db.setSetting('theme', 'dark');
  await db.remove('a');
  await db.clear();
  assert.equal(await db.count(), 0);
  assert.equal(await db.getSetting('theme'), 'dark');
});

test('身份更正拒绝旧资料，重启中断未完成的资料任务', async (context) => {
  const { db, close } = database();
  context.after(close);
  await db.migrate();
  const original = observation('a');
  await db.insert(original);
  assert.ok(await db.replaceIdentity('a', 1, { ...original.identity, name: '春羽', confidenceSource: 'user_selected' }));
  assert.equal(await db.writeProfile('a', 1, { ...emptyProfile('ready'), summary: '过时的资料' }), false);
  assert.ok(await db.writeProfile('a', 2, { ...emptyProfile('ready'), summary: '新的资料', sections: { summary: 'ready', namingOrigin: 'loading', traits: 'ready' } }));
  await db.migrate();
  const record = await db.get('a');
  assert.equal(record?.identity.name, '春羽');
  assert.equal(record?.profile.summary, '新的资料');
  assert.equal(record?.profile.sections.namingOrigin, 'interrupted');
});
