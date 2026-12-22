// Previsão do tempo nas paradas do rolê (Open-Meteo, sem chave).
// Aqui ficam só as contas: em que hora cada parada acontece, como ler a
// resposta horária e o resumo do dia. A busca fica no app.

import { sortStops } from './rides';
import { parseYmd, toYmd } from './care';
import type { Commute, MotoStyle, Ride, Stop } from './types';

/** O Open-Meteo prevê até 16 dias à frente. */
export const FORECAST_DAYS = 16;

export interface StopMoment {
  stop: Stop;
  lat: number;
  lon: number;
  /** Quando o grupo deve estar ali. */
  at: Date;
}

/**
 * Horário de cada parada com coordenada. Os horários são "HH:MM" a partir do
 * dia da saída; quando um horário é menor que o anterior, virou o dia.
 */
export const stopMoments = (ride: Pick<Ride, 'stops' | 'startsAt'>): StopMoment[] => {
  const start = new Date(ride.startsAt);
  let dayOffset = 0;
  let prevMin = -1;
  const out: StopMoment[] = [];
  for (const s of sortStops(ride.stops)) {
    const [h = 0, m = 0] = s.time.split(':').map(Number);
    const min = h * 60 + m;
    if (prevMin >= 0 && min < prevMin) dayOffset++;
    prevMin = min;
    if (s.lat == null || s.lon == null) continue;
    const at = new Date(start.getFullYear(), start.getMonth(), start.getDate() + dayOffset, h, m);
    out.push({ stop: s, lat: s.lat, lon: s.lon, at });
  }
  return out;
};

export interface HourWeather {
  /** °C */
  temp: number;
  /** Chance de chuva, 0–100. */
  rainChance: number;
  /** mm na hora. */
  rainMm: number;
  /** Código WMO. */
  code: number;
  /** km/h */
  wind: number;
}

/** Resposta do Open-Meteo para um lugar (timezone=GMT). */
export interface OpenMeteoHourly {
  hourly: {
    time: string[];
    temperature_2m: number[];
    precipitation_probability: Array<number | null>;
    precipitation: number[];
    weather_code: number[];
    wind_speed_10m: number[];
  };
}

/** A hora da resposta mais perto de `at` (a resposta vem em UTC, "YYYY-MM-DDTHH:00"). */
export const hourAt = (data: OpenMeteoHourly, at: Date): HourWeather | null => {
  const t = data.hourly.time;
  if (!t.length) return null;
  const rounded = new Date(at.getTime() + 30 * 60_000);
  const key = rounded.toISOString().slice(0, 13) + ':00';
  const i = t.indexOf(key);
  if (i < 0) return null;
  return {
    temp: data.hourly.temperature_2m[i] ?? 0,
    rainChance: data.hourly.precipitation_probability[i] ?? 0,
    rainMm: data.hourly.precipitation[i] ?? 0,
    code: data.hourly.weather_code[i] ?? 0,
    wind: data.hourly.wind_speed_10m[i] ?? 0
  };
};

/** Código WMO → texto curto e símbolo. */
export const weatherLabel = (code: number): { text: string; icon: string } => {
  if (code === 0) return { text: 'Céu limpo', icon: '☀️' };
  if (code === 1) return { text: 'Quase sem nuvens', icon: '🌤️' };
  if (code === 2) return { text: 'Parcialmente nublado', icon: '⛅' };
  if (code === 3) return { text: 'Nublado', icon: '☁️' };
  if (code === 45 || code === 48) return { text: 'Neblina', icon: '🌫️' };
  if (code >= 51 && code <= 57) return { text: 'Garoa', icon: '🌦️' };
  if (code === 61 || code === 80) return { text: 'Chuva fraca', icon: '🌦️' };
  if (code === 63 || code === 81) return { text: 'Chuva', icon: '🌧️' };
  if (code === 65 || code === 82 || code === 66 || code === 67) return { text: 'Chuva forte', icon: '🌧️' };
  if (code >= 71 && code <= 77) return { text: 'Neve', icon: '🌨️' };
  if (code === 85 || code === 86) return { text: 'Neve', icon: '🌨️' };
  if (code >= 95) return { text: 'Tempestade', icon: '⛈️' };
  return { text: 'Tempo variável', icon: '🌥️' };
};

export interface RideWeatherSummary {
  minTemp: number;
  maxTemp: number;
  maxRainChance: number;
  maxWind: number;
  /** Onde a chance de chuva é maior (só quando passa de 40%). */
  rainAt: StopMoment | null;
  /** Aviso para o piloto, ou null se o tempo está tranquilo. */
  alert: string | null;
}

const shortName = (name: string) => name.split(',')[0]?.trim() ?? name;
const hh = (d: Date) => `${d.getHours()}h`;

export const summarizeWeather = (items: Array<{ moment: StopMoment; w: HourWeather }>): RideWeatherSummary | null => {
  if (!items.length) return null;
  const temps = items.map((x) => x.w.temp);
  const wettest = items.reduce((a, b) => (b.w.rainChance > a.w.rainChance ? b : a));
  const maxWind = Math.max(...items.map((x) => x.w.wind));
  const storm = items.find((x) => x.w.code >= 95);
  const rainAt = wettest.w.rainChance >= 40 ? wettest.moment : null;
  let alert: string | null = null;
  if (storm) alert = `Risco de tempestade perto de ${shortName(storm.moment.stop.name)} por volta das ${hh(storm.moment.at)}.`;
  else if (rainAt) alert = `${wettest.w.rainChance}% de chance de chuva perto de ${shortName(rainAt.stop.name)} por volta das ${hh(rainAt.at)}. Leve a capa.`;
  else if (maxWind >= 40) alert = `Vento forte no caminho (até ${Math.round(maxWind)} km/h).`;
  else if (Math.min(...temps) <= 10) alert = `Frio no caminho: mínima de ${Math.round(Math.min(...temps))}°. Leve segunda pele.`;
  return {
    minTemp: Math.min(...temps),
    maxTemp: Math.max(...temps),
    maxRainChance: wettest.w.rainChance,
    maxWind,
    rainAt,
    alert
  };
};

