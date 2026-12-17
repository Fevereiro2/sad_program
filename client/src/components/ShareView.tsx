import { useState } from 'react';
import type { EvaluateResponse } from '../../../shared/types';
import { download, fmtEur, fmtPct, fmtCr } from '../format';

function summary(r: EvaluateResponse): string {
  const lines = [
    'D4SP — Resultado da decisão (AHP)',
    `Data: ${new Date(r.generatedAt).toLocaleString('pt-PT')}`,
    `Necessidade: ${r.input.areaM2} m² durante ${r.input.months} meses`,
    '',
    `Parque recomendado: ${r.recommended.park.name} (${fmtPct(r.recommended.score)})`,
    `Rácio de Consistência: ${fmtCr(r.consistency.cr)} ${r.consistency.consistent ? '(consistente)' : '(inconsistente)'}`,
    '',
    'Ranking:',
    ...r.results.map(
      (x) =>
        `${x.rank}. ${x.park.name} — ${fmtPct(x.score)} · ${fmtEur(x.monthlyCost)}/mês · total ${fmtEur(x.totalCost)}` +
        (x.strengths.length ? `\n   + ${x.strengths.map((s) => s.label).join(', ')}` : '') +
        (x.weaknesses.length ? `\n   − ${x.weaknesses.map((s) => s.label).join(', ')}` : ''),
    ),
    '',
    'Pesos dos critérios:',
    ...r.criteria.map((c) => `  ${c.name}: ${fmtPct(r.weights[c.id])}`),
  ];
  return lines.join('\n');
}

function toCsv(r: EvaluateResponse): string {
  const head = ['Posição', 'Parque', 'Pontuação', 'Custo mensal (€)', 'Custo total (€)', ...r.criteria.map((c) => `Contrib. ${c.name}`)];
  const rows = r.results.map((x) => [
    x.rank,
    x.park.name,
    x.score.toFixed(4),
    x.monthlyCost.toFixed(2),
    x.totalCost.toFixed(2),
    ...r.criteria.map((c) => x.contributions[c.id].toFixed(4)),
  ]);
  const weights = ['', 'Pesos', '', '', '', ...r.criteria.map((c) => r.weights[c.id].toFixed(4))];
  const cr = ['', 'Rácio de Consistência', r.consistency.cr.toFixed(4)];
  return [head, ...rows, weights, cr].map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
}

export default function ShareView({ result }: { result: EvaluateResponse }) {
  const [copied, setCopied] = useState(false);
  const text = summary(result);
  const stamp = result.generatedAt.slice(0, 10);

  return (
    <section>
      <div className="section-head">
        <p className="eyebrow">04 — Partilhar</p>
        <h1>
          Leve a decisão <em>consigo</em>.
        </h1>
        <p className="lead">Exporte os resultados para apoiar a decisão final.</p>
      </div>

      <div className="share-actions">
        <button className="btn primary" onClick={() => download(`d4sp-resultado-${stamp}.csv`, toCsv(result), 'text/csv')}>
          Exportar CSV
        </button>
        <button
          className="btn"
          onClick={() => download(`d4sp-resultado-${stamp}.json`, JSON.stringify(result, null, 2), 'application/json')}
        >
          Exportar JSON
        </button>
        <button className="btn" onClick={() => download(`d4sp-resultado-${stamp}.txt`, text, 'text/plain')}>
          Exportar resumo (TXT)
        </button>
        <button
          className="btn"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? 'Copiado ✓' : 'Copiar resumo'}
        </button>
        <button className="btn ghost" onClick={() => window.print()}>
          Imprimir / PDF
        </button>
      </div>

      <pre className="card summary">{text}</pre>
    </section>
  );
}
