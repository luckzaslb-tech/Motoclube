import { ageOn, fmt, formatPhone, type MemberCard } from '@role/core';
import { Icon } from './Icon';
import { Avatar, ErrorNote, Sheet, Skeleton } from './ui';
import { useRideCards } from '../lib/queries';

/** Vencida ou vencendo em 30 dias. */
const cnhState = (due: string | null, today = new Date()): 'ok' | 'vence' | 'vencida' | null => {
  if (!due) return null;
  const days = (Date.parse(`${due}T23:59:59`) - today.getTime()) / 86_400_000;
  return days < 0 ? 'vencida' : days <= 30 ? 'vence' : 'ok';
};

/** Uma ficha: tipo sanguíneo grande (é o que o socorro pergunta primeiro), contato com toque para ligar. */
export function CardRow({ m, sep, showCnh = true }: { m: MemberCard; sep?: boolean; showCnh?: boolean }) {
  const c = m.card;
  const cnh = showCnh ? cnhState(m.cnhDue) : null;
  return (
    <div className="list-item" style={{ alignItems: 'flex-start', boxShadow: sep ? 'inset 0 0.5px 0 var(--sep)' : undefined }}>
      <Avatar name={m.name} url={m.avatarUrl} size={38} style={{ marginTop: 12 }} />
      <span className="body" style={{ padding: '10px 16px 12px 0', alignItems: 'flex-start', boxShadow: 'none' }}>
        <span className="grow stack" style={{ gap: 3, minWidth: 0 }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>
            {m.name}
            {c?.birthDate ? <span className="muted" style={{ fontWeight: 400 }}> · {ageOn(c.birthDate)} anos</span> : null}
          </span>
          {!c && <span className="muted" style={{ fontSize: 14 }}>Ainda não preencheu a ficha</span>}
          {c?.health && <span style={{ fontSize: 14, lineHeight: 1.4, color: 'var(--red)' }}>{c.health}</span>}
          {c?.emergencyPhone && (
            <a href={`tel:${c.emergencyPhone}`} style={{ fontSize: 15, color: 'var(--tint)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Icon name="phone" size={15} />
              {c.emergencyName ? `${c.emergencyName}: ` : ''}
              {formatPhone(c.emergencyPhone)}
            </a>
          )}
          {c?.healthPlan && <span className="muted" style={{ fontSize: 13 }}>Plano: {c.healthPlan}</span>}
          {cnh && cnh !== 'ok' && (
            <span style={{ fontSize: 13, fontWeight: 600, color: cnh === 'vencida' ? 'var(--red)' : 'var(--maybe)' }}>
              CNH {cnh === 'vencida' ? 'vencida' : 'vence'} em {fmt.dayLabel(`${m.cnhDue}T12:00:00`).split(', ')[1]}
            </span>
          )}
        </span>
        <span
          aria-label={c?.bloodType ? `Tipo sanguíneo ${c.bloodType}` : 'Tipo sanguíneo não informado'}
          style={{
            minWidth: 46,
            height: 34,
            marginTop: 2,
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 16,
            fontWeight: 800,
            background: c?.bloodType ? 'var(--red)' : 'var(--fill)',
            color: c?.bloodType ? '#fff' : 'var(--label3)'
          }}
        >
          {c?.bloodType ?? '—'}
        </span>
      </span>
    </div>
  );
}

/** Fichas de quem vai no rolê, para quem organiza. */
export function RideCardsSheet({ rideId, title, onClose }: { rideId: string; title: string; onClose: () => void }) {
  const q = useRideCards(rideId, true);
  const list = q.data ?? [];
  const missing = list.filter((m) => !m.card?.bloodType || !m.card.emergencyPhone).length;
  return (
    <Sheet title="Fichas de emergência" onClose={onClose}>
      <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>
        Quem marcou Vou em {title}. Só quem organiza vê. Depois de aberta uma vez, a lista fica no celular para usar sem sinal.
      </p>
      {q.isLoading && <Skeleton hero={false} rows={3} />}
      <ErrorNote error={q.error} />
      {list.length > 0 && (
        <div className="card r16" style={{ maxHeight: '55dvh', overflowY: 'auto' }}>
          {list.map((m, i) => (
            <CardRow key={m.userId} m={m} sep={i > 0} showCnh={false} />
          ))}
        </div>
      )}
      {missing > 0 && (
        <p className="footnote" style={{ margin: 0 }}>
          {fmt.plural(missing, 'pessoa está', 'pessoas estão')} sem tipo sanguíneo ou contato de emergência. Cada um preenche em Perfil → Ficha de emergência.
        </p>
      )}
    </Sheet>
  );
}
