import { MOTO_COLORS, MOTO_STYLES, type Moto, type MotoStyle } from '@role/core';
import { useState } from 'react';
import { api } from '../lib/api';
import { useRefreshGarage } from '../lib/queries';
import { useMe } from '../lib/session';
import { Icon } from './Icon';
import { PhotoPicker } from './PhotoPicker';
import { ErrorNote, Photo, Sheet } from './ui';

const digits = (s: string, max: number) => s.replace(/\D/g, '').slice(0, max);

/** Cadastrar ou editar uma moto da garagem. */
export function MotoSheet({ moto, count, onClose, onCreated }: { moto: Moto | null; count: number; onClose: () => void; onCreated?: (id: string) => void }) {
  const { me, clubId } = useMe();
  const [model, setModel] = useState(moto?.model ?? '');
  const [nickname, setNickname] = useState(moto?.nickname ?? '');
  const [year, setYear] = useState(moto?.year ? String(moto.year) : '');
  const [odo, setOdo] = useState(moto?.odometerKm != null ? String(moto.odometerKm) : '');
  const [style, setStyle] = useState<MotoStyle | null>(moto?.style ?? null);
  const [color, setColor] = useState<string | null>(moto?.color ?? null);
  const [photo, setPhoto] = useState<string | null>(moto?.photoUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const refresh = useRefreshGarage(me, clubId);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
      onClose();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const saved = await api.saveMoto({
        id: moto?.id ?? null,
        model,
        nickname: nickname.trim() || null,
        style,
        color,
        year: year.length === 4 ? Number(year) : null,
        odometerKm: odo ? Number(odo) : null,
        photoUrl: photo,
        plan: moto?.plan ?? null
      });
      // Moto nova: a garagem já abre nela.
      if (!moto) onCreated?.(saved.id);
    });

  return (
    <Sheet title={moto ? 'Editar moto' : count ? 'Nova moto' : 'Sua primeira moto'} onClose={onClose}>
      <div className="moto-preview" style={{ ['--moto' as string]: color ?? '#1C1C1E' }}>
        {photo ? (
          <Photo url={photo} style={{ position: 'absolute', inset: 0 }} position="50% 62%" />
        ) : (
          <span className="moto-art" aria-hidden="true">
            <Icon name="garagem" size={84} strokeWidth={1.3} color="rgba(255,255,255,0.9)" />
          </span>
        )}
        <PhotoPicker folder="motos" onUploaded={([u]) => u && setPhoto(u)} className="chip white tap moto-photo-btn">
          {(b) => (
            <>
              <Icon name="camera" size={14} />
              {b ? 'Enviando…' : photo ? 'Trocar foto' : 'Adicionar foto'}
            </>
          )}
        </PhotoPicker>
      </div>

      <div className="card r16">
        <label className="row" style={{ height: 52 }}>
          <span className="row-title" style={{ width: 96 }}>Modelo</span>
          <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} value={model} placeholder="Honda CB 500X" onChange={(e) => setModel(e.target.value)} />
        </label>
        <label className="row" style={{ height: 52 }}>
          <span className="row-title" style={{ width: 96 }}>Apelido</span>
          <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} value={nickname} maxLength={30} placeholder="Opcional" onChange={(e) => setNickname(e.target.value)} />
        </label>
        <label className="row" style={{ height: 52 }}>
          <span className="row-title" style={{ width: 96 }}>Ano</span>
          <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} inputMode="numeric" value={year} placeholder="2023" onChange={(e) => setYear(digits(e.target.value, 4))} />
        </label>
        <label className="row" style={{ height: 52 }}>
          <span className="row-title" style={{ width: 96 }}>Odômetro</span>
          <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} inputMode="numeric" value={odo} placeholder="31200" onChange={(e) => setOdo(digits(e.target.value, 7))} />
          <span className="value">km</span>
        </label>
      </div>

      <div className="stack gap-8">
        <span className="caption tight" style={{ margin: '0 16px' }}>Estilo</span>
        <div className="chip-pick" role="radiogroup" aria-label="Estilo da moto">
          {MOTO_STYLES.map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={style === id} className="chip tap" onClick={() => setStyle(style === id ? null : id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="stack gap-8">
        <span className="caption tight" style={{ margin: '0 16px' }}>Cor</span>
        <div className="swatches" role="radiogroup" aria-label="Cor da moto">
          {MOTO_COLORS.map(([hex, label]) => (
            <button key={hex} type="button" role="radio" aria-checked={color === hex} aria-label={label} className="swatch" style={{ background: hex }} onClick={() => setColor(hex)}>
              {color === hex && <Icon name="check" size={16} color="#fff" />}
            </button>
          ))}
        </div>
      </div>

      <ErrorNote error={error} />
      <button className="btn block lg" disabled={busy || model.trim().length < 2} onClick={save}>
        {busy ? 'Salvando…' : moto ? 'Salvar' : 'Colocar na garagem'}
      </button>

      {moto && (
        <div className="card r16">
          {!moto.primary && (
            <button className="row" disabled={busy} onClick={() => run(() => api.setPrimaryMoto(moto.id))}>
              <Icon name="star" size={18} color="#C9A227" />
              <span className="grow">Tornar principal</span>
            </button>
          )}
          <button className="row" disabled={busy} style={{ color: 'var(--red)' }} onClick={() => (confirmDelete ? run(() => api.deleteMoto(moto.id)) : setConfirmDelete(true))}>
            <Icon name="trash" size={18} />
            <span className="grow">{confirmDelete ? 'Toque de novo para remover' : 'Remover da garagem'}</span>
          </button>
        </div>
      )}
    </Sheet>
  );
}
