import { FORECAST_DAYS, hourAt, stopMoments, summarizeWeather, type HourWeather, type OpenMeteoHourly, type Ride, type StopMoment } from '@role/core';
import { useQuery } from '@tanstack/react-query';

export interface RideForecast {
  status: 'ok' | 'cedo' | 'passou' | 'sem-lugar';
  /** Dias até a previsão sair, quando status = 'cedo'. */
  daysUntil?: number;
  items: Array<{ moment: StopMoment; w: HourWeather }>;
  summary: ReturnType<typeof summarizeWeather>;
}

const ymdUtc = (d: Date) => d.toISOString().slice(0, 10);

/** Previsão do Open-Meteo para cada parada, no horário em que o grupo passa por ela. */
export const fetchRideForecast = async (ride: Pick<Ride, 'stops' | 'startsAt'>, now = new Date()): Promise<RideForecast> => {
  const moments = stopMoments(ride).slice(0, 12);
  const empty = { items: [], summary: null };
  if (!moments.length) return { status: 'sem-lugar', ...empty };
  const last = moments[moments.length - 1]!.at;
  if (last.getTime() < now.getTime() - 60 * 60_000) return { status: 'passou', ...empty };
  const first = moments[0]!.at;
  const limit = new Date(now.getTime() + (FORECAST_DAYS - 1) * 86_400_000);
  if (first > limit) {
    return { status: 'cedo', daysUntil: Math.ceil((first.getTime() - limit.getTime()) / 86_400_000), ...empty };
  }
  const params = new URLSearchParams({
    latitude: moments.map((m) => m.lat.toFixed(4)).join(','),
    longitude: moments.map((m) => m.lon.toFixed(4)).join(','),
    hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m',
    timezone: 'GMT',
    start_date: ymdUtc(new Date(Math.max(first.getTime(), now.getTime()) - 3600_000)),
    end_date: ymdUtc(new Date(Math.min(last.getTime(), limit.getTime()) + 3600_000))
  });
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!r.ok) throw new Error('A previsão do tempo não respondeu.');
  const j = (await r.json()) as OpenMeteoHourly | OpenMeteoHourly[];
  const list = Array.isArray(j) ? j : [j];
  const items: RideForecast['items'] = [];
  moments.forEach((moment, i) => {
    const data = list[i];
    const w = data ? hourAt(data, moment.at) : null;
    if (w) items.push({ moment, w });
  });
  return { status: 'ok', items, summary: summarizeWeather(items) };
};

export const useRideForecast = (ride: (Pick<Ride, 'stops' | 'startsAt' | 'id'> & { cancelledAt?: string | null }) | null | undefined) =>
  useQuery({
    queryKey: ['forecast', ride?.id, ride?.startsAt, ride?.stops.map((s) => `${s.lat},${s.lon},${s.time}`).join('|')],
    queryFn: () => fetchRideForecast(ride!),
    enabled: !!ride && !ride.cancelledAt,
    staleTime: 30 * 60_000,
    retry: 1
  });
