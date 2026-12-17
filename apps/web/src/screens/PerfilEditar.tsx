import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhotoPicker } from '../components/PhotoPicker';
import { ConfirmSheet } from '../components/Sheets';
import { Avatar, BackLink, ErrorNote, NavBar, Photo } from '../components/ui';
import { api } from '../lib/api';
import { useMotos, useProfile } from '../lib/queries';
import { useClub } from '../lib/session';

export function PerfilEditar() {
  const { me, clubId } = useClub();
  const nav = useNavigate();
  const qc = useQueryClient();
  const profile = useProfile(me);
  const motos = useMotos(me);
  const moto = motos.data?.find((m) => m.primary) ?? motos.data?.[0];

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [odo, setOdo] = useState('');
  const [motoPhoto, setMotoPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!profile.data) return;
    setName(profile.data.name);
    setCity(profile.data.city ?? '');
    setAvatar(profile.data.avatarUrl);
  }, [profile.data]);
  useEffect(() => {
    if (!moto) return;
    setModel(moto.model);
    setYear(moto.year ? String(moto.year) : '');
    setOdo(moto.odometerKm != null ? String(moto.odometerKm) : '');
    setMotoPhoto(moto.photoUrl);
  }, [moto]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.updateProfile({ name, city: city.trim() || null, avatarUrl: avatar });
      if (model.trim()) {
        await api.saveMoto({ id: moto?.id ?? null, model, nickname: moto?.nickname ?? null, style: moto?.style ?? null, color: moto?.color ?? null, plan: moto?.plan ?? null, year: year ? Number(year) : null, odometerKm: odo ? Number(odo.replace(/\D/g, '')) : null, photoUrl: motoPhoto });
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['profile', me] }),
        qc.invalidateQueries({ queryKey: ['motos', me] }),
        qc.invalidateQueries({ queryKey: ['members', clubId] })
      ]);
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
        title="Editar perfil"
        left={<BackLink to="/perfil" label="Perfil" />}
        right={
          <button className="btn pill" disabled={busy || name.trim().length < 2} onClick={save} style={{ marginRight: 4 }}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        }
      />
      <div className="pad stack gap-12" style={{ paddingTop: 16 }}>
        <div className="stack" style={{ alignItems: 'center', gap: 8 }}>
          <Avatar name={name || '?'} url={avatar} size={96} />
          <PhotoPicker folder="avatars" onUploaded={([u]) => u && setAvatar(u)} className="link-btn tap">
            {(b) => (b ? 'Enviando…' : avatar ? 'Trocar foto' : 'Adicionar foto')}
          </PhotoPicker>
        </div>
        <div className="card r16">
          <label className="row" style={{ height: 52 }}>
            <span className="row-title" style={{ width: 90 }}>Nome</span>
            <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
          <label className="row" style={{ height: 52 }}>
            <span className="row-title" style={{ width: 90 }}>Cidade</span>
            <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} value={city} placeholder="Petrópolis, RJ" onChange={(e) => setCity(e.target.value)} />
          </label>
        </div>

        <h2 className="caption tight">Moto principal</h2>
        <div className="card r16">
          <div style={{ position: 'relative', height: motoPhoto ? 180 : 0 }}>{motoPhoto && <Photo url={motoPhoto} style={{ position: 'absolute', inset: 0 }} />}</div>
          <label className="row" style={{ height: 52 }}>
            <span className="row-title" style={{ width: 90 }}>Modelo</span>
            <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} value={model} placeholder="Triumph Tiger 900 GT" onChange={(e) => setModel(e.target.value)} />
          </label>
          <label className="row" style={{ height: 52 }}>
            <span className="row-title" style={{ width: 90 }}>Ano</span>
            <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} inputMode="numeric" value={year} placeholder="2023" onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          </label>
          <label className="row" style={{ height: 52 }}>
            <span className="row-title" style={{ width: 90 }}>Odômetro</span>
            <input className="inline-input grow" style={{ textAlign: 'left', color: 'var(--label)' }} inputMode="numeric" value={odo} placeholder="31200" onChange={(e) => setOdo(e.target.value.replace(/\D/g, '').slice(0, 7))} />
            <span className="value">km</span>
          </label>
          <div className="row" style={{ height: 52 }}>
            <span className="grow row-title">Foto da moto</span>
            <PhotoPicker folder="motos" onUploaded={([u]) => u && setMotoPhoto(u)} className="link-btn tap" style={{ height: 36, fontSize: 15 }}>
              {(b) => (b ? 'Enviando…' : motoPhoto ? 'Trocar' : 'Adicionar')}
            </PhotoPicker>
          </div>
        </div>
        {moto && (
          <button className="link-btn tap" style={{ color: 'var(--red)' }} onClick={() => setRemoving(true)}>
            Tirar {moto.model} da garagem
          </button>
        )}
        <ErrorNote error={error} />
      </div>

      {removing && moto && (
        <ConfirmSheet
          title="Tirar da garagem"
          confirm="Tirar a moto"
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await api.deleteMoto(moto.id);
            setModel('');
            setYear('');
            setOdo('');
            setMotoPhoto(null);
            await Promise.all([qc.invalidateQueries({ queryKey: ['motos', me] }), qc.invalidateQueries({ queryKey: ['members', clubId] })]);
          }}
        >
          A {moto.model} sai do seu perfil e da lista de membros. {(motos.data?.length ?? 0) > 1 ? 'A próxima moto da garagem vira a principal.' : ''}
        </ConfirmSheet>
      )}
    </div>
  );
}
