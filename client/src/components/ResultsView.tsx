import { CR_THRESHOLD } from '../../../shared/ahp';
import type { EvaluateResponse, Highlight } from '../../../shared/types';
import { fmtEur, fmtNum, fmtPct, fmtCr } from '../format';

interface Props {
  result: EvaluateResponse;
  onBack: () => void;
  onShare: () => void;
}

/** Paleta ordenada para as contribuições dos 10 critérios. */
export const CRIT_COLORS = ['#DC8503', '#F2A93B', '#F7C873', '#5B8DEF', '#86A9F2', '#3FB8AF', '#7FD1C9', '#B583E0', '#D3B0EF', '#E46A6A'];

function HighlightList({ items, empty }: { items: Highlight[]; empty: string }) {
  if (!items.length) return <p className="muted">{empty}</p>;
  return (
    <ul className="hl">
      {items.map((h) => (
        <li key={h.criterion}>
          <span>{h.label}</span>
          <span className="mono">
            {fmtNum(h.value)} {h.unit}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function ResultsView({ result, onBack, onShare }: Props) {
  const { criteria, weights, results, recommended, consistency } = result;
  const top = recommended.score;
  const cheapest = Math.min(...results.map((r) => r.monthlyCost));

  return (
    <section>
      <div className="section-head">
        <p className="eyebrow">03 — Interpretar</p>
        <h1>
          A escolha <em>fundamentada</em>.
        </h1>
      </div>

      <div className="hero-result card">
        <div>
          <p className="eyebrow">Parque mais recomendado</p>
          <h2 className="winner">{recommended.park.name}</h2>
          <p className="muted">
            {recommended.park.city}
            {recommended.park.region ? ` · ${recommended.park.region}` : ''}
          </p>
          {recommended.park.description && <p>{recommended.park.description}</p>}
        </div>
        <div className="hero-stats">
          <div>
            <span className="stat-label">Pontuação AHP</span>
            <span className="stat-value">{fmtPct(recommended.score)}</span>
          </div>
          <div>
            <span className="stat-label">Custo mensal</span>
            <span className="stat-value">{fmtEur(recommended.monthlyCost)}</span>
          </div>
          <div>
            <span className="stat-label">
              Custo total ({result.input.months} meses)
            </span>
            <span className="stat-value">{fmtEur(recommended.totalCost)}</span>
          </div>
          <div className={consistency.consistent ? 'ok' : 'bad'}>
            <span className="stat-label">Rácio de Consistência</span>
            <span className="stat-value">{fmtCr(consistency.cr)}</span>
          </div>
        </div>
      </div>

      {!consistency.consistent && (
        <div className="alert error">
          O rácio de consistência das suas preferências é {fmtCr(consistency.cr)} (≥ {CR_THRESHOLD}). O ranking pode não
          refletir um julgamento coerente — volte a Simular e reveja as comparações.
        </div>
      )}

      <div className="card">
        <h3>Ranking das alternativas</h3>
        <p className="note">Cada barra mostra a contribuição de cada critério (peso × prioridade local) para a pontuação final.</p>
        <div className="ranking">
          {results.map((r) => (
            <div key={r.park.id} className={`rank-row ${r.rank === 1 ? 'first' : ''}`}>
              <span className="rank mono">{String(r.rank).padStart(2, '0')}</span>
              <span className="rank-name">{r.park.name}</span>
              <div className="stack">
                {criteria.map((c, i) => (
                  <div
                    key={c.id}
                    className="stack-seg"
                    style={{ width: `${(r.contributions[c.id] / top) * 100}%`, background: CRIT_COLORS[i] }}
                    title={`${c.name}: ${fmtPct(r.contributions[c.id], 2)}`}
                  />
                ))}
              </div>
              <span className="mono rank-score">{fmtPct(r.score)}</span>
            </div>
          ))}
        </div>
        <div className="legend">
          {criteria.map((c, i) => (
            <span key={c.id}>
              <i style={{ background: CRIT_COLORS[i] }} /> {c.name} <span className="mono">{fmtPct(weights[c.id])}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Custos estimados</h3>
        <p className="note">
          Para {fmtNum(result.input.areaM2)} m² durante {result.input.months} meses.
        </p>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>#</th>
                <th>Parque</th>
                <th className="num">€/m²/mês</th>
                <th className="num">Custo mensal</th>
                <th className="num">Custo total</th>
                <th className="num">Pontos por 1 000 €/mês</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.park.id}>
                  <td className="mono">{r.rank}</td>
                  <td>
                    <strong>{r.park.name}</strong>
                    {r.monthlyCost === cheapest && <span className="tag">mais barato</span>}
                  </td>
                  <td className="num">{fmtNum(r.park.values.preco)}</td>
                  <td className="num">{fmtEur(r.monthlyCost)}</td>
                  <td className="num">{fmtEur(r.totalCost)}</td>
                  <td className="num">{r.monthlyCost > 0 ? fmtNum((r.score * 100 * 1000) / r.monthlyCost) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <h3 className="section-sub">Pontos fortes e fracos</h3>
      <div className="sw-grid">
        {results.map((r) => (
          <div key={r.park.id} className={`card sw ${r.rank === 1 ? 'first' : ''}`}>
            <div className="sw-head">
              <span className="mono">{String(r.rank).padStart(2, '0')}</span>
              <strong>{r.park.name}</strong>
              <span className="mono">{fmtPct(r.score)}</span>
            </div>
            <div className="sw-cols">
              <div>
                <p className="sw-title plus">+ Pontos fortes</p>
                <HighlightList items={r.strengths} empty="Sem destaques positivos." />
              </div>
              <div>
                <p className="sw-title minus">− Pontos fracos</p>
                <HighlightList items={r.weaknesses} empty="Sem pontos fracos relevantes." />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Consistência das preferências</h3>
        <dl className="stats wide mono">
          <dt>Rácio de Consistência (RC)</dt>
          <dd className={consistency.consistent ? 'ok' : 'bad'}>{fmtCr(consistency.cr)}</dd>
          <dt>Índice de Consistência (IC)</dt>
          <dd>{fmtNum(consistency.ci)}</dd>
          <dt>Índice Aleatório (IA)</dt>
          <dd>{fmtNum(consistency.ri)}</dd>
          <dt>λmax</dt>
          <dd>{fmtNum(consistency.lambdaMax)}</dd>
        </dl>
        <p className="note">
          RC = IC / IA, com IC = (λmax − n) / (n − 1). Valores abaixo de {CR_THRESHOLD} indicam julgamentos aceitavelmente
          consistentes (Saaty).
        </p>
        {consistency.cr < 1e-9 && (
          <p className="note">
            RC = 0 indica julgamentos perfeitamente coerentes. Isto acontece sempre no modo simples (a matriz é gerada a
            partir das notas) ou quando todas as comparações estão em 1. Use a comparação par-a-par para avaliar a
            coerência real das suas preferências.
          </p>
        )}
      </div>

      <div className="next">
        <button className="btn" onClick={onBack}>
          ← Ajustar preferências
        </button>
        <button className="btn primary big" onClick={onShare}>
          Partilhar resultados →
        </button>
      </div>
    </section>
  );
}
