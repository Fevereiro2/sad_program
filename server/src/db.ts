import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CRITERIA } from '../../shared/criteria';
import type { Park } from '../../shared/types';

const serverDir = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SCHEMA_FILE = join(serverDir, 'db', 'schema.sql');
export const SEED_FILE = join(serverDir, 'data', 'seed.json');
/** Caminho da base de dados; use D4SP_DB=:memory: nos testes. */
export const DB_FILE = process.env.D4SP_DB ?? join(serverDir, 'data', 'd4sp.db');

export function readSeed(): Park[] {
  return JSON.parse(readFileSync(SEED_FILE, 'utf8')) as Park[];
}

/** Executa `fn` numa transação; faz rollback se lançar erro. */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Acrescenta colunas novas a bases de dados criadas com versões anteriores do esquema. */
function migrate(db: DatabaseSync) {
  const columns = new Set(
    (db.prepare('PRAGMA table_info(parks)').all() as { name: string }[]).map((c) => c.name),
  );
  const added: Record<string, string> = { address: 'TEXT', latitude: 'REAL', longitude: 'REAL' };
  for (const [name, type] of Object.entries(added)) {
    if (!columns.has(name)) db.exec(`ALTER TABLE parks ADD COLUMN ${name} ${type}`);
  }
}

/** Abre a base de dados, cria o esquema e sincroniza a tabela de critérios. */
export function openDatabase(file = DB_FILE): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(readFileSync(SCHEMA_FILE, 'utf8'));
  migrate(db);

  const upsert = db.prepare(`
    INSERT INTO criteria (id, position, name, unit, type, min_value, max_value, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      position = excluded.position, name = excluded.name, unit = excluded.unit, type = excluded.type,
      min_value = excluded.min_value, max_value = excluded.max_value, description = excluded.description`);
  transaction(db, () => {
    // Liberta as posições antes de as reatribuir (posição é UNIQUE).
    db.exec('UPDATE criteria SET position = -position - 1000');
    CRITERIA.forEach((c, i) =>
      upsert.run(c.id, i, c.name, c.unit, c.type, c.min ?? null, c.max ?? null, c.description),
    );
  });
  return db;
}
