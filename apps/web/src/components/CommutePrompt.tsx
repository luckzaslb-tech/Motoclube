import { commuteDayLabel, fmt, type Moto } from '@role/core';
import { useEffect, useState } from 'react';
import { useAnswerCommute, usePendingCommutes } from '../lib/queries';
import { Icon } from './Icon';
import { ErrorNote } from './ui';

/** "Fez o trajeto hoje?": uma pergunta por vez, a mais recente primeiro. */
export function CommutePrompt({ me, motos }: { me: string; motos: Moto[] }) {
  const pending = usePendingCommutes(me);
  const answer = useAnswerCommute(me);
  const [done, setDone] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const first = pending[0];

  // A confirmação fica uns segundos e sai sozinha.
  useEffect(() => {
    if (!done) return;
    setLeaving(false);
    const out = setTimeout(() => setLeaving(true), 4000);
    const gone = setTimeout(() => setDone(null), 4350);
    return () => {
      clearTimeout(out);
      clearTimeout(gone);
    };
  }, [done]);

  if (!first) {
    return done ? (
      <div className={`card inset ask fade ask-done ${leaving ? 'leaving' : ''}`} role="status">
        <Icon name="check" size={20} color="var(--go)" />
        <span className="grow">{done}</span>
      </div>
    ) : null;
  }
  const { commute: c, date } = first;
  const moto = motos.find((m) => m.id === c.motoId);
  const reply = (yes: boolean) =>
    answer.mutate(
      { commuteId: c.id, date, done: yes },
      { onSuccess: () => setDone(yes ? `${fmt.number(c.kmPerDay)} km somados no odômetro${moto ? ` da ${moto.nickname ?? moto.model}` : ''}.` : 'Anotado: sem trajeto nesse dia.') }
    );
  return (
    <div key={`${c.id}${date}`} className="card inset ask fade" role="group" aria-label="Confirmar trajeto">
      <span className="grow stack" style={{ gap: 1 }}>
        <b>Rodou {commuteDayLabel(date)}?</b>
        <span className="row-sub">
          {c.name}, {fmt.number(c.kmPerDay)} km{pending.length > 1 ? `. Mais ${pending.length - 1} sem resposta` : ''}
        </span>
      </span>
      <button className="btn sm fill" disabled={answer.isPending} onClick={() => reply(false)}>Não</button>
      <button className="btn sm" disabled={answer.isPending} onClick={() => reply(true)}>
        <Icon name="check" size={16} />
        Rodei
      </button>
      <ErrorNote error={answer.error} />
    </div>
  );
}