// ---------- Gastos do rolê ----------

/** Consumo médio de referência quando a moto ainda não tem abastecimentos. */
export const DEFAULT_KML: Record<MotoStyle, number> = {
  scooter: 35,
  trail: 28,
  naked: 24,
  esportiva: 17,
  bigtrail: 18,
  custom: 19,
  touring: 16
};
export const FALLBACK_KML = 22;
/** Preço do litro de gasolina de referência, em centavos. */
export const DEFAULT_FUEL_CENTS = 629;

export interface RideCost {
  km: number;
  kmL: number;
  liters: number;
  fuelCents: number;
  otherCents: number;
  totalCents: number;
}

export const rideCost = (v: { km: number; kmL: number; priceCents: number; otherCents?: number }): RideCost => {
  const kmL = v.kmL > 0 ? v.kmL : FALLBACK_KML;
  const liters = v.km / kmL;
  const fuelCents = Math.round(liters * v.priceCents);
  const otherCents = Math.max(0, Math.round(v.otherCents ?? 0));
  return { km: v.km, kmL, liters, fuelCents, otherCents, totalCents: fuelCents + otherCents };
};

// ---------- Tempo no trajeto do dia a dia ----------

type CommuteWhen = Pick<Commute, 'days' | 'departAt' | 'minutes' | 'roundTrip'>;

/** Até que hora do dia vale avisar de chuva. */
const DAY_END = 22;
/** Chance de chuva (%) a partir da qual o app manda levar a capa. */
export const RAIN_ALERT = 40;

export interface CommuteDayWeather {
  /** YYYY-MM-DD */
  date: string;
  /** Na ida: temperatura na saída e a pior chuva entre a saída e a chegada. null se já saiu ou se não tem hora. */
  going: HourWeather | null;
  /** O resto do dia, quando a volta acontece: a hora com mais chance de chuva. null em trajeto só de ida. */
  later: { chance: number; hour: number; code: number; minTemp: number; maxTemp: number } | null;
}

/** Os próximos dias em que o trajeto acontece. Sem dia fixo, os próximos dias corridos. */
export const commuteForecastDates = (c: CommuteWhen, now = new Date(), n = 5): string[] => {
  const out: string[] = [];
  for (let ahead = 0; ahead < 14 && out.length < n; ahead++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
    if (ahead === 0 && now.getHours() >= DAY_END) continue;
    if (!c.days.length || c.days.includes(d.getDay())) out.push(toYmd(d));
  }
  return out;
};

/** Tempo de cada dia do trajeto. `places` são as respostas da saída e da chegada, nessa ordem. */
export const commuteWeather = (places: OpenMeteoHourly[], c: CommuteWhen, dates: string[], now = new Date()): CommuteDayWeather[] => {
  const from = places[0];
  const to = places[places.length - 1];
  if (!from || !to) return [];
  const out: CommuteDayWeather[] = [];
  for (const date of dates) {
    const day = parseYmd(date);
    const at = (h: number, m = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
    let going: HourWeather | null = null;
    let laterFrom = at(6);
    if (c.departAt) {
      const [h = 0, m = 0] = c.departAt.split(':').map(Number);
      const leave = at(h, m);
      const arrive = new Date(leave.getTime() + (c.minutes ?? 0) * 60_000);
      const a = hourAt(from, leave);
      const b = hourAt(to, arrive) ?? a;
      if (a && b && leave.getTime() >= now.getTime() - 30 * 60_000) {
        const wet = b.rainChance > a.rainChance ? b : a;
        going = { temp: a.temp, rainChance: wet.rainChance, rainMm: Math.max(a.rainMm, b.rainMm), code: wet.code, wind: Math.max(a.wind, b.wind) };
      }
      laterFrom = new Date(arrive.getTime() + 3_600_000);
    }
    let later: CommuteDayWeather['later'] = null;
    if (c.roundTrip || !c.departAt) {
      for (let h = 0; h <= DAY_END; h++) {
        const t = at(h);
        if (t < laterFrom || t.getTime() < now.getTime() - 3_600_000) continue;
        for (const p of [from, to]) {
          const w = hourAt(p, t);
          if (!w) continue;
          if (!later) later = { chance: w.rainChance, hour: h, code: w.code, minTemp: w.temp, maxTemp: w.temp };
          else {
            later.minTemp = Math.min(later.minTemp, w.temp);
            later.maxTemp = Math.max(later.maxTemp, w.temp);
            if (w.rainChance > later.chance) Object.assign(later, { chance: w.rainChance, hour: h, code: w.code });
          }
        }
      }
    }
    if (going || later) out.push({ date, going, later });
  }
  return out;
};

/** O primeiro dia em que vale levar a capa: na ida ou depois dela. */
export const commuteRain = (list: CommuteDayWeather[]): { date: string; chance: number; hour: number | null } | null => {
  for (const d of list) {
    if (d.going && d.going.rainChance >= RAIN_ALERT) return { date: d.date, chance: d.going.rainChance, hour: null };
    if (d.later && d.later.chance >= RAIN_ALERT) return { date: d.date, chance: d.later.chance, hour: d.later.hour };
  }
  return null;
};
