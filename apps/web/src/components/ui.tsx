import { fmt } from '@role/core';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useCommuteReminders } from '../lib/notify';
import { useCareAlerts, usePendingCommutes } from '../lib/queries';
import { useMe } from '../lib/session';
import { Icon, type IconName } from './Icon';

/** Rolagem passou do limite? Controla o fundo da barra de navegação. */
export function useScrolled(threshold = 30) {
  const [s, set] = useState(false);
  useEffect(() => {
    const on = () => set(window.scrollY > threshold);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [threshold]);
  return s;
}

export function Avatar({ name, url, size = 36, ring, style }: { name: string; url?: string | null; size?: number; ring?: boolean; style?: CSSProperties }) {
  return (
    <span
      className="avatar"
      role="img"
      aria-label={name}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.38),
        backgroundImage: url ? `url("${url}")` : undefined,
        backgroundColor: url ? undefined : 'var(--fill)',
        border: ring ? '2px solid var(--card)' : undefined,
        ...style
      }}
    >
      {url ? null : fmt.initials(name)}
    </span>
  );
}

export function Faces({ people, size = 28, overlap = 8, border = 'var(--card)' }: { people: Array<{ name: string; url: string | null }>; size?: number; overlap?: number; border?: string }) {
  return (
    <span className="faces" aria-hidden="true">
      {people.map((p, i) => (
        <Avatar key={i} name={p.name} url={p.url} size={size} style={{ marginLeft: i ? -overlap : 0, border: `2px solid ${border}` }} />
      ))}
    </span>
  );
}

