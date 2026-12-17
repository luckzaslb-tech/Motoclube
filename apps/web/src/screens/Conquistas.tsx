import { fmt, garageStats, tierName, TIERS, type Badge } from '@role/core';
import { useEffect, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Emblem } from '../components/Emblem';
import { BackLink, NavBar, Sheet } from '../components/ui';
import { useDocs, useEntries, useKmCredits, useMotos, useRides } from '../lib/queries';
import { useMe } from '../lib/session';

/** Nível e conquistas do piloto, com tudo que entra na conta. */
export function useGarageStats() {
  const { clubId, me } = useMe();
  const credits = useKmCredits(clubId);
  const rides = useRides(clubId);
  const motos = useMotos(me);
  const entries = useEntries(me);
  const docs = useDocs(me);
  const stats = garageStats(credits.data ?? [], me, rides.data ?? [], motos.data ?? [], entries.data ?? [], docs.data ?? []);
  // Sem clube não há km de rolê: o nível sai só da garagem.
  const clubReady = !clubId || (credits.isSuccess && rides.isSuccess);
  const ready = clubReady && motos.isSuccess && entries.isSuccess && docs.isSuccess;
  return { stats, ready, me };
}

const SEEN_KEY = (me: string) => `role.garagem.graus.${me}`;

/** Uma chave por grau alcançado ("km:3"), para saber o que subiu desde a última visita. */
export const badgeKeys = (badges: Badge[]) => badges.filter((b) => b.unlocked).map((b) => `${b.id}:${b.tier}`);

/** Medalhas que subiram de grau e a pessoa ainda não viu (ids). */
export function useNewBadges(me: string, keys: string[], ready: boolean, markSeen: boolean) {
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const key = keys.join(',');
  useEffect(() => {
    if (!ready) return;
    const raw = localStorage.getItem(SEEN_KEY(me));
    // Primeira vez: nada é "novo", senão tudo brilharia de uma vez.
    if (raw === null) {
      localStorage.setItem(SEEN_KEY(me), JSON.stringify(keys));
      return;
    }
    const seen = new Set<string>(JSON.parse(raw) as string[]);
    setFresh(new Set(keys.filter((k) => !seen.has(k)).map((k) => k.split(':')[0] ?? k)));
    if (markSeen) localStorage.setItem(SEEN_KEY(me), JSON.stringify(keys));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, key, ready, markSeen]);
  return fresh;
}

export function Conquistas() {
  const { stats, ready, me } = useGarageStats();
  const fresh = useNewBadges(me, badgeKeys(stats.badges), ready, true);
  const [open, setOpen] = useState<Badge | null>(null);
  const lv = stats.level;
  // Mais alto primeiro; no empate, quem está mais perto de subir.
  const badges = [...stats.badges].sort((a, b) => b.tier - a.tier || b.progress - a.progress);
  // Quantas medalhas já chegaram a cada grau (quem é ouro também passou por bronze e prata).
  const perTier = TIERS.map((_, i) => stats.badges.filter((b) => b.tier >= i + 1).length);

  return (
    <div className="page no-tabs">
      <NavBar title="Conquistas" left={<BackLink to="/garagem" label="Garagem" />} />
      <h1 className="large-title">Conquistas</h1>
      <p className="large-sub">Cada medalha sobe de grau: bronze, prata, ouro, diamante e esmeralda.</p>

      <div className="enter stack">
        <div className="card inset level-card">
          <LevelRing level={lv.level} progress={lv.progress} />
          <div className="stack grow" style={{ gap: 3 }}>
            <span className="kicker">Nível {lv.level}</span>
            <span className="level-title">{lv.title}</span>
            <div className="xp" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(lv.progress * 100)} aria-label="Progresso até o próximo nível">
              <span style={{ width: `${Math.max(lv.progress * 100, 2)}%` }} />
            </div>
            <span className="muted" style={{ fontSize: 13 }}>
              {lv.toKm === null ? 'Nível máximo. Lenda é lenda.' : `Faltam ${fmt.km(lv.toKm - stats.km)} com o clube para o nível ${lv.level + 1}`}
            </span>
          </div>
        </div>

        <h2 className="caption">Sua coleção</h2>
        <div className="card inset tier-strip">
          {TIERS.map((t, i) => (
            <span key={t.id} className={`tier-count ${perTier[i] ? '' : 'zero'}`}>
              <Emblem tier={t.id} size={38} shine={false} />
              <b>{perTier[i]}</b>
              <small>{t.name}</small>
            </span>
          ))}
        </div>

        <h2 className="caption">Medalhas</h2>
        <div className="card inset badge-grid">
          {badges.map((b) => (
            <button
              key={b.id}
              className={`badge tap ${b.unlocked ? 'on' : ''} ${fresh.has(b.id) ? 'fresh' : ''}`}
              onClick={() => setOpen(b)}
              aria-label={`${b.title}, ${b.tier ? tierName(b.tier) : 'ainda sem grau'}`}
            >
              <BadgeMedal badge={b} size={58} />
              <span className="badge-name">{b.title}</span>
              <span className={`badge-tier ${b.tierId ? `c-${b.tierId}` : ''}`}>{b.tier ? tierName(b.tier) : 'Bloqueada'}</span>
              {b.next !== null && (
                <span className="mini-bar" aria-hidden="true">
                  <span className={`f-${TIERS[b.tier]?.id ?? 'bronze'}`} style={{ width: `${b.progress * 100}%` }} />
                </span>
              )}
              {fresh.has(b.id) && <span className="new-tag">{b.tier > 1 ? 'Subiu' : 'Nova'}</span>}
            </button>
          ))}
        </div>
        <p className="footnote">O nível conta os km dos rolês do clube em que você foi, depois que terminam. As medalhas da moto vêm do que você registra na garagem.</p>
      </div>
      {open && <BadgeSheet badge={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function LevelRing({ level, progress, size = 78 }: { level: number; progress: number; size?: number }) {
  const stroke = size * 0.09;
  const r = size / 2 - stroke;
  const c = 2 * Math.PI * r;
  return (
    <span className="level-ring" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fill)" strokeWidth={stroke} />
        <circle className="ring-fg" cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--tint)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - progress)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ ['--c' as string]: c }} />
      </svg>
      <span className="level-num" style={{ fontSize: size * 0.36 }}>{level}</span>
    </span>
  );
}

