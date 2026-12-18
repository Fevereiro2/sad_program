import { ArrowRight, EllipsisVertical, Map as MapIcon, MapMinus, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { ParkFilters, type Ranges } from './ParkPanels';
import ParkTable from './ParkTable';
import './ParksView.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CRITERIA } from '../../../shared/criteria';
import type { Park } from '../../../shared/types';
import { api } from '../api';
import { download } from '../format';
import ParkForm from './ParkForm';
import ParkMap from './ParkMap';
import Papa from 'papaparse';

interface Props {
  parks: Park[];
  onChange: () => Promise<void>;
  checked: Set<string>;
  onCheck: (ids: Set<string>) => void;
  onNext: () => void;
}

function parseCsv(text: string): unknown[] {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true, skipEmptyLines: 'greedy', transformHeader: (h) => h.trim(),
    delimitersToGuess: [';', ','],
  });
  if (result.errors.length) throw new Error('CSV inválido. Verifique o cabeçalho e os separadores.');
  if (!result.data.length) throw new Error('O CSV não contém parques.');
  return result.data.map((row, index) => {
    const values = Object.fromEntries(CRITERIA.map((c) => {
      const cell = row[c.id]?.trim();
      const value = cell ? Number(cell.replace(',', '.')) : NaN;
      if (!Number.isFinite(value)) throw new Error(`Parque ${index + 1} do CSV: verifique o campo «${c.name}».`);
      return [c.id, value];
    }));
    return { ...row, values };
  });
}

function toCsv(parks: Park[]): string {
  const fields = ['id', 'name', 'city', 'region', 'address', 'latitude', 'longitude', 'description', 'website', ...CRITERIA.map((c) => c.id)];
  return Papa.unparse(parks.map((p) => ({ ...p, ...p.values })), { columns: fields, delimiter: ';' });
}

