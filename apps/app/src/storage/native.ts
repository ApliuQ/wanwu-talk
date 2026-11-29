import * as SQLite from 'expo-sqlite';
import { createRepository, type Sql } from './repository';

async function open() {
  const db = await SQLite.openDatabaseAsync('wanwu.sqlite');
  const sql: Sql = {
    exec: (statement) => db.execAsync(statement),
    write: async (statement, params) => (await db.runAsync(statement, params)).changes,
    read: (statement, params) => db.getAllAsync(statement, params),
  };
  const repository = createRepository(sql);
  await repository.migrate();
  return repository;
}

let pending: ReturnType<typeof open> | undefined;
export function getRepository() {
  return pending ??= open().catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
}
