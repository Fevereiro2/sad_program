import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { CRITERIA } from '../../shared/criteria';
import type { CriterionId, EvaluateResponse, Park, ParkValues } from '../../shared/types';
import { openDatabase, readSeed, transaction } from './db';
import { geocoder, locationQuery, validCoordinates } from './geocode';

export class ValidationError extends Error {}

/**
 * Valida e normaliza os dados de um parque recebidos pela API.
 * `findPrevious` devolve a versão guardada do parque, para manter as coordenadas
 * quando a morada não muda.
 */
export function sanitizePark(
  input: unknown,
  id?: string,
  findPrevious: (id: string) => Park | undefined = (pid) => store.get(pid),
): Park {
  if (!input || typeof input !== 'object') throw new ValidationError('Parque inválido.');
  const raw = input as Record<string, unknown>;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) throw new ValidationError('O nome do parque é obrigatório.');
  const rawValues = (raw.values ?? {}) as Record<string, unknown>;
  const values = {} as ParkValues;
  for (const c of CRITERIA) {
    const value = rawValues[c.id];
    const v = typeof value === 'string' && value.trim() ? Number(value) : value;
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new ValidationError(`Valor em falta ou inválido para "${c.name}".`);
    }
    if (c.min !== undefined && v < c.min) throw new ValidationError(`"${c.name}" tem de ser ≥ ${c.min}.`);
    if (c.max !== undefined && v > c.max) throw new ValidationError(`"${c.name}" tem de ser ≤ ${c.max}.`);
    values[c.id] = v;
  }
  const park: Park = {
    id: id ?? (typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : randomUUID()),
    name,
    address: String(raw.address ?? '').trim() || undefined,
    city: String(raw.city ?? '').trim(),
    region: String(raw.region ?? '').trim(),
    description: raw.description ? String(raw.description).trim() : undefined,
    website: raw.website ? String(raw.website).trim() : undefined,
    values,
  };
  const parse = (v: unknown) => {
    if (v == null || (typeof v === 'string' && !v.trim())) return undefined;
    if (typeof v === 'string') return Number(v.replace(',', '.'));
    return typeof v === 'number' ? v : NaN;
  };
  const latitude = parse(raw.latitude);
  const longitude = parse(raw.longitude);
  const previous = findPrevious(park.id);
  if (latitude !== undefined || longitude !== undefined) {
    if (latitude === undefined || longitude === undefined || !validCoordinates({ latitude, longitude })) {
      throw new ValidationError('Indique um par válido de latitude e longitude.');
    }
    // Um PUT ou CSV pode trazer as coordenadas antigas junto à nova morada.
    if (!previous || locationQuery(previous) === locationQuery(park) ||
        previous.latitude !== latitude || previous.longitude !== longitude) {
      Object.assign(park, { latitude, longitude });
    }
  } else if (previous && locationQuery(previous) === locationQuery(park)) {
    park.latitude = previous.latitude;
    park.longitude = previous.longitude;
  }
  return park;
}

interface ParkRow {
  id: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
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

/** `onChange` é chamado depois de cada alteração aos parques (ex.: para geolocalizar). */
export function createStore(db: DatabaseSync, onChange: () => void = () => {}) {
  const q = {
    allParks: db.prepare('SELECT id, name, address, latitude, longitude, city, region, description, website FROM parks ORDER BY created_at, rowid'),
    oneParks: db.prepare('SELECT id, name, address, latitude, longitude, city, region, description, website FROM parks WHERE id = ?'),
    allValues: db.prepare('SELECT park_id, criterion_id, value FROM park_values'),
    parkValues: db.prepare('SELECT park_id, criterion_id, value FROM park_values WHERE park_id = ?'),
    exists: db.prepare('SELECT 1 FROM parks WHERE id = ?'),
    insertPark: db.prepare(
      'INSERT INTO parks (id, name, address, latitude, longitude, city, region, description, website) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ),
    updatePark: db.prepare(
      "UPDATE parks SET name = ?, address = ?, latitude = ?, longitude = ?, city = ?, region = ?, description = ?, website = ?, updated_at = datetime('now') WHERE id = ?",
    ),
    upsertValue: db.prepare(
      'INSERT INTO park_values (park_id, criterion_id, value) VALUES (?, ?, ?) ON CONFLICT(park_id, criterion_id) DO UPDATE SET value = excluded.value',
    ),
    deletePark: db.prepare('DELETE FROM parks WHERE id = ?'),
    setCoords: db.prepare('UPDATE parks SET latitude = ?, longitude = ? WHERE id = ? AND latitude IS NULL'),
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
      address: row.address ?? undefined,
      latitude: row.latitude ?? undefined,
      longitude: row.longitude ?? undefined,
      city: row.city,
      region: row.region,
      description: row.description ?? undefined,
      website: row.website ?? undefined,
      values: v,
    };
  }

  function writePark(p: Park, isNew: boolean) {
    const fields = [
      p.address ?? null, p.latitude ?? null, p.longitude ?? null,
      p.city, p.region, p.description ?? null, p.website ?? null,
    ] as const;
    if (isNew) q.insertPark.run(p.id, p.name, ...fields);
    else q.updatePark.run(p.name, ...fields, p.id);
    for (const c of CRITERIA) q.upsertValue.run(p.id, c.id, p.values[c.id]);
  }

  const exists = (id: string) => q.exists.get(id) !== undefined;

  function loadSeed() {
    const seed = readSeed().map((p) => sanitizePark(p, undefined, () => undefined));
    transaction(db, () => {
      db.exec('DELETE FROM parks');
      for (const p of seed) writePark(p, true);
    });
  }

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
      const park = sanitizePark(input, undefined, () => undefined);
      if (exists(park.id)) park.id = randomUUID();
      transaction(db, () => writePark(park, true));
      onChange();
      return park;
    },
    update(id: string, input: unknown): Park | undefined {
      if (!exists(id)) return undefined;
      const park = sanitizePark(input, id, store.get);
      transaction(db, () => writePark(park, false));
      onChange();
      return park;
    },
    remove(id: string): boolean {
      return Number(q.deletePark.run(id).changes) > 0;
    },
    /** Importa vários parques; os que têm id existente são atualizados. Tudo ou nada. */
    import(items: unknown[]): { created: number; updated: number } {
      const parks = items.map((it) => sanitizePark(it, undefined, store.get));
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
      onChange();
      return { created, updated };
    },
    /** Apaga todos os parques e volta a carregar o seed.json. O histórico de simulações mantém-se. */
    reset(): Park[] {
      loadSeed();
      onChange();
      return store.list();
    },
    /** Carrega o seed.json se não houver parques (sem disparar a geolocalização). */
    seedIfEmpty() {
      const { n } = q.countParks.get() as { n: number };
      if (n === 0) loadSeed();
    },
    /** Grava as coordenadas encontradas pelo geocoder (só em parques ainda sem coordenadas). */
    setCoordinates(parks: Park[]) {
      transaction(db, () => {
        for (const p of parks) {
          if (p.latitude != null && p.longitude != null) q.setCoords.run(p.latitude, p.longitude, p.id);
        }
      });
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

export const store: Store = createStore(openDatabase(), () => locations.schedule());

/** Geolocalização dos parques sem coordenadas (Photon); ver geocode.ts. */
export const locations = geocoder(() => store.list(), (updated) => store.setCoordinates(updated));

store.seedIfEmpty();
