import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { PendingBills } from '../components/Bills';
import { Icon, type IconName } from '../components/Icon';
import { Chevron, NavBar } from '../components/ui';
import { useMotos, useProfile } from '../lib/queries';
import { useMe } from '../lib/session';
import { CreateClubSheet } from './CreateClubSheet';

/**
 * Aba "Clube" de quem ainda não está em nenhum clube. A garagem e o perfil já
 * funcionam; daqui a pessoa entra num clube (convite) ou cria o do grupo dela.
 */
export function SemClube() {
  const { me, club, pending } = useMe();
  const profile = useProfile(me);
  const motos = useMotos(me);
  const [creating, setCreating] = useState(false);
  if (club) return <Navigate to="/clube" replace />;

  const first = profile.data?.name.split(' ')[0];
  const hasMoto = (motos.data ?? []).length > 0;

  return (
    <div className="page">
      <NavBar title="Clube" />
      <h1 className="large-title">{first ? `Olá, ${first}` : 'Olá'}</h1>
      <p className="large-sub">Você ainda não está em nenhum clube.</p>

      <div className="enter stack">
        {pending && (
          <div className="card inset p16 stack" style={{ gap: 4, marginBottom: 12 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <Icon name="clock" size={18} color="var(--tint)" />
              Pedido enviado ao {pending.club.name}
            </span>
            <span className="muted" style={{ fontSize: 15, lineHeight: 1.4 }}>
              Assim que um diretor aprovar, os rolês e o feed do clube aparecem aqui. Enquanto isso, a garagem já é sua.
            </span>
          </div>
        )}

        <div className="pad" style={{ marginBottom: 12 }}>
          <PendingBills me={me} />
        </div>
        <div className="card inset">
          <Option to="/garagem" icon="garagem" title={hasMoto ? 'Sua garagem' : 'Cadastrar sua moto'} text="O app avisa troca de óleo, corrente, revisão e o vencimento do IPVA." />
          <Option to="/trajetos" icon="road" title="Seus trajetos" text="O caminho do dia a dia com km e gasto calculados pela estrada." />
          <Option to="/amigos" icon="addPerson" title="Rolê com os amigos" text="Monte o roteiro e chame a turma por link. Não precisa de clube." />
        </div>

        <h2 className="caption">Andar com um clube</h2>
        <div className="card inset">
          <Option to="/convite" icon="qr" title="Entrar num clube" text="Recebeu um link, um QR ou um código? Entre por aqui." />
          <button className="row" onClick={() => setCreating(true)} style={{ minHeight: 68, gap: 12, boxShadow: 'inset 0 0.5px 0 var(--sep)' }}>
            <span className="icon-tile"><Icon name="flag" size={18} strokeWidth={2} /></span>
            <span className="grow stack" style={{ gap: 2, padding: '10px 0', textAlign: 'left' }}>
              <span className="row-title">Criar o clube do seu grupo</span>
              <span className="row-sub">Você vira presidente e convida o pessoal.</span>
            </span>
            <Chevron />
          </button>
        </div>

        <h2 className="caption">O que o clube libera</h2>
        <div className="card inset p16 stack" style={{ gap: 12 }}>
          <Perk icon="roles" text="Rolês com roteiro, paradas, horários e quem vai." />
          <Perk icon="feed" text="Feed com as fotos e os relatos de cada viagem." />
          <Perk icon="trophy" text="Ranking de km do clube e mais conquistas." />
          <Perk icon="heart" text="Link para a família acompanhar você no rolê." />
        </div>
      </div>

      {creating && <CreateClubSheet onClose={() => setCreating(false)} />}
    </div>
  );
}

function Option({ to, icon, title, text }: { to: string; icon: IconName; title: string; text: string }) {
  return (
    <Link className="row" to={to} style={{ minHeight: 68, gap: 12 }}>
      <span className="icon-tile"><Icon name={icon} size={18} strokeWidth={2} /></span>
      <span className="grow stack" style={{ gap: 2, padding: '10px 0' }}>
        <span className="row-title">{title}</span>
        <span className="row-sub">{text}</span>
      </span>
      <Chevron />
    </Link>
  );
}

function Perk({ icon, text }: { icon: IconName; text: string }) {
  return (
    <span style={{ display: 'flex', alignItems: 'flex-start', gap: 12, fontSize: 15, lineHeight: 1.4 }}>
      <Icon name={icon} size={20} color="var(--tint)" />
      <span>{text}</span>
    </span>
  );
}
