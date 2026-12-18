import { useState, type FormEvent } from 'react';
import { CRITERIA } from '../../../shared/criteria';
import { ParkDialog } from './ParkPanels';
import type { CriterionId, Park, ParkValues } from '../../../shared/types';

interface Props {
  park: Park | null;
  onCancel: () => void;
  onSave: (p: Omit<Park, 'id'>) => Promise<void>;
}

const EMPTY: ParkValues = {
  zona: 3, rececionista: 8, wifi: 300, salas: 5, estacionamento: 100,
  transportes: 3, cantina: 3, lazer: 3, climatizacao: 3, preco: 10,
};

export default function ParkForm({ park, onCancel, onSave }: Props) {
  const [name, setName] = useState(park?.name ?? '');
  const [city, setCity] = useState(park?.city ?? '');
  const [address, setAddress] = useState(park?.address ?? '');
  const [region, setRegion] = useState(park?.region ?? '');
  const [description, setDescription] = useState(park?.description ?? '');
  const [values, setValues] = useState<Record<CriterionId, string>>(
    () => Object.fromEntries(CRITERIA.map((c) => [c.id, String((park?.values ?? EMPTY)[c.id])])) as Record<CriterionId, string>,
  );
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const parsed = Object.fromEntries(CRITERIA.map((c) => [c.id, Number(values[c.id].replace(',', '.'))])) as ParkValues;
    await onSave({ name, city, address, region, website: park?.website, description: description || undefined, values: parsed });
    setSaving(false);
  };

  return (
    <ParkDialog title={park ? `Editar ${park.name}` : 'Novo parque'} close={onCancel} className="park-editor">
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="span2">
            Nome
            <input required pattern=".*\S.*" title="Indique o nome do parque." value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Cidade
            <input value={city} onChange={(e) => setCity(e.target.value)} />
          </label>
          <label>
            Região
            <input value={region} onChange={(e) => setRegion(e.target.value)} />
          </label>
          <label className="span2">
            Morada
            <input placeholder="Sem morada, o mapa usa a cidade" value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <label className="span2">
            Descrição
            <input value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          {CRITERIA.map((c) => (
            <label key={c.id} title={c.description}>
              {c.name} <span className="unit">({c.unit})</span>
              <input
                required
                type="number"
                step="any"
                min={c.min}
                max={c.max}
                value={values[c.id]}
                onChange={(e) => setValues((v) => ({ ...v, [c.id]: e.target.value }))}
              />
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? 'A guardar…' : 'Guardar'}
          </button>
        </div>
      </form>
    </ParkDialog>
  );
}
