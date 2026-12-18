import { setTimeout as delay } from 'node:timers/promises';
import type { Park } from '../../shared/types';

export type Coordinates = { latitude: number; longitude: number };

export function locationQuery(park: Park) {
  return [park.address, park.city].filter(Boolean).join(', ');
}

export function validCoordinates({ latitude, longitude }: Coordinates) {
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

async function lookup(query: string): Promise<Coordinates | undefined> {
  const url = new URL(process.env.D4SP_PHOTON_URL || 'https://photon.komoot.io/api/');
  url.searchParams.set('q', query + ', Portugal');
  url.searchParams.set('limit', '1');
  const response = await fetch(url, {
    headers: { 'User-Agent': 'D4SP/0.1 (Portuguese science parks)' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Photon HTTP ${response.status}`);
  const feature = (await response.json()).features?.[0];
  if (feature?.properties?.countrycode !== 'PT') return;
  const [longitude, latitude] = feature.geometry.coordinates;
  const point = { latitude, longitude };
  if (validCoordinates(point)) return point;
}

// Uma consulta por localização. Após cada resposta, verificar novamente os
// parques atuais para não sobrescrever edições ou recuperar parques removidos.
// `save` recebe os parques a que foram atribuídas coordenadas, para as gravar.
export function geocoder(list: () => Park[], save: (updated: Park[]) => void, search = lookup) {
  const pending = new Set<string>();
  const cache = new Map<string, Coordinates>();
  let running = false;

  async function drain() {
    if (running) return;
    running = true;
    for (const query of pending) {
      try {
        const matches = (p: Park) => p.latitude == null && locationQuery(p) === query;
        if (!list().some(matches)) continue;
        const point = cache.get(query) ?? await search(query);
        if (!point) continue;
        cache.set(query, point);
        const targets = list().filter(matches);
        for (const park of targets) Object.assign(park, point);
        if (targets.length) save(targets);
      } catch (error) {
        console.warn('Não foi possível localizar o parque.', error);
      } finally {
        pending.delete(query);
        await delay(1100);
      }
    }
    running = false;
  }

  return {
    schedule() {
      for (const park of list()) {
        const query = locationQuery(park);
        if (query && park.latitude == null) pending.add(query);
      }
      void drain();
    },
    isPending: (p: Park) => p.latitude == null && pending.has(locationQuery(p)),
  };
}