export default function ParksView({ parks, onChange, checked, onCheck, onNext }: Props) {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Park | 'new' | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const [region, setRegion] = useState('');
  const [ranges, setRanges] = useState<Ranges>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [selection, select] = useState<{ id: string; center: boolean }>();
  const regions = useMemo(() => [...new Set(parks.map((p) => p.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt')), [parks]);
  const activeFilters = useMemo(() => CRITERIA.filter(({ id }) => ranges[id]?.min || ranges[id]?.max), [ranges]);
  const searching = !!(query.trim() || region || activeFilters.length);
  const filtered = useMemo(() => {
    const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const q = normalize(query.trim());
    return parks.filter((p) =>
      (!region || p.region === region) &&
      (!q || [p.name, p.city, p.region].some((s) => normalize(s).includes(q))) &&
      activeFilters.every(({ id }) => {
        const { min, max } = ranges[id]!;
        return (!min || p.values[id] >= Number(min)) && (!max || p.values[id] <= Number(max));
      }));
  }, [parks, query, region, ranges, activeFilters]);
  const selected = filtered.find((p) => p.id === selection?.id);
  useEffect(() => {
    if (region && !regions.includes(region)) setRegion('');
  }, [regions, region]);
  useEffect(() => {
    const close = (e: Event) => {
      if (menu.current && !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('focusin', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', close);
    };
  }, []);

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
    await run(async () => {
      const text = await file.text();
      const items = file.name.toLowerCase().endsWith('.csv') ? parseCsv(text) : JSON.parse(text);
      const list = Array.isArray(items) ? items : items.parks;
      const r = await api.importParks(list);
      return `Importação concluída: ${r.created} criado(s), ${r.updated} atualizado(s).`;
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <section className="parks-view">
      <div className="section-head">
        <div>
          <p className="eyebrow">01 — Conhecer</p>
          <h1>Parques de <em>ciência</em> e tecnologia.</h1>
          <p className="lead">Explore e compare os parques de ciência e tecnologia em Portugal.</p>
        </div>
        <div className="toolbar-actions">
          <button className="btn add-park" onClick={() => setEditing('new')}><Plus size={18}/> Novo parque</button>
          <details ref={menu} className="manage" onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.currentTarget.open = false;
              e.currentTarget.querySelector('summary')?.focus();
            }
          }}>
            <summary className="btn"><EllipsisVertical size={18}/> Gerir dados</summary>
            <div onClick={() => { menu.current!.open = false; }}>
              <button onClick={() => fileRef.current?.click()}>Importar JSON/CSV</button>
              <button onClick={() => download('d4sp-parques.json',
                JSON.stringify(parks, (key, value) => key === 'geocoding' ? undefined : value, 2), 'application/json')}>
                Exportar JSON
              </button>
              <button onClick={() => download('d4sp-parques.csv', toCsv(parks), 'text/csv')}>Exportar CSV</button>
              <button onClick={() => confirm('Repor a lista de parques de exemplo? As alterações feitas serão perdidas.') &&
                void run(async () => {
                  await api.resetParks();
                  onCheck(new Set());
                  setQuery(''); setRegion(''); setRanges({}); select(undefined);
                  return 'Dados de exemplo repostos.';
                })}>Repor exemplo</button>
            </div>
          </details>
          <input ref={fileRef} type="file" accept=".json,.csv,application/json,text/csv" hidden
            onChange={(e) => e.target.files?.[0] && void onImport(e.target.files[0])} />
        </div>
      </div>
      <div className="toolbar">
        <div className="park-search">
          <Search size={18}/>
          <input type="search" aria-label="Pesquisar por nome, cidade ou região"
            placeholder="Pesquisar por nome, cidade ou região…" value={query}
            onChange={(e) => { setQuery(e.target.value); select(undefined); }} />
        </div>
        <select aria-label="Região" value={region} onChange={(e) => { setRegion(e.target.value); select(undefined); }}>
          <option value="">Todas as regiões</option>
          {regions.map((r) => <option key={r}>{r}</option>)}
        </select>
        <button className="btn" onClick={() => setFiltersOpen(true)}>
          <SlidersHorizontal size={17}/> Filtros{activeFilters.length ? ' (' + activeFilters.length + ')' : ''}
        </button>
        {searching && <button className="clear" onClick={() => {
          setQuery(''); setRegion(''); setRanges({}); select(undefined);
        }}>Limpar filtros</button>}
        <button className="btn map-switch" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <MapIcon size={17}/> : <MapMinus size={17}/>}
          {collapsed ? 'Mostrar mapa' : 'Recolher mapa'}
        </button>
      </div>
      <div className="park-counts">
        <span role="status"><strong>{filtered.length} {filtered.length === 1 ? 'parque' : 'parques'}</strong>
          {' · '}{checked.size} {checked.size === 1 ? 'selecionado' : 'selecionados'}</span>
        {!!checked.size && <button className="clear" onClick={() => onCheck(new Set())}>Limpar seleção</button>}
        <span>Os dados de exemplo são ilustrativos.</span>
      </div>
      {message && <div role="status" className={'alert ' + message.kind} onClick={() => setMessage(null)}>{message.text}</div>}

      <div className={'park-browser' + (collapsed ? ' collapsed' : '')}>
        {!collapsed && <ParkMap parks={filtered} selected={selected} focus={selection?.center ? selection : undefined}
          searching={searching} onReset={() => select(undefined)}
          onSelect={(id) => select({ id, center: false })} />}
        <ParkTable parks={filtered} checked={checked} onCheck={onCheck} active={selection}
          filterKey={JSON.stringify([query, region, ranges])}
          onFocus={(park) => select({ id: park.id, center: true })}
          edit={setEditing} remove={(park) => {
            if (confirm(`Eliminar "${park.name}"?`)) void run(async () => {
              await api.deletePark(park.id);
              return `"${park.name}" eliminado.`;
            });
          }} />
      </div>
      <div className="next">
        {checked.size < 2 && <span>Clique nas linhas para selecionar pelo menos 2 parques.</span>}
        <button className="btn primary" onClick={onNext} disabled={checked.size < 2}>
          Avançar para simulação <ArrowRight size={18}/>
        </button>
      </div>
      {filtersOpen && <ParkFilters ranges={ranges} close={() => setFiltersOpen(false)}
        apply={(next) => { setRanges(next); select(undefined); setFiltersOpen(false); }} />}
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
