import { describe, expect, it } from 'vitest';
import { bubblePlacement, shouldStartTour, tourSteps } from './tour';

describe('tour guiado', () => {
  const now = new Date('2026-12-17T12:00:00Z');

  it('aparece para quem entrou há pouco e ainda não viu', () => {
    expect(shouldStartTour({ done: false, joinedAt: '2026-12-10T12:00:00Z', demo: false, now })).toBe(true);
  });

  it('não aparece de novo depois de visto ou pulado', () => {
    expect(shouldStartTour({ done: true, joinedAt: '2026-12-10T12:00:00Z', demo: false, now })).toBe(false);
  });

  it('não incomoda quem já está no clube há mais de 30 dias', () => {
    expect(shouldStartTour({ done: false, joinedAt: '2026-10-01T12:00:00Z', demo: false, now })).toBe(false);
  });

  it('no demo sempre aparece na primeira vez', () => {
    expect(shouldStartTour({ done: false, joinedAt: '2020-01-01T00:00:00Z', demo: true, now })).toBe(true);
  });

  it('passo da diretoria só para diretor', () => {
    const membro = tourSteps({ clubName: 'Lobos', isDirector: false }).map((s) => s.id);
    const diretor = tourSteps({ clubName: 'Lobos', isDirector: true }).map((s) => s.id);
    expect(membro).not.toContain('painel');
    expect(diretor).toContain('painel');
    expect(membro[0]).toBe('oi');
    expect(membro.at(-1)).toBe('fim');
    expect(diretor.at(-1)).toBe('fim');
  });

  it('balão fica embaixo de alvo alto e em cima de alvo baixo, sempre dentro da tela', () => {
    const view = { width: 390, height: 800 };
    const alto = bubblePlacement({ top: 100, bottom: 140, left: 0, width: 40 }, view, 340);
    expect(alto.top).toBe(154);
    expect(alto.left).toBe(16);
    const baixo = bubblePlacement({ top: 740, bottom: 790, left: 330, width: 60 }, view, 340);
    expect(baixo.bottom).toBe(74);
    expect(baixo.left + baixo.width).toBeLessThanOrEqual(view.width - 16);
    expect(bubblePlacement(null, view, 340).center).toBe(true);
  });
});
