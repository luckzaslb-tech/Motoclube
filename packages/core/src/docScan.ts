// Lê o texto que o OCR tirou da foto de um documento e adivinha o que preencher:
// tipo (CNH, IPVA, licenciamento, seguro), vencimento e uma observação curta.
// Não guarda número de CPF, registro nem nada pessoal: só placa, seguradora e exercício.
import type { DocKind } from './types';

export interface DocScan {
  kind: DocKind | null;
  /** AAAA-MM-DD, ou null se não deu para achar. */
  dueDate: string | null;
  title: string | null;
  note: string | null;
}

/** Tira acentos e põe em maiúsculas, para comparar palavras-chave sem sofrer com o OCR. */
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

const KIND_HINTS: Array<[DocKind, RegExp]> = [
  ['cnh', /HABILITA[CG]A[O0]|\bCNH\b|PERMISSAO PARA DIRIGIR|CAT\.?\s*HAB/],
  ['licenciamento', /\bCRLV|LICENCIAMENTO|CERTIFICADO DE REGISTRO|\bRENAVAM\b/],
  ['ipva', /\bIPVA\b|PROPRIEDADE DE VEICULOS/],
  ['seguro', /\bAPOLICE|SEGURADORA|\bSEGURO\b|VIGENCIA|PROPOSTA DE SEGURO/]
];

const INSURERS = [
  'Porto Seguro', 'Azul Seguros', 'Itaú Seguros', 'Bradesco Seguros', 'Allianz', 'Mapfre', 'HDI', 'Tokio Marine',
  'SulAmérica', 'Liberty', 'Yelum', 'Youse', 'Suhai', 'Zurich', 'Sompo', 'Generali', 'Mitsui', 'Caixa Seguradora', 'BB Seguros', 'Pier'
];

const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

interface Found {
  ymd: string;
  at: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

const valid = (d: number, m: number, y: number) => {
  if (m < 1 || m > 12 || d < 1 || y < 1900 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCDate() === d;
};

/** Todas as datas do texto, na ordem em que aparecem. Aceita 10/02/2027, 10-02-27, 10.02.2027 e "10 de fevereiro de 2027". */
export function findDates(text: string): Found[] {
  // O OCR troca O por 0 e I/l por 1 dentro de números; conserta só perto de barras.
  const t = plain(text).replace(/(?<=[\d/.-])[OQ]|[OQ](?=[\d]*[/.-]\d)/g, '0').replace(/(?<=[\d/.-])[IL|]|[IL|](?=\d*[/.-]\d)/g, '1');
  const out: Found[] = [];
  for (const m of t.matchAll(/(?<!\d)(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(\d{4}|\d{2})(?!\d)/g)) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    let y = Number(m[3]);
    if (m[3]!.length === 2) y += 2000;
    if (valid(d, mo, y)) out.push({ ymd: `${y}-${pad(mo)}-${pad(d)}`, at: m.index });
  }
  for (const m of t.matchAll(/(?<!\d)(\d{1,2})\s+DE\s+([A-Z]{3})[A-Z]*\s+DE\s+(\d{4})/g)) {
    const mo = MONTHS.indexOf(m[2]!) + 1;
    const d = Number(m[1]);
    const y = Number(m[3]);
    if (mo && valid(d, mo, y)) out.push({ ymd: `${y}-${pad(mo)}-${pad(d)}`, at: m.index });
  }
  return out.sort((a, b) => a.at - b.at);
}

const ymdOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Datas que podem ser vencimento: de um ano atrás até 15 anos à frente (descarta nascimento, 1ª habilitação etc.). */
const plausible = (dates: Found[], now: Date) => {
  const min = ymdOf(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()));
  const max = ymdOf(new Date(now.getFullYear() + 15, now.getMonth(), now.getDate()));
  return dates.filter((d) => d.ymd >= min && d.ymd <= max);
};

/** Primeira data logo depois de um rótulo como "VALIDADE" ou "VENCIMENTO" (até ~60 letras adiante). */
const afterLabel = (text: string, dates: Found[], label: RegExp): string | null => {
  const t = plain(text);
  for (const m of t.matchAll(new RegExp(label.source, 'g'))) {
    const end = m.index + m[0].length;
    const hit = dates.find((d) => d.at >= end && d.at - end <= 60);
    if (hit) return hit.ymd;
  }
  return null;
};

const latest = (dates: Found[]) => (dates.length ? dates.reduce((a, b) => (b.ymd > a.ymd ? b : a)).ymd : null);

export function parseDocScan(text: string, now = new Date()): DocScan {
  const t = plain(text);
  // Conta as pistas de cada tipo; o CRLV fala em "seguro" (DPVAT) e a CNH pode citar "registro", então ganha quem tem mais.
  let kind: DocKind | null = null;
  let best = 0;
  for (const [k, re] of KIND_HINTS) {
    const n = [...t.matchAll(new RegExp(re.source, 'g'))].length;
    if (n > best) {
      best = n;
      kind = k;
    }
  }

  const dates = plausible(findDates(text), now);
  const today = ymdOf(now);
  let dueDate: string | null = null;
  if (kind === 'cnh' || kind === 'seguro') {
    // Na CNH a validade é sempre a data mais adiante (emissão, nascimento e 1ª habilitação vêm antes);
    // no seguro, o fim da vigência também.
    dueDate = latest(dates);
  } else if (kind === 'ipva') {
    // Guia com parcelas: a próxima a vencer.
    const labeled = afterLabel(text, dates, /VENCIMENTO|VENC\.?|PAGAR ATE|COTA UNICA/);
    const upcoming = dates.map((d) => d.ymd).filter((d) => d >= today).sort();
    dueDate = labeled && labeled >= today ? labeled : (upcoming[0] ?? labeled);
  } else {
    // CRLV e outros: só se houver rótulo claro; o vencimento do licenciamento depende da placa e do estado.
    dueDate = afterLabel(text, dates, /VALIDADE|VENCIMENTO|VALIDO ATE|VENC\.?/);
  }

  const notes: string[] = [];
  const plate = t.replace(/[\s-]/g, ' ').match(/\b([A-Z]{3})\s?(\d[A-Z0-9]\d{2})\b/);
  if (plate && kind !== 'cnh') notes.push(`Placa ${plate[1]}${plate[2]}`);
  const year = t.match(/EXERCICIO\s*:?\s*(20\d{2})/);
  if (year && (kind === 'licenciamento' || kind === 'ipva')) notes.push(`Exercício ${year[1]}`);
  if (kind === 'seguro') {
    const insurer = INSURERS.find((i) => t.includes(plain(i).replace(' SEGUROS', '').replace(' SEGURADORA', '')));
    if (insurer) notes.push(insurer);
  }
  const cat = kind === 'cnh' ? t.match(/CAT\.?\s*HAB\.?\s*:?\s*\n?\s*([ABCDE]{1,3})\b/) : null;
  if (cat) notes.push(`Categoria ${cat[1]}`);

  return { kind, dueDate, title: null, note: notes.length ? notes.join(' · ') : null };
}
