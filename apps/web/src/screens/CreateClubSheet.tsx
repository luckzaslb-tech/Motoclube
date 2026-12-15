import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ErrorNote, Sheet } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

export function CreateClubSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const { setClubId } = useSession();
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ok = name.trim().length >= 2 && /^[A-Z0-9]{4,8}$/.test(code);

  return (
    <Sheet title="Criar clube" onClose={onClose}>
      <p className="muted" style={{ fontSize: 15, lineHeight: 1.4 }}>
        Você vira presidente e pode convidar o pessoal pelo link ou pelo código.
      </p>
      <label className="visually-hidden" htmlFor="club-name">Nome do clube</label>
      <input id="club-name" className="field" placeholder="Nome do clube" value={name} onChange={(e) => setName(e.target.value)} />
      <label className="visually-hidden" htmlFor="club-city">Cidade</label>
      <input id="club-city" className="field" placeholder="Cidade, UF" value={city} onChange={(e) => setCity(e.target.value)} />
      <label htmlFor="club-code" className="muted" style={{ fontSize: 15, marginTop: 4 }}>
        Código do convite (4 a 8 letras ou números)
      </label>
      <input
        id="club-code"
        className="field code"
        placeholder="LOBOS7"
        maxLength={8}
        autoComplete="off"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
      />
      <ErrorNote error={error} />
      <button
        className="btn"
        disabled={!ok || busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const id = await api.createClub({ name, city: city.trim() || null, code });
            setClubId(id);
            await qc.invalidateQueries({ queryKey: ['memberships'] });
            nav('/clube', { replace: true });
          } catch (e) {
            setError(e);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Criando…' : 'Criar clube'}
      </button>
    </Sheet>
  );
}
