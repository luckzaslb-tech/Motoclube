import { fmt, type CardCheck } from '@role/core';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Avatar, BackLink, ClubBadge, NavBar, Skeleton } from '../components/ui';
import { api, appUrl } from '../lib/api';
import { offlineCopy } from '../lib/offline';
import { useMedicalCard, useMemberMap } from '../lib/queries';
import { useClub } from '../lib/session';

const sinceYear = (iso: string) => (iso ? new Date(iso).getFullYear() : null);

/**
 * Carteirinha digital do membro. O QR abre uma página pública que confere,
 * na hora, se a pessoa é mesmo do clube (num encontro, numa parceria de desconto).
 */
export function Carteirinha() {
  const { club, clubId, me } = useClub();
  const { map } = useMemberMap(clubId);
  const card = useMedicalCard(me);
  const self = map.get(me);
  const token = useQuery({ queryKey: ['card-token', clubId, me], queryFn: () => offlineCopy(`card-token.${clubId}.${me}`, () => api.memberCardToken(clubId)) });
  const url = token.data ? appUrl(`/verificar/${token.data}`) : null;
  const [svg, setSvg] = useState('');
  useEffect(() => {
    if (url) QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0B0B0C', light: '#FFFFFF' } }).then(setSvg);
  }, [url]);
  const color = club.club.badgeColor ?? '#1C1C1E';
  const year = sinceYear(club.joinedAt);

  return (
    <div className="page no-tabs">
      <NavBar title="Carteirinha" left={<BackLink to="/perfil" label="Perfil" />} />
      <h1 className="large-title">Carteirinha</h1>
      <div className="pad stack gap-16">
        <article
          aria-label={`Carteirinha de ${self?.profile.name ?? 'membro'} no ${club.club.name}`}
          className="enter"
          style={{
            borderRadius: 22,
            padding: 20,
            color: '#fff',
            background: `linear-gradient(145deg, ${color}, color-mix(in srgb, ${color} 55%, #000))`,
            boxShadow: '0 14px 34px rgba(0,0,0,0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: 18
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <ClubBadge club={club.club} size={44} radius={12} fontSize={16} style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.3)' }} />
            <span className="stack" style={{ gap: 1, minWidth: 0 }}>
              <strong style={{ fontSize: 18, letterSpacing: '-0.01em' }}>{club.club.name}</strong>
              <span style={{ fontSize: 13, opacity: 0.8 }}>{club.club.city ?? 'Motoclube'}</span>
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Avatar name={self?.profile.name ?? '?'} url={self?.profile.avatarUrl} size={72} style={{ border: '2px solid rgba(255,255,255,0.85)' }} />
            <span className="stack" style={{ gap: 3, minWidth: 0 }}>
              <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>{self?.profile.name}</span>
              <span style={{ fontSize: 15, opacity: 0.9 }}>
                {fmt.roleLabel(club.role)}
                {year ? ` · desde ${year}` : ''}
              </span>
              {self?.moto && <span style={{ fontSize: 14, opacity: 0.8 }}>{self.moto.model}</span>}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <span className="stack" style={{ gap: 2 }}>
              <span style={{ fontSize: 12, opacity: 0.75, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Tipo sanguíneo</span>
              <span style={{ fontSize: 26, fontWeight: 800 }}>{card.data?.bloodType ?? '—'}</span>
            </span>
            <div
              role="img"
              aria-label="QR code para conferir a carteirinha"
              style={{ width: 104, height: 104, padding: 8, borderRadius: 12, background: '#fff' }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>
        </article>

        {token.isLoading && <Skeleton hero={false} rows={1} />}
        <p className="footnote" style={{ margin: '0 4px' }}>
          Quem escanear o QR vê seu primeiro nome, sua foto e se você é membro ativo do clube. Mais nada. Se você sair do clube, o QR passa a mostrar isso.
        </p>
        {!card.data?.bloodType && (
          <Link className="row card r16" to="/perfil/ficha" style={{ color: 'var(--tint)', fontWeight: 600, minHeight: 52 }}>
            <Icon name="heart" size={18} />
            <span className="grow">Preencher a ficha de emergência</span>
          </Link>
        )}
      </div>
    </div>
  );
}

/** Página pública do QR da carteirinha. */
export function Verificar() {
  const { token = '' } = useParams();
  const q = useQuery({ queryKey: ['verificar', token], queryFn: () => api.checkMemberCard(token) });
  const v: CardCheck | null | undefined = q.data;
  return (
    <div className="stack gap-14" style={{ minHeight: '100dvh', padding: 'calc(var(--top) + 24px) 16px calc(40px + var(--bottom))' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 17, fontWeight: 700, padding: '0 4px' }}>
        <span style={{ width: 26, height: 26, borderRadius: 8, background: 'var(--tint)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="roles" size={16} strokeWidth={2.4} />
        </span>
        Rolê · conferir carteirinha
      </span>
      {q.isLoading && <Skeleton inset rows={2} />}
      {q.isFetched && !v && (
        <div className="empty enter" style={{ marginTop: 60 }}>
          <strong>Carteirinha não encontrada</strong>
          Este QR não é de nenhum membro.
        </div>
      )}
      {v && (
        <div className="card r18 p16 enter stack" style={{ alignItems: 'center', textAlign: 'center', gap: 10, paddingTop: 28, paddingBottom: 24 }}>
          <Avatar name={v.firstName} url={v.avatarUrl} size={88} />
          <strong style={{ fontSize: 24 }}>{v.firstName}</strong>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16 }}>
            <ClubBadge club={{ initials: v.clubInitials, badgeColor: v.badgeColor }} size={28} radius={8} fontSize={11} />
            {v.clubName}
          </span>
          <span
            role="status"
            style={{
              marginTop: 6,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 16px',
              borderRadius: 999,
              fontWeight: 700,
              fontSize: 16,
              color: '#fff',
              background: v.active ? 'var(--go)' : 'var(--red)'
            }}
          >
            <Icon name={v.active ? 'check' : 'close'} size={16} strokeWidth={3} />
            {v.active ? `${fmt.roleLabel(v.role)} ativo` : 'Não é mais membro'}
          </span>
          {v.active && sinceYear(v.memberSince) && <span className="muted" style={{ fontSize: 15 }}>No clube desde {sinceYear(v.memberSince)}</span>}
          <span className="muted" style={{ fontSize: 13, marginTop: 6 }}>Conferido agora, {fmt.time(new Date().toISOString())}</span>
        </div>
      )}
    </div>
  );
}
