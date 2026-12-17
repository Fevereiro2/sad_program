import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { CRITERIA, SAATY_LABELS } from '../../../shared/criteria';
import { CR_THRESHOLD, consistency, identityMatrix, matrixFromImportance, priorityVector } from '../../../shared/ahp';
import type { EvaluateResponse, Park } from '../../../shared/types';
import type { Simulation } from '../App';
import { api } from '../api';
import { fmtNum, fmtPct, fmtSaaty, saatyToSlider, sliderToSaaty, fmtCr } from '../format';

interface Props {
  parks: Park[];
  sim: Simulation;
  setSim: Dispatch<SetStateAction<Simulation>>;
  onResult: (r: EvaluateResponse) => void;
}

export default function SimulateView({ parks, sim, setSim, onResult }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const weights = useMemo(() => priorityVector(sim.matrix), [sim.matrix]);
  const cons = useMemo(() => consistency(sim.matrix, weights), [sim.matrix, weights]);

  /** Par cuja avaliação mais se afasta do implícito pelos pesos — candidato a rever. */
  const worstPair = useMemo(() => {
    if (cons.consistent) return null;
    let best = { i: 0, j: 1, dev: 0 };
    for (let i = 0; i < sim.matrix.length; i++)
      for (let j = i + 1; j < sim.matrix.length; j++) {
        const dev = Math.abs(Math.log(sim.matrix[i][j] / (weights[i] / weights[j])));
        if (dev > best.dev) best = { i, j, dev };
      }
    return { ...best, suggested: Math.min(9, Math.max(1 / 9, weights[best.i] / weights[best.j])) };
  }, [cons.consistent, sim.matrix, weights]);

  /** Troca de modo sem perder as comparações par-a-par já feitas. */
  const setMode = (mode: Simulation['mode']) =>
    setSim((s) => {
      if (s.mode === mode) return s;
      return mode === 'simples'
        ? { ...s, mode, pairMatrix: s.matrix, matrix: matrixFromImportance(s.importance) }
        : { ...s, mode, matrix: s.pairMatrix ?? s.matrix, pairMatrix: undefined };
    });

  const setImportance = (idx: number, v: number) =>
    setSim((s) => {
      const importance = s.importance.map((x, i) => (i === idx ? v : x));
      return { ...s, importance, matrix: matrixFromImportance(importance) };
    });

  const setPair = (i: number, j: number, a: number) =>
    setSim((s) => {
      const matrix = s.matrix.map((row) => [...row]);
      matrix[i][j] = a;
      matrix[j][i] = 1 / a;
      return { ...s, matrix };
    });

  const toggle = (id: string) =>
    setSim((s) => ({
      ...s,
      selectedIds: s.selectedIds.includes(id) ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id],
    }));

  const calculate = async () => {
    setError(null);
    setLoading(true);
    try {
      const ordered = parks.filter((p) => sim.selectedIds.includes(p.id)).map((p) => p.id);
      onResult(await api.evaluate({ parkIds: ordered, matrix: sim.matrix, areaM2: sim.areaM2, months: sim.months }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const allEqual = sim.matrix.every((row) => row.every((a) => a === 1));
  const selectedCount = sim.selectedIds.length;
  const maxW = Math.max(...weights);

  return (
    <section>
      <div className="section-head">
        <p className="eyebrow">02 — Simular</p>
        <h1>
          Defina o que <em>importa</em>.
        </h1>
        <p className="lead">
          Escolha as alternativas, indique a sua necessidade de espaço e compare a importância dos critérios. O
          método AHP converte as suas preferências em pesos.
        </p>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>
            <span className="mono">A</span> Alternativas <span className="count">{selectedCount} selecionadas</span>
          </h3>
          <div className="chips">
            {parks.map((p) => (
              <button
                key={p.id}
                className={`chip ${sim.selectedIds.includes(p.id) ? 'on' : ''}`}
                onClick={() => toggle(p.id)}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div className="chip-actions">
            <button className="link" onClick={() => setSim((s) => ({ ...s, selectedIds: parks.map((p) => p.id) }))}>
              Selecionar todos
            </button>
            <button className="link" onClick={() => setSim((s) => ({ ...s, selectedIds: [] }))}>
              Limpar
            </button>
          </div>
        </div>

        <div className="card">
          <h3>
            <span className="mono">B</span> Necessidade de espaço
          </h3>
          <div className="form-grid">
            <label>
              Área pretendida (m²)
              <input
                type="number"
                min={1}
                value={sim.areaM2}
                onChange={(e) => setSim((s) => ({ ...s, areaM2: Number(e.target.value) }))}
              />
            </label>
            <label>
              Duração (meses)
              <input
                type="number"
                min={1}
                value={sim.months}
                onChange={(e) => setSim((s) => ({ ...s, months: Number(e.target.value) }))}
              />
            </label>
          </div>
          <p className="note">Usado para estimar o custo mensal e total de cada alternativa (preço por m² × área).</p>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>
            <span className="mono">C</span> Importância dos critérios
          </h3>
          <div className="segmented">
            <button className={sim.mode === 'avancado' ? 'on' : ''} onClick={() => setMode('avancado')}>
              Comparação par-a-par
            </button>
            <button className={sim.mode === 'simples' ? 'on' : ''} onClick={() => setMode('simples')}>
              Modo simples
            </button>
          </div>
        </div>

        {sim.mode === 'simples' ? (
          <>
            <p className="note">
              Classifique cada critério de 1 (pouco importante) a 9 (muito importante). A matriz AHP é gerada
              automaticamente e é sempre perfeitamente consistente (RC = 0). Para um julgamento mais rigoroso use a comparação par-a-par.
            </p>
            <div className="importance-list">
              {CRITERIA.map((c, i) => (
                <div key={c.id} className="importance-row">
                  <span className="crit-name" title={c.description}>
                    <span className="mono">{String(i + 1).padStart(2, '0')}</span> {c.name}
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={9}
                    value={sim.importance[i]}
                    onChange={(e) => setImportance(i, Number(e.target.value))}
                  />
                  <span className="mono value">{sim.importance[i]}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="note">
              Para cada par, arraste para o critério que considera mais importante. Escala de Saaty: 1 = igual, 3 =
              moderado, 5 = forte, 7 = muito forte, 9 = extremo.
              <button className="link" onClick={() => setSim((s) => ({ ...s, matrix: identityMatrix(CRITERIA.length) }))}>
                Repor tudo a 1
              </button>
            </p>
            <div className="pairs">
              {CRITERIA.flatMap((a, i) =>
                CRITERIA.slice(i + 1).map((b, k) => {
                  const j = i + 1 + k;
                  const val = sim.matrix[i][j];
                  const slider = saatyToSlider(val);
                  const highlighted = worstPair && worstPair.i === i && worstPair.j === j;
                  return (
                    <div key={`${a.id}-${b.id}`} className={`pair ${highlighted ? 'warn' : ''}`}>
                      <span className={`pair-left ${slider > 0 ? 'win' : ''}`}>{a.name}</span>
                      <input
                        type="range"
                        min={-8}
                        max={8}
                        step={1}
                        value={-slider}
                        onChange={(e) => setPair(i, j, sliderToSaaty(-Number(e.target.value)))}
                        title={SAATY_LABELS[Math.abs(slider) + 1]}
                      />
                      <span className={`pair-right ${slider < 0 ? 'win' : ''}`}>{b.name}</span>
                      <span className="mono pair-val">{slider === 0 ? '1' : `${Math.abs(slider) + 1}×`}</span>
                    </div>
                  );
                }),
              )}
            </div>
          </>
        )}
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Pesos resultantes</h3>
          <div className="bars">
            {CRITERIA.map((c, i) => (
              <div key={c.id} className="bar-row">
                <span className="bar-label">{c.name}</span>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${(weights[i] / maxW) * 100}%` }} />
                </div>
                <span className="mono bar-value">{fmtPct(weights[i])}</span>
              </div>
            ))}
          </div>
        </div>
        <div className={`card cr-card ${cons.consistent ? 'ok' : 'bad'}`}>
          <h3>Rácio de Consistência</h3>
          <div className="cr-value">{fmtCr(cons.cr)}</div>
          <p>{cons.consistent ? `Consistente (CR < ${CR_THRESHOLD})` : `Inconsistente (CR ≥ ${CR_THRESHOLD}) — reveja as comparações`}</p>
          <dl className="stats mono">
            <dt>λmax</dt>
            <dd>{fmtNum(cons.lambdaMax)}</dd>
            <dt>IC</dt>
            <dd>{fmtNum(cons.ci)}</dd>
            <dt>IA (n = {CRITERIA.length})</dt>
            <dd>{fmtNum(cons.ri)}</dd>
          </dl>
          {sim.mode === 'simples' ? (
            <div className="cr-explain">
              <span>
                No modo simples o RC é <strong>sempre 0</strong>: a matriz é calculada a partir das notas (ex.: 6 vs 3 →
                2×), por isso as comparações nunca se contradizem. Para medir a coerência dos seus julgamentos, use a
                comparação par-a-par.
              </span>
              <button className="btn small" onClick={() => setMode('avancado')}>
                Usar comparação par-a-par
              </button>
            </div>
          ) : (
            allEqual && (
              <div className="cr-explain">
                Todas as comparações estão em 1 (igual importância), por isso o RC é 0. Ajuste os pares acima para indicar
                as suas preferências.
              </div>
            )
          )}
          {worstPair && (
            <div className="suggestion">
              Sugestão: rever <strong>{CRITERIA[worstPair.i].name}</strong> vs <strong>{CRITERIA[worstPair.j].name}</strong>{' '}
              (atual {fmtSaaty(sim.matrix[worstPair.i][worstPair.j])}, coerente ≈ {fmtSaaty(worstPair.suggested)}).
              <button
                className="btn small"
                onClick={() => setPair(worstPair.i, worstPair.j, sliderToSaaty(saatyToSlider(worstPair.suggested)))}
              >
                Aplicar
              </button>
            </div>
          )}
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="next">
        <button className="btn primary big" onClick={calculate} disabled={selectedCount < 2 || loading}>
          {loading ? 'A calcular…' : selectedCount < 2 ? 'Selecione pelo menos 2 parques' : 'Calcular ranking AHP →'}
        </button>
      </div>
    </section>
  );
}
