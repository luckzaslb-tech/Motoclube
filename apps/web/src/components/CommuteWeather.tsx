import { commuteDayLabel, commuteRain, RAIN_ALERT, toYmd, weatherLabel, type Commute, type CommuteDayWeather } from '@role/core';
import { useCommuteForecast } from '../lib/weather';

const dayName = (date: string) => {
  const now = new Date();
  if (date === toYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return 'Amanhã';
  const t = commuteDayLabel(date, now);
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const line = ({ going, later }: CommuteDayWeather) => {
  const parts: string[] = [];
  if (going) parts.push(`${weatherLabel(going.code).text}, chuva ${going.rainChance}%`);
  if (later && (!going || later.chance >= RAIN_ALERT)) parts.push(later.chance > 0 ? `${going ? 'Depois, ' : 'Chuva '}até ${later.chance}% às ${later.hour}h` : 'Sem chuva prevista');
  return parts.join('. ');
};

/** O tempo nos próximos dias do trajeto, na hora de sair e no resto do dia. */
export function CommuteWeather({ commute: c, days = 5, title = 'Tempo no trajeto' }: { title?: string; commute: Pick<Commute, 'stops' | 'days' | 'departAt' | 'minutes' | 'roundTrip'>; days?: number }) {
  const f = useCommuteForecast(c, days);
  if (!c.stops.length) return null;
  const rain = commuteRain(f.list);
  return (
    <div role="region" aria-label="Previsão do tempo no trajeto">
      <h2 style={{ fontSize: 16, padding: '14px 16px 10px' }}>{title}</h2>
      {f.isLoading && <p className="muted" role="status" style={{ padding: '0 16px 16px', fontSize: 14 }}>Carregando a previsão…</p>}
      {(f.isError || (f.isSuccess && !f.list.length)) && <p className="muted" style={{ padding: '0 16px 16px', fontSize: 14 }}>Não deu para carregar a previsão agora.</p>}
      {f.list.length > 0 && (
        <>
          <p className={`wx-alert ${rain ? 'warn' : ''}`} role="status">
            {rain
              ? `${dayName(rain.date)}: ${rain.chance}% de chance de chuva ${rain.hour == null ? 'na ida' : `às ${rain.hour}h`}. Leve a capa.`
              : `Chance de chuva abaixo de ${RAIN_ALERT}% nos próximos dias do trajeto.`}
          </p>
          {f.list.map((d) => (
            <div key={d.date} className="wx-row">
              <span className="wx-icon" aria-hidden="true">{weatherLabel((d.going ?? d.later)!.code).icon}</span>
              <span className="grow stack" style={{ gap: 1, minWidth: 0 }}>
                <span className="row-title">{dayName(d.date)}{d.going && c.departAt ? `, ${c.departAt}` : ''}</span>
                <span className="row-sub">{line(d)}</span>
              </span>
              <span className="wx-temp">{d.going ? `${Math.round(d.going.temp)}°` : `${Math.round(d.later!.minTemp)}–${Math.round(d.later!.maxTemp)}°`}</span>
            </div>
          ))}
          <p className="footnote" style={{ margin: 0, padding: '8px 16px 12px' }}>Previsão do Open-Meteo.</p>
        </>
      )}
    </div>
  );
}
