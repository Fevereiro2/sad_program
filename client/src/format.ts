const eur = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 });

export const fmtEur = (v: number) => eur.format(v);
export const fmtNum = (v: number) => num.format(v);
export const fmtPct = (v: number, digits = 1) => `${(v * 100).toFixed(digits).replace('.', ',')}%`;

/** Converte um valor de Saaty (1/9..9) para a posição do slider (-8..8). */
export function saatyToSlider(a: number): number {
  return a >= 1 ? Math.round(a) - 1 : -(Math.round(1 / a) - 1);
}

/** Converte a posição do slider (-8..8) para um valor de Saaty (1/9..9). */
export function sliderToSaaty(s: number): number {
  return s >= 0 ? s + 1 : 1 / (1 - s);
}

export function fmtSaaty(a: number): string {
  return a >= 1 ? String(Math.round(a)) : `1/${Math.round(1 / a)}`;
}

export function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Rácio de Consistência com 3 casas decimais (evita mostrar 0,0997 como "0,1"). */
export const fmtCr = (v: number) => v.toFixed(3).replace('.', ',');
