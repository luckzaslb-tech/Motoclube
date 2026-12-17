import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Emblem } from './Emblem';

describe('Emblem', () => {
  it('mostra uma marca no aro por grau', () => {
    const marks = (tier: Parameters<typeof Emblem>[0]['tier']) =>
      render(<Emblem tier={tier} size={40} />).container.querySelectorAll('circle[r="2.3"]').length;
    expect(marks('bronze')).toBe(1);
    expect(marks('ouro')).toBe(3);
    expect(marks('esmeralda')).toBe(5);
  });
  it('sem grau fica apagado, sem desenho de metal', () => {
    const { container } = render(<Emblem tier={null} size={40} />);
    expect(container.querySelector('.emblem.off')).not.toBeNull();
    expect(container.querySelector('svg')).toBeNull();
  });
});