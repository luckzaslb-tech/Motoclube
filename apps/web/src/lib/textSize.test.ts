import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { applyTextSize, readTextSize, useTextSize } from './textSize';

afterEach(() => {
  localStorage.clear();
  applyTextSize('normal');
});

describe('tamanho do texto', () => {
  it('começa no normal', () => {
    expect(readTextSize()).toBe('normal');
  });
  it('aplica o zoom e guarda a escolha', () => {
    const { result } = renderHook(() => useTextSize());
    act(() => result.current[1]('maior'));
    expect(result.current[0]).toBe('maior');
    expect(readTextSize()).toBe('maior');
    expect(document.documentElement.style.getPropertyValue('zoom')).toBe('1.24');
    act(() => result.current[1]('normal'));
    expect(document.documentElement.style.getPropertyValue('zoom')).toBe('');
  });
  it('ignora valor estranho salvo', () => {
    localStorage.setItem('role.texto', 'gigante');
    expect(readTextSize()).toBe('normal');
  });
});