import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { CRITERIA } from '../../shared/criteria';
import type { CriterionId, EvaluateResponse, Park, ParkValues } from '../../shared/types';
import { openDatabase, readSeed, transaction } from './db';

export class ValidationError extends Error {}

/** Valida e normaliza os dados de um parque recebidos pela API. */
export function sanitizePark(input: unknown, id?: string): Park {
  if (!input || typeof input !== 'object') throw new ValidationError('Parque inválido.');
  const raw = input as Record<string, unknown>;
  const name = String(raw.name ?? '').trim();
  if (!name) throw new ValidationError('O nome do parque é obrigatório.');
  const rawValues = (raw.values ?? {}) as Record<string, unknown>;
  const values = {} as ParkValues;
  for (const c of CRITERIA) {
    const v = Number(rawValues[c.id]);
    if (rawValues[c.id] === undefined || rawValues[c.id] === '' || !Number.isFinite(v)) {
      throw new ValidationError(`Valor em falta ou inválido para "${c.name}".`);
    }
    if (c.min !== undefined && v < c.min) throw new ValidationError(`"${c.name}" tem de ser ≥ ${c.min}.`);
    if (c.max !== undefined && v > c.max) throw new ValidationError(`"${c.name}" tem de ser ≤ ${c.max}.`);
    values[c.id] = v;
  }
  return {
    id: id ?? (typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : randomUUID()),
    name,
    city: String(raw.city ?? '').trim(),
    region: String(raw.region ?? '').trim(),
    description: raw.description ? String(raw.description).trim() : undefined,
    website: raw.website ? String(raw.website).trim() : undefined,
    values,
  };
}

interface ParkRow {
  id: string;
  name: string;
  city: string;
  region: string;
  description: string | null;
  website: string | null;
}

interface ValueRow {
  park_id: string;
  criterion_id: CriterionId;
  value: number;
}

export interface SimulationSummary {
  id: number;
  createdAt: string;
  areaM2: number;
  months: number;
  consistencyRatio: number;
  recommendedParkId: string | null;
  recommendedName: string;
  alternatives: number;
}

