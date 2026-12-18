import { fmt } from '@role/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Avatar, ErrorNote, NavBar, Photo, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

/** Convite para um rolê entre amigos. Quem abre vê o roteiro e entra com um toque. */
export function ConviteRole() {
  const { token = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { session } = useSession();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const auto = useRef(false);
  const q = useQuery({ queryKey: ['friend-invite', token], queryFn: () => api.friendRidePreview(token) });
  const p = q.data;

  const join = async () => {
    if (!session) {
      nav(`/entrar?next=${encodeURIComponent(`/amigos/convite/${token}?entrar=1`)}`);
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const id = await api.joinFriendRide(token);
      await qc.invalidateQueries({ queryKey: ['friend-rides'] });
      nav(`/roles/${id}`, { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setJoining(false);
    }
  };

  // Voltou do login com ?entrar=1: entra direto.
  useEffect(() => {
    if (session && params.get('entrar') === '1' && p && !p.finished && !auto.current) {
      auto.current = true;
      void join();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, p]);

  return (
    <div className="page no-tabs" style={{ paddingBottom: 170, minHeight: '100dvh' }}>
      <NavBar solid left={<Link className="nav-link" to="/">Rolê</Link>} />
      {q.isLoading && <Skeleton inset rows={2} />}
      {q.isFetched && !p && (
        <div className="empty">
          <strong>Convite não encontrado</strong>
          Confira se o link está completo, ou peça um novo para quem organizou.
        </div>
      )}
      {p && (
        <div className="enter" style={{ paddingTop: 8 }}>
          <p style={{ margin: '0 20px 12px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: 'var(--label2)' }}>
            <Avatar name={p.organizer.firstName} url={p.organizer.avatarUrl} size={28} />
            <span>
              <strong style={{ color: 'var(--label)', fontWeight: 600 }}>{p.organizer.firstName}</strong> chamou você para um rolê
            </span>
          </p>
          <article className="inset" style={{ borderRadius: 24, overflow: 'hidden', background: 'var(--card)', boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.08)' }}>
            <div style={{ position: 'relative', height: 260 }}>
              <Photo url={p.coverUrl} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />
              <div className="gradient-bottom" style={{ height: 160, background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.65))' }} />
              <span className="chip white" style={{ position: 'absolute', left: 16, top: 16 }}>
                <Icon name="addPerson" size={14} />
                Rolê entre amigos
              </span>
              <div className="stack" style={{ position: 'absolute', left: 20, right: 20, bottom: 18, color: '#fff', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, letterSpacing: '0.03em', opacity: 0.9 }}>{fmt.rideKicker(p.startsAt)}</span>
                <h1 style={{ fontSize: 28, lineHeight: 1.08, fontWeight: 700, letterSpacing: '-0.02em' }}>{p.title}</h1>
              </div>
            </div>
            <div className="stack gap-8" style={{ padding: '16px 20px 20px' }}>
              <span style={{ fontSize: 16 }}>{p.route}</span>
              <span className="muted" style={{ fontSize: 15 }}>
                {fmt.km(p.km)} · {fmt.plural(p.going, 'pessoa vai', 'pessoas vão')}
              </span>
            </div>
          </article>
        </div>
      )}

      {p && (
        <div className="bottom-bar">
          {p.finished ? (
            <span className="center muted" style={{ fontSize: 15 }}>Esse rolê já terminou.</span>
          ) : (
            <>
              <button className="btn lg" onClick={join} disabled={joining}>
                {joining ? 'Entrando…' : 'Eu vou'}
              </button>
              <ErrorNote error={error} />
              <span className="center muted" style={{ fontSize: 13 }}>Não precisa ser de clube. Dá para mudar a resposta depois.</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
