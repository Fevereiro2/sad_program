import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CRITERIA } from '../../shared/criteria';
import { consistency, evaluate, normalizeMatrix, priorityVector } from '../../shared/ahp';
import type { EvaluateRequest } from '../../shared/types';
import { locations, store, ValidationError } from './store';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/criteria', (_req, res) => {
  res.json(CRITERIA);
});

// ---- Parques (Conhecer) ----
app.get('/api/parks', (req, res) => {
  const q = String(req.query.q ?? '').toLowerCase().trim();
  const parks = store.list().map((p) => locations.isPending(p) ? { ...p, geocoding: true } : p);
  res.json(
    q
      ? parks.filter((p) => [p.name, p.city, p.region].some((s) => s.toLowerCase().includes(q)))
      : parks,
  );
});

app.get('/api/parks/:id', (req, res) => {
  const park = store.get(req.params.id);
  if (!park) return void res.status(404).json({ error: 'Parque não encontrado.' });
  res.json(park);
});

app.post('/api/parks', (req, res) => {
  res.status(201).json(store.create(req.body));
});

app.put('/api/parks/:id', (req, res) => {
  const park = store.update(req.params.id, req.body);
  if (!park) return void res.status(404).json({ error: 'Parque não encontrado.' });
  res.json(park);
});

app.delete('/api/parks/:id', (req, res) => {
  if (!store.remove(req.params.id)) return void res.status(404).json({ error: 'Parque não encontrado.' });
  res.status(204).end();
});

app.post('/api/parks/import', (req, res) => {
  const items = Array.isArray(req.body) ? req.body : req.body?.parks;
  if (!Array.isArray(items)) throw new ValidationError('Envie uma lista de parques.');
  res.json(store.import(items));
});

app.post('/api/parks/reset', (_req, res) => {
  res.json(store.reset());
});

// ---- AHP (Simular / Interpretar) ----
app.post('/api/ahp/weights', (req, res) => {
  const m = normalizeMatrix(req.body?.matrix ?? []);
  const w = priorityVector(m);
  res.json({ weights: w, consistency: consistency(m, w) });
});

app.post('/api/ahp/evaluate', (req, res) => {
  const body = req.body as EvaluateRequest;
  if (!Array.isArray(body?.parkIds) || !Array.isArray(body?.matrix)) {
    throw new ValidationError('Pedido inválido: indique parkIds e matrix.');
  }
  const parks = body.parkIds.map((id) => {
    const p = store.get(id);
    if (!p) throw new ValidationError(`Parque desconhecido: ${id}`);
    return p;
  });
  const result = evaluate(parks, body);
  result.simulationId = store.saveSimulation(result);
  res.json(result);
});

// ---- Histórico de simulações ----
app.get('/api/simulations', (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 50));
  res.json(store.listSimulations(limit));
});

app.get('/api/simulations/:id', (req, res) => {
  const sim = store.getSimulation(Number(req.params.id));
  if (!sim) return void res.status(404).json({ error: 'Simulação não encontrada.' });
  res.json(sim);
});

app.delete('/api/simulations/:id', (req, res) => {
  if (!store.deleteSimulation(Number(req.params.id))) {
    return void res.status(404).json({ error: 'Simulação não encontrada.' });
  }
  res.status(204).end();
});

// Em produção, serve o frontend compilado.
const clientDist = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(join(clientDist, 'index.html')));
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  // ValidationError e erros simples lançados pelo motor AHP são erros do pedido (400);
  // erros com `status` vêm do Express (ex.: JSON mal formado); o resto é um erro interno.
  const status =
    err instanceof ValidationError || (err instanceof Error && err.constructor === Error)
      ? 400
      : typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Erro interno do servidor.' : (err as Error).message });
});

const PORT = Number(process.env.API_PORT ?? 3001);
app.listen(PORT, () => {
  locations.schedule();
  console.log(`D4SP API a correr em http://localhost:${PORT}`);
});
