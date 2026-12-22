import { attended, canDeletePost, canEditPost, fmt, isCancelled, isFinished, isLive, midStops, rideDistance, type Comment, type Post, type RideWithRsvps } from '@role/core';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { PhotoPicker } from '../components/PhotoPicker';
import { ActionSheet, ConfirmSheet, TextSheet } from '../components/Sheets';
import { Avatar, BackLink, Chevron, ErrorNote, NavBar, Photo, Sheet, Skeleton } from '../components/ui';
import { api, appUrl } from '../lib/api';
import { useMemberMap, usePosts, useRides, useRsvp } from '../lib/queries';
import { shareOrCopy } from '../lib/share';
import { useClub } from '../lib/session';

type MemberMap = ReturnType<typeof useMemberMap>['map'];

// O feed é das fotos e dos relatos. Check-ins ficam na página do rolê (quem chegou
// em cada parada) e avisos de rolê remarcado ou cancelado, na lista de rolês.
export function Feed() {
  const { club, clubId, me, isDirector } = useClub();
  const [composing, setComposing] = useState(false);
  const posts = usePosts(clubId);
  const rides = useRides(clubId);
  const { map } = useMemberMap(clubId);
  const now = new Date();
  const next = (rides.data ?? []).find((r) => !isFinished(r, now) && !isCancelled(r));
  const rideById = new Map((rides.data ?? []).map((r) => [r.id, r]));
  const list = (posts.data ?? []).filter((p) => p.kind === 'foto' || p.kind === 'role');

  return (
    <div className="page">
      <NavBar
        title="Feed"
        left={<BackLink to="/clube" label="Clube" />}
        right={
          <button className="btn pill" style={{ marginRight: 4, padding: '0 14px 0 10px' }} onClick={() => setComposing(true)}>
            <Icon name="plus" size={16} />
            Publicar
          </button>
        }
      />
      <h1 className="large-title">Feed</h1>
      <p className="large-sub" style={{ marginBottom: 14 }}>{club.club.name}</p>

      {posts.isLoading && <Skeleton inset rows={2} />}
      <div className="enter stack gap-16">
        {next && <NextRideStrip ride={next} me={me} clubId={clubId} map={map} />}
        {list.map((p) => (
          <PostCard key={p.id} post={p} me={me} isDirector={isDirector} clubId={clubId} map={map} ride={p.rideId ? rideById.get(p.rideId) : undefined} />
        ))}
        {!posts.isLoading && list.length === 0 && (
          <div className="card inset empty">
            <strong>Nada por aqui ainda</strong>
            Publique as fotos do último rolê.
          </div>
        )}
      </div>

      {composing && (
        <Composer
          onClose={() => setComposing(false)}
          rides={(rides.data ?? [])
            // Foto é de rolê que já saiu: os mais recentes primeiro (a lista vem do mais antigo).
            .filter((r) => !isCancelled(r) && Date.parse(r.startsAt) <= now.getTime())
            .reverse()}
        />
      )}
    </div>
  );
}

/** Próximo rolê numa linha só: o que é, quando, e se você vai. Ao vivo, mostra a última chegada. */
function NextRideStrip({ ride, me, clubId, map }: { ride: RideWithRsvps; me: string; clubId: string; map: MemberMap }) {
  const rsvp = useRsvp(ride.id, clubId);
  const mine = rsvp.isPending ? rsvp.variables : ride.rsvps.find((r) => r.userId === me)?.status;
  const confirmed = mine === 'vou';
  const live = isLive(ride);
  const going = ride.rsvps.filter((r) => r.status === 'vou').length;
  const last = [...ride.checkins].sort((a, b) => b.at.localeCompare(a.at))[0];
  const lastStop = last ? ride.stops.find((s) => s.id === last.stopId) : undefined;
  const sub = live && last && lastStop
    ? `${fmt.firstName(map.get(last.userId)?.profile.name ?? 'Alguém')} chegou em ${lastStop.name} · ${fmt.time(last.at)}`
    : `${fmt.dayLabel(ride.startsAt)} · ${fmt.time(ride.startsAt)} · ${fmt.km(rideDistance(ride))} · ${going} vão`;
  return (
    <div className="card inset" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px 10px 10px' }}>
      <Link to={`/roles/${ride.id}`} style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, color: 'inherit' }}>
        <Photo url={ride.coverUrl} style={{ width: 48, height: 48, borderRadius: 12, flexShrink: 0 }} />
        <span className="stack" style={{ gap: 1, minWidth: 0 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: live ? 'var(--red)' : 'var(--label2)' }}>
            {live ? 'Ao vivo' : 'Próximo rolê'}
          </span>
          <span style={{ fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ride.title}</span>
          <span className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</span>
        </span>
      </Link>
      {confirmed ? (
        <span className="chip go" style={{ flexShrink: 0 }}>
          <Icon name="check" size={13} /> Você vai
        </span>
      ) : (
        <button className="btn pill" style={{ fontSize: 14, flexShrink: 0 }} onClick={() => rsvp.mutate('vou')}>
          Vou
        </button>
      )}
    </div>
  );
}

