import { test } from 'node:test';
import assert from 'node:assert/strict';
import { identityMatrix, evaluate } from '../../shared/ahp';
import { openDatabase, readSeed } from './db';
import { createStore, ValidationError } from './store';

const fresh = () => {
  const s = createStore(openDatabase(':memory:'));
  s.seedIfEmpty();
  return s;
};

test('seed carrega todos os parques com os 10 valores', () => {
  const s = fresh();
  const parks = s.list();
  assert.equal(parks.length, readSeed().length);
  for (const p of parks) assert.equal(Object.keys(p.values).length, 10);
  assert.deepEqual(s.get('uptec')?.values, readSeed().find((p) => p.id === 'uptec')?.values);
});

test('CRUD de parques', () => {
  const s = fresh();
  const base = structuredClone(s.get('uptec')!);
  const created = s.create({ ...base, id: undefined, name: 'Novo' });
  assert.equal(s.get(created.id)?.name, 'Novo');
  s.update(created.id, { ...created, name: 'Editado', values: { ...created.values, preco: 3 } });
  assert.equal(s.get(created.id)?.values.preco, 3);
  assert.equal(s.remove(created.id), true);
  assert.equal(s.get(created.id), undefined);
  assert.throws(() => s.create({ name: 'X', values: { zona: 9 } }), ValidationError);
});

test('importação é tudo-ou-nada', () => {
  const s = fresh();
  const before = s.list().length;
  const ok = { ...s.get('uptec')!, id: 'novo-1', name: 'Novo 1' };
  assert.throws(() => s.import([ok, { name: 'Mau' }]));
  assert.equal(s.list().length, before);
  assert.deepEqual(s.import([ok, { ...s.get('avepark')!, name: 'Avepark 2' }]), { created: 1, updated: 1 });
});

test('simulações são guardadas e sobrevivem à remoção do parque', () => {
  const s = fresh();
  const parks = [s.get('uptec')!, s.get('avepark')!];
  const r = evaluate(parks, { parkIds: parks.map((p) => p.id), matrix: identityMatrix(10), areaM2: 40, months: 6 });
  const id = s.saveSimulation(r);
  s.remove(r.recommended.park.id);
  const sim = s.getSimulation(id)!;
  assert.equal(sim.results.length, 2);
  assert.equal(sim.results[0].parkName, r.recommended.park.name);
  assert.equal(sim.results[0].parkId, null);
  assert.equal(Object.keys(sim.weights).length, 10);
  assert.equal(s.listSimulations()[0].id, id);
  assert.equal(s.deleteSimulation(id), true);
});

test('coordenadas são gravadas e mantidas enquanto a morada não muda', () => {
  const s = fresh();
  const park = s.get('uptec')!;
  assert.equal(park.latitude, undefined);
  s.setCoordinates([{ ...park, latitude: 41.18, longitude: -8.6 }]);
  assert.equal(s.get('uptec')?.latitude, 41.18);
  // PUT sem coordenadas e com a mesma morada mantém-nas
  s.update('uptec', { ...park, latitude: undefined, longitude: undefined, name: 'UPTEC 2' });
  assert.equal(s.get('uptec')?.longitude, -8.6);
  // Nova morada sem coordenadas limpa-as para voltar a geolocalizar
  s.update('uptec', { ...park, address: 'Rua Nova, 1', latitude: undefined, longitude: undefined });
  assert.equal(s.get('uptec')?.latitude, undefined);
});
