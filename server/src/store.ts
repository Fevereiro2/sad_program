import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CRITERIA } from '../../shared/criteria';
import type { Park, ParkValues } from '../../shared/types';
import { geocoder, locationQuery, validCoordinates } from './geocode';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const DB_FILE = process.env.D4SP_DB ?? join(dataDir, 'parks.json');
const SEED_FILE = join(dataDir, 'seed.json');

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T;
}

let parks: Park[] = existsSync(DB_FILE) ? readJson<Park[]>(DB_FILE) : readJson<Park[]>(SEED_FILE);

function save() {
  writeFileSync(DB_FILE, JSON.stringify(parks, null, 2));
}

export const locations = geocoder(() => parks, save);

function persist() {
  save();
  locations.schedule();
}

export class ValidationError extends Error {}

/** Valida e normaliza os dados de um parque recebidos pela API. */
export function sanitizePark(input: unknown, id?: string): Park {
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
  const previous = parks.find((p) => p.id === park.id);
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

export const store = {
  list(): Park[] {
    return parks;
  },
  get(id: string): Park | undefined {
    return parks.find((p) => p.id === id);
  },
  create(input: unknown): Park {
    const park = sanitizePark(input);
    if (parks.some((p) => p.id === park.id)) park.id = randomUUID();
    parks.push(park);
    persist();
    return park;
  },
  update(id: string, input: unknown): Park | undefined {
    const idx = parks.findIndex((p) => p.id === id);
    if (idx < 0) return undefined;
    parks[idx] = sanitizePark(input, id);
    persist();
    return parks[idx];
  },
  remove(id: string): boolean {
    const before = parks.length;
    parks = parks.filter((p) => p.id !== id);
    if (parks.length === before) return false;
    persist();
    return true;
  },
  /** Importa vários parques; os que têm id existente são atualizados. */
  import(items: unknown[]): { created: number; updated: number } {
    const sanitized = items.map((it) => sanitizePark(it));
    let created = 0;
    let updated = 0;
    for (const p of sanitized) {
      const idx = parks.findIndex((x) => x.id === p.id);
      if (idx >= 0) {
        parks[idx] = p;
        updated++;
      } else {
        parks.push(p);
        created++;
      }
    }
    persist();
    return { created, updated };
  },
  reset(): Park[] {
    parks = readJson<Park[]>(SEED_FILE);
    persist();
    return parks;
  },
};
