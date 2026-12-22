import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Avatar, BackLink, ErrorNote, NavBar } from '../components/ui';
import { api, appUrl, demo } from '../lib/api';
import { useSession } from '../lib/session';

const DEMO_PEOPLE: Array<[string, string, string, string]> = [
  ['rafael', 'Rafael Moreira', '/demo/rafael.jpg', 'Diretor'],
  ['marcos', 'Marcos Lima', '/demo/marcos.jpg', 'Presidente'],
  ['juliana', 'Juliana Alves', '/demo/juliana.jpg', 'Membro']
];

type Mode = 'entrar' | 'criar' | 'esqueci';

export function Login() {
  const [params] = useSearchParams();
  const next = params.get('next') || '/';
  const [mode, setMode] = useState<Mode>(params.get('novo') === '1' ? 'criar' : 'entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const redirect = appUrl(next);
  const mail = email.trim();
  const validEmail = /^\S+@\S+\.\S+$/.test(mail);
  const valid = validEmail && (mode === 'esqueci' || password.length >= 6);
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

  const submit = () =>
    valid &&
    run(async () => {
      if (mode === 'entrar') {
        await api.signInWithPassword(mail, password);
      } else if (mode === 'criar') {
        const { needsConfirmation } = await api.signUpWithPassword(mail, password, redirect);
        if (needsConfirmation) setSent(`Mandamos um link de confirmação para ${mail}. Confirme só esta vez; depois é só entrar com e-mail e senha.`);
      } else {
        await api.sendPasswordReset(mail, appUrl('/nova-senha'));
        setSent(`Mandamos um link para ${mail}. Abra e escolha sua senha.`);
      }
    });

  const switchMode = (m: Mode) => {
    setMode(m);
    setSent(null);
    setError(null);
  };

  if (session) return <Navigate to={next} replace />;

  const title = mode === 'criar' ? 'Criar conta' : mode === 'esqueci' ? 'Criar ou trocar senha' : 'Entrar';
  const intro =
    mode === 'criar'
      ? 'Escolha uma senha. Confirmamos seu e-mail só uma vez; depois é só entrar. Não precisa de clube: você começa pela garagem.'
      : mode === 'esqueci'
        ? 'Mandamos um link para o seu e-mail. Serve também se você só entrava pelo link e ainda não tem senha.'
        : 'Entre com seu e-mail e senha, ou com o Google.';
  const action = mode === 'criar' ? 'Criar conta' : mode === 'esqueci' ? 'Mandar link' : 'Entrar';

  return (
    <div className="page no-tabs" style={{ minHeight: '100dvh' }}>
      <NavBar solid left={<BackLink to="/boas-vindas" label="Voltar" />} />
      <div className="pad stack gap-12 enter" style={{ paddingTop: 20 }}>
        <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.025em' }}>{title}</h1>
        <p className="muted" style={{ fontSize: 16, lineHeight: 1.45, marginBottom: 8 }}>{sent ?? intro}</p>

        {!sent && (
          <form
            className="stack gap-12"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <label htmlFor="email" className="visually-hidden">E-mail</label>
            <input
              id="email"
              className="field"
              type="email"
              inputMode="email"
              autoComplete={mode === 'criar' ? 'email' : 'username'}
              placeholder="seu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {mode !== 'esqueci' && (
              <>
                <label htmlFor="password" className="visually-hidden">Senha</label>
                <input
                  id="password"
                  className="field"
                  type="password"
                  autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
                  placeholder={mode === 'criar' ? 'Senha (mínimo 6 caracteres)' : 'Senha'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </>
            )}
            <button type="submit" className="btn lg" disabled={!valid || busy}>
              <Icon name="mail" size={20} />
              {busy ? 'Aguarde…' : action}
            </button>
          </form>
        )}

        {!sent && mode !== 'esqueci' && (
          <button className="btn lg card" style={{ color: 'var(--label)' }} disabled={busy} onClick={() => run(() => api.signInWithGoogle(redirect))}>
            <Icon name="google" size={20} />
            Continuar com o Google
          </button>
        )}

        <div className="stack" style={{ gap: 4, alignItems: 'center' }}>
          {mode === 'entrar' && !sent && (
            <button className="link-btn tap" onClick={() => switchMode('esqueci')}>Esqueci a senha / ainda não tenho senha</button>
          )}
          {mode !== 'criar' && (
            <button className="link-btn tap" onClick={() => switchMode('criar')}>Não tenho conta: criar agora</button>
          )}
          {mode !== 'entrar' && (
            <button className="link-btn tap" onClick={() => switchMode('entrar')}>Já tenho conta: entrar</button>
          )}
        </div>
        <ErrorNote error={error} />
        <Link className="footnote muted" to="/privacidade" style={{ textAlign: 'center' }}>Política de privacidade</Link>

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
