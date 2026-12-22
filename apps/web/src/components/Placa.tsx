import { destination, isRoundTrip, shortPlace, sortStops, turnaround, type Stop } from '@role/core';
import type { ReactNode } from 'react';

/** Placa de estrada: lugares e km, o destino maior no fim. */
export function Placa({ rows, foot, label }: { rows: Array<{ name: string; km: number | string | null }>; foot?: ReactNode; label: string }) {
  return (
    <section className="placa" aria-label={label}>
      <div className="placa-in">
        <ol>
          {rows.map((r, i) => (
            <li key={i}>
              <span>{r.name}</span>
              <span>{r.km ?? ''}</span>
            </li>
          ))}
        </ol>
        {foot && <div className="placa-foot">{foot}</div>}
      </div>
    </section>
  );
}

/** "Café em Areal" → "Areal": na placa vai o lugar, não o que se faz nele. */
const signName = (name: string) => shortPlace(name).replace(/^(café|almoço|jantar|lanche|abastecer|parada|pernoite)\s+(em|no|na)\s+/i, '');

/** As linhas da placa de um rolê: as paradas da ida e o destino. */
export const placaRows = (stops: Stop[]) => {
  const list = sortStops(stops);
  const round = isRoundTrip({ stops }) ? turnaround({ stops }) : undefined;
  const last = round ?? destination({ stops });
  const end = last ? list.findIndex((s) => s.id === last.id) : list.length - 1;
  const ahead = list.slice(1, end + 1);
  // Placa de verdade tem poucas linhas: as três últimas paradas e o destino.
  return ahead.slice(-4).map((s) => ({ name: signName(s.name), km: s.km }));
};
