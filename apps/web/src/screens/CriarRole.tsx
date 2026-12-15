import { fmt, rideInput, type RoadType, type StopInput } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { PhotoPicker } from '../components/PhotoPicker';
import { RouteMap } from '../components/RouteMap';
import { ErrorNote, NavBar, Photo, Segmented, Sheet, ToggleRow } from '../components/ui';
import { api } from '../lib/api';
import { useMembers } from '../lib/queries';
import { useClub } from '../lib/session';

const nextSaturday = () => {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  return d.toISOString().slice(0, 10);
};

type Draft = StopInput & { key: string };
const key = () => Math.random().toString(36).slice(2);

export function CriarRole() {
  const { club, clubId } = useClub();
  const nav = useNavigate();
  const qc = useQueryClient();
  const members = useMembers(clubId);
  const [cover, setCover] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(nextSaturday());
  const [days, setDays] = useState(1);
  const [road, setRoad] = useState<RoadType>('asfalto');
  const [note, setNote] = useState('');
  const [checkins, setCheckins] = useState(true);
  const [family, setFamily] = useState(club.club.rules.familyLinks);
  const [stops, setStops] = useState<Draft[]>([
    { key: key(), kind: 'saida', name: '', km: 0, time: '7:00', stayMin: null, photoUrl: null },
    { key: key(), kind: 'chegada', name: '', km: 0, time: '16:00', stayMin: null, photoUrl: null }
  ]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [published, setPublished] = useState<string | null>(null);

  const sorted = [...stops].sort((a, b) => (a.kind === 'saida' ? -1 : b.kind === 'saida' ? 1 : a.kind === 'chegada' ? 1 : b.kind === 'chegada' ? -1 : a.km - b.km));
  const arrival = sorted[sorted.length - 1];
  const mids = sorted.filter((s) => s.kind === 'parada');
  const memberCount = members.data?.length ?? 0;

  const input = {
    clubId,
    title,
    date,
    days,
    coverUrl: cover,
    note: note.trim() || null,
    roadType: road,
    checkinsEnabled: checkins,
    familyLinkEnabled: family,
    stops: sorted.map(({ key: _k, ...s }) => s)
  };
  const check = rideInput.safeParse(input);
  const firstIssue = check.success ? null : check.error.issues[0]?.message;

  const publish = async () => {
    if (!check.success) return setError(new Error(firstIssue ?? 'Confira o roteiro.'));
    setBusy(true);
    setError(null);
    try {
      const ride = await api.createRide(check.data);
      await qc.invalidateQueries({ queryKey: ['rides', clubId] });
      setPublished(ride.id);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const saveStop = (d: Draft) => {
    setStops((list) => (list.some((s) => s.key === d.key) ? list.map((s) => (s.key === d.key ? d : s)) : [...list, d]));
    setEditing(null);
  };

  let n = 0;
  return (
    <div className="page no-tabs">
      <NavBar
        solid
        title="Novo rolê"
        left={
          <Link className="nav-link tap" to="/roles">
            Cancelar
          </Link>
        }
        right={
          <button className="btn pill" onClick={publish} disabled={!title.trim() || busy} style={{ marginRight: 4 }}>
            {busy ? 'Publicando…' : 'Publicar'}
          </button>
        }
      />

      <div className="pad stack gap-12" style={{ paddingTop: 12 }}>
        <div style={{ position: 'relative', height: 196, borderRadius: 20, overflow: 'hidden', background: 'var(--fill)' }}>
          {cover && <Photo className="fade" url={cover} position="50% 55%" style={{ position: 'absolute', inset: 0 }} />}
          {!cover && (
            <span className="muted" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }}>
              Foto de capa do rolê
            </span>
          )}
          <div style={{ position: 'absolute', right: 12, bottom: 12 }}>
            <PhotoPicker folder="rides" onUploaded={([u]) => u && setCover(u)} className="btn pill" style={{ background: 'rgba(255,255,255,0.92)', color: '#0B0B0C', fontSize: 14, gap: 6 }}>
              {(b) => (
                <>
                  <Icon name="photo" size={16} />
                  {b ? 'Enviando…' : cover ? 'Trocar foto' : 'Escolher foto'}
                </>
              )}
            </PhotoPicker>
          </div>
        </div>

        <label htmlFor="nome" className="visually-hidden">Nome do rolê</label>
        <input id="nome" className="field title-field" placeholder="Nome do rolê" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />

        <div className="card r16">
          <label className="row" style={{ height: 50 }}>
            <span className="grow row-title">Data</span>
            <input className="inline-input" type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="row" style={{ height: 50 }}>
            <span className="grow row-title">Duração</span>
            <select className="inline-input" value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ appearance: 'none' }}>
              {[1, 2, 3, 4, 5, 7].map((d) => (
                <option key={d} value={d}>{d === 1 ? 'Bate e volta' : `${d} dias`}</option>
              ))}
            </select>
          </label>
          <div className="row" style={{ height: 50 }}>
            <span className="grow row-title">Quem vê</span>
            <span className="value">Membros do clube</span>
          </div>
        </div>

        <h2 className="caption tight">Rota e paradas</h2>
        <section className="card r16">
          <RouteMap stops={sorted.map((s, i) => ({ ...s, position: i }))} label="Desenho da rota com as paradas" />
          <div className="stats" style={{ gap: 0, borderBottom: '0.5px solid var(--sep)' }}>
            <Mini k="Distância" v={fmt.km(arrival?.km ?? 0)} />
            <Mini k="Paradas" v={String(mids.length)} border />
            <Mini k="Chegada" v={arrival?.time ?? '—'} border />
          </div>
          {sorted.map((s) => {
            const end = s.kind !== 'parada';
            const label = s.kind === 'saida' ? 'S' : s.kind === 'chegada' ? 'C' : String(++n);
            return (
              <div key={s.key} className="list-item fade">
                <span className={`tl-dot ${end ? 'end' : ''}`} style={{ alignSelf: 'center' }}>{label}</span>
                <span className="body" style={{ padding: '10px 12px 10px 0' }}>
                  <button className="grow stack" onClick={() => setEditing(s)} style={{ gap: 1, border: 0, background: 'none', padding: 0, textAlign: 'left' }}>
                    <span style={{ fontSize: 16, fontWeight: 600, color: s.name ? 'var(--label)' : 'var(--label3)' }}>
                      {s.name || (s.kind === 'saida' ? 'Ponto de saída' : s.kind === 'chegada' ? 'Destino' : 'Parada')}
                    </span>
                    <span className="muted" style={{ fontSize: 13 }}>
                      {s.kind === 'saida' ? `Saída · ${s.time}` : s.kind === 'chegada' ? `Chegada · km ${s.km} · ${s.time}` : `km ${s.km} · ${s.time}${s.stayMin ? ` · ${s.stayMin} min` : ''}`}
                    </span>
                  </button>
                  {s.photoUrl && <Photo url={s.photoUrl} style={{ width: 36, height: 36, borderRadius: 8 }} />}
                  {s.kind === 'parada' ? (
                    <button
                      className="btn"
                      onClick={() => setStops((l) => l.filter((x) => x.key !== s.key))}
                      aria-label={`Remover ${s.name || 'parada'}`}
                      style={{ width: 30, height: 30, padding: 0, borderRadius: '50%', background: 'var(--fill)', color: 'var(--red)' }}
                    >
                      <Icon name="minusSmall" size={12} />
                    </button>
                  ) : (
                    <button className="link-btn tap" style={{ height: 30, fontSize: 15, fontWeight: 500 }} onClick={() => setEditing(s)}>
                      Editar
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          <button
            className="row"
            style={{ color: 'var(--tint)', fontWeight: 600, boxShadow: 'inset 0 0.5px 0 var(--sep)' }}
            onClick={() => {
              const prev = mids[mids.length - 1] ?? sorted[0];
              setEditing({ key: key(), kind: 'parada', name: '', km: (prev?.km ?? 0) + 50, time: prev?.time ?? '8:00', stayMin: 20, photoUrl: null });
            }}
          >
            <span style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--tint)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plusSmall" size={12} />
            </span>
            Adicionar parada
          </button>
        </section>

        <h2 className="caption tight">Estrada</h2>
        <Segmented label="Tipo de estrada" value={road} onChange={setRoad} options={[['asfalto', 'Asfalto'], ['misto', 'Misto'], ['terra', 'Terra']]} />

        <h2 className="caption tight">Recado para o grupo</h2>
        <label htmlFor="recado" className="visually-hidden">Recado para o grupo</label>
        <textarea id="recado" className="field" value={note} maxLength={600} placeholder="Ex.: saída pontual, tanque cheio, capa de chuva na bolsa." onChange={(e) => setNote(e.target.value)} />

        <h2 className="caption tight">Durante o rolê</h2>
        <div className="card r16">
          <ToggleRow id="tg-checkin" label="Check-in nas paradas" text="Quem tocar em Cheguei aparece no feed" checked={checkins} onChange={setCheckins} />
          <div className="row-sep">
            <ToggleRow
              id="tg-family"
              label="Link para a família"
              text={club.club.rules.familyLinks ? 'Página sem conta com o roteiro e os check-ins' : 'Desligado nas regras do clube'}
              checked={family && club.club.rules.familyLinks}
              disabled={!club.club.rules.familyLinks}
              onChange={setFamily}
            />
          </div>
          <div className="row row-sep" style={{ minHeight: 56, opacity: 0.55 }}>
            <span className="grow stack" style={{ gap: 1, padding: '9px 0' }}>
              <span className="row-title">Localização a cada 20 min</span>
              <span className="row-sub">Chega com o app para celular</span>
            </span>
            <span className="chip">Em breve</span>
          </div>
        </div>
        <ErrorNote error={error} />
        {!error && firstIssue && title.trim() && <p className="footnote" style={{ margin: '0 16px' }}>{firstIssue}.</p>}
        <p className="footnote" style={{ margin: '0 16px' }}>
          Os {memberCount} membros veem o rolê quando você publicar.
        </p>
      </div>

      {editing && <StopSheet draft={editing} onSave={saveStop} onClose={() => setEditing(null)} />}

      {published && (
        <>
          <div className="scrim" />
          <section className="sheet" role="dialog" aria-modal="true" aria-label="Rolê publicado" style={{ padding: '28px 20px calc(28px + var(--bottom))', alignItems: 'center', textAlign: 'center', gap: 10 }}>
            <span className="pop" style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--go)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="check" size={30} strokeWidth={2.8} />
            </span>
            <h2 style={{ marginTop: 6, fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>{title.trim()} publicado</h2>
            <p className="muted" style={{ marginBottom: 8, fontSize: 16, lineHeight: 1.45 }}>
              O rolê já aparece para os {memberCount} membros do {club.club.name}. Quem confirmar aparece na página do rolê.
            </p>
            <button className="btn block" style={{ height: 52 }} onClick={() => nav(`/roles/${published}`, { replace: true })}>
              Ver o rolê
            </button>
            <Link className="link-btn tap" to="/roles" replace>
              Voltar para os rolês
            </Link>
          </section>
        </>
      )}
    </div>
  );
}

function Mini({ k, v, border }: { k: string; v: string; border?: boolean }) {
  return (
    <span className="stack" style={{ padding: '10px 16px', gap: 1, borderLeft: border ? '0.5px solid var(--sep)' : undefined }}>
      <span className="muted" style={{ fontSize: 12 }}>{k}</span>
      <span style={{ fontSize: 17, fontWeight: 700 }}>{v}</span>
    </span>
  );
}

function StopSheet({ draft, onSave, onClose }: { draft: Draft; onSave: (d: Draft) => void; onClose: () => void }) {
  const [d, setD] = useState(draft);
  const title = d.kind === 'saida' ? 'Saída' : d.kind === 'chegada' ? 'Chegada' : 'Parada';
  const ok = d.name.trim().length >= 2 && /^([01]?\d|2[0-3]):[0-5]\d$/.test(d.time);
  return (
    <Sheet title={title} onClose={onClose}>
      <label htmlFor="stop-name" className="visually-hidden">Nome do lugar</label>
      <input
        id="stop-name"
        className="field"
        autoFocus
        placeholder={d.kind === 'saida' ? 'Ex.: Posto na BR-040, Petrópolis' : d.kind === 'chegada' ? 'Ex.: Tiradentes' : 'Ex.: Café em Areal'}
        value={d.name}
        onChange={(e) => setD({ ...d, name: e.target.value })}
      />
      <div className="card r16">
        {d.kind !== 'saida' && (
          <label className="row" style={{ height: 50 }}>
            <span className="grow row-title">Quilômetro</span>
            <input className="inline-input" type="number" inputMode="numeric" min={0} value={d.km} onChange={(e) => setD({ ...d, km: Math.max(0, Math.round(Number(e.target.value) || 0)) })} style={{ width: 90 }} />
            <span className="value">km</span>
          </label>
        )}
        <label className="row" style={{ height: 50 }}>
          <span className="grow row-title">{d.kind === 'saida' ? 'Horário de saída' : d.kind === 'chegada' ? 'Chegada prevista' : 'Horário previsto'}</span>
          <input className="inline-input" type="time" value={d.time.padStart(5, '0')} onChange={(e) => setD({ ...d, time: e.target.value.replace(/^0(\d)/, '$1') })} />
        </label>
        {d.kind === 'parada' && (
          <label className="row" style={{ height: 50 }}>
            <span className="grow row-title">Tempo parado</span>
            <input className="inline-input" type="number" inputMode="numeric" min={0} value={d.stayMin ?? 0} onChange={(e) => setD({ ...d, stayMin: Math.max(0, Math.round(Number(e.target.value) || 0)) })} style={{ width: 70 }} />
            <span className="value">min</span>
          </label>
        )}
        <div className="row" style={{ height: 56 }}>
          {d.photoUrl ? <Photo url={d.photoUrl} style={{ width: 36, height: 36, borderRadius: 8 }} /> : <Icon name="photo" size={22} color="var(--label3)" />}
          <span className="grow row-title">Foto do lugar</span>
          <PhotoPicker folder="stops" onUploaded={([u]) => u && setD((x) => ({ ...x, photoUrl: u }))} className="link-btn tap" style={{ height: 36, fontSize: 15 }}>
            {(b) => (b ? 'Enviando…' : d.photoUrl ? 'Trocar' : 'Adicionar')}
          </PhotoPicker>
        </div>
      </div>
      <button className="btn" disabled={!ok} onClick={() => onSave({ ...d, name: d.name.trim() })} style={{ height: 52 }}>
        Salvar
      </button>
    </Sheet>
  );
}
