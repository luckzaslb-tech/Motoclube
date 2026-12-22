import { fmt, type FamilyView } from '@role/core';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { RouteMap } from '../components/RouteMap';
import { Avatar, Faces, Skeleton } from '../components/ui';
import { api } from '../lib/api';

export function Familia() {
  const { token = '' } = useParams();
  const q = useQuery({ queryKey: ['familia', token], queryFn: () => api.familyView(token), refetchInterval: 60_000 });
  const v = q.data;

  return (
    <div className="stack gap-14" style={{ minHeight: '100dvh', padding: 'calc(var(--top) + 24px) 16px calc(40px + var(--bottom))' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em' }}>
          <span style={{ width: 26, height: 26, borderRadius: 8, background: 'var(--placa)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="roles" size={16} strokeWidth={2.4} />
          </span>
          Rolê
        </span>
        <span className="muted" style={{ fontSize: 13 }}>Página para a família</span>
      </div>

      {q.isLoading && <Skeleton inset rows={2} />}
      {q.isFetched && !v && <Gone title="Link não encontrado" text="Confira se o link está completo." />}
      {v?.state === 'expirado' && <Gone title={`O rolê ${v.ride.title} terminou`} text={`Este link parou de funcionar quando o rolê acabou. Para o próximo, ${v.rider.firstName} manda um link novo.`} />}
      {v && v.state !== 'expirado' && <Live v={v} refreshing={q.isFetching} refresh={() => q.refetch()} />}
    </div>
  );
}

function Gone({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty enter" style={{ marginTop: 60 }}>
      <strong>{title}</strong>
      {text}
    </div>
  );
}

function Live({ v, refresh, refreshing }: { v: FamilyView; refresh: () => void; refreshing: boolean }) {
  const name = v.rider.firstName;
  const checked = v.stops.filter((s) => s.checkedAt);
  const last = [...checked].sort((a, b) => (b.checkedAt ?? '').localeCompare(a.checkedAt ?? ''))[0];
  const total = Math.max(1, ...v.stops.map((s) => s.km));
  const nextStop = v.stops.find((s) => !s.checkedAt && (!last || s.km > last.km));
  const dest = v.stops.find((s) => s.kind === 'chegada');

  const headline =
    v.state === 'antes' ? `${name} vai para a estrada` : v.state === 'chegou' ? `${name} chegou em ${dest?.name ?? 'destino'}` : `${name} está na estrada`;
  const chip =
    v.state === 'antes'
      ? `Saída ${fmt.dayLabel(v.ride.startsAt).toLowerCase()} às ${fmt.time(v.ride.startsAt)}`
      : last
        ? `${last.kind === 'saida' ? 'Saiu' : 'Chegou em ' + last.name} · ${fmt.ago(last.checkedAt!)}`
        : 'Em movimento · sem check-in ainda';

  return (
    <>
      <div className="enter stack center" style={{ alignItems: 'center', gap: 8, padding: '18px 0 6px' }}>
        <Avatar name={name} url={v.rider.avatarUrl} size={84} style={{ boxShadow: '0 0 0 4px var(--card), 0 6px 20px rgba(0,0,0,0.12)' }} />
        <h1 style={{ marginTop: 8, fontSize: 26, lineHeight: 1.15, fontWeight: 700, letterSpacing: '-0.02em' }}>{headline}</h1>
        <p className="muted" style={{ fontSize: 16 }}>
          Rolê {v.ride.title}
          {v.ride.origin && dest ? ` · ${v.ride.origin.split(',').pop()?.trim()} a ${dest.name}` : ''}
        </p>
        <span key={v.lastUpdate ?? 'x'} className="chip go pop" style={{ marginTop: 4, height: 30, padding: '0 12px', borderRadius: 15, fontSize: 14 }}>
          <span className="dot" style={{ width: 8, height: 8, background: 'var(--go)' }} />
          {chip}
        </span>
      </div>

      <section aria-label="Por onde passou" style={{ borderRadius: 20, overflow: 'hidden' }}>
        <RouteMap
          stops={v.stops.map((s, i) => ({ ...s, position: i }))}
          label={`Rota do rolê ${v.ride.title}`}
          marker={v.state === 'antes' ? undefined : { fraction: (last?.km ?? 0) / total, avatar: v.rider.avatarUrl }}
        />
      </section>

      <section aria-label="Como está o rolê" className="card" style={{ padding: '6px 16px' }}>
        {v.stops.map((s, i) => {
          const done = !!s.checkedAt;
          const now = !done && s === nextStop && v.state === 'na-estrada';
          const title = s.kind === 'saida' ? (done ? `Saiu de ${s.name.split(',').pop()?.trim()}` : `Saída: ${s.name}`) : s.kind === 'chegada' ? `Chegada em ${s.name}` : s.name;
          return (
            <div key={s.id} style={{ display: 'flex', gap: 14 }}>
              <div className="tl-rail" style={{ width: 22 }}>
                <span className={`line top ${i === 0 ? 'hidden' : ''}`} style={{ height: 14 }} />
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    background: done ? 'var(--go)' : now ? 'var(--tint)' : 'var(--card)',
                    boxShadow: done ? 'none' : now ? '0 0 0 5px rgba(0,102,204,0.18)' : 'inset 0 0 0 2px var(--sep)'
                  }}
                >
                  {done && <Icon name="check" size={12} strokeWidth={3} />}
                </span>
                <span className={`line bottom ${i === v.stops.length - 1 ? 'hidden' : ''}`} />
              </div>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '11px 0 13px', minWidth: 0 }}>
                <span className="grow stack" style={{ gap: 2 }}>
                  <span style={{ fontSize: 16, fontWeight: done || now ? 600 : 400, color: done || now ? 'var(--label)' : 'var(--label2)' }}>{title}</span>
                  <span className="muted" style={{ fontSize: 13 }}>{done ? 'Check-in' : now ? 'Próxima parada · previsto' : 'Previsto'} · km {s.km}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 600, color: done || now ? 'var(--label)' : 'var(--label2)' }}>{done ? fmt.time(s.checkedAt!) : s.time}</span>
              </div>
            </div>
          );
        })}
      </section>

      {v.companions.count > 0 && (
        <section aria-label="Grupo" className="card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <Faces size={32} overlap={10} people={v.companions.avatars.map((url) => ({ name: '', url }))} />
          <span style={{ fontSize: 15, lineHeight: 1.35 }}>
            Com mais {fmt.plural(v.companions.count, 'piloto', 'pilotos')} do <strong style={{ fontWeight: 600 }}>{v.clubName}</strong>
          </span>
        </section>
      )}

      <button className="btn" style={{ height: 52 }} onClick={refresh} disabled={refreshing}>
        <Icon name="refresh" size={18} />
        {refreshing ? 'Atualizando…' : 'Atualizar'}
      </button>
      <p className="center muted" style={{ margin: '2px 8px 0', fontSize: 13, lineHeight: 1.5 }}>
        Aqui aparecem o roteiro e as paradas em que {name} marcou que chegou. O link para de funcionar quando o rolê termina. Não precisa de app nem de conta.
      </p>
    </>
  );
}
