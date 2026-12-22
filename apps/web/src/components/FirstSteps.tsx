import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCommutes, useMemberMap, useMotos, useRides } from '../lib/queries';
import { useClub } from '../lib/session';
import { Icon, type IconName } from './Icon';

const HIDDEN = (me: string) => `role.passos.ocultos.${me}`;

/**
 * Primeiros passos para quem acabou de chegar: foto, moto, confirmar um rolê
 * e o trajeto do dia a dia. Some quando tudo estiver feito ou se a pessoa
 * fechar.
 */
export function FirstSteps() {
  const { clubId, me } = useClub();
  const { map } = useMemberMap(clubId);
  const motos = useMotos(me);
  const rides = useRides(clubId);
  const commutes = useCommutes(me);
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN(me)) === '1');
  const ready = motos.isSuccess && rides.isSuccess && commutes.isSuccess && map.size > 0;
  if (hidden || !ready) return null;

  const steps: Array<{ done: boolean; icon: IconName; title: string; text: string; to: string }> = [
    { done: !!map.get(me)?.profile.avatarUrl, icon: 'camera', title: 'Colocar sua foto', text: 'Para o pessoal te reconhecer na estrada.', to: '/perfil/editar' },
    { done: (motos.data ?? []).length > 0, icon: 'garagem', title: 'Cadastrar sua moto', text: 'A garagem avisa óleo, corrente e IPVA.', to: '/garagem' },
    { done: (rides.data ?? []).some((r) => r.rsvps.some((x) => x.userId === me)), icon: 'roles', title: 'Confirmar um rolê', text: 'Diga se vai no próximo.', to: '/roles' },
    { done: (commutes.data ?? []).length > 0, icon: 'road', title: 'Trajeto do dia a dia', text: 'Opcional: soma os km no odômetro.', to: '/trajetos' }
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  const hide = () => {
    localStorage.setItem(HIDDEN(me), '1');
    setHidden(true);
  };

  return (
    <section className="card r18 first-steps" aria-label="Primeiros passos">
      <header>
        <span className="stack" style={{ gap: 2 }}>
          <b>Primeiros passos</b>
          <span className="row-sub">{doneCount} de {steps.length} feitos</span>
        </span>
        <button className="nav-link tap" onClick={hide}>Ocultar</button>
      </header>
      <div className="xp" aria-hidden="true" style={{ margin: '0 16px 4px' }}>
        <span style={{ width: `${Math.max((doneCount / steps.length) * 100, 4)}%` }} />
      </div>
      {steps.map((s) =>
        s.done ? (
          <div key={s.title} className="row step done">
            <span className="step-ico"><Icon name="check" size={14} strokeWidth={3} /></span>
            <span className="grow row-title">{s.title}</span>
          </div>
        ) : (
          <Link key={s.title} to={s.to} className="row step">
            <span className="step-ico todo"><Icon name={s.icon} size={16} strokeWidth={2} /></span>
            <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">{s.title}</span>
              <span className="row-sub">{s.text}</span>
            </span>
            <Icon name="chevron" size={14} color="var(--label3)" />
          </Link>
        )
      )}
    </section>
  );
}
