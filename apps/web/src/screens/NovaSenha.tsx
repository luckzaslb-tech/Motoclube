import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ErrorNote, Loading, NavBar } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

/** Aberta pelo link de "Esqueci a senha": o link já deixa a pessoa logada, aqui ela escolhe a senha. */
export function NovaSenha() {
  const { ready, session } = useSession();
  const nav = useNavigate();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (!ready) return <Loading />;
  if (!session) return <Navigate to="/entrar" replace />;

  const valid = password.length >= 6;
  const save = async () => {
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await api.updatePassword(password);
      nav('/', { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page no-tabs" style={{ minHeight: '100dvh' }}>
      <NavBar solid />
      <form
        className="pad stack gap-12 enter"
        style={{ paddingTop: 20 }}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.025em' }}>Escolha sua senha</h1>
        <p className="muted" style={{ fontSize: 16, lineHeight: 1.45, marginBottom: 8 }}>
          {session.email ? `Para ${session.email}. ` : ''}Daqui pra frente é só entrar com e-mail e senha.
        </p>
        <input type="email" autoComplete="username" value={session.email ?? ''} readOnly hidden />
        <label htmlFor="password" className="visually-hidden">Nova senha</label>
        <input
          id="password"
          className="field"
          type="password"
          autoComplete="new-password"
          placeholder="Nova senha (mínimo 6 caracteres)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit" className="btn lg" disabled={!valid || busy}>
          {busy ? 'Salvando…' : 'Salvar senha'}
        </button>
        <ErrorNote error={error} />
      </form>
    </div>
  );
}
