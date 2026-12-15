import { useEffect, useRef, useState } from 'react';

// Leitura de QR com a API nativa do navegador (Chrome/Android). No iPhone a
// câmera do sistema já lê o QR e abre o link do convite.

interface Detector {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (o: { formats: string[] }) => Detector;
  }
}

export const canScanQr = () => typeof window !== 'undefined' && !!window.BarcodeDetector && !!navigator.mediaDevices?.getUserMedia;

export function QrScanner({ onResult, onCancel }: { onResult: (text: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let done = false;
    const Ctor = window.BarcodeDetector;
    if (!Ctor) return;
    const detector = new Ctor({ formats: ['qr_code'] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const v = video.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        const tick = async () => {
          if (done) return;
          try {
            const codes = await detector.detect(v);
            const first = codes[0];
            if (first) {
              done = true;
              onResult(first.rawValue);
              return;
            }
          } catch {
            /* quadro sem QR */
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        setError('Sem acesso à câmera. Digite o código.');
      }
    })();
    return () => {
      done = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult]);

  return (
    <div className="stack gap-12">
      <video ref={video} playsInline muted style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 18, background: '#000' }} />
      {error && <p className="error-text">{error}</p>}
      <button className="btn card" onClick={onCancel} style={{ height: 52, fontSize: 16 }}>
        Digitar o código
      </button>
    </div>
  );
}
