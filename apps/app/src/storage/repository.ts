import type { Candidate, Category, Identity, ObjectProfile } from '@wanwu/shared';

type Value = null | number | string;
export interface Sql {
  exec(sql: string): Promise<void>;
  write(sql: string, params: Value[]): Promise<number>;
  read<T>(sql: string, params: Value[]): Promise<T[]>;
}
export type Observation = {
  id: string; imagePath: string; thumbPath: string; identity: Identity;
  identityVersion: number; candidates: Candidate[]; profile: ObjectProfile;
  favorite: boolean; createdAt: number;
};
type Row = {
  id: string; image_path: string; thumb_path: string; identity_json: string; identity_version: number;
  candidates_json: string; profile_json: string; is_favorite: number; created_at: number;
};

const decode = (row: Row): Observation => ({
  id: row.id, imagePath: row.image_path, thumbPath: row.thumb_path, identity: JSON.parse(row.identity_json),
  identityVersion: row.identity_version, candidates: JSON.parse(row.candidates_json), profile: JSON.parse(row.profile_json),
  favorite: row.is_favorite === 1, createdAt: row.created_at,
});

export const emptyProfile = (state: ObjectProfile['sections']['summary'] = 'loading'): ObjectProfile => ({
  summary: null, namingOrigin: null, traits: [], extraNote: null, safetyNotice: null,
  sections: { summary: state, namingOrigin: state, traits: state },
});

export function createRepository(sql: Sql) {
  return {
    async migrate() {
      await sql.exec(`PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS objects (
          id TEXT PRIMARY KEY NOT NULL, image_path TEXT NOT NULL, thumb_path TEXT NOT NULL,
          image_status TEXT NOT NULL DEFAULT 'ok', name TEXT NOT NULL, alias TEXT, scientific_name TEXT, user_note_name TEXT,
          category TEXT NOT NULL, category_path_json TEXT NOT NULL, confidence_level TEXT NOT NULL, confidence_source TEXT NOT NULL,
          candidates_json TEXT NOT NULL, evidence_json TEXT NOT NULL, profile_status TEXT NOT NULL DEFAULT 'pending',
          summary TEXT, naming_origin_json TEXT, traits_json TEXT, extra_note TEXT, safety_notice TEXT,
          identity_json TEXT NOT NULL, identity_version INTEGER NOT NULL, profile_json TEXT NOT NULL,
          is_favorite INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_objects_created ON objects(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_objects_category ON objects(category, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_objects_favorite ON objects(is_favorite, created_at DESC);
        CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
        PRAGMA user_version = 1;`);
      for (const row of await sql.read<Pick<Row, 'id' | 'profile_json' | 'identity_version'>>("SELECT id, profile_json, identity_version FROM objects WHERE profile_status = 'pending'", [])) {
        const profile: ObjectProfile = JSON.parse(row.profile_json);
        for (const key of Object.keys(profile.sections) as (keyof ObjectProfile['sections'])[]) {
          if (profile.sections[key] === 'loading') profile.sections[key] = 'interrupted';
        }
        await writeProfile(row.id, row.identity_version, profile);
      }
    },
    async get(id: string) {
      const [row] = await sql.read<Row>('SELECT * FROM objects WHERE id = ?', [id]);
      return row ? decode(row) : null;
    },
    async list({ query = '', category, favorite = false, max = 2147483647 }: { query?: string; category?: Category; favorite?: boolean; max?: number } = {}) {
      const escaped = '%' + query.trim().replace(/[\\%_]/g, '\\$&') + '%';
      const rows = await sql.read<Row>(`SELECT * FROM objects
        WHERE (? IS NULL OR category = ?) AND (? = 0 OR is_favorite = 1)
        AND (name LIKE ? ESCAPE '\\' OR alias LIKE ? ESCAPE '\\' OR scientific_name LIKE ? ESCAPE '\\')
        ORDER BY created_at DESC, id DESC LIMIT ?`, [category ?? null, category ?? null, +favorite, escaped, escaped, escaped, max]);
      return rows.map(decode);
    },
    async count() {
      const [row] = await sql.read<{ total: number }>('SELECT COUNT(*) AS total FROM objects', []);
      return row.total;
    },
    async insert(item: Observation) {
      const p = item.profile;
      await sql.write(`INSERT INTO objects
        (id,image_path,thumb_path,name,alias,scientific_name,category,category_path_json,confidence_level,confidence_source,
        candidates_json,evidence_json,profile_status,summary,naming_origin_json,traits_json,extra_note,safety_notice,
        identity_json,identity_version,profile_json,is_favorite,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`, [
        item.id, item.imagePath, item.thumbPath, ...identityValues(item.identity), JSON.stringify(item.candidates),
        evidence(item.identity), profileStatus(p), ...profileValues(p),
        JSON.stringify(item.identity), item.identityVersion, JSON.stringify(p), +item.favorite, item.createdAt, Date.now(),
      ]);
    },
    async replaceIdentity(id: string, expectedVersion: number, identity: Identity) {
      const p = emptyProfile();
      return await sql.write(`UPDATE objects SET name=?,alias=?,scientific_name=?,category=?,category_path_json=?,confidence_level=?,confidence_source=?,
        evidence_json=?,identity_json=?,identity_version=identity_version+1,profile_json=?,profile_status=?,summary=NULL,naming_origin_json=NULL,
        traits_json=NULL,extra_note=NULL,safety_notice=NULL,updated_at=? WHERE id=? AND identity_version=?`,
      [...identityValues(identity), evidence(identity), JSON.stringify(identity), JSON.stringify(p), profileStatus(p), Date.now(), id, expectedVersion]) === 1;
    },
    writeProfile,
    async favorite(id: string, favorite: boolean) {
      return await sql.write('UPDATE objects SET is_favorite=?,updated_at=? WHERE id=?', [+favorite, Date.now(), id]) === 1;
    },
    async remove(id: string) {
      await sql.write('DELETE FROM objects WHERE id=?', [id]);
    },
    async clear() {
      await sql.write('DELETE FROM objects', []);
    },
    async getSetting(key: string) {
      const [row] = await sql.read<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [key]);
      return row?.value;
    },
    async setSetting(key: string, value: string) {
      await sql.write('INSERT INTO app_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, value]);
    },
  };

  async function writeProfile(id: string, version: number, p: ObjectProfile) {
    return await sql.write(`UPDATE objects SET profile_status=?,summary=?,naming_origin_json=?,traits_json=?,extra_note=?,safety_notice=?,profile_json=?,updated_at=?
      WHERE id=? AND identity_version=?`, [profileStatus(p), ...profileValues(p), JSON.stringify(p), Date.now(), id, version]) === 1;
  }
}

const identityValues = (i: Identity) => [i.name, i.alias ?? null, i.scientificName ?? null, i.category, JSON.stringify(i.categoryPath), i.confidenceLevel, i.confidenceSource];
const evidence = (i: Identity) => JSON.stringify({ evidence: i.evidence, confusableWith: i.confusableWith });
const profileValues = (p: ObjectProfile) => [p.summary, JSON.stringify(p.namingOrigin), JSON.stringify(p.traits), p.extraNote, p.safetyNotice];
const profileStatus = (p: ObjectProfile) => Object.values(p.sections).includes('loading') ? 'pending' : Object.values(p.sections).some((state) => state === 'error' || state === 'interrupted') ? 'failed' : 'ready';
