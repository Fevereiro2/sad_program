import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alternativesMatrix, consistency, evaluate, identityMatrix, matrixFromImportance, priorityVector } from '../../shared/ahp';
import { CRITERIA } from '../../shared/criteria';
import type { Park } from '../../shared/types';

const close = (a: number, b: number, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('matriz identidade dá pesos iguais e CR = 0', () => {
  const m = identityMatrix(10);
  const w = priorityVector(m);
  w.forEach((v) => close(v, 0.1));
  close(consistency(m).cr, 0);
});

test('exemplo clássico de Saaty 3×3', () => {
  const m = [
    [1, 3, 5],
    [1 / 3, 1, 3],
    [1 / 5, 1 / 3, 1],
  ];
  const w = priorityVector(m);
  close(w[0], 0.637);
  close(w[1], 0.258);
  close(w[2], 0.105);
  const c = consistency(m, w);
  close(c.lambdaMax, 3.039);
  assert.ok(c.cr < 0.1);
});

test('matriz inconsistente tem CR > 0.1', () => {
  const m = [
    [1, 9, 1 / 9],
    [1 / 9, 1, 9],
    [9, 1 / 9, 1],
  ];
  assert.ok(consistency(m).cr > 0.1);
});

test('matriz a partir de importâncias é consistente', () => {
  const m = matrixFromImportance([9, 3, 1, 5, 5, 2, 1, 1, 4, 9]);
  close(consistency(m).cr, 0, 1e-6);
});

test('critério de custo favorece o valor mais baixo', () => {
  const preco = CRITERIA.find((c) => c.id === 'preco')!;
  const w = priorityVector(alternativesMatrix([5, 10, 15], preco));
  assert.ok(w[0] > w[1] && w[1] > w[2]);
});

test('evaluate ordena e calcula custos', () => {
  const base = { zona: 3, rececionista: 8, wifi: 500, salas: 5, estacionamento: 100, transportes: 3, cantina: 3, lazer: 3, climatizacao: 3, preco: 10 };
  const parks: Park[] = [
    { id: 'a', name: 'A', city: '', region: '', values: { ...base, preco: 20 } },
    { id: 'b', name: 'B', city: '', region: '', values: { ...base, preco: 5 } },
  ];
  const r = evaluate(parks, { parkIds: ['a', 'b'], matrix: identityMatrix(10), areaM2: 100, months: 12 });
  assert.equal(r.recommended.park.id, 'b');
  assert.equal(r.results[0].monthlyCost, 500);
  assert.equal(r.results[0].totalCost, 6000);
  close(r.results.reduce((s, x) => s + x.score, 0), 1);
  assert.equal(r.results[0].strengths[0].criterion, 'preco');
  assert.equal(r.results[1].weaknesses[0].criterion, 'preco');
});