export function Photo({ url, style, className, label, position }: { url?: string | null; style?: CSSProperties; className?: string; label?: string; position?: string }) {
  return (
    <span
      className={`ph ${className ?? ''}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ display: 'block', backgroundImage: url ? `url("${url}")` : undefined, backgroundPosition: position, ...style }}
    />
  );
}

export function NavBar({
  title,
  left,
  right,
  solid,
  over,
  threshold = 30
}: {
  title?: string;
  left?: ReactNode;
  right?: ReactNode;
  solid?: boolean;
  over?: boolean;
  threshold?: number;
}) {
  const scrolled = useScrolled(threshold);
  return (
    <header className={`navbar ${solid ? 'solid' : ''} ${scrolled ? 'scrolled' : ''} ${over ? 'over' : ''}`}>
      <div className="side">{left}</div>
      {title && <span className="title">{title}</span>}
      <div className="side end">{right}</div>
    </header>
  );
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="nav-link tap">
      <Icon name="back" size={12} style={{ width: 12, height: 20 }} />
      {label}
    </Link>
  );
}

const TABS: Array<[string, string, IconName]> = [
  ['/clube', 'Clube', 'clube'],
  ['/roles', 'Rolês', 'roles'],
  ['/trajetos', 'Trajetos', 'road'],
  ['/garagem', 'Garagem', 'garagem'],
  ['/perfil', 'Perfil', 'perfil']
];

/** Sem clube: a aba Clube leva para "Entrar ou criar um clube"; Rolês espera o clube. */
const SOLO_TABS: Array<[string, string, IconName]> = [
  ['/inicio', 'Clube', 'clube'],
  ['/trajetos', 'Trajetos', 'road'],
  ['/garagem', 'Garagem', 'garagem'],
  ['/perfil', 'Perfil', 'perfil']
];

export function TabBar() {
  const { me, club } = useMe();
  const tabs = club ? TABS : SOLO_TABS;
  const care = useCareAlerts(me);
  const pending = usePendingCommutes(me).length;
  const dots: Record<string, number> = { '/garagem': care, '/trajetos': pending };
  useCommuteReminders(me);
  // O Feed mora dentro do Clube: a aba continua acesa lá.
  const inFeed = useLocation().pathname === '/feed';
  return (
    <nav className="tabbar" aria-label="Abas">
      {tabs.map(([to, label, icon]) => {
        const n = dots[to] ?? 0;
        return (
        <NavLink key={to} to={to} data-tour={`tab-${to.slice(1)}`} className={({ isActive }) => (isActive || (inFeed && to === '/clube') ? 'active' : '')}>
          {({ isActive }) => (
            <>
              <span className="tab-icon">
                <Icon name={icon} size={26} strokeWidth={isActive || (inFeed && to === '/clube') ? 2.1 : 1.7} />
                {n > 0 && <span className="tab-dot" aria-label={`${n} ${n === 1 ? 'aviso' : 'avisos'}`}>{n}</span>}
              </span>
              {label}
            </>
          )}
        </NavLink>
        );
      })}
    </nav>
  );
}

export function Sheet({ title, onClose, children, label }: { title?: string; onClose: () => void; children: ReactNode; label?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="sheet" role="dialog" aria-modal="true" aria-label={label ?? title}>
        <div className="grabber" aria-hidden="true" />
        {title && (
          <div className="sheet-head">
            <h2>{title}</h2>
            <button className="close-btn tap" onClick={onClose} aria-label="Fechar">
              <Icon name="close" size={12} />
            </button>
          </div>
        )}
        {children}
      </section>
    </>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="tablist" aria-label={label} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([id, text]) => (
        <button key={id} role="tab" aria-selected={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, id, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; id?: string; disabled?: boolean; label?: string }) {
  return (
    <button id={id} type="button" className="switch" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

export function ToggleRow({ id, label, text, checked, onChange, disabled }: { id: string; label: string; text: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="row" style={{ minHeight: 56 }}>
      <label htmlFor={id} className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
        <span className="row-title">{label}</span>
        <span className="row-sub">{text}</span>
      </label>
      <Switch id={id} checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}

export function CalBadge({ iso }: { iso: string }) {
  const b = fmt.calendarBadge(iso);
  return (
    <span className="cal" aria-hidden="true">
      <span className="m">{b.mon}</span>
      <span className="d">{b.day}</span>
    </span>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 1800);
    return () => clearTimeout(t);
  }, [msg]);
  const node = msg ? (
    <div className="toast" role="status">
      <Icon name="check" size={16} />
      {msg}
    </div>
  ) : null;
  return { show: setMsg, node };
}

export function Loading() {
  return (
    <div className="loading" aria-label="Carregando">
      <span className="spinner" />
    </div>
  );
}

/**
 * Esqueleto de carregamento: blocos no formato do conteúdo que vai chegar,
 * para a tela não pular quando os dados aparecem.
 * `hero` = cartão grande com foto; `rows` = linhas de lista.
 */
export function Skeleton({ hero = true, rows = 3, inset = false }: { hero?: boolean; rows?: number; inset?: boolean }) {
  return (
    <div className={`stack gap-12 ${inset ? 'pad' : ''}`} aria-label="Carregando" role="status">
      {hero && (
        <div className="card r18 skel-card">
          <span className="skel" style={{ height: 176, borderRadius: 0 }} />
          <span className="stack gap-8" style={{ padding: 16 }}>
            <span className="skel" style={{ width: '30%', height: 12 }} />
            <span className="skel" style={{ width: '70%', height: 18 }} />
            <span className="skel" style={{ width: '50%', height: 14 }} />
          </span>
        </div>
      )}
      {rows > 0 && (
        <div className="card r18">
          {Array.from({ length: rows }, (_, i) => (
            <span key={i} className="row" style={{ minHeight: 64 }}>
              <span className="skel" style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0 }} />
              <span className="grow stack gap-8">
                <span className="skel" style={{ width: `${60 - i * 8}%`, height: 14 }} />
                <span className="skel" style={{ width: `${40 + i * 6}%`, height: 11 }} />
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function Chevron() {
  return <Icon name="chevron" size={8} color="var(--label3)" style={{ width: 8, height: 14 }} />;
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <p className="error-text" role="alert">{error instanceof Error ? error.message : String(error)}</p>;
}

/** Cores que o diretor pode dar ao escudo do clube (null = padrão do app). */
export const CLUB_COLORS: Array<[string | null, string]> = [
  [null, 'Padrão'],
  ['#7A1F2B', 'Vinho'],
  ['#B8460E', 'Ferrugem'],
  ['#A8842C', 'Latão'],
  ['#1F5135', 'Verde'],
  ['#1F3A5F', 'Marinho'],
  ['#4B4B50', 'Grafite'],
  ['#5A3A2A', 'Café']
];

/** Escudo do clube: iniciais sobre a cor escolhida pela diretoria. */
export function ClubBadge({ club, size, radius, fontSize, style }: { club: { initials: string; badgeColor?: string | null }; size: number; radius: number; fontSize: number; style?: CSSProperties }) {
  return (
    <span className="club-badge" style={{ width: size, height: size, borderRadius: radius, fontSize, ...(club.badgeColor ? { background: club.badgeColor } : null), ...style }}>
      {club.initials}
    </span>
  );
}