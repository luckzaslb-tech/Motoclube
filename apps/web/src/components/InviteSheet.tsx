import type { Club } from '@role/core';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { appUrl } from '../lib/api';
import { copy, shareOrCopy } from '../lib/share';
import { Icon } from './Icon';
import { Sheet } from './ui';

export const inviteUrl = (code: string) => appUrl(`/convite/${code}`);

export function InviteSheet({ club, onClose }: { club: Club; onClose: () => void }) {
  const url = inviteUrl(club.inviteCode);
  const [svg, setSvg] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0B0B0C', light: '#FFFFFF' } }).then(setSvg);
  }, [url]);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <Sheet title="Convidar para o clube" onClose={onClose}>
      <div className="card r18" style={{ padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <div
          role="img"
          aria-label={`QR code do convite para ${club.name}`}
          style={{ padding: 10, borderRadius: 14, background: '#fff', boxShadow: '0 0 0 0.5px var(--sep)', width: 176, height: 176 }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <span className="muted" style={{ fontSize: 15 }}>Aponte a câmera ou use o código</span>
        <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: '0.24em' }}>{club.inviteCode}</span>
      </div>
      <div className="stats two" style={{ gap: 10 }}>
        <button className="btn card" onClick={async () => setCopied(await copy(url))} style={{ fontSize: 16, height: 52 }}>
          <Icon name="link" size={18} />
          {copied ? 'Copiado' : 'Copiar link'}
        </button>
        <button
          className="btn"
          style={{ fontSize: 16, height: 52 }}
          onClick={async () => {
            const r = await shareOrCopy({ title: club.name, text: `Entre no ${club.name} no Rolê. Código: ${club.inviteCode}`, url });
            if (r === 'copied') setCopied(true);
          }}
        >
          <Icon name="share" size={18} />
          Enviar
        </button>
      </div>
    </Sheet>
  );
}
