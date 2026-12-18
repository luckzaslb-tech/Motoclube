import { BLOOD_TYPES, formatPhone, medicalCardInput, type BloodType } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { BackLink, ErrorNote, NavBar } from '../components/ui';
import { api } from '../lib/api';
import { useMedicalCard } from '../lib/queries';
import { useMe } from '../lib/session';

const field = { textAlign: 'left', color: 'var(--label)' } as const;

/** Ficha de emergência do piloto: o que o socorro e a turma precisam saber num acidente. */
export function Ficha() {
  const { me, club } = useMe();
  const nav = useNavigate();
  const qc = useQueryClient();
  const card = useMedicalCard(me);
  const [blood, setBlood] = useState<BloodType | null>(null);
  const [health, setHealth] = useState('');
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [birth, setBirth] = useState('');
  const [plan, setPlan] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const c = card.data;
    if (!c) return;
    setBlood(c.bloodType);
    setHealth(c.health ?? '');
    setContact(c.emergencyName ?? '');
    setPhone(c.emergencyPhone ? formatPhone(c.emergencyPhone) : '');
    setBirth(c.birthDate ?? '');
    setPlan(c.healthPlan ?? '');
  }, [card.data]);

  const input = { bloodType: blood, health, emergencyName: contact, emergencyPhone: phone, birthDate: birth || null, healthPlan: plan };
  const check = medicalCardInput.safeParse(input);

  const save = async () => {
    if (!check.success) return setError(new Error(check.error.issues[0]?.message ?? 'Confira a ficha.'));
    setBusy(true);
    setError(null);
    try {
      await api.saveMedicalCard(input);
      await qc.invalidateQueries({ queryKey: ['medical-card', me] });
      nav('/perfil');
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <div className="page no-tabs">
      <NavBar
        solid
        title="Ficha de emergência"
        left={<BackLink to="/perfil" label="Perfil" />}
        right={
          <button className="btn pill" disabled={busy || card.isLoading} onClick={save} style={{ marginRight: 4 }}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        }
      />
      <div className="pad stack gap-12" style={{ paddingTop: 16 }}>
        <div className="card r16 p16" style={{ display: 'flex', gap: 12 }}>
          <span className="icon-tile" style={{ background: 'var(--red)', flexShrink: 0 }}>
            <Icon name="heart" size={18} />
          </span>
          <span className="muted" style={{ fontSize: 14, lineHeight: 1.45 }}>
            Num acidente, isso ajuda quem socorre. Quem vê: {club ? `a diretoria do ${club.club.name} e ` : ''}quem organiza um rolê em que você marcou Vou. Ninguém mais.
          </span>
        </div>

        <h2 className="caption tight">Tipo sanguíneo</h2>
        <div role="radiogroup" aria-label="Tipo sanguíneo" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {BLOOD_TYPES.map((t) => {
            const on = blood === t;
            return (
              <button
                key={t}
                role="radio"
                aria-checked={on}
                className="btn"
                onClick={() => setBlood(on ? null : t)}
                style={{ height: 46, fontSize: 17, fontWeight: 700, background: on ? 'var(--red)' : 'var(--card)', color: on ? '#fff' : 'var(--label)', boxShadow: on ? 'none' : 'inset 0 0 0 0.5px var(--sep)' }}
              >
                {t}
              </button>
            );
          })}
        </div>

        <h2 className="caption tight">Contato de emergência</h2>
        <div className="card r16">
          <label className="row" style={{ height: 52 }}>
            <span className="row-title" style={{ width: 96 }}>Nome</span>
            <input className="inline-input grow" style={field} value={contact} maxLength={60} placeholder="Ana (esposa)" onChange={(e) => setContact(e.target.value)} />
          </label>
          <label className="row" style={{ height: 52 }}>
            <span className="row-title" style={{ width: 96 }}>Telefone</span>
            <input className="inline-input grow" style={field} type="tel" inputMode="tel" autoComplete="off" value={phone} placeholder="(24) 99999-1234" onChange={(e) => setPhone(e.target.value)} onBlur={() => setPhone((p) => (p.replace(/\D/g, '').length >= 10 ? formatPhone(p.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')) : p))} />
          </label>
        </div>

        <h2 className="caption tight">Saúde</h2>
        <label htmlFor="saude" className="visually-hidden">Alergias, remédios e condições</label>
        <textarea id="saude" className="field" maxLength={300} value={health} placeholder="Alergias, remédios de uso contínuo, condições (diabetes, marcapasso...)" onChange={(e) => setHealth(e.target.value)} />
        <div className="card r16">
          <label className="row" style={{ height: 52 }}>
            <span className="row-title" style={{ width: 96 }}>Plano</span>
            <input className="inline-input grow" style={field} value={plan} maxLength={60} placeholder="Plano de saúde (opcional)" onChange={(e) => setPlan(e.target.value)} />
          </label>
          <label className="row" style={{ height: 52 }}>
            <span className="grow row-title">Nascimento</span>
            <input className="inline-input" type="date" value={birth} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setBirth(e.target.value)} />
          </label>
        </div>
        <p className="footnote" style={{ margin: '0 16px' }}>
          Tudo é opcional, mas o tipo sanguíneo e o contato são o que mais ajuda. A data de nascimento também entra na lista de aniversariantes que a diretoria vê.
        </p>
        <ErrorNote error={error} />
      </div>
    </div>
  );
}
