import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Avatar, BackLink, ErrorNote, NavBar } from '../components/ui';
import { api, appUrl, demo } from '../lib/api';
import { useSession } from '../lib/session';

const DEMO_PEOPLE: Array<[string, string, string, string]> = [
  ['rafael', 'Rafael Moreira', '/demo/rafael.jpg', 'Diretor'],
  ['marcos', 'Marcos Lima', '/demo/marcos.jpg', 'Presidente'],
  ['juliana', 'Juliana Alves', '/demo/juliana.jpg', 'Membro']
];

export function Login() {
  const [params] = useSearchParams();
  const next = params.get('next') || '/';
  const isNew = params.get('novo') === '1';
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const redirect = appUrl(next);
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());
  const { session } = useSession();

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  if (session) return <Navigate to={next} replace />;

  return (
    <div className="page no-tabs" style={{ minHeight: '100dvh' }}>
      <NavBar solid left={<BackLink to="/boas-vindas" label="Voltar" />} />
      <div className="pad stack gap-12 enter" style={{ paddingTop: 20 }}>
        <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.025em' }}>{isNew ? 'Criar conta' : 'Entrar'}</h1>
        <p className="muted" style={{ fontSize: 16, lineHeight: 1.45, marginBottom: 8 }}>
          {sent ? `Mandamos um link para ${email.trim()}. Abra o e-mail neste celular para entrar.` : isNew
            ? 'Sem senha e sem precisar de clube: use seu e-mail ou o Google. Você começa pela garagem e entra num clube quando quiser.'
            : 'Sem senha: você recebe um link por e-mail ou entra com o Google. Se for a primeira vez, a conta é criada na hora.'}
        </p>

        {!sent && (
          <>
            <label htmlFor="email" className="visually-hidden">E-mail</label>
            <input
              id="email"
              className="field"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="seu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && valid && run(async () => { await api.signInWithEmail(email.trim(), redirect); setSent(!demo); })}
            />
            <button
              className="btn lg"
              disabled={!valid || busy}
              onClick={() => run(async () => { await api.signInWithEmail(email.trim(), redirect); setSent(!demo); })}
            >
              <Icon name="mail" size={20} />
              {busy ? 'Enviando…' : 'Receber link por e-mail'}
            </button>
            <button className="btn lg card" style={{ color: 'var(--label)' }} disabled={busy} onClick={() => run(() => api.signInWithGoogle(redirect))}>
              <Icon name="google" size={20} />
              Continuar com o Google
            </button>
          </>
        )}
        {sent && (
          <button className="link-btn tap" onClick={() => setSent(false)}>
            Usar outro e-mail
          </button>
        )}
        <ErrorNote error={error} />

        {demo && (
          <section className="stack gap-8" style={{ marginTop: 24 }}>
            <h2 className="caption" style={{ margin: '0 16px' }}>Modo demo · entrar como</h2>
            <div className="card r16">
              {DEMO_PEOPLE.map(([id, name, url, role]) => (
                <button key={id} className="row" onClick={() => demo?.signInAs(id)}>
                  <Avatar name={name} url={url} size={32} />
                  <span className="grow row-title">{name}</span>
                  <span className="value">{role}</span>
                </button>
              ))}
            </div>
            <p className="footnote" style={{ margin: '0 16px' }}>
              Sem Supabase configurado, tudo fica salvo só neste aparelho. Um e-mail novo entra como alguém sem clube.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
