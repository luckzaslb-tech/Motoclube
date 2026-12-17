import { sortStops, type Stop } from '@role/core';
import type { ReactNode } from 'react';

/** Lista de paradas com trilho, como no detalhe do rolê. S = saída, C = chegada. */
export function Timeline({
  stops,
  sub,
  trailing,
  extra
}: {
  stops: Stop[];
  sub: (s: Stop) => string;
  trailing?: (s: Stop) => ReactNode;
  /** Linha a mais embaixo da parada (ex.: quem já chegou). */
  extra?: (s: Stop) => ReactNode;
}) {
  const list = sortStops(stops);
  let n = 0;
  return (
    <div className="timeline">
      {list.map((s, i) => {
        const end = s.kind !== 'parada';
        const label = s.kind === 'saida' ? 'S' : s.kind === 'chegada' ? 'C' : String(++n);
        return (
          <div className="tl-row" key={s.id}>
            <div className="tl-rail">
              <span className={`line top ${i === 0 ? 'hidden' : ''}`} />
              <span className={`tl-dot ${end ? 'end' : ''}`}>{label}</span>
              <span className={`line bottom ${i === list.length - 1 ? 'hidden' : ''}`} />
            </div>
            <div className="tl-body">
              <span className="grow stack" style={{ gap: 2 }}>
                <span style={{ fontSize: 16, fontWeight: 600 }}>{s.name}</span>
                <span style={{ fontSize: 14, color: 'var(--label2)' }}>{sub(s)}</span>
                {extra?.(s)}
              </span>
              {trailing ? trailing(s) : <span style={{ fontSize: 16, fontWeight: 600 }}>{s.time}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
