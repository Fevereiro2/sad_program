import { useMemo, useRef, useState } from 'react';
import { CRITERIA } from '../../../shared/criteria';
import type { Park } from '../../../shared/types';
import { api } from '../api';
import { download, fmtNum } from '../format';
import ParkForm from './ParkForm';
import ParkMap from './ParkMap';
import Papa from 'papaparse';

interface Props {
  parks: Park[];
  onChange: () => Promise<void>;
  onNext: () => void;
}

function parseCsv(text: string): unknown[] {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true, skipEmptyLines: 'greedy', transformHeader: (h) => h.trim(),
    delimitersToGuess: [';', ','],
  });
  if (result.errors.length) throw new Error('CSV inválido. Verifique o cabeçalho e os separadores.');
  return result.data.map((row) => {
    const values = Object.fromEntries(CRITERIA.map((c) => [c.id, Number(String(row[c.id] ?? '').replace(',', '.'))]));
    return { ...row, values };
  });
}

function toCsv(parks: Park[]): string {
  const fields = ['id', 'name', 'city', 'region', 'address', 'latitude', 'longitude', 'description', 'website', ...CRITERIA.map((c) => c.id)];
  return Papa.unparse(parks.map((p) => ({ ...p, ...p.values })), { columns: fields, delimiter: ';' });
}

export default function ParksView({ parks, onChange, onNext }: Props) {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Park | 'new' | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const [selection, select] = useState<{ id: string; center: boolean }>();

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return parks;
    return parks.filter((p) => [p.name, p.city, p.region].some((s) => s.toLowerCase().includes(q)));
  }, [parks, query]);
  const selected = filtered.find((p) => p.id === selection?.id);

  const run = async (fn: () => Promise<string | void>) => {
    try {
      const text = await fn();
      if (text) setMessage({ kind: 'ok', text });
      await onChange();
    } catch (e) {
      setMessage({ kind: 'error', text: (e as Error).message });
    }
  };

  const onImport = async (file: File) => {
    const text = await file.text();
    await run(async () => {
      const items = file.name.toLowerCase().endsWith('.csv') ? parseCsv(text) : JSON.parse(text);
      const list = Array.isArray(items) ? items : items.parks;
      const r = await api.importParks(list);
      return `Importação concluída: ${r.created} criado(s), ${r.updated} atualizado(s).`;
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <section>
      <div className="section-head">
        <p className="eyebrow">01 — Conhecer</p>
        <h1>
          Parques de <em>ciência</em> e tecnologia.
        </h1>
        <p className="lead">
          Registe, importe e pesquise as alternativas. Cada parque é descrito pelos 10 critérios do D4SP.
        </p>
      </div>

      <div className="toolbar">
        <input
          className="search"
          placeholder="Pesquisar por nome, cidade ou região…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); select(undefined); }}
        />
        <div className="toolbar-actions">
          <button className="btn primary" onClick={() => setEditing('new')}>
            + Novo parque
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Importar JSON/CSV
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            hidden
            onChange={(e) => e.target.files?.[0] && void onImport(e.target.files[0])}
          />
          <button className="btn" onClick={() => download('d4sp-parques.json',
            JSON.stringify(parks, (key, value) => key === 'geocoding' ? undefined : value, 2), 'application/json')}>
            Exportar JSON
          </button>
          <button className="btn" onClick={() => download('d4sp-parques.csv', toCsv(parks), 'text/csv')}>
            Exportar CSV
          </button>
          <button
            className="btn ghost"
            onClick={() =>
              confirm('Repor a lista de parques de exemplo? As alterações feitas serão perdidas.') &&
              void run(async () => {
                await api.resetParks();
                return 'Dados de exemplo repostos.';
              })
            }
          >
            Repor exemplo
          </button>
        </div>
      </div>

      {message && (
        <div className={`alert ${message.kind}`} onClick={() => setMessage(null)}>
          {message.text}
        </div>
      )}

      <p className="note">
        Os valores incluídos por defeito são <strong>ilustrativos</strong>: substitua-os pelos dados recolhidos pela equipa.
      </p>

      <div className="park-browser">
        <ParkMap parks={filtered} selected={selected} focus={selection?.center ? selection : undefined}
          searching={!!query.trim()} onReset={() => select(undefined)}
          onSelect={(id) => {
            select({ id, center: false });
            const wrap = table.current;
            const row = wrap?.querySelectorAll<HTMLTableRowElement>('tbody tr')[filtered.findIndex((p) => p.id === id)];
            if (wrap && row) wrap.scrollTo({ left: 0, top: row.offsetTop - wrap.clientHeight / 2 });
          }} />
        <div className="table-wrap" ref={table}>
          <table className="data">
            <thead>
              <tr>
                <th>Parque</th>
                {CRITERIA.map((c) => (
                  <th key={c.id} title={c.description}>
                    {c.name}
                    <span className="unit">{c.unit}</span>
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} aria-selected={selected?.id === p.id}
                  onClick={() => select({ id: p.id, center: true })}>
                  <td>
                    <button className="park-name">{p.name}</button>
                    <span className="sub">
                      {p.city}
                      {p.region ? ` · ${p.region}` : ''}
                    </span>
                  </td>
                  {CRITERIA.map((c) => (
                    <td key={c.id} className="num">
                      {fmtNum(p.values[c.id])}
                    </td>
                  ))}
                  <td className="row-actions" onClick={(event) => event.stopPropagation()}>
                    <button className="btn small" onClick={() => setEditing(p)}>
                      Editar
                    </button>
                    <button
                      className="btn small ghost"
                      onClick={() =>
                        confirm(`Remover "${p.name}"?`) &&
                        void run(async () => {
                          await api.deletePark(p.id);
                          return `"${p.name}" removido.`;
                        })
                      }
                    >
                      Remover
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={CRITERIA.length + 2} className="empty">
                    Nenhum parque encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="next">
        <button className="btn primary big" onClick={onNext} disabled={parks.length < 2}>
          Simular decisão →
        </button>
      </div>

      {editing && (
        <ParkForm
          park={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={(p) =>
            run(async () => {
              if (editing === 'new') await api.createPark(p);
              else await api.updatePark({ ...p, id: editing.id });
              setEditing(null);
              return `"${p.name}" guardado.`;
            })
          }
        />
      )}
    </section>
  );
}