const BADGE_ICON: Record<Badge['icon'], IconName> = {
  flag: 'flag',
  road: 'road',
  trophy: 'trophy',
  mountain: 'mountain',
  sun: 'sun',
  tent: 'tent',
  gauge: 'gauge',
  wrench: 'wrench',
  stack: 'stack',
  bolt: 'bolt',
  home: 'home',
  moto: 'garagem',
  camera: 'camera',
  heart: 'heart',
  doc: 'doc',
  fuel: 'fuel'
};

/** Medalha no metal do grau alcançado; sem grau, cinza com cadeado. */
function BadgeMedal({ badge, size, tier }: { badge: Badge; size: number; tier?: number }) {
  const t = tier ?? badge.tier;
  const id = TIERS[t - 1]?.id;
  return (
    <Emblem tier={id ?? null} size={size}>
      <Icon name={BADGE_ICON[badge.icon]} size={Math.round(size * 0.36)} strokeWidth={2.2} />
      {!id && (
        <span className="medal-lock">
          <Icon name="lock" size={11} />
        </span>
      )}
    </Emblem>
  );
}

function BadgeSheet({ badge, onClose }: { badge: Badge; onClose: () => void }) {
  const n = (v: number) => (badge.km ? fmt.km(v) : `${fmt.number(v)} ${v === 1 ? badge.unitOne : badge.unit}`);
  return (
    <Sheet onClose={onClose} label={badge.title}>
      <div className={`stack badge-detail ${badge.unlocked ? 'on' : ''}`}>
        <span className="pop">
          <BadgeMedal badge={badge} size={96} />
        </span>
        <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.015em' }}>{badge.title}</h2>
        <p className="muted" style={{ fontSize: 15 }}>{badge.text}</p>
        <span className={`badge-tier big ${badge.tierId ? `c-${badge.tierId}` : ''}`}>
          {badge.tier ? `Grau ${tierName(badge.tier)}` : 'Ainda sem grau'} · {n(badge.current)}
        </span>
      </div>
      <ol className="tier-ladder" aria-label="Graus da medalha">
        {TIERS.map((t, i) => {
          const done = badge.tier > i;
          const current = badge.tier === i;
          return (
            <li key={t.id} className={done ? 'done' : current ? 'current' : ''}>
              <span className={`ladder-emblem ${done ? '' : 'dim'}`}>
                <Emblem tier={t.id} size={34} shine={false}>
                  {done ? <Icon name="check" size={14} strokeWidth={3} /> : null}
                </Emblem>
              </span>
              <span className="grow stack" style={{ gap: 4, minWidth: 0 }}>
                <span className="ladder-row">
                  <b>{t.name}</b>
                  <span className="muted">{n(badge.goals[i] ?? 0)}</span>
                </span>
                {current && (
                  <span className="mini-bar wide" aria-label={`Faltam ${n((badge.goals[i] ?? 0) - badge.current)}`}>
                    <span className={`f-${t.id}`} style={{ width: `${Math.max(badge.progress * 100, 3)}%` }} />
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {badge.next !== null && <p className="muted" style={{ fontSize: 13, textAlign: 'center' }}>Faltam {n(badge.next - badge.current)} para {tierName(badge.tier + 1)}.</p>}
      <button className="btn fill block" onClick={onClose}>Fechar</button>
    </Sheet>
  );
}
