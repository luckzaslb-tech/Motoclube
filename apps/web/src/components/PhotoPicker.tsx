import { useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { resizeImage } from '../lib/image';

type Folder = 'avatars' | 'motos' | 'rides' | 'posts' | 'stops';

/** Botão que abre a câmera/galeria, reduz a foto e envia. Devolve a URL. */
export function PhotoPicker({
  folder,
  onUploaded,
  children,
  className,
  style,
  multiple,
  ariaLabel
}: {
  folder: Folder;
  onUploaded: (urls: string[]) => void;
  children: (busy: boolean) => ReactNode;
  className?: string;
  style?: React.CSSProperties;
  multiple?: boolean;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button type="button" className={className} style={style} aria-label={ariaLabel} disabled={busy} onClick={() => ref.current?.click()}>
        {children(busy)}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple={multiple}
        hidden
        onChange={async (e) => {
          const files = [...(e.currentTarget.files ?? [])].slice(0, 10);
          e.currentTarget.value = '';
          if (!files.length) return;
          setBusy(true);
          setError(null);
          try {
            const urls: string[] = [];
            for (const f of files) urls.push(await api.uploadPhoto(await resizeImage(f), folder));
            onUploaded(urls);
          } catch (err) {
            setError((err as Error).message || 'Não deu para enviar a foto.');
          } finally {
            setBusy(false);
          }
        }}
      />
      {error && (
        <span className="error-text" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
