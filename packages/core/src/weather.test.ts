import { describe, expect, it } from 'vitest';
import { commuteForecastDates, commuteRain, commuteWeather, hourAt, rideCost, stopMoments, summarizeWeather, weatherLabel, type OpenMeteoHourly } from './weather';
import type { Stop } from './types';

const stop = (over: Partial<Stop>): Stop => ({
  id: over.id ?? 'x', kind: 'parada', position: 0, name: 'Lugar', km: 0, time: '8:00', stayMin: null, photoUrl: null, lat: -22, lon: -43, ...over
});

describe('clima do rolê', () => {
  it('põe cada parada no dia certo, virando a meia-noite', () => {
    const startsAt = new Date(2026, 11, 20, 22, 0).toISOString();
    const ms = stopMoments({
      startsAt,
      stops: [
        stop({ id: 'a', kind: 'saida', position: 0, time: '22:00' }),
        stop({ id: 'b', position: 1, time: '23:30' }),
        stop({ id: 'c', kind: 'chegada', position: 2, time: '1:15' }),
        stop({ id: 'd', position: 3, time: '2:00', lat: null, lon: null })
      ]
    });
    expect(ms.map((m) => m.stop.id)).toEqual(['a', 'b', 'c']);
    expect(ms[2]?.at.getDate()).toBe(21);
    expect(ms[2]?.at.getHours()).toBe(1);
  });

  it('lê a hora mais próxima da resposta', () => {
    const at = new Date('2026-12-20T14:40:00Z');
    const data: OpenMeteoHourly = {
      hourly: {
        time: ['2026-12-20T14:00', '2026-12-20T15:00'],
        temperature_2m: [25, 27],
        precipitation_probability: [10, 60],
        precipitation: [0, 1.2],
        weather_code: [2, 63],
        wind_speed_10m: [8, 12]
      }
    };
    expect(hourAt(data, at)).toEqual({ temp: 27, rainChance: 60, rainMm: 1.2, code: 63, wind: 12 });
    expect(weatherLabel(63).text).toBe('Chuva');
  });

  it('avisa da chuva onde a chance é maior', () => {
    const at = new Date(2026, 11, 20, 14, 0);
    const s = summarizeWeather([
      { moment: { stop: stop({ name: 'Vista Chinesa, Rio' }), lat: 0, lon: 0, at }, w: { temp: 22, rainChance: 70, rainMm: 2, code: 63, wind: 10 } },
      { moment: { stop: stop({ name: 'Centro' }), lat: 0, lon: 0, at }, w: { temp: 28, rainChance: 10, rainMm: 0, code: 1, wind: 5 } }
    ]);
    expect(s?.maxTemp).toBe(28);
    expect(s?.alert).toContain('70% de chance de chuva perto de Vista Chinesa');
  });
});

describe('gastos do rolê', () => {
  it('calcula combustível pelo consumo e preço', () => {
    const c = rideCost({ km: 250, kmL: 25, priceCents: 600, otherCents: 3000 });
    expect(c.liters).toBe(10);
    expect(c.fuelCents).toBe(6000);
    expect(c.totalCents).toBe(9000);
  });
});

describe('clima do trajeto', () => {
  const now = new Date(2026, 11, 16, 6, 0); // quarta
  const c = { days: [1, 2, 3, 4, 5], departAt: '07:20', minutes: 40, roundTrip: true };
  /** Dois dias de previsão; `rain` põe a chance de chuva por hora local de quarta. */
  const place = (temp: number, rain: Record<number, number> = {}): OpenMeteoHourly => {
    const hours = Array.from({ length: 48 }, (_, i) => new Date(2026, 11, 16, i));
    return {
      hourly: {
        time: hours.map((d) => d.toISOString().slice(0, 13) + ':00'),
        temperature_2m: hours.map(() => temp),
        precipitation_probability: hours.map((_, i) => rain[i] ?? 0),
        precipitation: hours.map(() => 0),
        weather_code: hours.map((_, i) => (rain[i] ? 63 : 0)),
        wind_speed_10m: hours.map(() => 5)
      }
    };
  };

  it('só os dias do trajeto; sem dia fixo, os próximos dias', () => {
    expect(commuteForecastDates(c, now, 4)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21']);
    expect(commuteForecastDates({ ...c, days: [] }, now, 2)).toEqual(['2026-12-16', '2026-12-17']);
    expect(commuteForecastDates(c, new Date(2026, 11, 16, 22, 30), 1)).toEqual(['2026-12-17']);
  });

  it('na ida vale a temperatura da saída e a pior chuva do caminho', () => {
    const [d] = commuteWeather([place(18), place(25, { 8: 60 })], c, ['2026-12-16'], now);
    expect(d?.going).toMatchObject({ temp: 18, rainChance: 60, code: 63 });
    expect(commuteRain([d!])).toEqual({ date: '2026-12-16', chance: 60, hour: null });
  });

  it('avisa a chuva de depois da chegada, e ignora se for só ida', () => {
    const data = [place(20), place(28, { 17: 80 })];
    const [d] = commuteWeather(data, c, ['2026-12-16'], now);
    expect(d?.later).toMatchObject({ chance: 80, hour: 17, minTemp: 20, maxTemp: 28 });
    expect(commuteRain([d!])?.hour).toBe(17);
    expect(commuteWeather(data, { ...c, roundTrip: false }, ['2026-12-16'], now)[0]?.later).toBeNull();
  });

  it('depois de sair, some a ida e fica o resto do dia', () => {
    const [d] = commuteWeather([place(20), place(28, { 9: 90, 17: 50 })], c, ['2026-12-16'], new Date(2026, 11, 16, 12, 0));
    expect(d?.going).toBeNull();
    expect(d?.later).toMatchObject({ chance: 50, hour: 17 });
  });

  it('sem hora de saída, olha o dia inteiro; sem dados, não inventa', () => {
    const [d] = commuteWeather([place(20, { 7: 45 })], { ...c, departAt: null }, ['2026-12-16'], now);
    expect(d).toMatchObject({ going: null, later: { chance: 45, hour: 7 } });
    expect(commuteWeather([place(20)], c, ['2026-12-25'], now)).toEqual([]);
    expect(commuteRain([])).toBeNull();
  });
});
