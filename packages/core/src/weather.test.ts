import { describe, expect, it } from 'vitest';
import { hourAt, rideCost, stopMoments, summarizeWeather, weatherLabel, type OpenMeteoHourly } from './weather';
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
