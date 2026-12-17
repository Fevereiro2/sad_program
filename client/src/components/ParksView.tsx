import { useMemo, useRef, useState } from 'react';
import { CRITERIA } from '../../../shared/criteria';
import type { Park } from '../../../shared/types';
import { api } from '../api';
import { download, fmtNum } from '../format';
import ParkForm from './ParkForm';

interface Props {
  parks: Park[];
  onChange: () => Promise<void>;
  onNext: () => void;
}

/** CSV com cabeçalho: name;city;region;description;website;zona;rececionista;... */
function parseCsv(text: string): unknown[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const header = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, ''));
  return lines.slice(1).map((line) => {
    const cells = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
    const row: Record<string, string> = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']));
    const values = Object.fromEntries(CRITERIA.map((c) => [c.id, Number(String(row[c.id] ?? '').replace(',', '.'))]));
    return { id: row.id || undefined, name: row.name, city: row.city, region: row.region, description: row.description, website: row.website, values };
  });
}

function toCsv(parks: Park[]): string {
  const cols = ['id', 'name', 'city', 'region', ...CRITERIA.map((c) => c.id)];
  const rows = parks.map((p) =>
    [p.id, p.name, p.city, p.region, ...CRITERIA.map((c) => String(p.values[c.id]))].map((v) => `"${v.replace(/"/g, '""')}"`).join(';'),
  );
  return [cols.join(';'), ...rows].join('\n');
}

export default function ParksView({ parks, onChange, onNext }: Props) {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Park | 'new' | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return parks;
    return parks.filter((p) => [p.name, p.city, p.region].some((s) => s.toLowerCase().includes(q)));
  }, [parks, query]);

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
          onChange={(e) => setQuery(e.target.value)}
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
          <button className="btn" onClick={() => download('d4sp-parques.json', JSON.stringify(parks, null, 2), 'application/json')}>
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

      <div className="table-wrap">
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
              <tr key={p.id}>
                <td>
                  <strong>{p.name}</strong>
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
                <td className="row-actions">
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
