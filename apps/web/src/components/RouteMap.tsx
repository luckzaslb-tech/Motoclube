import { isRoundTrip, shortPlace, sortStops, turnaround, type Stop } from '@role/core';
import { lazy, Suspense } from 'react';

// Com as paradas escolhidas na busca (com coordenadas), mostra o mapa de
// verdade (RealMap, carregado só quando precisa). Sem coordenadas, fica a
// ilustração no estilo das telas, com as paradas na curva na proporção do km.
const RealMap = lazy(() => import('./RealMap'));

type Pt = [number, number];
const SEGMENTS: Array<[Pt, Pt, Pt, Pt]> = [
  [[322, 126], [300, 116], [284, 108], [270, 102]],
  [[270, 102], [244, 90], [220, 84], [196, 78]],
  [[196, 78], [160, 68], [126, 56], [96, 44]],
  [[96, 44], [80, 38], [66, 34], [52, 30]]
];
const ROUTE = 'M322 126 C300 116 284 108 270 102 C244 90 220 84 196 78 C160 68 126 56 96 44 C80 38 66 34 52 30';

const bez = (p: [Pt, Pt, Pt, Pt], t: number): Pt => {
  const u = 1 - t;
  const [a, b, c, d] = p;
  return [
    u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
    u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]
  ];
};

const SAMPLES: Array<{ p: Pt; len: number }> = (() => {
  const out: Array<{ p: Pt; len: number }> = [];
  let len = 0;
  let prev: Pt | null = null;
  for (const seg of SEGMENTS) {
    for (let i = 0; i <= 30; i++) {
      const p = bez(seg, i / 30);
      if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      out.push({ p, len });
      prev = p;
    }
  }
  return out;
})();
const TOTAL = SAMPLES[SAMPLES.length - 1]?.len ?? 1;

export const pointAt = (fraction: number): Pt => {
  const target = Math.max(0, Math.min(1, fraction)) * TOTAL;
  const s = SAMPLES.find((x) => x.len >= target) ?? SAMPLES[SAMPLES.length - 1];
  return s?.p ?? [0, 0];
};

type RouteMapProps = {
  stops: Array<Pick<Stop, 'kind' | 'name' | 'km' | 'position'> & Partial<Pick<Stop, 'lat' | 'lon'>>>;
  height?: number;
  label: string;
  /** Posição destacada (fração 0–1 do caminho), ex.: última parada com check-in. */
  marker?: { fraction: number; avatar?: string | null };
};

type LiveStops = Array<Pick<Stop, 'kind' | 'name' | 'km' | 'position'> & { lat: number; lon: number }>;

/** Mapa que já aparece vazio e vai se montando a cada lugar escolhido. */
export function LiveMap({ stops, center, height = 220, label, hint }: { stops: LiveStops; center: { lat: number; lon: number; zoom: number }; height?: number; label: string; hint?: string }) {
  return (
    <div style={{ position: 'relative' }}>
      <Suspense fallback={<div className="real-map" style={{ height }} />}>
        <RealMap stops={stops} center={center} height={height} label={label} />
      </Suspense>
      {hint && <span className="map-hint">{hint}</span>}
    </div>
  );
}

export function RouteMap(props: RouteMapProps) {
  const located = props.stops.filter((s): s is typeof s & { lat: number; lon: number } => s.lat != null && s.lon != null);
  if (located.length >= 2 && located.length === props.stops.length) {
    return (
      <Suspense fallback={<div className="real-map" style={{ height: props.height ?? 210 }} />}>
        <RealMap stops={located} height={props.height ?? 210} label={props.label} marker={props.marker} />
      </Suspense>
    );
  }
  return <RouteIllustration {...props} />;
}

