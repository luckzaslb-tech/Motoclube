import type { RideWithRsvps, RsvpStatus } from '@role/core';
import { useState } from 'react';
import { useRsvp } from '../lib/queries';
import { Icon } from './Icon';
import { ActionSheet } from './Sheets';

const LABEL: Record<RsvpStatus, string> = { vou: 'Você vai', talvez: 'Talvez', nao: 'Não vai' };

/**
 * "Vou" com um toque. Depois de responder, tocar abre as três opções: mudar de
 * ideia é uma escolha, nunca um segundo toque sem querer.
 */
export function RsvpButton({ ride, me, clubId, block }: { ride: RideWithRsvps; me: string; clubId: string; block?: boolean }) {
  const rsvp = useRsvp(ride.id, clubId);
  const [open, setOpen] = useState(false);
  const mine = rsvp.isPending ? rsvp.variables : ride.rsvps.find((r) => r.userId === me)?.status;
  const pick = (s: RsvpStatus) => {
    setOpen(false);
    if (s !== mine) {
      if (s === 'vou') navigator.vibrate?.(12);
      rsvp.mutate(s);
    }
  };
  return (
    <>
      <button
        key={mine ?? 'sem'}
        className={`btn md ${block ? 'block' : ''} ${mine === 'vou' ? 'going pop' : mine ? 'fill' : ''}`}
        style={{ padding: '0 20px', flexShrink: 0 }}
        aria-haspopup={mine ? 'dialog' : undefined}
        onClick={() => (mine ? setOpen(true) : pick('vou'))}
      >
        {mine === 'vou' && <Icon name="check" size={17} />}
        {mine ? LABEL[mine] : 'Vou'}
      </button>
      {open && (
        <ActionSheet
          title={ride.title}
          onClose={() => setOpen(false)}
          actions={(['vou', 'talvez', 'nao'] as const).map((s) => ({ label: `${{ vou: 'Vou', talvez: 'Talvez', nao: 'Não vou' }[s]}${s === mine ? ' (sua resposta)' : ''}`, onClick: () => pick(s) }))}
        />
      )}
    </>
  );
}
