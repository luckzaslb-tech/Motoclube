import { useState, type ReactNode } from 'react';
import { ErrorNote, Sheet } from './ui';

export interface SheetAction {
  label: string;
  danger?: boolean;
  onClick: () => void;
}

/** Lista de ações (menu "…"). */
export function ActionSheet({ title, actions, onClose }: { title: string; actions: SheetAction[]; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="card r16" style={{ background: 'var(--fill)' }}>
        {actions.map((a) => (
          <button key={a.label} className="row" style={{ height: 52, fontWeight: 600, color: a.danger ? 'var(--red)' : 'var(--tint)' }} onClick={a.onClick}>
            <span className="grow" style={{ textAlign: 'left' }}>{a.label}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** Confirmação de algo que não volta atrás. Mostra o erro do servidor sem fechar. */
export function ConfirmSheet({
  title,
  children,
  confirm,
  danger = true,
  onConfirm,
  onClose
}: {
  title: string;
  children: ReactNode;
  confirm: string;
  danger?: boolean;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>{children}</div>
      <ErrorNote error={error} />
      <button
        className="btn"
        disabled={busy}
        style={{ height: 52, background: danger ? 'var(--red)' : undefined }}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await onConfirm();
            onClose();
          } catch (e) {
            setError(e);
            setBusy(false);
          }
        }}
      >
        {busy ? 'Um instante…' : confirm}
      </button>
      <button className="link-btn tap" onClick={onClose}>
        Voltar
      </button>
    </Sheet>
  );
}

/** Editar um texto (legenda do post, comentário). */
export function TextSheet({
  title,
  initial,
  maxLength,
  required,
  onSave,
  onClose
}: {
  title: string;
  initial: string;
  maxLength: number;
  required?: boolean;
  onSave: (text: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const empty = !text.trim();
  return (
    <Sheet title={title} onClose={onClose}>
      <label htmlFor="sheet-text" className="visually-hidden">{title}</label>
      <textarea id="sheet-text" className="field" autoFocus maxLength={maxLength} value={text} onChange={(e) => setText(e.target.value)} />
      <ErrorNote error={error} />
      <button
        className="btn"
        style={{ height: 52 }}
        disabled={busy || (required && empty) || text === initial}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await onSave(text.trim());
            onClose();
          } catch (e) {
            setError(e);
            setBusy(false);
          }
        }}
      >
        {busy ? 'Salvando…' : 'Salvar'}
      </button>
    </Sheet>
  );
}