export function createStore(db: DatabaseSync) {
  const q = {
    allParks: db.prepare('SELECT id, name, city, region, description, website FROM parks ORDER BY created_at, rowid'),
    oneParks: db.prepare('SELECT id, name, city, region, description, website FROM parks WHERE id = ?'),
    allValues: db.prepare('SELECT park_id, criterion_id, value FROM park_values'),
    parkValues: db.prepare('SELECT park_id, criterion_id, value FROM park_values WHERE park_id = ?'),
    exists: db.prepare('SELECT 1 FROM parks WHERE id = ?'),
    insertPark: db.prepare('INSERT INTO parks (id, name, city, region, description, website) VALUES (?, ?, ?, ?, ?, ?)'),
    updatePark: db.prepare(
      "UPDATE parks SET name = ?, city = ?, region = ?, description = ?, website = ?, updated_at = datetime('now') WHERE id = ?",
    ),
    upsertValue: db.prepare(
      'INSERT INTO park_values (park_id, criterion_id, value) VALUES (?, ?, ?) ON CONFLICT(park_id, criterion_id) DO UPDATE SET value = excluded.value',
    ),
    deletePark: db.prepare('DELETE FROM parks WHERE id = ?'),
    countParks: db.prepare('SELECT COUNT(*) AS n FROM parks'),
    insertSim: db.prepare(
      'INSERT INTO simulations (area_m2, months, matrix_json, consistency_ratio, lambda_max, recommended_park_id, recommended_name) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ),
    insertWeight: db.prepare('INSERT INTO simulation_weights (simulation_id, criterion_id, weight) VALUES (?, ?, ?)'),
    insertResult: db.prepare(
      'INSERT INTO simulation_results (simulation_id, park_id, park_name, rank, score, monthly_cost, total_cost) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ),
    listSims: db.prepare(`
      SELECT s.id, s.created_at, s.area_m2, s.months, s.consistency_ratio, s.recommended_park_id, s.recommended_name,
             (SELECT COUNT(*) FROM simulation_results r WHERE r.simulation_id = s.id) AS alternatives
      FROM simulations s ORDER BY s.id DESC LIMIT ?`),
    oneSim: db.prepare('SELECT * FROM simulations WHERE id = ?'),
    simWeights: db.prepare('SELECT criterion_id, weight FROM simulation_weights WHERE simulation_id = ?'),
    simResults: db.prepare(
      'SELECT park_id, park_name, rank, score, monthly_cost, total_cost FROM simulation_results WHERE simulation_id = ? ORDER BY rank',
    ),
    deleteSim: db.prepare('DELETE FROM simulations WHERE id = ?'),
  };

  function toPark(row: ParkRow, values: ValueRow[]): Park {
    const v = {} as ParkValues;
    for (const r of values) v[r.criterion_id] = r.value;
    return {
      id: row.id,
      name: row.name,
      city: row.city,
      region: row.region,
      description: row.description ?? undefined,
      website: row.website ?? undefined,
      values: v,
    };
  }

  function writePark(p: Park, isNew: boolean) {
    if (isNew) q.insertPark.run(p.id, p.name, p.city, p.region, p.description ?? null, p.website ?? null);
    else q.updatePark.run(p.name, p.city, p.region, p.description ?? null, p.website ?? null, p.id);
    for (const c of CRITERIA) q.upsertValue.run(p.id, c.id, p.values[c.id]);
  }

  const exists = (id: string) => q.exists.get(id) !== undefined;

  const store = {
    list(): Park[] {
      const byPark = new Map<string, ValueRow[]>();
      for (const r of q.allValues.all() as unknown as ValueRow[]) {
        if (!byPark.has(r.park_id)) byPark.set(r.park_id, []);
        byPark.get(r.park_id)!.push(r);
      }
      return (q.allParks.all() as unknown as ParkRow[]).map((row) => toPark(row, byPark.get(row.id) ?? []));
    },
    get(id: string): Park | undefined {
      const row = q.oneParks.get(id) as unknown as ParkRow | undefined;
      return row ? toPark(row, q.parkValues.all(id) as unknown as ValueRow[]) : undefined;
    },
    create(input: unknown): Park {
      const park = sanitizePark(input);
      if (exists(park.id)) park.id = randomUUID();
      transaction(db, () => writePark(park, true));
      return park;
    },
    update(id: string, input: unknown): Park | undefined {
      if (!exists(id)) return undefined;
      const park = sanitizePark(input, id);
      transaction(db, () => writePark(park, false));
      return park;
    },
    remove(id: string): boolean {
      return Number(q.deletePark.run(id).changes) > 0;
    },
    /** Importa vários parques; os que têm id existente são atualizados. Tudo ou nada. */
    import(items: unknown[]): { created: number; updated: number } {
      const parks = items.map((it) => sanitizePark(it));
      let created = 0;
      let updated = 0;
      transaction(db, () => {
        for (const p of parks) {
          const isNew = !exists(p.id);
          writePark(p, isNew);
          if (isNew) created++;
          else updated++;
        }
      });
      return { created, updated };
    },
    /** Apaga todos os parques e volta a carregar o seed.json. O histórico de simulações mantém-se. */
    reset(): Park[] {
      const seed = readSeed().map((p) => sanitizePark(p));
      transaction(db, () => {
        db.exec('DELETE FROM parks');
        for (const p of seed) writePark(p, true);
      });
      return store.list();
    },
    seedIfEmpty() {
      const { n } = q.countParks.get() as { n: number };
      if (n === 0) store.reset();
    },

    // ---- Simulações ----
    saveSimulation(r: EvaluateResponse): number {
      return transaction(db, () => {
        const id = Number(
          q.insertSim.run(
            r.input.areaM2,
            r.input.months,
            JSON.stringify(r.input.matrix),
            r.consistency.cr,
            r.consistency.lambdaMax,
            r.recommended.park.id,
            r.recommended.park.name,
          ).lastInsertRowid,
        );
        for (const c of r.criteria) q.insertWeight.run(id, c.id, r.weights[c.id]);
        for (const x of r.results) {
          q.insertResult.run(id, x.park.id, x.park.name, x.rank, x.score, x.monthlyCost, x.totalCost);
        }
        return id;
      });
    },
    listSimulations(limit = 50): SimulationSummary[] {
      return (q.listSims.all(limit) as Record<string, unknown>[]).map((s) => ({
        id: Number(s.id),
        createdAt: String(s.created_at),
        areaM2: Number(s.area_m2),
        months: Number(s.months),
        consistencyRatio: Number(s.consistency_ratio),
        recommendedParkId: (s.recommended_park_id as string | null) ?? null,
        recommendedName: String(s.recommended_name),
        alternatives: Number(s.alternatives),
      }));
    },
    getSimulation(id: number) {
      const s = q.oneSim.get(id) as Record<string, unknown> | undefined;
      if (!s) return undefined;
      const weights = Object.fromEntries(
        (q.simWeights.all(id) as { criterion_id: string; weight: number }[]).map((w) => [w.criterion_id, w.weight]),
      );
      const results = (q.simResults.all(id) as Record<string, unknown>[]).map((x) => ({
        parkId: (x.park_id as string | null) ?? null,
        parkName: String(x.park_name),
        rank: Number(x.rank),
        score: Number(x.score),
        monthlyCost: Number(x.monthly_cost),
        totalCost: Number(x.total_cost),
      }));
      return {
        id: Number(s.id),
        createdAt: String(s.created_at),
        areaM2: Number(s.area_m2),
        months: Number(s.months),
        matrix: JSON.parse(String(s.matrix_json)) as number[][],
        consistencyRatio: Number(s.consistency_ratio),
        lambdaMax: Number(s.lambda_max),
        recommendedName: String(s.recommended_name),
        weights,
        results,
      };
    },
    deleteSimulation(id: number): boolean {
      return Number(q.deleteSim.run(id).changes) > 0;
    },
  };
  return store;
}

export type Store = ReturnType<typeof createStore>;

export const store = createStore(openDatabase());
store.seedIfEmpty();
