import { commuteForecastDates, commuteWeather, FORECAST_DAYS, hourAt, parseYmd, stopMoments, summarizeWeather, type Commute, type HourWeather, type OpenMeteoHourly, type Ride, type StopMoment } from '@role/core';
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

type CommutePlan = Pick<Commute, 'stops' | 'days' | 'departAt' | 'minutes' | 'roundTrip'>;

/**
 * Previsão dos próximos dias do trajeto, na saída e na chegada. As coordenadas
 * vão arredondadas (cerca de 1 km): basta para o tempo e não entrega o
 * endereço de casa.
 */
export const useCommuteForecast = (c: CommutePlan, days: number) => {
  const now = new Date();
  const dates = commuteForecastDates(c, now, days);
  const ends = c.stops.length > 1 ? [c.stops[0]!, c.stops[c.stops.length - 1]!] : c.stops;
  const lat = ends.map((p) => p.lat.toFixed(2)).join(',');
  const lon = ends.map((p) => p.lon.toFixed(2)).join(',');
  const q = useQuery({
    queryKey: ['commute-forecast', lat, lon, dates[0], dates[dates.length - 1]],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        latitude: lat,
        longitude: lon,
        hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m',
        timezone: 'GMT',
        start_date: ymdUtc(parseYmd(dates[0]!)),
        end_date: ymdUtc(new Date(parseYmd(dates[dates.length - 1]!).getTime() + 86_400_000))
      });
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal });
      if (!r.ok) throw new Error('A previsão do tempo não respondeu.');
      const j = (await r.json()) as OpenMeteoHourly | OpenMeteoHourly[];
      return Array.isArray(j) ? j : [j];
    },
    enabled: ends.length > 0 && dates.length > 0,
    staleTime: 30 * 60_000,
    retry: 1
  });
  // Mudar a hora ou "ida e volta" refaz só a conta, sem buscar de novo.
  return { ...q, list: q.data ? commuteWeather(q.data, c, dates, now) : [] };
};
