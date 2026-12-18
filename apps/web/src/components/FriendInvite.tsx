import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { appUrl } from '../lib/api';
import { copy, shareOrCopy } from '../lib/share';
import { Icon } from './Icon';
import { Sheet } from './ui';

export const friendInviteUrl = (token: string) => appUrl(`/amigos/convite/${token}`);

/** Link e QR do rolê entre amigos. Quem abre entra no rolê, sem precisar de clube. */
export function FriendInviteSheet({ title, token, onClose }: { title: string; token: string; onClose: () => void }) {
  const url = friendInviteUrl(token);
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
    <Sheet title="Chamar amigos" onClose={onClose}>
      <div className="card r18" style={{ padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <div
          role="img"
          aria-label={`QR code do convite para o rolê ${title}`}
          style={{ padding: 10, borderRadius: 14, background: '#fff', boxShadow: '0 0 0 0.5px var(--sep)', width: 176, height: 176 }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <span className="muted center" style={{ fontSize: 15, lineHeight: 1.4 }}>
          Quem abrir o link entra no {title}. Não precisa ser de clube, só ter conta no app.
        </span>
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
            const r = await shareOrCopy({ title, text: `Bora no rolê ${title}? Entra pelo link:`, url });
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
