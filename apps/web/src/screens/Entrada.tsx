import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Photo } from '../components/ui';
import { useSession } from '../lib/session';
import { CreateClubSheet } from './CreateClubSheet';

const PAGES: Array<[string, string, string, string]> = [
  ['Os rolês do seu clube, num lugar só.', 'Combine a saída, veja quem confirmou e guarde as fotos de cada viagem.', 'group', '50% 40%'],
  ['Rota, paradas e quilometragem.', 'Monte o roteiro com as paradas e todo mundo sai sabendo o caminho.', 'curve', '50% 50%'],
  ['A família acompanha de casa.', 'Um link mostra por onde você passou no rolê, sem app e sem conta.', 'misty', '46% 60%'],
  ['Sua moto em dia, mesmo sem clube.', 'Óleo, corrente, revisão e IPVA: a garagem avisa antes de vencer.', 'lone', '50% 55%']
];

export function Entrada() {
  const { session } = useSession();
  const [page, setPage] = useState(0);
  const [k, setK] = useState(0);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setInterval(() => {
      setPage((p) => (p + 1) % PAGES.length);
      setK((x) => x + 1);
    }, 5000);
    return () => clearInterval(t);
  }, [page]);

  const go = (p: number) => {
    setPage(p);
    setK((x) => x + 1);
  };
  const current = PAGES[page] ?? PAGES[0]!;

  return (
    <div style={{ minHeight: '100dvh', position: 'relative', background: 'var(--card)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ position: 'relative', height: 'min(64dvh, 540px)', overflow: 'hidden', background: '#1C1C1E' }}>
        {PAGES.map(([, , img, pos], i) =>
          i === page ? <Photo key={`${i}-${k}`} className="fade" url={`/demo/${img}.jpg`} position={pos} style={{ position: 'absolute', inset: 0 }} /> : null
        )}
        <div className="gradient-top" style={{ height: 150, background: 'linear-gradient(rgba(0,0,0,0.42), rgba(0,0,0,0))' }} />
        <button onClick={() => go((page + 1) % PAGES.length)} aria-label="Ver a próxima imagem" style={{ position: 'absolute', inset: 0, border: 0, background: 'transparent' }} />
        <div style={{ position: 'absolute', left: 24, top: 'calc(var(--top) + 36px)', display: 'flex', alignItems: 'center', gap: 10, color: '#fff', pointerEvents: 'none' }}>
          <span style={{ width: 34, height: 34, borderRadius: 10, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="roles" size={20} strokeWidth={2.4} color="var(--tint)" />
          </span>
          <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>Rolê</span>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          marginTop: -32,
          position: 'relative',
          background: 'var(--card)',
          borderRadius: '28px 28px 0 0',
          padding: '26px 24px calc(28px + var(--bottom))',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        <div role="tablist" aria-label="Apresentação" style={{ display: 'flex', gap: 6, marginBottom: 18 }}>
          {PAGES.map((_, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={i === page}
              aria-label={`Página ${i + 1} de ${PAGES.length}`}
              onClick={() => go(i)}
              style={{
                width: i === page ? 24 : 8,
                height: 8,
                border: 0,
                borderRadius: 4,
                padding: 0,
                background: i === page ? 'var(--tint)' : 'var(--fill)',
                transition: 'width .3s cubic-bezier(.2,.8,.2,1), background .3s'
              }}
            />
          ))}
        </div>
        <h1 key={`t${k}`} className={k ? (k % 2 ? 'enter' : 'fade') : ''} style={{ fontSize: 30, lineHeight: 1.12, fontWeight: 700, letterSpacing: '-0.025em' }}>
          {current[0]}
        </h1>
        <p key={`p${k}`} className={k ? (k % 2 ? 'enter' : 'fade') : ''} style={{ marginTop: 10, fontSize: 16, lineHeight: 1.45, color: 'var(--label2)' }}>
          {current[1]}
        </p>
        <div style={{ flex: 1, minHeight: 24 }} />
        <Link className="btn lg" to="/convite">
          Entrar com um convite
        </Link>
        {session ? (
          <button className="link-btn tap" style={{ marginTop: 6 }} onClick={() => setCreating(true)}>
            Criar o clube do meu grupo
          </button>
        ) : (
          <>
            {/* Quem ainda não tem clube também usa: cria a conta e começa pela garagem. */}
            <Link className="btn lg card" to="/entrar?novo=1" style={{ marginTop: 10, color: 'var(--label)', boxShadow: 'inset 0 0 0 1px var(--sep)' }}>
              Criar minha conta
            </Link>
            <Link className="link-btn tap" to="/entrar" style={{ marginTop: 6 }}>
              Já tenho conta · Entrar
            </Link>
          </>
        )}
      </div>
      {creating && <CreateClubSheet onClose={() => setCreating(false)} />}
    </div>
  );
}
