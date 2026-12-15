import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

export function Aguardando() {
  const { pending } = useSession();
  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '40px 24px' }} className="enter">
      <div className="stack gap-10" style={{ alignItems: 'center', textAlign: 'center' }}>
        <span style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--fill)', color: 'var(--tint)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="clock" size={30} />
        </span>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 6 }}>Pedido enviado</h1>
        <p className="muted" style={{ fontSize: 16, lineHeight: 1.45 }}>
          Um diretor do {pending?.club.name ?? 'clube'} precisa aprovar sua entrada. Assim que aprovar, os rolês aparecem aqui.
        </p>
      </div>
      <div className="stack gap-8" style={{ marginTop: 32 }}>
        <button className="btn lg" onClick={() => window.location.reload()}>
          <Icon name="refresh" size={18} />
          Ver se já aprovaram
        </button>
        <Link className="link-btn tap" to="/convite">Entrar em outro clube</Link>
        <button className="link-btn tap" style={{ color: 'var(--label2)' }} onClick={() => api.signOut()}>
          Sair
        </button>
      </div>
    </div>
  );
}
