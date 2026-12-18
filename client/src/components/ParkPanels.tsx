import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pencil, Trash2, X } from 'lucide-react';
import { CRITERIA } from '../../../shared/criteria';
import type { CriterionId, Park } from '../../../shared/types';
import { fmtNum } from '../format';

export type Ranges = Partial<Record<CriterionId, { min?: string; max?: string }>>;

export function ParkDialog({ title, children, close, className = '' }: {
  title: string; children: ReactNode; close: () => void; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className={'park-dialog ' + className} aria-label={title} onCancel={close}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div>
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label="Fechar" onClick={close}><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function ParkFilters({ ranges, apply, close }: {
  ranges: Ranges; apply: (ranges: Ranges) => void; close: () => void;
}) {
  const [draft, setDraft] = useState(ranges);
  return (
    <ParkDialog title="Filtros avançados" close={close}>
      <form onSubmit={(event) => { event.preventDefault(); apply(draft); }}>
        <div className="range-row"><strong>Critério</strong><strong>Mínimo</strong><strong>Máximo</strong></div>
        {CRITERIA.map((c) => (
          <div className="range-row" key={c.id}>
            <span>{c.name} <small>({c.unit})</small></span>
            {(['min', 'max'] as const).map((key) => (
              <input key={key} type="number" step="any" value={draft[c.id]?.[key] ?? ''}
                aria-label={c.name + (key === 'min' ? ' mínimo' : ' máximo')}
                min={key === 'max' && draft[c.id]?.min ? draft[c.id]?.min : c.min} max={c.max}
                placeholder={String(c[key] ?? '—')}
                onChange={(e) => setDraft({ ...draft, [c.id]: { ...draft[c.id], [key]: e.target.value } })} />
            ))}
          </div>
        ))}
        <div className="modal-actions">
          <button className="btn ghost" type="button" onClick={() => setDraft({})}>Limpar</button>
          <button className="btn primary">Aplicar filtros</button>
        </div>
      </form>
    </ParkDialog>
  );
}

export function ParkDetails({ park, edit, remove }: { park: Park; edit: () => void; remove: () => void }) {
  return (
    <div className="park-details">
      <p>{[park.address, park.city, park.region].filter(Boolean).join(' · ')}</p>
      {park.description && <p>{park.description}</p>}
      <dl>
        {CRITERIA.map((c) => (
          <div key={c.id} title={c.description}>
            <dt>{c.name}</dt>
            <dd>{fmtNum(park.values[c.id])} <small>{c.unit === '1–5' ? '/ 5' : c.unit}</small></dd>
          </div>
        ))}
      </dl>
      <div className="modal-actions">
        <button className="btn danger" onClick={remove}><Trash2 size={16}/> Eliminar</button>
        <button className="btn primary" onClick={edit}><Pencil size={16}/> Editar</button>
      </div>
    </div>
  );
}