function RouteIllustration({
  stops,
  height,
  label,
  marker
}: {
  stops: Array<Pick<Stop, 'kind' | 'name' | 'km' | 'position'> & Partial<Pick<Stop, 'lat' | 'lon'>>>;
  height?: number;
  label: string;
  /** Posição destacada (fração 0–1 do caminho), ex.: última parada com check-in. */
  marker?: { fraction: number; avatar?: string | null };
}) {
  const sorted = sortStops(stops as Stop[]);
  // Bate e volta: o desenho mostra a ida, até o ponto de virada.
  const round = isRoundTrip({ stops: sorted });
  const end = round ? turnaround({ stops: sorted }) : sorted.find((s) => s.kind === 'chegada');
  const total = Math.max(1, round ? (end?.km ?? 1) : Math.max(...sorted.map((s) => s.km)));
  const start = sorted.find((s) => s.kind === 'saida');
  const mids = sorted.filter((s) => s.kind === 'parada' && s !== end && s.km < total);
  const m = marker ? pointAt(marker.fraction) : null;
  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      <svg
        role="img"
        aria-label={label}
        viewBox="0 0 358 150"
        preserveAspectRatio="xMidYMid slice"
        style={{ display: 'block', width: '100%', height: height ?? 'auto', aspectRatio: height ? undefined : '358 / 150' }}
      >
        <rect width="358" height="150" fill="var(--map-ground)" />
        <path d="M0 0 H84 C70 26 46 44 0 58 Z" fill="var(--map-green)" />
        <path d="M250 150 C258 128 286 112 358 112 V150 Z" fill="var(--map-green)" />
        <path d="M300 0 C312 22 336 30 358 26 V0 Z" fill="var(--map-water)" />
        <path d="M150 150 C170 120 210 118 238 96 C262 78 300 70 358 60" stroke="var(--map-water)" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M214 0 C204 30 224 52 208 84 C198 104 204 126 194 150" stroke="var(--map-road-edge)" strokeWidth="8" fill="none" />
        <path d="M214 0 C204 30 224 52 208 84 C198 104 204 126 194 150" stroke="var(--map-road)" strokeWidth="5.5" fill="none" />
        <path d="M0 104 C80 100 140 120 358 80" stroke="var(--map-hwy-edge)" strokeWidth="8" fill="none" />
        <path d="M0 104 C80 100 140 120 358 80" stroke="var(--map-hwy)" strokeWidth="5.5" fill="none" />
        <path d={ROUTE} stroke="var(--map-road)" strokeWidth="8.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={ROUTE} stroke="var(--tint)" strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="322" cy="126" r="7" fill="var(--map-road)" stroke="var(--tint)" strokeWidth="3" />
        {mids.map((s, i) => {
          const [x, y] = pointAt(s.km / total);
          return <circle key={i} cx={x} cy={y} r="5" fill="var(--tint)" stroke="var(--map-road)" strokeWidth="2" />;
        })}
        <circle cx="52" cy="30" r="8" fill="var(--tint)" stroke="var(--map-road)" strokeWidth="2.5" />
        {start && (
          <text x="310" y="144" fill="var(--map-label)" fontSize="10.5" fontWeight="600" fontFamily="inherit" textAnchor="end">
            {shortPlace(start.name)}
          </text>
        )}
        {m && (
          <g aria-hidden="true">
            <defs>
              <clipPath id="route-marker-clip">
                <circle cx={m[0]} cy={m[1]} r="10.5" />
              </clipPath>
            </defs>
            <circle className="pulse" cx={m[0]} cy={m[1]} r="13" fill="var(--tint)" opacity="0.35" style={{ transformOrigin: `${m[0]}px ${m[1]}px`, transformBox: 'view-box' }} />
            <circle cx={m[0]} cy={m[1]} r="12" fill="var(--map-road)" />
            {marker?.avatar ? (
              <image href={marker.avatar} x={m[0] - 10.5} y={m[1] - 10.5} width="21" height="21" preserveAspectRatio="xMidYMid slice" clipPath="url(#route-marker-clip)" />
            ) : (
              <circle cx={m[0]} cy={m[1]} r="10.5" fill="var(--tint)" />
            )}
          </g>
        )}
        {end && (
          <text x="66" y="22" fill="var(--map-label)" fontSize="10.5" fontWeight="600" fontFamily="inherit">
            {shortPlace(end.name)}
          </text>
        )}
      </svg>
    </div>
  );
}
