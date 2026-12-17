import { describe, expect, it } from 'vitest';
import { shortPlace } from './rides';
import { applyLegs, bestInsertIndex, lockManualTimes, straightKm, type TimedStop } from './route';

describe('shortPlace', () => {
  it('fica com a cidade, sem a sigla do estado', () => {
    expect(shortPlace('Posto na BR-040, Petrópolis')).toBe('Petrópolis');
    expect(shortPlace('Tiradentes, MG')).toBe('Tiradentes');
    expect(shortPlace('Café, Juiz de Fora, MG')).toBe('Juiz de Fora');
    expect(shortPlace('Paraty')).toBe('Paraty');
  });
});

const rio = { lat: -22.9, lon: -43.18 };
const petropolis = { lat: -22.5, lon: -43.17 };
const juizDeFora = { lat: -21.76, lon: -43.35 };
const tiradentes = { lat: -21.11, lon: -44.18 };

describe('straightKm', () => {
  it('mede em linha reta', () => {
    expect(straightKm(rio, petropolis)).toBeGreaterThan(40);
    expect(straightKm(rio, petropolis)).toBeLessThan(50);
    expect(straightKm(rio, rio)).toBe(0);
  });
});

describe('bestInsertIndex', () => {
  it('põe a parada nova no trecho em que ela fica no caminho', () => {
    expect(bestInsertIndex([rio, tiradentes], petropolis)).toBe(1);
    expect(bestInsertIndex([rio, petropolis, tiradentes], juizDeFora)).toBe(2);
    expect(bestInsertIndex([rio, juizDeFora, tiradentes], petropolis)).toBe(1);
  });
});

describe('applyLegs', () => {
  const stops: TimedStop[] = [
    { kind: 'saida', km: 0, time: '7:00', stayMin: null },
    { kind: 'parada', km: 50, time: '8:00', stayMin: 20 },
    { kind: 'chegada', km: 0, time: '16:00', stayMin: null }
  ];

  it('soma os km e calcula os horários com o tempo parado e o ritmo do grupo', () => {
    const out = applyLegs(stops, [{ km: 69.4, min: 64 }, { km: 262.2, min: 247 }]);
    expect(out.map((s) => s.km)).toEqual([0, 69, 332]);
    // 64 min × 1,15 = 73,6 → 75; 247 × 1,15 = 284 → 285, mais 20 parado
    expect(out.map((s) => s.time)).toEqual(['7:00', '8:15', '13:20']);
  });

  it('mantém o horário escrito à mão e segue a conta a partir dele', () => {
    const locked = stops.map((s, i) => (i === 1 ? { ...s, time: '9:00', timeLocked: true } : s));
    const out = applyLegs(locked, [{ km: 69, min: 64 }, { km: 262, min: 247 }]);
    expect(out.map((s) => s.time)).toEqual(['7:00', '9:00', '14:05']);
  });

  it('ao abrir um rolê salvo, só trava o horário que foi mudado à mão', () => {
    const saved: TimedStop[] = [
      { kind: 'saida', km: 0, time: '7:00', stayMin: null },
      { kind: 'parada', km: 69, time: '8:15', stayMin: 20 },
      { kind: 'chegada', km: 331, time: '14:00', stayMin: null }
    ];
    const out = lockManualTimes(saved, [{ km: 69, min: 64 }, { km: 262, min: 247 }]);
    expect(out.map((s) => !!s.timeLocked)).toEqual([false, false, true]);
  });

  it('não mexe em nada se os trechos não batem com as paradas', () => {
    expect(applyLegs(stops, [{ km: 10, min: 10 }])).toBe(stops);
  });
});
