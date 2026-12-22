import type { CSSProperties } from 'react';

const C = 66;
const R = 54;
const pt = (deg: number, r: number) => {
  const a = (Math.PI * (180 - deg)) / 180;
  return [C + r * Math.cos(a), C - r * Math.sin(a)] as const;
};
const arc = (from: number, to: number) => {
  const [x1, y1] = pt(from, R);
  const [x2, y2] = pt(to, R);
  return `M${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}`;
};

/** Mostrador da saúde: vermelho até 40, laranja até 70, verde daí para cima. */
function Gauge({ score }: { score: number | null }) {
  const deg = ((score ?? 0) / 100) * 180;
  const [x, y] = pt(deg, 40);
  return (
    <svg className="gauge" viewBox="0 0 132 76" aria-hidden="true">
      <g fill="none" strokeWidth="8">
        <path d={arc(0, 70)} stroke="#FF6257" />
        <path d={arc(74, 124)} stroke="#FF9A4D" />
        <path d={arc(128, 180)} stroke="#3CCB7F" />
      </g>
      {score != null && (
        <g className="needle" style={{ ['--deg' as string]: `${deg}` } as CSSProperties}>
          <line x1={C} y1={C} x2={x} y2={y} stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}
      <circle cx={C} cy={C} r="6.5" fill="#fff" />
    </svg>
  );
}

/** Painel de instrumentos da moto: odômetro de tambor, saúde e três leituras. */
export function Cluster({ odometerKm, score, readouts, onOdometer }: { odometerKm: number | null; score: number | null; readouts: Array<[string, string, string]>; onOdometer: () => void }) {
  const digits = odometerKm == null ? null : String(Math.round(odometerKm)).padStart(6, '0');
  const lead = digits ? digits.search(/[1-9]/) : 0;
  const text = score == null ? 'Sem registros' : score >= 70 ? 'Saúde boa' : score >= 40 ? 'Pede atenção' : 'Precisa de cuidado';
  return (
    <section className="cluster" aria-label="Painel da moto">
      <div className="cluster-top">
        <button className="odo tap" onClick={onOdometer} aria-label={odometerKm == null ? 'Informar odômetro' : `Odômetro: ${odometerKm} km. Atualizar`}>
          <small>Odômetro, km</small>
          <span className="drums" aria-hidden="true">
            {(digits ?? '------').split('').map((d, i) => (
              <i key={i} className={lead < 0 || i < lead ? 'zero' : ''}>{d}</i>
            ))}
          </span>
          <span className="odo-act">{odometerKm == null ? 'Informar' : 'Atualizar'}</span>
        </button>
        <div role="img" aria-label={score == null ? text : `Saúde da moto: ${score} de 100. ${text}`}>
          <Gauge score={score} />
          <span className="gauge-text">{text}</span>
        </div>
      </div>
      <div className="readouts">
        {readouts.map(([k, v, unit]) => (
          <span key={k}>
            <small>{k}</small>
            <b>{v}</b>
            <small>{unit}</small>
          </span>
        ))}
      </div>
    </section>
  );
}
