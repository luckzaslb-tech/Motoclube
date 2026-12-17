import { useState } from 'react';

/** Tamanho do texto do app, escolhido no Perfil. Vale para o aparelho. */
export type TextSize = 'normal' | 'grande' | 'maior';

export const TEXT_SIZES: Array<[TextSize, string]> = [
  ['normal', 'Normal'],
  ['grande', 'Grande'],
  ['maior', 'Maior']
];

const KEY = 'role.texto';
const SCALE: Record<TextSize, number> = { normal: 1, grande: 1.12, maior: 1.24 };

export const textScale = (s: TextSize) => SCALE[s];

export const readTextSize = (): TextSize => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'grande' || v === 'maior' ? v : 'normal';
  } catch {
    return 'normal';
  }
};

/**
 * Aumenta a tela toda na mesma proporção (texto, ícones e botões), para nada
 * ficar desalinhado. As telas usam px; por isso zoom em vez de rem.
 */
export const applyTextSize = (s: TextSize) => {
  const z = SCALE[s];
  document.documentElement.style.setProperty('zoom', z === 1 ? '' : String(z));
  document.documentElement.dataset.texto = s;
};

export function useTextSize() {
  const [size, setSize] = useState<TextSize>(readTextSize);
  const change = (s: TextSize) => {
    setSize(s);
    try {
      localStorage.setItem(KEY, s);
    } catch {
      /* modo privado: vale só nesta visita */
    }
    applyTextSize(s);
  };
  return [size, change] as const;
}
