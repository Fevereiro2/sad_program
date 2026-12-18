import { useCallback, useEffect, useState } from 'react';
import { CRITERIA } from '../../shared/criteria';
import { identityMatrix } from '../../shared/ahp';
import type { EvaluateResponse, Park } from '../../shared/types';
import { api } from './api';
import ParksView from './components/ParksView';
import SimulateView from './components/SimulateView';
import ResultsView from './components/ResultsView';
import ShareView from './components/ShareView';

export type Tab = 'conhecer' | 'simular' | 'interpretar' | 'partilhar';

const TABS: { id: Tab; label: string }[] = [
  { id: 'conhecer', label: 'Conhecer' },
  { id: 'simular', label: 'Simular' },
  { id: 'interpretar', label: 'Interpretar' },
  { id: 'partilhar', label: 'Partilhar' },
];

export interface Simulation {
  selectedIds: string[];
  matrix: number[][];
  /** Comparações par-a-par guardadas enquanto se usa o modo simples. */
  pairMatrix?: number[][];
  importance: number[];
  mode: 'simples' | 'avancado';
  areaM2: number;
  months: number;
}

// v2: a comparação par-a-par passou a ser o modo por defeito.
const STORAGE_KEY = 'd4sp.simulation.v2';

function loadSimulation(): Simulation {
  const fallback: Simulation = {
    selectedIds: [],
    matrix: identityMatrix(CRITERIA.length),
    importance: CRITERIA.map(() => 5),
    mode: 'avancado',
    areaM2: 50,
    months: 12,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved?.matrix?.length === CRITERIA.length) return { ...fallback, ...saved };
  } catch {
    /* ignora */
  }
  return fallback;
}

export default function App() {
  const [tab, setTab] = useState<Tab>(() => (location.hash.slice(1) as Tab) || 'conhecer');
  const [parks, setParks] = useState<Park[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sim, setSim] = useState<Simulation>(loadSimulation);
  const [result, setResult] = useState<EvaluateResponse | null>(null);

  const refreshParks = useCallback(async () => {
    try {
      const list = await api.listParks();
      setParks(list);
      const available = new Set(list.map((p) => p.id));
      setChecked((ids) => new Set([...ids].filter((id) => available.has(id))));
      setLoadError(null);
      setSim((s) => {
        const valid = s.selectedIds.filter((id) => available.has(id));
        return { ...s, selectedIds: valid.length ? valid : list.map((p) => p.id) };
      });
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void refreshParks();
  }, [refreshParks]);

  useEffect(() => {
    if (tab !== 'conhecer' || !parks.some((p) => p.geocoding)) return;
    let active = true;
    let loading = false;
    const timer = setInterval(async () => {
      if (loading) return;
      loading = true;
      try {
        const list = await api.listParks();
        if (active) setParks(list);
      } catch {
        // Manter a tabela disponível e tentar novamente no próximo intervalo.
      } finally {
        loading = false;
      }
    }, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [parks, tab]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sim));
  }, [sim]);

  useEffect(() => {
    history.replaceState(null, '', `#${tab}`);
    window.scrollTo({ top: 0 });
  }, [tab]);

  return (
    <div className="app">
      <header className="topbar">
        <button className="logo" onClick={() => setTab('conhecer')} aria-label="D4SP — início">
          D4<span>SP</span>
        </button>
        <nav className="tabs">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              className={`tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
              disabled={(t.id === 'interpretar' || t.id === 'partilhar') && !result}
            >
              <span className="mono">{String(i + 1).padStart(2, '0')}</span> {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="content">
        {loadError && (
          <div className="alert error">
            Não foi possível ligar ao servidor ({loadError}). Confirme que o backend está a correr em
            <code> localhost:3001</code>.
          </div>
        )}
        {tab === 'conhecer' && (
          <ParksView parks={parks} onChange={refreshParks} checked={checked} onCheck={setChecked}
            onNext={() => {
              setSim((s) => ({ ...s, selectedIds: [...checked] }));
              setTab('simular');
            }} />
        )}
        {tab === 'simular' && (
          <SimulateView
            parks={parks}
            sim={sim}
            setSim={setSim}
            onResult={(r) => {
              setResult(r);
              setTab('interpretar');
            }}
          />
        )}
        {tab === 'interpretar' && result && (
          <ResultsView result={result} onBack={() => setTab('simular')} onShare={() => setTab('partilhar')} />
        )}
        {tab === 'partilhar' && result && <ShareView result={result} />}
      </main>

      <footer className="footer mono">
        D4SP · Sistemas de Apoio à Decisão · 2026/2027 · Método AHP (Saaty)
      </footer>
    </div>
  );
}