function PostCard({ post, me, isDirector, clubId, map, ride }: { post: Post; me: string; isDirector: boolean; clubId: string; map: MemberMap; ride?: RideWithRsvps }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [beat, setBeat] = useState(0);
  const [burst, setBurst] = useState(0);
  const [text, setText] = useState('');
  const [sheet, setSheet] = useState<'menu' | 'editar' | 'apagar' | null>(null);
  const [comment_, setComment] = useState<{ c: Comment; step: 'menu' | 'editar' | 'apagar' } | null>(null);
  const canEdit = canEditPost(post, me);
  const canDelete = canDeletePost(post, me, isDirector);
  const liked = post.likedBy.includes(me);
  const author = map.get(post.authorId);
  const name = author?.profile.name ?? 'Alguém';
  const first = (uid: string) => (uid === me ? 'você' : fmt.firstName(map.get(uid)?.profile.name ?? '?'));
  const refresh = () => qc.invalidateQueries({ queryKey: ['posts', clubId] });
  const riders = ride ? ride.rsvps.filter(attended).length : 0;
  const isReport = post.kind === 'role' && !!post.title;

  const like = async (only?: 'on') => {
    if (only && liked) return;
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

  const likers = [...post.likedBy].sort((a, b) => Number(b === me) - Number(a === me));
  const lastComment = post.comments[post.comments.length - 1];
  const shown = open ? post.comments : lastComment ? [lastComment] : [];

  return (
    <article className="card inset" style={{ overflow: 'hidden' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 8px 12px 14px' }}>
        <Avatar name={name} url={author?.profile.avatarUrl} size={36} />
        <span className="grow stack" style={{ gap: 0, minWidth: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{name}</span>
          <span className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {[ride && !isReport ? ride.title : post.place, fmt.dayLabel(post.createdAt)].filter(Boolean).join(' · ')}
            {post.editedAt ? ' · editado' : ''}
          </span>
        </span>
        {(canEdit || canDelete) && (
          <button className="tap" aria-label="Opções do post" onClick={() => setSheet('menu')} style={{ ...actionStyle('var(--label2)'), width: 40, justifyContent: 'center', padding: 0, fontSize: 18, letterSpacing: 1 }}>
            •••
          </button>
        )}
      </header>

      {post.photos.length > 0 && <Carousel photos={post.photos} label={post.title ?? post.text ?? `Foto de ${name}`} burst={burst} onDoubleTap={() => { setBurst((b) => b + 1); like('on'); }} />}

      <div className="stack" style={{ padding: '4px 14px 14px', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, margin: '0 -8px' }}>
          <button className="tap" onClick={() => like()} aria-pressed={liked} aria-label="Curtir" style={actionStyle(liked ? 'var(--like)' : 'var(--label)')}>
            <Icon key={beat} name="heart" size={24} filled={liked} className={beat ? 'heart' : ''} />
          </button>
          <button className="tap" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Comentários" style={actionStyle('var(--label)')}>
            <Icon name="comment" size={24} />
          </button>
          <button
            className="tap"
            aria-label="Compartilhar"
            style={actionStyle('var(--label)')}
            onClick={() => shareOrCopy({ title: post.title ?? 'Foto do rolê', url: appUrl(ride ? `/roles/${ride.id}` : '/feed') })}
          >
            <Icon name="share" size={22} strokeWidth={1.9} />
          </button>
        </div>

        {likers.length > 0 && (
          <span style={{ fontSize: 14 }}>
            Curtido por <strong style={{ fontWeight: 600 }}>{first(likers[0]!)}</strong>
            {likers.length > 1 && (
              <>
                {' '}e <strong style={{ fontWeight: 600 }}>{likers.length === 2 ? first(likers[1]!) : `mais ${likers.length - 1}`}</strong>
              </>
            )}
          </span>
        )}

        {isReport && <h2 style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em', marginTop: 2 }}>{post.title}</h2>}
        {post.text && (
          <p style={{ fontSize: post.photos.length ? 15 : 17, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
            {!isReport && <strong style={{ fontWeight: 600 }}>{fmt.firstName(name)} </strong>}
            {post.text}
          </p>
        )}

        {ride && (
          <Link to={`/roles/${ride.id}`} className="tap" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2, padding: '8px 10px', borderRadius: 12, background: 'var(--fill)', color: 'inherit' }}>
            <Icon name="navigate" size={15} color="var(--tint)" />
            <span className="grow" style={{ fontSize: 14 }}>
              {isReport ? 'Ver o rolê' : ride.title} · {fmt.km(rideDistance(ride))}
              {riders > 0 ? ` · ${fmt.plural(riders, 'piloto', 'pilotos')}` : ''} · {fmt.plural(midStops(ride).length, 'parada', 'paradas')}
            </span>
            <Chevron />
          </Link>
        )}

        {post.comments.length > 1 && !open && (
          <button className="link-btn tap" style={{ alignSelf: 'flex-start', color: 'var(--label2)', fontSize: 14, height: 24, padding: 0 }} onClick={() => setOpen(true)}>
            Ver os {post.comments.length} comentários
          </button>
        )}
        {shown.map((c) => {
          const a = map.get(c.authorId);
          const mine = c.authorId === me;
          return (
            <div key={c.id} className="fade" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <span className="grow" style={{ fontSize: 14.5, lineHeight: 1.4 }}>
                <strong style={{ fontWeight: 600 }}>{mine ? 'Você' : fmt.firstName(a?.profile.name ?? '?')}</strong> {c.text}
                {c.editedAt && <span className="muted" style={{ fontSize: 12.5 }}> · editado</span>}
              </span>
              {(mine || isDirector) && (
                <button className="tap" aria-label="Opções do comentário" onClick={() => setComment({ c, step: 'menu' })} style={{ border: 0, background: 'none', color: 'var(--label3)', fontSize: 13, padding: '0 2px', height: 20 }}>
                  •••
                </button>
              )}
            </div>
          );
        })}
        {open && (
          <div className="fade" style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4 }}>
            <Avatar name={map.get(me)?.profile.name ?? 'Você'} url={map.get(me)?.profile.avatarUrl} size={28} />
            <input
              className="field on-fill"
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && comment()}
              enterKeyHint="send"
              placeholder="Escreva um comentário"
              aria-label="Escrever comentário"
              style={{ height: 36, borderRadius: 18, fontSize: 15, padding: '0 14px' }}
            />
          </div>
        )}
      </div>

      {sheet === 'menu' && (
        <ActionSheet
          title="Post"
          onClose={() => setSheet(null)}
          actions={[
            ...(canEdit ? [{ label: post.text ? 'Editar legenda' : 'Escrever legenda', onClick: () => setSheet('editar') }] : []),
            ...(canDelete ? [{ label: 'Apagar post', danger: true, onClick: () => setSheet('apagar') }] : [])
          ]}
        />
      )}
      {sheet === 'editar' && <TextSheet title="Legenda" initial={post.text ?? ''} maxLength={1000} onClose={() => setSheet(null)} onSave={async (t) => { await api.editPost(post.id, t); await refresh(); }} />}
      {sheet === 'apagar' && (
        <ConfirmSheet title="Apagar post" confirm="Apagar" onClose={() => setSheet(null)} onConfirm={async () => { await api.deletePost(post.id); await refresh(); }}>
          {post.authorId === me ? 'O post sai do feed com as fotos, curtidas e comentários.' : `O post de ${fmt.firstName(name)} sai do feed com as fotos, curtidas e comentários.`} Não dá para desfazer.
        </ConfirmSheet>
      )}
      {comment_?.step === 'menu' && (
        <ActionSheet
          title="Comentário"
          onClose={() => setComment(null)}
          actions={[
            ...(comment_.c.authorId === me ? [{ label: 'Editar', onClick: () => setComment({ ...comment_, step: 'editar' }) }] : []),
            { label: 'Apagar', danger: true, onClick: () => setComment({ ...comment_, step: 'apagar' }) }
          ]}
        />
      )}
      {comment_?.step === 'editar' && <TextSheet title="Comentário" initial={comment_.c.text} maxLength={500} required onClose={() => setComment(null)} onSave={async (t) => { await api.editComment(comment_.c.id, t); await refresh(); }} />}
      {comment_?.step === 'apagar' && (
        <ConfirmSheet title="Apagar comentário" confirm="Apagar" onClose={() => setComment(null)} onConfirm={async () => { await api.deleteComment(comment_.c.id); await refresh(); }}>
          “{comment_.c.text.length > 80 ? comment_.c.text.slice(0, 80) + '…' : comment_.c.text}” sai do post.
        </ConfirmSheet>
      )}
    </article>
  );
}

/** Fotos de ponta a ponta, uma por vez, arrastando para o lado. Dois toques curtem. */
function Carousel({ photos, label, burst, onDoubleTap }: { photos: string[]; label: string; burst: number; onDoubleTap: () => void }) {
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const go = (n: number) => ref.current?.scrollTo({ left: n * ref.current.clientWidth, behavior: 'smooth' });
  return (
    <div style={{ position: 'relative' }} onDoubleClick={onDoubleTap}>
      <div
        ref={ref}
        role="group"
        aria-roledescription="carrossel"
        aria-label={label}
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        style={{ display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', aspectRatio: '4 / 5', touchAction: 'pan-x pan-y' }}
      >
        {photos.map((u, n) => (
          <div key={u + n} style={{ flex: '0 0 100%', position: 'relative', scrollSnapAlign: 'start' }}>
            <Photo url={u} label={photos.length > 1 ? `Foto ${n + 1} de ${photos.length}` : label} style={{ position: 'absolute', inset: 0 }} />
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <>
          {i > 0 && (
            <button className="car-nav" style={{ left: 10 }} aria-label="Foto anterior" onClick={() => go(i - 1)}>
              <Icon name="back" size={14} />
            </button>
          )}
          {i < photos.length - 1 && (
            <button className="car-nav" style={{ right: 10 }} aria-label="Próxima foto" onClick={() => go(i + 1)}>
              <Icon name="chevron" size={14} />
            </button>
          )}
          <span className="chip" style={{ position: 'absolute', right: 10, top: 10, background: 'rgba(0,0,0,0.55)', color: '#fff', fontSize: 12.5 }}>
            {i + 1}/{photos.length}
          </span>
          <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 10, display: 'flex', justifyContent: 'center', gap: 5 }}>
            {photos.map((u, n) => (
              <span key={u + n} onClick={() => go(n)} style={{ width: 6, height: 6, borderRadius: '50%', background: n === i ? '#fff' : 'rgba(255,255,255,0.5)', boxShadow: '0 0 2px rgba(0,0,0,0.4)' }} />
            ))}
          </div>
        </>
      )}
      {burst > 0 && (
        <span key={burst} aria-hidden="true" className="like-burst" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', color: '#fff' }}>
          <Icon name="heart" size={96} filled />
        </span>
      )}
    </div>
  );
}

const actionStyle = (color: string): React.CSSProperties => ({
  height: 44,
  minWidth: 44,
  padding: '0 8px',
  border: 0,
  background: 'transparent',
  color,
  fontSize: 15,
  fontWeight: 600,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6
});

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
