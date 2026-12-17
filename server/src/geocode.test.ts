import test from 'node:test';
import assert from 'node:assert/strict';
import { geocoder, locationQuery } from './geocode';
import { sanitizePark, ValidationError } from './store';
import seed from '../data/seed.json' with { type: 'json' };

const input = { ...seed[0], id: 'test-geo', address: 'Rua Nova, 3' };
const point = { latitude: 38.69, longitude: -9.31 };

test('usa a morada e a cidade, ou apenas a cidade quando falta a morada', () => {
  assert.equal(locationQuery(sanitizePark(input)), 'Rua Nova, 3, Oeiras');
  assert.equal(locationQuery(sanitizePark({ ...input, address: ' ' })), 'Oeiras');
});

test('aceita coordenadas decimais e rejeita pares incompletos ou fora dos limites', () => {
  const park = sanitizePark({ ...input, latitude: '38,69', longitude: '-9,31' });
  assert.equal(park.latitude, point.latitude);
  assert.equal(park.longitude, point.longitude);
  for (const invalid of [{ latitude: 41 }, { ...point, longitude: 181 }, { ...point, latitude: 'abc' }]) {
    assert.throws(() => sanitizePark({ ...input, ...invalid }), ValidationError);
  }
});

test('partilha consultas e ignora respostas para parques alterados ou removidos', async () => {
  const parks = Array.from({ length: 4 }, (_, i) => sanitizePark(input, String(i)));
  const removed = parks[3];
  let calls = 0;
  let saves = 0;
  const worker = geocoder(() => parks, () => { saves++; }, async () => {
    calls++;
    return point;
  });
  worker.schedule();
  worker.schedule();
  assert.ok(worker.isPending(parks[0]));
  parks[2].address = 'Outra rua';
  parks.pop();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  assert.equal(saves, 1);
  assert.equal(parks[0].latitude, point.latitude);
  assert.equal(parks[1].longitude, point.longitude);
  assert.equal(parks[2].latitude, undefined);
  assert.equal(removed.latitude, undefined);
  assert.equal(worker.isPending(parks[0]), false);
});
