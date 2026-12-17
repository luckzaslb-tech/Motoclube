import { fmt } from '@role/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { QrScanner, canScanQr } from '../components/QrScanner';
import { Avatar, BackLink, CalBadge, Chevron, ErrorNote, Faces, Skeleton, NavBar, Photo, Sheet } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

export function Convite() {
  const { code: param } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { session, setClubId } = useSession();
  const code = (param ?? '').toUpperCase();
  const [codeOpen, setCodeOpen] = useState(!code);
  const [typed, setTyped] = useState('');
  const [scanning, setScanning] = useState(false);
  const [joining, setJoining] = useState(false);
  const [result, setResult] = useState<'ativo' | 'pendente' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const autoJoined = useRef(false);

  const preview = useQuery({ queryKey: ['invite', code], queryFn: () => api.invitePreview(code), enabled: !!code });

  const join = async () => {
    if (!session) {
      nav(`/entrar?next=${encodeURIComponent(`/convite/${code}?entrar=1`)}`);
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const r = await api.joinClub(code);
      setResult(r.status);
      if (r.status === 'ativo') setClubId(r.clubId);
      await qc.invalidateQueries({ queryKey: ['memberships'] });
    } catch (e) {
      setError(e);
    } finally {
      setJoining(false);
    }
  };

  // Voltou do login com ?entrar=1: entra direto.
  useEffect(() => {
    if (session && params.get('entrar') === '1' && preview.data && !autoJoined.current) {
      autoJoined.current = true;
      void join();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, preview.data]);

  const openCode = (c: string) => {
    const clean = c.trim().toUpperCase();
    // Aceita o código ou o link inteiro do convite.
    const m = clean.match(/CONVITE\/([A-Z0-9]{4,8})/) ?? clean.match(/^([A-Z0-9]{4,8})$/);
    if (m?.[1]) {
      setCodeOpen(false);
      setScanning(false);
      nav(`/convite/${m[1]}`, { replace: true });
    } else setError(new Error('Esse código não parece de um clube.'));
  };

  const p = preview.data;
  const others = p ? Math.max(0, p.memberCount - p.memberPreview.slice(0, 2).length) : 0;

  return (
    <div className="page no-tabs" style={{ paddingBottom: 170, minHeight: '100dvh' }}>
      <NavBar solid left={<BackLink to="/boas-vindas" label="Voltar" />} />

      {code && preview.isLoading && <Skeleton inset rows={2} />}
      {code && preview.isFetched && !p && (
        <div className="empty">
          <strong>Convite não encontrado</strong>
          Confira o código com quem administra o clube.
        </div>
      )}

      {p && (
        <div className="enter" style={{ paddingTop: 8 }}>
          {p.inviter && (
            <p style={{ margin: '0 20px 12px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: 'var(--label2)' }}>
              <Avatar name={p.inviter.name} url={p.inviter.avatarUrl} size={28} />
              <span>
                <strong style={{ color: 'var(--label)', fontWeight: 600 }}>{p.inviter.name}</strong> convidou você
              </span>
            </p>
          )}
          <article className="inset" style={{ borderRadius: 24, overflow: 'hidden', background: 'var(--card)', boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.08)' }}>
            <div style={{ position: 'relative', height: 300 }}>
              <Photo url={p.club.coverUrl} position="50% 62%" style={{ position: 'absolute', inset: 0 }} />
              <div className="gradient-bottom" style={{ height: 170, background: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.62))' }} />
              <span className="chip white" style={{ position: 'absolute', left: 16, top: 16, height: 28, padding: '0 12px', borderRadius: 14 }}>
                <Icon name="mail" size={14} />
                Convite para o clube
              </span>
              <div style={{ position: 'absolute', left: 20, right: 20, bottom: 18, color: '#fff', display: 'flex', alignItems: 'flex-end', gap: 14 }}>
                <span style={{ width: 56, height: 56, borderRadius: 16, background: p.club.badgeColor ?? '#fff', color: p.club.badgeColor ? '#fff' : '#0B0B0C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, fontWeight: 700, flexShrink: 0 }}>
                  {p.club.initials}
                </span>
                <div className="stack" style={{ gap: 3, minWidth: 0 }}>
                  <h1 style={{ fontSize: 26, lineHeight: 1.1, fontWeight: 700, letterSpacing: '-0.02em' }}>{p.club.name}</h1>
                  <span style={{ fontSize: 15, color: 'rgba(255,255,255,0.86)' }}>
                    {[p.club.city, p.club.foundedYear && `desde ${p.club.foundedYear}`].filter(Boolean).join(' · ')}
                  </span>
                </div>
              </div>
            </div>
            <div className="stack gap-16" style={{ padding: '16px 20px 20px' }}>
              {p.club.description && <p style={{ fontSize: 16, lineHeight: 1.45, color: 'var(--label2)' }}>{p.club.description}</p>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Faces people={p.memberPreview.map((m) => ({ name: m.firstName, url: m.avatarUrl }))} size={32} overlap={10} />
                <span className="muted" style={{ fontSize: 15 }}>
                  {p.memberPreview.length >= 2
                    ? `${p.memberPreview[0]?.firstName}, ${p.memberPreview[1]?.firstName} e mais ${others} membros`
                    : fmt.plural(p.memberCount, 'membro', 'membros')}
                </span>
              </div>
              {p.nextRide && (
                <>
                  <div className="hr" />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <CalBadge iso={p.nextRide.startsAt} />
                    <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                      <span className="muted" style={{ fontSize: 13 }}>Próximo rolê</span>
                      <span style={{ fontSize: 16, fontWeight: 600 }}>{p.nextRide.title}</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </article>
        </div>
      )}

      <button className="row card r14" onClick={() => setCodeOpen(true)} style={{ margin: '16px 16px 0', width: 'calc(100% - 32px)', borderRadius: 14 }}>
        <Icon name="qr" size={22} color="var(--tint)" />
        <span className="grow">{code ? 'Tenho outro código ou QR' : 'Tenho um código ou QR do clube'}</span>
        <Chevron />
      </button>

      {code && p && (
        <div className="bottom-bar">
          {!result && (
            <>
              <button className="btn lg" onClick={join} disabled={joining}>
                {joining ? 'Entrando…' : 'Entrar no clube'}
              </button>
              <ErrorNote error={error} />
              <span className="center muted" style={{ fontSize: 13 }}>De graça para membros. Quem paga é o clube.</span>
            </>
          )}
          {result === 'ativo' && (
            <>
              <div className="pop" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 24, fontSize: 15, fontWeight: 600, color: 'var(--go)' }}>
                <Icon name="check" size={18} />
                Você entrou no {p.club.name}
              </div>
              <Link className="btn lg" to="/clube">Abrir o clube</Link>
            </>
          )}
          {result === 'pendente' && (
            <>
              <div className="pop center" style={{ fontSize: 15, fontWeight: 600, color: 'var(--go)' }}>Pedido enviado</div>
              <span className="center muted" style={{ fontSize: 14, lineHeight: 1.4 }}>Um diretor do {p.club.name} precisa aprovar. Você recebe acesso assim que ele aprovar.</span>
              <Link className="btn lg fill" to="/">Ok</Link>
            </>
          )}
        </div>
      )}

      {codeOpen && (
        <Sheet title="Código do clube" onClose={() => setCodeOpen(false)}>
          {scanning ? (
            <QrScanner onResult={openCode} onCancel={() => setScanning(false)} />
          ) : (
            <>
              <label htmlFor="code" className="muted" style={{ fontSize: 15, lineHeight: 1.4 }}>
                Peça o código para quem administra o clube.
              </label>
              <input
                id="code"
                className="field code"
                value={typed}
                maxLength={8}
                autoComplete="off"
                placeholder="LOBOS7"
                onChange={(e) => setTyped(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && typed.length >= 4 && openCode(typed)}
              />
              <ErrorNote error={error} />
              <button className="btn" disabled={typed.length < 4} onClick={() => openCode(typed)} style={{ height: 52 }}>
                Continuar
              </button>
              {canScanQr() ? (
                <button className="btn card" onClick={() => setScanning(true)} style={{ height: 52, fontSize: 16 }}>
                  <Icon name="camera" size={20} />
                  Escanear QR code
                </button>
              ) : (
                <p className="center muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
                  Tem o QR code? Aponte a câmera do celular para ele: o convite abre aqui.
                </p>
              )}
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}
