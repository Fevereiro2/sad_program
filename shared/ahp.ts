// Motor AHP (Analytic Hierarchy Process) — partilhado entre backend e frontend.
import { CRITERIA } from './criteria';
import type {
  ConsistencyResult,
  Criterion,
  CriterionId,
  EvaluateRequest,
  EvaluateResponse,
  Highlight,
  Park,
  ParkResult,
} from './types';

/** Índice de consistência aleatório (Saaty) para n = 1..15. */
export const RANDOM_INDEX = [0, 0, 0, 0.58, 0.9, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49, 1.51, 1.48, 1.56, 1.57, 1.59];

export const CR_THRESHOLD = 0.1;

/** Matriz identidade n×n (tudo com igual importância). */
export function identityMatrix(n: number): number[][] {
  return Array.from({ length: n }, () => Array.from({ length: n }, () => 1));
}

/** Constrói uma matriz recíproca a partir de importâncias absolutas (1..9) — perfeitamente consistente. */
export function matrixFromImportance(importance: number[]): number[][] {
  return importance.map((a) =>
    importance.map((b) => clampSaaty(a / b)),
  );
}

export function clampSaaty(v: number): number {
  return Math.min(9, Math.max(1 / 9, v));
}

/** Valida e força a reciprocidade a partir do triângulo superior. */
export function normalizeMatrix(m: number[][]): number[][] {
  const n = m.length;
  const out = identityMatrix(n);
  for (let i = 0; i < n; i++) {
    if (!Array.isArray(m[i]) || m[i].length !== n) throw new Error('A matriz tem de ser quadrada.');
    for (let j = i + 1; j < n; j++) {
      const v = Number(m[i][j]);
      if (!Number.isFinite(v) || v <= 0) throw new Error(`Valor inválido na posição [${i}][${j}].`);
      out[i][j] = v;
      out[j][i] = 1 / v;
    }
  }
  return out;
}

/** Vetor próprio principal (método das potências), normalizado para soma 1. */
export function priorityVector(m: number[][], iterations = 200, tol = 1e-12): number[] {
  const n = m.length;
  if (n === 0) return [];
  let w = Array.from({ length: n }, () => 1 / n);
  for (let k = 0; k < iterations; k++) {
    const next = m.map((row) => row.reduce((s, a, j) => s + a * w[j], 0));
    const sum = next.reduce((s, v) => s + v, 0);
    const normalized = next.map((v) => v / sum);
    const delta = normalized.reduce((s, v, i) => s + Math.abs(v - w[i]), 0);
    w = normalized;
    if (delta < tol) break;
  }
  return w;
}

export function consistency(m: number[][], w = priorityVector(m)): ConsistencyResult {
  const n = m.length;
  if (n <= 2) return { lambdaMax: n, ci: 0, ri: 0, cr: 0, consistent: true };
  const aw = m.map((row) => row.reduce((s, a, j) => s + a * w[j], 0));
  const lambdaMax = aw.reduce((s, v, i) => s + v / w[i], 0) / n;
  const ci = Math.max(0, (lambdaMax - n) / (n - 1));
  const ri = RANDOM_INDEX[n] ?? RANDOM_INDEX[RANDOM_INDEX.length - 1];
  const cr = ri === 0 ? 0 : ci / ri;
  return { lambdaMax, ci, ri, cr, consistent: cr < CR_THRESHOLD };
}

/** Desempenho normalizado 0..1 de cada alternativa num critério (1 = melhor do conjunto). */
export function normalizedPerformance(values: number[], criterion: Criterion): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return values.map(() => 1);
  return values.map((v) => (criterion.type === 'benefit' ? (v - min) / (max - min) : (max - v) / (max - min)));
}

/**
 * Matriz de comparação par-a-par entre alternativas para um critério, derivada dos dados
 * e mapeada para a escala de Saaty: a diferença máxima no conjunto corresponde a 9.
 */
export function alternativesMatrix(values: number[], criterion: Criterion): number[][] {
  const perf = normalizedPerformance(values, criterion);
  return perf.map((pi) =>
    perf.map((pj) => (pi >= pj ? 1 + 8 * (pi - pj) : 1 / (1 + 8 * (pj - pi)))),
  );
}

function highlight(c: Criterion, value: number, performance: number): Highlight {
  return { criterion: c.id, label: c.name, value, unit: c.unit, performance };
}

export function evaluate(parks: Park[], req: EvaluateRequest, criteria: Criterion[] = CRITERIA): EvaluateResponse {
  if (parks.length < 2) throw new Error('Selecione pelo menos duas alternativas.');
  if (req.matrix.length !== criteria.length) {
    throw new Error(`A matriz de critérios tem de ser ${criteria.length}×${criteria.length}.`);
  }
  const area = Math.max(0, Number(req.areaM2) || 0);
  const months = Math.max(0, Number(req.months) || 0);

  const matrix = normalizeMatrix(req.matrix);
  const w = priorityVector(matrix);
  const weights = Object.fromEntries(criteria.map((c, i) => [c.id, w[i]])) as Record<CriterionId, number>;

  const local: Record<string, number[]> = {};
  const perf: Record<string, number[]> = {};
  const altConsistency = {} as Record<CriterionId, ConsistencyResult>;
  for (const c of criteria) {
    const values = parks.map((p) => Number(p.values[c.id]) || 0);
    const am = alternativesMatrix(values, c);
    const pv = priorityVector(am);
    local[c.id] = pv;
    perf[c.id] = normalizedPerformance(values, c);
    altConsistency[c.id] = consistency(am, pv);
  }

  const results: ParkResult[] = parks.map((park, i) => {
    const contributions = {} as Record<CriterionId, number>;
    const localPriorities = {} as Record<CriterionId, number>;
    let score = 0;
    for (const c of criteria) {
      localPriorities[c.id] = local[c.id][i];
      contributions[c.id] = weights[c.id] * local[c.id][i];
      score += contributions[c.id];
    }

    const varying = criteria.filter((c) => new Set(parks.map((p) => p.values[c.id])).size > 1);
    const strengths = varying
      .filter((c) => perf[c.id][i] >= 0.7)
      .sort((a, b) => weights[b.id] * perf[b.id][i] - weights[a.id] * perf[a.id][i])
      .slice(0, 3)
      .map((c) => highlight(c, park.values[c.id], perf[c.id][i]));
    const weaknesses = varying
      .filter((c) => perf[c.id][i] <= 0.3)
      .sort((a, b) => weights[b.id] * (1 - perf[b.id][i]) - weights[a.id] * (1 - perf[a.id][i]))
      .slice(0, 3)
      .map((c) => highlight(c, park.values[c.id], perf[c.id][i]));

    const monthlyCost = (Number(park.values.preco) || 0) * area;
    return {
      park,
      rank: 0,
      score,
      contributions,
      localPriorities,
      monthlyCost,
      totalCost: monthlyCost * months,
      strengths,
      weaknesses,
    };
  });

  results.sort((a, b) => b.score - a.score);
  results.forEach((r, i) => (r.rank = i + 1));

  return {
    criteria,
    weights,
    consistency: consistency(matrix, w),
    alternativesConsistency: altConsistency,
    results,
    recommended: results[0],
    generatedAt: new Date().toISOString(),
    input: { ...req, areaM2: area, months },
  };
}
