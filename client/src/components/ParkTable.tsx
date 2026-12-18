import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Building2, Car, ChevronLeft, ChevronRight, ChevronsUpDown, Coins, Users, Wifi } from 'lucide-react';
import type { Park } from '../../../shared/types';
import { fmtNum } from '../format';
import { ParkDetails, ParkDialog } from './ParkPanels';

const columns = [
  ['name', 'Parque', Building2], ['wifi', 'Wi-Fi', Wifi], ['salas', 'Salas de reuniões', Users],
  ['estacionamento', 'Estacionamento', Car], ['preco', 'Preço/m²', Coins],
] as const;
type SortKey = typeof columns[number][0] | 'city' | 'region';
const collator = new Intl.Collator('pt', { numeric: true, sensitivity: 'base' });

interface Props {
  filterKey: string;
  parks: Park[];
  checked: Set<string>;
  onCheck: (ids: Set<string>) => void;
  active?: { id: string; center: boolean };
  onFocus: (park: Park) => void;
  edit: (park: Park) => void;
  remove: (park: Park) => void;
}

export default function ParkTable({ parks, checked, onCheck, active, onFocus, edit, remove, filterKey }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [detail, setDetail] = useState<string>();
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 700px)').matches);
  const scroll = useRef<HTMLDivElement>(null);
  const lastMarker = useRef<Props['active']>(undefined);
  useEffect(() => {
    const media = matchMedia('(max-width: 700px)');
    const update = () => setMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const ordered = useMemo(() => {
    if (!sort) return parks;
    const { key, ascending } = sort;
    return [...parks].sort((a, b) => (ascending ? 1 : -1) *
      (key === 'name' || key === 'city' || key === 'region'
        ? collator.compare(a[key], b[key]) : a.values[key] - b.values[key]));
  }, [parks, sort]);
  const pages = Math.max(1, Math.ceil(ordered.length / size));
  const current = Math.min(page, pages - 1);
  const start = current * size;
  const rows = ordered.slice(start, start + size);
  const expanded = rows.find((p) => p.id === detail);
  const changePage = (index: number) => {
    setPage(index);
    setDetail(undefined);
    if (scroll.current) scroll.current.scrollTop = 0;
  };
  useLayoutEffect(() => changePage(0), [filterKey]);
  const orderBy = (key: SortKey) => {
    setSort({ key, ascending: sort?.key !== key || !sort.ascending });
    changePage(0);
  };
  const toggle = (park: Park) => {
    const next = new Set(checked);
    if (next.has(park.id)) next.delete(park.id);
    else next.add(park.id);
    onCheck(next);
    onFocus(park);
  };
  useLayoutEffect(() => {
    if (!active || active.center || active === lastMarker.current) return;
    lastMarker.current = active;
    const index = ordered.findIndex((p) => p.id === active.id);
    if (index < 0) return;
    setPage(Math.floor(index / size));
  }, [active, ordered, size]);
  useLayoutEffect(() => {
    const wrap = scroll.current;
    const row = wrap?.querySelector<HTMLTableRowElement>('tr.focused');
    if (wrap && row && !active?.center) wrap.scrollTop = row.offsetTop - wrap.clientHeight / 2;
  }, [current, active]);

  const details = expanded && <ParkDetails park={expanded}
    edit={() => { setDetail(undefined); edit(expanded); }}
    remove={() => remove(expanded)} />;
  const numbered = Array.from({ length: pages }, (_, i) => i)
    .filter((i) => i === 0 || i === pages - 1 || Math.abs(i - current) <= 1);

  return (
    <div className="park-list">
      <div className="table-wrap" ref={scroll}>
        <table className="data" aria-label="Parques tecnológicos">
          <thead><tr>
            {columns.filter(([key]) => !mobile || key === 'name').map(([key, title, Icon]) => {
              const direction = sort?.key === key ? sort.ascending ? 'ascending' : 'descending' : 'none';
              const Arrow = direction === 'none' ? ChevronsUpDown : sort?.ascending ? ArrowUp : ArrowDown;
              return <th key={key} className={key} aria-sort={direction}>
                <button onClick={() => orderBy(key)}>
                  <Icon className="col-icon" size={17}/>{title}<Arrow size={13}/>
                </button>
              </th>;
            })}
            <th className="more">
              <select aria-label="Ordenar por" value={sort?.key ?? ''} onChange={(e) => orderBy(e.target.value as SortKey)}>
                <option disabled value="">Ordenar</option>
                {columns.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                <option value="city">Cidade</option><option value="region">Região</option>
              </select>
              {sort && <button aria-label="Inverter ordenação" onClick={() => orderBy(sort.key)}>
                {sort.ascending ? <ArrowUp size={15}/> : <ArrowDown size={15}/>}
              </button>}
            </th>
          </tr></thead>
          <tbody>
            {rows.map((p) => (
              <Fragment key={p.id}>
                <tr aria-selected={checked.has(p.id)} className={p.id === active?.id && !active.center ? 'focused' : ''}
                  onClick={() => toggle(p)}>
                  <td className="name">
                    <button className="park-name" aria-pressed={checked.has(p.id)}>{p.name}</button>
                    <span className="sub">{[p.city, p.region].filter(Boolean).join(' · ')}</span>
                    <span className="compact-values">{fmtNum(p.values.wifi)} Mbps · {fmtNum(p.values.preco)} €/m²</span>
                  </td>
                  {!mobile && <>
                    <td className="wifi">{fmtNum(p.values.wifi)} Mbps</td>
                    <td className="salas">{fmtNum(p.values.salas)}</td>
                    <td className="estacionamento">{fmtNum(p.values.estacionamento)}</td>
                    <td className="preco">{fmtNum(p.values.preco)} €</td>
                  </>}
                  <td className="more">
                    <button aria-expanded={detail === p.id} aria-label={'Ver 10 critérios de ' + p.name}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetail(detail === p.id ? undefined : p.id);
                      }}>
                      {detail === p.id && mobile ? 'Fechar' : 'Ver 10 critérios'} <ChevronRight size={16}/>
                    </button>
                  </td>
                </tr>
                {mobile && expanded === p && <tr><td colSpan={2}>{details}</td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="empty" role="status">Nenhum parque encontrado.</p>}
      </div>
      <footer className="pagination">
        <span aria-live="polite">{rows.length ? start + 1 : 0}–{start + rows.length} de {ordered.length}</span>
        <select aria-label="Parques por página" value={size} onChange={(e) => {
          setSize(Number(e.target.value)); changePage(0);
        }}>
          {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} por página</option>)}
        </select>
        <nav aria-label="Páginas de parques">
          <button aria-label="Página anterior" disabled={!current} onClick={() => changePage(current - 1)}><ChevronLeft size={16}/></button>
          {numbered.map((i, j) => <Fragment key={i}>
            {i > numbered[j - 1] + 1 && <span>…</span>}
            <button aria-label={'Página ' + (i + 1)} aria-current={current === i ? 'page' : undefined}
              onClick={() => changePage(i)}>{i + 1}</button>
          </Fragment>)}
          <button aria-label="Página seguinte" disabled={current === pages - 1} onClick={() => changePage(current + 1)}><ChevronRight size={16}/></button>
        </nav>
      </footer>
      {!mobile && expanded && <ParkDialog className="side-panel" title={expanded.name} close={() => setDetail(undefined)}>
        {details}
      </ParkDialog>}
    </div>
  );
}
