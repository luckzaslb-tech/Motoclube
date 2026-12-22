// Ícones de traço copiados das telas aprovadas (viewBox 24, salvo indicação).

import type { CSSProperties, ReactNode } from 'react';

type Def = { d?: string; extra?: ReactNode; vb?: string; sw?: number; fill?: boolean };

const defs = {
  clube: { d: 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM3.5 19.5c.6-3.1 2.8-5 5.5-5s4.9 1.9 5.5 5M16 11.2a2.8 2.8 0 1 0 0-5.6M17.2 14.6c2 .5 3.4 2.2 3.8 4.9' },
  roles: { d: 'M6 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 18H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5' },
  feed: { d: 'M4.5 5.5A1.5 1.5 0 0 1 6 4h12a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 18 20H6a1.5 1.5 0 0 1-1.5-1.5zM8 8.5h8M8 12h8M8 15.5h5' },
  garagem: { d: 'M5.5 16.5l3.2-5.5h5.1l2.7 5.5M12.6 7.5h2.4l3.5 9M8.7 11l3 5.5h4.8', extra: <><circle cx="5.5" cy="16.5" r="3" /><circle cx="18.5" cy="16.5" r="3" /></> },
  flag: { d: 'M6 21V4M6 4.8c2.4-1.4 4.6 1.4 7 0s4.1-1.1 5.5 0v8c-1.4-1.1-3.1-1.4-5.5 0s-4.6-1.4-7 0', sw: 2 },
  road: { d: 'M8.5 3.5L4.5 20.5M15.5 3.5l4 17M12 4.5v2.5M12 10.5v3M12 17v2.5', sw: 2 },
  trophy: { d: 'M8 4h8v5.5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3.2 4.2M16 6h3a3 3 0 0 1-3.2 4.2M12 13.5V17M8.5 20h7M9.5 17h5v3h-5z', sw: 2 },
  mountain: { d: 'M2.5 19.5l7-11.5 4 6.3 2.2-3.3 5.8 8.5z', sw: 2 },
  sun: { d: 'M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7', extra: <circle cx="12" cy="12" r="4" />, sw: 2 },
  tent: { d: 'M2.5 20L12 4.5 21.5 20zM8.5 20l3.5-6 3.5 6', sw: 2 },
  gauge: { d: 'M4 17a8 8 0 1 1 16 0M12 17l4-5M7.5 17h0M16.5 17h0', extra: <circle cx="12" cy="17" r="1.3" />, sw: 2 },
  wrench: { d: 'M14.5 4.2a4.6 4.6 0 0 0-3.9 6.3l-6.4 6.4a2 2 0 0 0 2.9 2.9l6.4-6.4a4.6 4.6 0 0 0 6.3-3.9l-2.9 1.1-2.4-1.1-1.1-2.4z', sw: 2 },
  stack: { d: 'M12 3.8l8.5 4.3-8.5 4.3-8.5-4.3zM3.5 12.2l8.5 4.3 8.5-4.3M3.5 16.2l8.5 4.3 8.5-4.3', sw: 2 },
  bolt: { d: 'M13.5 2.5L4.5 14h6.5l-1 7.5L19.5 10H13z', sw: 2 },
  star: { d: 'M12 3.2l2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.4-4.2 6-.9z', fill: true },
  lock: { d: 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3', extra: <rect x="5" y="11" width="14" height="9.5" rx="2.2" />, sw: 2 },
  trash: { d: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.2 11v5.5M13.8 11v5.5', sw: 2 },
  fuel: { d: 'M5 20.5V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5v15M3.5 20.5h12M7.5 7.5h4v3.5h-4zM14 9.5h1.8a1.7 1.7 0 0 1 1.7 1.7v5.3a1.5 1.5 0 0 0 3 0V8.2L18 5.5', sw: 1.9 },
  calendar: { d: 'M4.5 9.5h15M8.5 3v3.5M15.5 3v3.5', extra: <rect x="4.5" y="5" width="15" height="15.5" rx="2.5" />, sw: 1.9 },
  text: { d: 'M3.5 18l4-11 4 11M5 14h5M14.5 18l3-8 3 8M15.6 15.5h3.8', sw: 1.9 },
  doc: { d: 'M7 3.5h7l4.5 4.5v11A1.5 1.5 0 0 1 17 20.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5zM13.5 3.5V8.5h5M8.5 12.5h7M8.5 16h5', sw: 1.9 },
  coin: { d: 'M12 7.5v9M14.5 9.3c-.4-.8-1.3-1.3-2.5-1.3-1.5 0-2.5.8-2.5 1.9 0 2.6 5 1.4 5 4.1 0 1.1-1.1 1.9-2.5 1.9-1.3 0-2.3-.6-2.6-1.5', extra: <circle cx="12" cy="12" r="8.5" />, sw: 1.9 },
  bell: { d: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5zM10 20.5a2.1 2.1 0 0 0 4 0', sw: 1.9 },
  wifiOff: { d: 'M3 3l18 18M8.5 16.4a5 5 0 0 1 5.6-.8M5.2 12.9a9.8 9.8 0 0 1 4-2.3M14.9 10.7a9.8 9.8 0 0 1 3.9 2.2M2 9.3a14.6 14.6 0 0 1 4.4-2.7M10.5 5.3A14.6 14.6 0 0 1 22 9.3', extra: <circle cx="12" cy="19.5" r="1" />, sw: 1.9 },
  drop: { d: 'M12 3.5s6 6.3 6 10.8a6 6 0 0 1-12 0C6 9.8 12 3.5 12 3.5z', sw: 1.9 },
  cog: { d: 'M12 2.8l1.6 2.4 2.8-.6.6 2.8 2.4 1.6-1.3 2.5 1.3 2.5-2.4 1.6-.6 2.8-2.8-.6L12 21.2l-1.6-2.4-2.8.6-.6-2.8-2.4-1.6L5.9 12 4.6 9.5 7 7.9l.6-2.8 2.8.6z', extra: <circle cx="12" cy="12" r="3" />, sw: 1.7 },
  tire: { d: 'M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9L18 18M6 18l2.1-2.1M15.9 8.1L18 6', extra: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /></>, sw: 1.7 },
  disc: { d: 'M12 8.5v0M15.5 12v0M12 15.5v0M8.5 12v0', extra: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2" /></>, sw: 2.2 },
  edit: { d: 'M14.5 5.5l4 4M4.5 19.5l1-4.5L15.8 4.7a1.4 1.4 0 0 1 2 0l1.5 1.5a1.4 1.4 0 0 1 0 2L9 18.5z', sw: 1.9 },
  alert: { d: 'M12 9v4.5M12 16.8v.2M10.3 4.4L2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.4a2 2 0 0 0-3.4 0z', sw: 2 },
  perfil: { d:'M12 12a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6' },
  phone: { d: 'M6.5 3.5h2.8l1.5 4.2-2 1.5a12 12 0 0 0 6 6l1.5-2 4.2 1.5v2.8a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z', sw: 1.9 },
  chevron: { d: 'M1 1l6 6-6 6', vb: '0 0 8 14', sw: 2 },
  back: { d: 'M10 2L2 10l8 8', vb: '0 0 12 20', sw: 2.6 },
  close: { d: 'M1.5 1.5l9 9M10.5 1.5l-9 9', vb: '0 0 12 12', sw: 2.2 },
  check: { d: 'M5 12.5l4.5 4.5L19 7', sw: 2.6 },
  plus: { d: 'M12 5v14M5 12h14', sw: 2.6 },
  plusSmall: { d: 'M6 2v8M2 6h8', vb: '0 0 12 12', sw: 2.4 },
  minusSmall: { d: 'M2 6h8', vb: '0 0 12 12', sw: 2.4 },
  share: { d: 'M12 15V4M8 7.5l4-4 4 4M6 11H5.5A1.5 1.5 0 0 0 4 12.5v6A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H18', sw: 2 },
  link: { d: 'M9.5 14.5l5-5M10.5 6.5l1.6-1.6a4 4 0 0 1 5.7 5.7l-1.6 1.6M13.5 17.5l-1.6 1.6a4 4 0 0 1-5.7-5.7l1.6-1.6', sw: 2 },
  qr: { d: 'M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15M8 8h3v3H8zM13 13h3v3h-3zM13 8h3M8 13v3', sw: 1.9 },
  camera: { d: 'M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z', extra: <circle cx="12" cy="13" r="3.2" />, sw: 1.9 },
  photo: { d: 'M20.5 15l-5-5-8 9', extra: <><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /></>, sw: 2 },
  mail: { d: 'M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5zM4.5 7l7.5 6 7.5-6', sw: 2.2 },
  addPerson: { d: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 20c.7-3.4 3.2-5.5 6.5-5.5 1.3 0 2.5.3 3.5.9M18.5 14v6M15.5 17h6', sw: 2.2 },
  sliders: {
    d: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0',
    extra: <><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
    sw: 2
  },
  search: { d: 'M16 16l4 4', extra: <circle cx="11" cy="11" r="6.5" />, sw: 2.2 },
  pinCheck: { d: 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21zM9.5 10l2 2 3.5-3.5', sw: 2.4 },
  home: { d: 'M4 11.5L12 5l8 6.5M6.5 9.5V19h11V9.5M10 19v-5h4v5', sw: 2.2 },
  refresh: { d: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4', sw: 2.4 },
  pin: { d: 'M15 3l6 6-3 1-3 3 .5 4.5L14 19l-4-4-5.5 5.5-1-1L9 14l-4-4 1.5-1.5L11 9l3-3z', fill: true },
  navigate: { d: 'M20.5 3.5L3.8 10.4c-.8.3-.7 1.5.1 1.7l6.6 1.4 1.4 6.6c.2.8 1.4.9 1.7.1z', fill: true },
  cash: { d: 'M3.5 7A1.5 1.5 0 0 1 5 5.5h14A1.5 1.5 0 0 1 20.5 7v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17zM6.5 9v.01M17.5 15v.01', extra: <circle cx="12" cy="12" r="2.6" />, sw: 1.9 },
  clock: { d: 'M12 7.5V12l3 2', extra: <circle cx="12" cy="12" r="8.5" />, sw: 1.9 },
  heart: { d: 'M12 20.3s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.6c0 5.5-7.5 10.1-7.5 10.1z', sw: 1.9 },
  comment: { d: 'M12 19.5c4.7 0 8.5-3.1 8.5-7.2S16.7 5 12 5s-8.5 3.2-8.5 7.3c0 1.9.8 3.6 2.2 4.9L5 20l3.6-1.2c1 .5 2.2.7 3.4.7z', sw: 1.9 },
  logout: { d: 'M14 4.5h3.5A1.5 1.5 0 0 1 19 6v12a1.5 1.5 0 0 1-1.5 1.5H14M10 8l-4 4 4 4M6 12h9', sw: 2 },
  google: {
    vb: '0 0 24 24',
    fill: true,
    extra: (
      <>
        <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" />
        <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" />
        <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z" />
        <path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6z" />
      </>
    )
  }
} satisfies Record<string, Def>;

export type IconName = keyof typeof defs;

export function Icon({
  name,
  size = 20,
  strokeWidth,
  filled,
  className,
  style,
  color
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  filled?: boolean;
  className?: string;
  style?: CSSProperties;
  color?: string;
}) {
  const def: Def = defs[name];
  const solid = def.fill || filled;
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox={def.vb ?? '0 0 24 24'}
      fill={solid ? (color ?? 'currentColor') : 'none'}
      stroke={def.fill ? 'none' : (color ?? 'currentColor')}
      strokeWidth={strokeWidth ?? def.sw ?? 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ flexShrink: 0, ...style }}
    >
      {def.d && <path d={def.d} />}
      {def.extra}
    </svg>
  );
}
