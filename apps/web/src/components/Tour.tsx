import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { demo } from '../lib/api';
import { useClub } from '../lib/session';
import { bubblePlacement, markTourDone, shouldStartTour, TOUR_EVENT, tourDone, tourSteps } from '../lib/tour';

type Rect = { top: number; bottom: number; left: number; width: number; height: number };
const PAD = 6;

/** Procura o alvo do passo; a tela pode ainda estar carregando, então tenta por um tempo. */
function useTargetRect(target: string | undefined, path: string) {
  const [rect, setRect] = useState<Rect | null>(null);
  const [searching, setSearching] = useState(!!target);

  useLayoutEffect(() => {
    setRect(null);
    if (!target) {
      setSearching(false);
      return;
    }
    setSearching(true);
    let el: Element | null = null;
    let raf = 0;
    const started = performance.now();
    const measure = () => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height });
    };
    const find = () => {
      el = document.querySelector(`[data-tour="${target}"]`);
      if (el) {
        if (!el.closest('.tabbar')) el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
        measure();
        setSearching(false);
        return;
      }
      if (performance.now() - started > 2500) {
        setSearching(false); // não achou: o balão vai para o meio
        return;
      }
      raf = requestAnimationFrame(find);
    };
    raf = requestAnimationFrame(find);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [target, path]);

  return { rect, searching };
}

export function Tour() {
  const { club, me, isDirector } = useClub();
  const nav = useNavigate();
  const loc = useLocation();
  const steps = useMemo(() => tourSteps({ clubName: club.club.name, isDirector }), [club.club.name, isDirector]);
  const [index, setIndex] = useState<number | null>(() =>
    shouldStartTour({ done: tourDone(me), joinedAt: club.joinedAt, demo: !!demo }) ? 0 : null
  );

  // Perfil → "Rever o tour".
  useEffect(() => {
    const start = () => {
      window.scrollTo({ top: 0 });
      setIndex(0);
    };
    window.addEventListener(TOUR_EVENT, start);
    return () => window.removeEventListener(TOUR_EVENT, start);
  }, []);

  const step = index == null ? null : steps[index];

  useEffect(() => {
    if (step?.route && loc.pathname !== step.route) nav(step.route);
  }, [step, loc.pathname, nav]);

  const onRoute = !step?.route || loc.pathname === step.route;
  const { rect, searching } = useTargetRect(onRoute ? step?.target : undefined, loc.pathname);

  const close = useCallback(
    (finished: boolean) => {
      markTourDone(me);
      setIndex(null);
      if (finished) {
        nav('/clube');
        window.scrollTo({ top: 0 });
      }
    },
    [me, nav]
  );
  const next = useCallback(() => {
    if (index == null) return;
    if (index >= steps.length - 1) close(true);
    else setIndex(index + 1);
  }, [index, steps.length, close]);
  const back = useCallback(() => setIndex((i) => (i ? i - 1 : i)), []);

  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (step && !searching) primary.current?.focus({ preventScroll: true });
  }, [step, searching]);

  useEffect(() => {
    if (!step) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [step, close, next, back]);

  if (!step || index == null) return null;
  const last = index === steps.length - 1;
  // No computador o app é uma coluna no meio: o balão fica dentro dela.
  const col = document.querySelector('.app')?.getBoundingClientRect();
  const colLeft = col?.left ?? 0;
  const view = { width: col?.width ?? window.innerWidth, height: window.innerHeight };
  const rel = rect && { ...rect, left: rect.left - colLeft };
  const p = bubblePlacement(rel, view, 340);
  const place = { ...p, left: p.left + colLeft };
  const ready = onRoute && !searching;

  return (
    <div className="tour" aria-live="polite">
      {/* Bloqueia toques no app enquanto o tour está aberto; o destaque é só visual. */}
      <div className={`tour-shade ${rect ? 'clear' : ''}`} />
      {rect && (
        <div
          className="tour-spot"
          aria-hidden="true"
          style={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
        />
      )}
      {ready && (
        <section
          key={step.id}
          className={`tour-bubble ${place.center ? 'center' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          aria-describedby="tour-text"
          style={{
            width: place.width,
            left: place.left,
            ...(place.center ? {} : place.top != null ? { top: place.top } : { bottom: place.bottom! })
          }}
        >
          <div className="tour-count" aria-label={`Passo ${index + 1} de ${steps.length}`}>
            {steps.map((s, i) => (
              <i key={s.id} className={i === index ? 'on' : i < index ? 'seen' : ''} />
            ))}
          </div>
          <h2 id="tour-title">{step.title}</h2>
          <p id="tour-text">{step.text}</p>
          <div className="tour-actions">
            {!last && (
              <button className="link-btn tap" onClick={() => close(false)}>
                Pular
              </button>
            )}
            <span className="grow" />
            {index > 0 && (
              <button className="btn sm fill" onClick={back}>
                Voltar
              </button>
            )}
            <button ref={primary} className="btn sm" onClick={next}>
              {index === 0 ? 'Mostrar' : last ? 'Começar' : 'Próximo'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
