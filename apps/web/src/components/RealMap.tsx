import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { shortPlace, sortStops, type Stop } from '@role/core';
import { useEffect, useRef } from 'react';
import { routeGeometry } from '../lib/geo';

type MapStop = Pick<Stop, 'kind' | 'name' | 'km' | 'position'> & { lat: number; lon: number };

// Blocos do OpenStreetMap (uso leve, com crédito). No modo escuro, o CSS escurece os blocos.
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const cssVar = (name: string, fallback: string) =>
  (typeof window !== 'undefined' && getComputedStyle(document.documentElement).getPropertyValue(name).trim()) || fallback;

/** Ponto a uma fração do caminho (0–1), medindo o comprimento da linha. */
const along = (line: Array<[number, number]>, fraction: number): [number, number] | null => {
  if (!line.length) return null;
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    seg.push(d);
    total += d;
  }
  let target = Math.max(0, Math.min(1, fraction)) * total;
  for (let i = 0; i < seg.length; i++) {
    const d = seg[i]!;
    if (target <= d) {
      const a = line[i]!;
      const b = line[i + 1]!;
      const t = d ? target / d : 0;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    target -= d;
  }
  return line[line.length - 1]!;
};

/** Mapa de verdade (OpenStreetMap) com o caminho pela estrada e as paradas. */
export default function RealMap({
  stops,
  height = 210,
  label,
  marker,
  center
}: {
  stops: MapStop[];
  /** Para onde olhar enquanto nenhum lugar foi escolhido. */
  center?: { lat: number; lon: number; zoom: number };
  height?: number;
  label: string;
  marker?: { fraction: number; avatar?: string | null };
}) {
  const box = useRef<HTMLDivElement>(null);
  const key = stops.map((s) => `${s.lat.toFixed(5)},${s.lon.toFixed(5)}`).join(';') || (center ? `${center.lat},${center.lon},${center.zoom}` : '');

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const sorted = sortStops(stops as unknown as Stop[]) as unknown as MapStop[];
    const tint = cssVar('--tint', '#0066CC');
    const map = L.map(el, {
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: false,
      dragging: !L.Browser.mobile,
      touchZoom: true,
      doubleClickZoom: true,
      keyboard: false
    });
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILES, {
      maxZoom: 18,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);

    const pts = sorted.map((s): [number, number] => [s.lat, s.lon]);
    if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.18), { maxZoom: 14 });
    else map.setView([center?.lat ?? -15.8, center?.lon ?? -47.9], center?.zoom ?? 4);

    const casing = L.polyline(pts, { color: '#fff', weight: 8, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(map);
    const line = L.polyline(pts, { color: tint, weight: 4.5, opacity: 0.95, lineCap: 'round', lineJoin: 'round', dashArray: '2 8' }).addTo(map);

    const last = sorted.length - 1;
    sorted.forEach((s, i) => {
      const end = i === 0 || i === last;
      const c = L.circleMarker([s.lat, s.lon], {
        radius: end ? 7.5 : 5.5,
        color: '#fff',
        weight: end ? 3 : 2,
        fillColor: tint,
        fillOpacity: 1
      }).addTo(map);
      c.bindTooltip(shortPlace(s.name), {
        permanent: end && (i === 0 || pts.length > 1),
        direction: i === 0 ? 'bottom' : 'top',
        className: 'map-label',
        offset: [0, i === 0 ? 6 : -6]
      });
    });

    let who: L.Marker | null = null;
    const placeMarker = (geom: Array<[number, number]>) => {
      if (!marker) return;
      const p = along(geom, marker.fraction);
      if (!p) return;
      who?.remove();
      const img = marker.avatar ? `<img src="${marker.avatar}" alt="" />` : '';
      who = L.marker(p, {
        icon: L.divIcon({ className: 'map-me', html: `<span class="pulse"></span><span class="face">${img}</span>`, iconSize: [26, 26] })
      }).addTo(map);
    };
    placeMarker(pts);

    const ctrl = new AbortController();
    if (pts.length >= 2) {
      routeGeometry(sorted, ctrl.signal)
        .then((geom) => {
          casing.setLatLngs(geom);
          line.setLatLngs(geom);
          line.setStyle({ dashArray: undefined });
          placeMarker(geom);
        })
        .catch(() => {});
    }
    // O cartão pode mudar de largura depois de montar.
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => {
      ctrl.abort();
      ro.disconnect();
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, marker?.fraction, marker?.avatar]);

  return <div ref={box} role="img" aria-label={label} className="real-map" style={{ height }} />;
}
