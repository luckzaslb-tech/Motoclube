import { attended, fmt, isFinished, midStops, rideDistance, type Post, type RideWithRsvps } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { PhotoPicker } from '../components/PhotoPicker';
import { Avatar, ErrorNote, Faces, Skeleton, NavBar, Photo, Segmented, Sheet } from '../components/ui';
import { api, appUrl } from '../lib/api';
import { useMemberMap, usePosts, useRides, useRsvp } from '../lib/queries';
import { shareOrCopy } from '../lib/share';
import { useClub } from '../lib/session';

type Tab = 'all' | 'rides' | 'photos';

export function Feed() {
  const { club, clubId, me } = useClub();
  const [tab, setTab] = useState<Tab>('all');
  const [composing, setComposing] = useState(false);
  const posts = usePosts(clubId);
  const rides = useRides(clubId);
  const { map } = useMemberMap(clubId);
  const now = new Date();
  const pinned = (rides.data ?? []).find((r) => !isFinished(r, now));
  const rideById = new Map((rides.data ?? []).map((r) => [r.id, r]));

  const list = (posts.data ?? []).filter((p) => (tab === 'all' ? true : tab === 'photos' ? p.kind === 'foto' : p.kind !== 'foto'));

  return (
    <div className="page">
      <NavBar
        title="Feed"
        right={
          <button className="btn pill" style={{ marginRight: 4, padding: '0 14px 0 10px' }} onClick={() => setComposing(true)}>
            <Icon name="plus" size={16} />
            Publicar
          </button>
        }
      />
      <h1 className="large-title">Feed</h1>
      <p className="large-sub">{club.club.name}</p>
      <div className="pad" style={{ marginBottom: 16 }}>
        <Segmented label="Filtrar publicações" value={tab} onChange={setTab} options={[['all', 'Todos'], ['rides', 'Rolês'], ['photos', 'Fotos']]} />
      </div>

      {posts.isLoading && <Skeleton inset rows={2} />}
      <div className="enter stack gap-12">
        {pinned && tab !== 'photos' && <PinnedRide ride={pinned} me={me} clubId={clubId} map={map} />}
        {list.map((p) => {
          const author = map.get(p.authorId);
          const name = author?.profile.name ?? 'Alguém';
          if (p.kind === 'checkin') return <CheckinCard key={p.id} post={p} name={name} avatar={author?.profile.avatarUrl ?? null} ride={p.rideId ? rideById.get(p.rideId) : undefined} />;
          return <PostCard key={p.id} post={p} me={me} clubId={clubId} map={map} ride={p.rideId ? rideById.get(p.rideId) : undefined} />;
        })}
        {!posts.isLoading && list.length === 0 && (
          <div className="card inset empty">
            <strong>Nada por aqui ainda</strong>
            Publique as fotos do último rolê.
          </div>
        )}
      </div>

      {composing && <Composer onClose={() => setComposing(false)} rides={(rides.data ?? []).filter((r) => isFinished(r, now) || r.startsAt < now.toISOString()).reverse()} />}
    </div>
  );
}

type MemberMap = ReturnType<typeof useMemberMap>['map'];

