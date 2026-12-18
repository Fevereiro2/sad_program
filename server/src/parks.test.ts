import test from 'node:test';
import assert from 'node:assert/strict';
import { CRITERIA } from '../../shared/criteria';
import seed from '../data/seed.json' with { type: 'json' };
import { sanitizePark, ValidationError } from './store';

const park = seed[0];

test('exige o nome e os dez critérios, mesmo quando o mínimo é zero', () => {
  for (const name of ['', '  ', null, false, {}]) {
    assert.throws(() => sanitizePark({ ...park, name }), ValidationError);
  }
  assert.equal(CRITERIA.length, 10);
  for (const { id } of CRITERIA) {
    for (const value of [undefined, null, '', '  ', false, [], 'inválido']) {
      const values = { ...park.values, [id]: value };
      assert.throws(() => sanitizePark({ ...park, values }), ValidationError, id);
    }
  }
});

test('aceita os limites e rejeita valores fora da escala de cada critério', () => {
  for (const { id, min, max } of CRITERIA) {
    const parse = (value: number | string) =>
      sanitizePark({ ...park, values: { ...park.values, [id]: value } }).values[id];
    if (min !== undefined) {
      assert.equal(parse(min), min);
      assert.equal(parse(String(min)), min);
      assert.throws(() => parse(min - 1), ValidationError);
    }
    if (max !== undefined) {
      assert.equal(parse(max), max);
      assert.throws(() => parse(max + 1), ValidationError);
    }
  }
});
