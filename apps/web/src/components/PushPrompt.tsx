import { useEffect, useState } from 'react';
import { enableReminders, notificationState, pushAvailable, remindersOn } from '../lib/notify';
import { Icon } from './Icon';

const DISMISSED = 'role.avisos.dispensado';

/**
 * Convite para ligar os avisos do clube, até a pessoa ligar ou dispensar.
 * Só aparece com servidor de push: sem ele, não há aviso de rolê para mandar.
 */
export function PushPrompt() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pushAvailable() || notificationState() === 'denied' || localStorage.getItem(DISMISSED)) return;
    void remindersOn().then((on) => setShow(!on));
  }, []);

  if (!show) return null;
  const dismiss = () => {
    localStorage.setItem(DISMISSED, '1');
    setShow(false);
  };
  const turnOn = async () => {
    setBusy(true);
    try {
      await enableReminders();
      setShow(!(await remindersOn()) && notificationState() !== 'denied');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Ligar avisos" className="card r18 p16 stack" style={{ gap: 10, marginTop: 12 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span className="icon-tile" style={{ background: 'var(--tint)', flexShrink: 0 }}>
          <Icon name="bell" size={18} strokeWidth={2} />
        </span>
        <span className="stack" style={{ gap: 2 }}>
          <strong style={{ fontSize: 16 }}>Saiba na hora quando marcarem rolê</strong>
          <span className="muted" style={{ fontSize: 14, lineHeight: 1.4 }}>
            Aviso no celular de rolê novo, mudança de data, cancelamento e 2 h antes da saída. Dá para escolher em Perfil → Ajustes.
          </span>
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn sm grow" disabled={busy} onClick={() => void turnOn()}>
          Ligar avisos
        </button>
        <button className="btn sm fill" onClick={dismiss}>
          Agora não
        </button>
      </div>
    </section>
  );
}