function PinnedRide({ ride, me, clubId, map }: { ride: RideWithRsvps; me: string; clubId: string; map: MemberMap }) {
  const rsvp = useRsvp(ride.id, clubId);
  const mine = rsvp.isPending ? rsvp.variables : ride.rsvps.find((r) => r.userId === me)?.status;
  const going = ride.rsvps.filter((r) => r.status === 'vou' && r.userId !== me);
  const maybe = ride.rsvps.filter((r) => r.status === 'talvez').length;
  const confirmed = mine === 'vou';
  return (
    <article className="card inset">
      <Link className="lift" to={`/roles/${ride.id}`} style={{ position: 'relative', height: 170, color: '#fff' }}>
        <Photo url={ride.coverUrl} position="50% 58%" style={{ position: 'absolute', inset: 0 }} />
        <div className="gradient-bottom" style={{ height: 120 }} />
        <span className="chip white" style={{ position: 'absolute', left: 12, top: 12, fontSize: 12.5, gap: 5 }}>
          <Icon name="pin" size={12} />
          Fixado pelo clube
        </span>
        <span className="stack" style={{ position: 'absolute', left: 16, right: 16, bottom: 14, gap: 2 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, letterSpacing: '0.03em', color: 'rgba(255,255,255,0.9)' }}>
            {fmt.rideKicker(ride.startsAt)} · {fmt.km(rideDistance(ride)).toUpperCase()}
          </span>
          <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>{ride.title}</span>
        </span>
      </Link>
      <div className="stack gap-12" style={{ padding: '12px 16px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Faces
            people={[...(confirmed ? [me] : []), ...going.map((g) => g.userId)].slice(0, 4).map((u) => ({ name: map.get(u)?.profile.name ?? '?', url: map.get(u)?.profile.avatarUrl ?? null }))}
          />
          <span className="muted" style={{ fontSize: 15 }}>
            {confirmed ? `Você e mais ${going.length} vão` : `${going.length} vão · ${maybe} talvez`}
          </span>
        </div>
        <button
          key={String(confirmed)}
          className={`btn md ${confirmed ? 'fill tinted pop' : ''}`}
          onClick={() => rsvp.mutate(confirmed ? 'talvez' : 'vou')}
        >
          {confirmed && <Icon name="check" size={18} />}
          {confirmed ? 'Você vai' : 'Confirmar presença'}
        </button>
      </div>
    </article>
  );
}

function CheckinCard({ post, name, avatar, ride }: { post: Post; name: string; avatar: string | null; ride?: RideWithRsvps }) {
  return (
    <article className="card inset" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
      <span style={{ position: 'relative', flexShrink: 0 }}>
        <Avatar name={name} url={avatar} size={40} />
        <span style={{ position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: '50%', background: 'var(--go)', border: '2px solid var(--card)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={10} strokeWidth={3.2} />
        </span>
      </span>
      <span className="grow stack" style={{ gap: 1 }}>
        <span style={{ fontSize: 15, lineHeight: 1.35 }}>
          <strong style={{ fontWeight: 600 }}>{fmt.firstName(name)}</strong> chegou em {post.place}
        </span>
        <span className="muted" style={{ fontSize: 13 }}>
          Check-in{ride ? ` · ${ride.title}` : ''} · {fmt.time(post.createdAt)}
        </span>
      </span>
    </article>
  );
}

function PostCard({ post, me, clubId, map, ride }: { post: Post; me: string; clubId: string; map: MemberMap; ride?: RideWithRsvps }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [beat, setBeat] = useState(0);
  const [text, setText] = useState('');
  const liked = post.likedBy.includes(me);
  const author = map.get(post.authorId);
  const name = author?.profile.name ?? 'Alguém';
  const refresh = () => qc.invalidateQueries({ queryKey: ['posts', clubId] });
  const isRide = post.kind === 'role' && ride;
  const riders = ride ? ride.rsvps.filter(attended).length : 0;

  const like = async () => {
    // Atualiza na hora; confirma com o servidor depois.
    qc.setQueryData<Post[]>(['posts', clubId], (old) =>
      old?.map((p) => (p.id === post.id ? { ...p, likedBy: liked ? p.likedBy.filter((x) => x !== me) : [...p.likedBy, me] } : p))
    );
    setBeat((b) => b + 1);
    await api.toggleLike(post.id).catch(() => undefined);
    refresh();
  };
  const comment = async () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    await api.addComment(post.id, t);
    refresh();
  };

  const photos = post.photos;
  return (
    <article className="card inset stack" style={{ padding: isRide ? '14px 16px 10px' : 0, gap: isRide ? 12 : 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: isRide ? 0 : '14px 16px 12px' }}>
        <Avatar name={name} url={author?.profile.avatarUrl} size={40} />
        <span className="grow stack" style={{ gap: 1 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{name}</span>
          <span className="muted" style={{ fontSize: 13 }}>
            {isRide
              ? `${fmt.dayLabel(ride.startsAt)}${riders > 1 ? ` · com mais ${riders - 1} pilotos` : ''}`
              : [post.place, fmt.dayLabel(post.createdAt)].filter(Boolean).join(' · ')}
          </span>
        </span>
      </div>

      {isRide && (
        <>
          <Link to={`/roles/${ride.id}`} className="stack" style={{ gap: 4, color: 'inherit' }}>
            <h2 style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.01em' }}>{post.title}</h2>
            {post.text && <p style={{ fontSize: 15, lineHeight: 1.45 }}>{post.text}</p>}
          </Link>
          <div className="stats">
            <MiniStat k="Distância" v={fmt.km(rideDistance(ride))} />
            <MiniStat k="Pilotos" v={String(riders)} />
            <MiniStat k="Paradas" v={String(midStops(ride).length)} />
          </div>
          {photos.length > 0 && <Mosaic photos={photos} />}
        </>
      )}

      {!isRide && photos.length > 0 && (photos.length === 1 ? <Photo url={photos[0]} label={post.text ?? 'Foto do rolê'} style={{ aspectRatio: '4 / 3' }} /> : <div style={{ padding: '0 16px' }}><Mosaic photos={photos} /></div>)}

      <div className="stack gap-8" style={{ padding: isRide ? 0 : '12px 16px 10px' }}>
        {!isRide && post.text && <p style={{ fontSize: 15, lineHeight: 1.45 }}>{post.text}</p>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, margin: '0 -8px' }}>
          <button className="tap" onClick={like} aria-pressed={liked} aria-label="Curtir" style={actionStyle(liked ? 'var(--like)' : 'var(--label2)')}>
            <Icon key={beat} name="heart" size={22} filled={liked} className={beat ? 'heart' : ''} />
            {post.likedBy.length}
          </button>
          <button className="tap" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Comentários" style={actionStyle('var(--label2)')}>
            <Icon name="comment" size={22} />
            {post.comments.length}
          </button>
          <span className="grow" />
          <button
            className="tap"
            aria-label="Compartilhar"
            style={{ ...actionStyle('var(--label2)'), width: 40, justifyContent: 'center', padding: 0 }}
            onClick={() => shareOrCopy({ title: post.title ?? 'Foto do rolê', url: appUrl(ride ? `/roles/${ride.id}` : '/feed') })}
          >
            <Icon name="share" size={20} strokeWidth={1.9} />
          </button>
        </div>
        {open && (
          <div className="fade stack gap-10" style={{ paddingTop: 10, borderTop: '0.5px solid var(--sep)', paddingBottom: 6 }}>
            {post.comments.map((c) => {
              const a = map.get(c.authorId);
              return (
                <div key={c.id} style={{ display: 'flex', gap: 10 }}>
                  <Avatar name={a?.profile.name ?? '?'} url={a?.profile.avatarUrl} size={28} />
                  <span style={{ fontSize: 15, lineHeight: 1.4 }}>
                    <strong style={{ fontWeight: 600 }}>{c.authorId === me ? 'Você' : fmt.firstName(a?.profile.name ?? '?')}</strong> {c.text}
                  </span>
                </div>
              );
            })}
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <Avatar name={map.get(me)?.profile.name ?? 'Você'} url={map.get(me)?.profile.avatarUrl} size={28} />
              <input
                className="field on-fill"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && comment()}
                enterKeyHint="send"
                placeholder="Escreva um comentário"
                aria-label="Escrever comentário"
                style={{ height: 36, borderRadius: 18, fontSize: 15, padding: '0 14px' }}
              />
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

const actionStyle = (color: string): React.CSSProperties => ({
  height: 40,
  padding: '0 8px',
  border: 0,
  background: 'transparent',
  color,
  fontSize: 15,
  fontWeight: 600,
  display: 'flex',
  alignItems: 'center',
  gap: 6
});

function MiniStat({ k, v }: { k: string; v: string }) {
  return (
    <span className="stack" style={{ gap: 1 }}>
      <span className="muted" style={{ fontSize: 12 }}>{k}</span>
      <span style={{ fontSize: 18, fontWeight: 700 }}>{v}</span>
    </span>
  );
}

function Mosaic({ photos }: { photos: string[] }) {
  const [a, b, c] = photos;
  const extra = photos.length - 3;
  if (photos.length === 2)
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', height: 216, gap: 3, borderRadius: 14, overflow: 'hidden' }}>
        <Photo url={a} />
        <Photo url={b} />
      </div>
    );
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gridTemplateRows: 'repeat(2, 108px)', gap: 3, borderRadius: 14, overflow: 'hidden' }}>
      <Photo url={a} style={{ gridRow: 'span 2' }} />
      <Photo url={b} />
      <span style={{ position: 'relative' }}>
        <Photo url={c} style={{ position: 'absolute', inset: 0 }} />
        {extra > 0 && (
          <span style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)', color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            +{extra}
          </span>
        )}
      </span>
    </div>
  );
}

function Composer({ onClose, rides }: { onClose: () => void; rides: RideWithRsvps[] }) {
  const { clubId } = useClub();
  const qc = useQueryClient();
  const [photos, setPhotos] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [rideId, setRideId] = useState<string>('');
  const [asReport, setAsReport] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ride = rides.find((r) => r.id === rideId);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.createPost({
        clubId,
        rideId: rideId || null,
        title: asReport && ride ? ride.title : null,
        text: text.trim() || null,
        place: null,
        photos
      });
      await qc.invalidateQueries({ queryKey: ['posts', clubId] });
      onClose();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Sheet title="Nova publicação" onClose={onClose}>
      {photos.length > 0 && (
        <div className="photo-grid">
          {photos.map((u, i) => (
            <button key={u + i} onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))} aria-label="Tirar esta foto" style={{ border: 0, padding: 0, position: 'relative' }}>
              <Photo url={u} style={{ position: 'absolute', inset: 0 }} />
            </button>
          ))}
        </div>
      )}
      <PhotoPicker folder="posts" multiple onUploaded={(u) => setPhotos((p) => [...p, ...u].slice(0, 10))} className="btn card" style={{ height: 52, fontSize: 16 }}>
        {(b) => (
          <>
            <Icon name="photo" size={20} />
            {b ? 'Enviando fotos…' : photos.length ? 'Adicionar mais fotos' : 'Escolher fotos'}
          </>
        )}
      </PhotoPicker>
      <label htmlFor="post-text" className="visually-hidden">Texto</label>
      <textarea id="post-text" className="field" placeholder="Conte como foi" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} />
      <div className="card r16">
        <label className="row" style={{ height: 50 }}>
          <span className="grow row-title">Rolê</span>
          <select className="inline-input" value={rideId} onChange={(e) => setRideId(e.target.value)} style={{ maxWidth: '60%' }}>
            <option value="">Nenhum</option>
            {rides.slice(0, 20).map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} · {fmt.dayLabel(r.startsAt)}
              </option>
            ))}
          </select>
        </label>
        {ride && (
          <label className="row" style={{ height: 50 }}>
            <span className="grow row-title">Mostrar como resumo do rolê</span>
            <input type="checkbox" checked={asReport} onChange={(e) => setAsReport(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--tint)' }} />
          </label>
        )}
      </div>
      <ErrorNote error={error} />
      <button className="btn" style={{ height: 52 }} disabled={busy || (!photos.length && !text.trim())} onClick={submit}>
        {busy ? 'Publicando…' : 'Publicar no feed'}
      </button>
    </Sheet>
  );
}
