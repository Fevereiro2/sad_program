import type { EvaluateRequest, EvaluateResponse, Park } from '../../shared/types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Erro ${res.status}`);
  return body as T;
}

export const api = {
  listParks: () => request<Park[]>('/parks'),
  createPark: (p: Omit<Park, 'id'>) => request<Park>('/parks', { method: 'POST', body: JSON.stringify(p) }),
  updatePark: (p: Park) => request<Park>(`/parks/${encodeURIComponent(p.id)}`, { method: 'PUT', body: JSON.stringify(p) }),
  deletePark: (id: string) => request<void>(`/parks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  importParks: (parks: unknown[]) =>
    request<{ created: number; updated: number }>('/parks/import', { method: 'POST', body: JSON.stringify(parks) }),
  resetParks: () => request<Park[]>('/parks/reset', { method: 'POST' }),
  evaluate: (req: EvaluateRequest) =>
    request<EvaluateResponse>('/ahp/evaluate', { method: 'POST', body: JSON.stringify(req) }),
};
