import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, ZoomControl } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import type { Park } from '../../../shared/types';
import './ParkMap.css';

interface Props {
  parks: Park[];
  selected?: Park;
  focus?: { id: string };
  searching: boolean;
  onSelect: (id: string) => void;
  onReset: () => void;
}

const mainland: L.LatLngTuple[] = [[36.9, -9.55], [42.2, -6.15]];
const regions: Record<string, L.LatLngBoundsExpression> = {
  Açores: [[36.9, -31.4], [39.8, -24.9]],
  Madeira: [[32.6, -17.3], [33.15, -16.3]],
};

function pin(active: boolean) {
  return L.divIcon({
    className: 'park-pin' + (active ? ' active' : ''),
    iconSize: [24, 32], iconAnchor: [12, 31],
    html: '<svg viewBox="0 0 24 32"><path d="M12 31C10 27 1 18 1 12a11 11 0 0 1 22 0c0 6-9 15-11 19Z"/><circle cx="12" cy="12" r="4"/></svg>',
  });
}

export default function ParkMap({ parks, selected, focus, searching, onSelect, onReset }: Props) {
  const [map, setMap] = useState<L.Map | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const choose = useEffectEvent(onSelect);
  const located = useMemo(() => parks.filter((p): p is Park & { latitude: number; longitude: number } =>
    Number.isFinite(p.latitude) && Number.isFinite(p.longitude)), [parks]);

  useEffect(() => {
    if (!map) return;
    const group = L.markerClusterGroup({
      maxClusterRadius: 35, showCoverageOnHover: false, animate: false,
      iconCreateFunction: (cluster) => L.divIcon({
        className: 'park-cluster', iconSize: [34, 34], html: String(cluster.getChildCount()),
      }),
    });
    const index = markers.current;
    for (const p of located) {
      const marker = L.marker([p.latitude, p.longitude], { icon: pin(false), title: p.name });
      marker.on('click', () => choose(p.id));
      index.set(p.id, marker);
      group.addLayer(marker);
    }
    group.addTo(map);
    return () => {
      group.remove();
      index.clear();
    };
  }, [map, located]);

  const bounds = useMemo(() => {
    const area = L.latLngBounds([]);
    if (!searching || !located.length) area.extend(L.latLngBounds(mainland));
    for (const p of located) area.extend([p.latitude, p.longitude]);
    return area;
  }, [located, searching]);

  const fit = useEffectEvent(() => {
    if (!selected) map?.fitBounds(bounds, { padding: [24, 28], maxZoom: 13, animate: false });
  });
  useEffect(() => {
    if (!map) return;
    fit();
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      fit();
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, bounds]);

  useEffect(() => {
    const marker = selected && markers.current.get(selected.id);
    if (!map || !marker || !selected) return;
    marker.setIcon(pin(true)).setZIndexOffset(1000);
    if (focus) map.setView(marker.getLatLng(), 14, { animate: false });
    return () => { marker.setIcon(pin(false)).setZIndexOffset(0); };
  }, [map, located, selected, focus]);

  const missing = parks.length - located.length;
  return (
    <aside className="park-map" aria-label="Localização dos parques">
      <button className="reset-map" title="Repor vista inicial" aria-label="Repor vista inicial"
        onClick={() => { onReset(); map?.fitBounds(bounds, { padding: [24, 28], maxZoom: 13 }); }}>↻</button>
      <MapContainer ref={setMap} bounds={mainland} minZoom={3} maxZoom={19} zoomSnap={0.25}
        zoomControl={false} attributionControl={true}>
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
        <ZoomControl position="topright" zoomInTitle="Aproximar" zoomOutTitle="Afastar" />
      </MapContainer>
      <div className="islands">
        {Object.entries(regions).map(([name, bounds]) => (
          <button key={name} onClick={() => { onReset(); map?.fitBounds(bounds, { padding: [22, 22] }); }}>{name}</button>
        ))}
      </div>
      {(selected || missing > 0) && <div className="park-info" aria-live="polite">
        {selected ? <>
          <div>
            <strong>{selected.name}</strong>
            <span>{[selected.address, selected.city, selected.region].filter(Boolean).join(' · ')}</span>
          </div>
          {selected.latitude != null && selected.longitude != null ?
            <button onClick={() => {
              const marker = markers.current.get(selected.id);
              if (marker) map?.setView(marker.getLatLng(), 14);
            }}>Centrar mapa</button>
            : <span>{selected.geocoding ? 'A localizar…' : 'Sem localização'}</span>}
        </> : <div>
          <strong>{located.length} de {parks.length} no mapa</strong>
          <span>{parks.some((p) => p.geocoding) ? 'A localizar parques…' : missing ?
            `${missing} sem localização. Verifique a morada ou cidade.` : 'Selecione um marcador ou uma linha da tabela.'}</span>
        </div>}
      </div>}
    </aside>
  );
}
