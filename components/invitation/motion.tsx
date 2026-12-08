'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useT } from '@/components/i18n';
import { COVER_OPENINGS } from '@/lib/design';
import type { InvitationEffect, InvitationOpening } from '@/lib/types';

/** Fired by the builder's Play button so the preview replays the opening and effect. */
export const REPLAY_EVENT = 'gatherly:replay-opening';

const EFFECT_MS = 9000;
const AUTO_OPEN_MS = 2600;
const OPEN_MS = 1500;

/**
 * The moment a guest opens the invitation: a cover to open (envelope, curtains or doors; the reveal,
 * unfold, flip and pop-in openings are pure CSS on .inv-page), then one effect over the page. Decoration only: everything sits above the page,
 * which is complete in the HTML underneath, so guests without scripts or with reduced motion get the
 * page at once (the CSS hides the covers and effects for them).
 * `contained` keeps it inside its parent (the builder preview) instead of covering the window.
 * `trigger` (the editing canvas) plays only when the count goes up, never on first show, and leaves focus alone.
 * `force` is for the builder only: the host clicked Play, so it plays even when their system prefers
 * reduced motion (the page wrapper carries data-play so the CSS lets it through). Guests never get it.
 */
export function InvitationMotion({ opening, effect, title, contained, trigger, force }: { opening: InvitationOpening; effect: InvitationEffect; title: string; contained?: boolean; trigger?: number; force?: boolean }) {
  const t = useT();
  const onDemand = trigger !== undefined;
  const [ownRun, setRun] = useState(0);
  const run = onDemand ? trigger : ownRun;
  const idle = onDemand && run === 0;
  const cover = COVER_OPENINGS.includes(opening);
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open'>(cover && !idle ? 'closed' : 'open');
  const [playing, setPlaying] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  // Replays from the builder.
  useEffect(() => {
    if (onDemand) return;
    const replay = () => setRun((n) => n + 1);
    window.addEventListener(REPLAY_EVENT, replay);
    return () => window.removeEventListener(REPLAY_EVENT, replay);
  }, [onDemand]);

  useEffect(() => {
    const still = !force && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || idle) {
      setPhase('open');
      setPlaying(false);
      return;
    }
    if (cover) {
      setPhase('closed');
      setPlaying(false);
      if (!onDemand) button.current?.focus({ preventScroll: true });
      const auto = window.setTimeout(() => setPhase((p) => (p === 'closed' ? 'opening' : p)), AUTO_OPEN_MS);
      return () => window.clearTimeout(auto);
    }
    setPhase('open');
    setPlaying(effect !== 'none');
  }, [opening, effect, run, idle, onDemand, cover, force]);

  // Covers: the envelope's flap opens or the panels part, the cover fades; then the effect.
  useEffect(() => {
    if (phase !== 'opening') return;
    const done = window.setTimeout(() => {
      setPhase('open');
      setPlaying(effect !== 'none');
    }, OPEN_MS);
    return () => window.clearTimeout(done);
  }, [phase, effect]);

  useEffect(() => {
    if (!playing) return;
    const stop = window.setTimeout(() => setPlaying(false), EFFECT_MS);
    return () => window.clearTimeout(stop);
  }, [playing, run]);

  return (
    <>
      {opening === 'envelope' && phase !== 'open' && (
        <div className="inv-envelope" data-contained={contained || undefined} data-phase={phase} role="dialog" aria-modal={!contained} aria-label={title}>
          <div className="inv-envelope__art" aria-hidden>
            <div className="inv-envelope__letter">
              <span className="inv-envelope__title">{title}</span>
            </div>
            <div className="inv-envelope__pocket" />
            <div className="inv-envelope__flap" />
            <div className="inv-envelope__seal" />
          </div>
          <button ref={button} type="button" className="inv-envelope__open" onClick={() => setPhase('opening')}>
            {t('Open invitation')}
          </button>
        </div>
      )}
      {cover && opening !== 'envelope' && phase !== 'open' && (
        <div className="inv-cover" data-kind={opening} data-contained={contained || undefined} data-phase={phase} role="dialog" aria-modal={!contained} aria-label={title}>
          <div className="inv-cover__panel" data-side="start" aria-hidden />
          <div className="inv-cover__panel" data-side="end" aria-hidden />
          <p className="inv-cover__plaque" aria-hidden>
            {title}
          </p>
          <button ref={button} type="button" className="inv-envelope__open" onClick={() => setPhase('opening')}>
            {t('Open invitation')}
          </button>
        </div>
      )}
      {playing && effect !== 'none' && <Effect key={run} effect={effect} contained={contained} />}
    </>
  );
}

type Fx = Exclude<InvitationEffect, 'none'>;

/** How many pieces each effect uses, how spread out they start, and their duration and size ranges (base + random extra). */
const SPEC: Record<Fx, { count: number; spread: number; dur: [number, number]; size: [number, number] }> = {
  glitter: { count: 40, spread: 2.4, dur: [3.2, 2.2], size: [8, 12] },
  balloons: { count: 16, spread: 2.4, dur: [4.5, 2], size: [34, 22] },
  flowers: { count: 26, spread: 2.4, dur: [3.2, 2.2], size: [16, 12] },
  leaves: { count: 24, spread: 2.4, dur: [3.2, 2.2], size: [16, 12] },
  lasers: { count: 6, spread: 0.6, dur: [2.2, 0], size: [4, 0] },
  fireworks: { count: 6 * 14, spread: 0, dur: [1.3, 0.4], size: [5, 3] },
  confetti: { count: 60, spread: 1.8, dur: [3, 2], size: [7, 5] },
  shimmer: { count: 2, spread: 0, dur: [1.8, 0], size: [0, 0] },
  dots: { count: 22, spread: 3, dur: [6, 3], size: [5, 6] },
  lines: { count: 4, spread: 0, dur: [3.2, 0], size: [0, 0] },
};
const SPARKS = 14;

/** A seeded spread so every piece differs but the server and client never need to agree (client only). */
function pieces(effect: Fx) {
  const spec = SPEC[effect];
  return Array.from({ length: spec.count }, (_, i) => {
    const rand = (seed: number, k: number) => {
      const x = Math.sin((seed + 1) * 9301 + k * 49297) * 233280;
      return x - Math.floor(x);
    };
    const r = (k: number) => rand(i, k);
    const style: Record<string, string | number> = {
      '--x': `${Math.round(r(1) * 100)}%`,
      '--drift': `${Math.round((r(2) - 0.5) * 160)}px`,
      '--spin': `${Math.round((r(3) - 0.5) * 720)}deg`,
      '--delay': `${(r(4) * spec.spread).toFixed(2)}s`,
      '--dur': `${(spec.dur[0] + r(5) * spec.dur[1]).toFixed(2)}s`,
      '--size': `${Math.round(spec.size[0] + r(6) * spec.size[1])}px`,
      '--side': i % 2 ? 1 : -1,
    };
    if (effect === 'fireworks') {
      // Bursts of sparks: each burst has its own spot and starts a little after the last one.
      const burst = Math.floor(i / SPARKS);
      const b = (k: number) => rand(1000 + burst, k);
      style['--x'] = `${Math.round(12 + b(1) * 76)}%`;
      style['--y'] = `${Math.round(10 + b(2) * 45)}%`;
      style['--a'] = `${Math.round(((i % SPARKS) * 360) / SPARKS + b(3) * 20)}deg`;
      style['--dist'] = `${Math.round(70 + b(4) * 60 + r(7) * 20)}px`;
      style['--delay'] = `${(burst * 0.55 + b(5) * 0.2).toFixed(2)}s`;
    }
    if (effect === 'shimmer') style['--delay'] = `${(0.2 + i * 1.1).toFixed(2)}s`;
    if (effect === 'lines') {
      // Thin rules at even heights, drawn in from alternate edges one after another.
      style['--y'] = `${18 + i * 20}%`;
      style['--delay'] = `${(i * 0.25).toFixed(2)}s`;
    }
    return { i, style: style as CSSProperties };
  });
}

function Effect({ effect, contained }: { effect: Fx; contained?: boolean }) {
  const list = useMemo(() => pieces(effect), [effect]);
  return (
    <div className="inv-fx" data-effect={effect} data-contained={contained || undefined} aria-hidden>
      {list.map(({ i, style }) => (
        <span key={i} className="inv-fx__piece" data-tone={i % 3} style={style}>
          <Shape effect={effect} />
        </span>
      ))}
    </div>
  );
}

function Shape({ effect }: { effect: Fx }) {
  switch (effect) {
    case 'glitter':
      return (
        <svg viewBox="0 0 10 10">
          <path d="M5 0 6.2 3.8 10 5 6.2 6.2 5 10 3.8 6.2 0 5 3.8 3.8Z" fill="currentColor" />
        </svg>
      );
    case 'balloons':
      return (
        <svg viewBox="0 0 24 40">
          <ellipse cx="12" cy="11" rx="10" ry="11" fill="currentColor" />
          <path d="M10.5 21.5h3L12 24Z" fill="currentColor" />
          <path d="M12 24c-2 4 2 8 0 15" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.6" />
        </svg>
      );
    case 'flowers':
      return (
        <svg viewBox="0 0 20 20">
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx="10" cy="5" rx="3.4" ry="5" fill="currentColor" transform={`rotate(${a} 10 10)`} />
          ))}
          <circle cx="10" cy="10" r="2.4" fill="var(--color-paper)" />
        </svg>
      );
    case 'leaves':
      return (
        <svg viewBox="0 0 20 20">
          <path d="M2 18C2 8 8 2 18 2 18 12 12 18 2 18Z" fill="currentColor" />
          <path d="M3 17 15 5" stroke="var(--color-paper)" strokeWidth="0.8" opacity="0.7" />
        </svg>
      );
    case 'lasers':
      return <span className="inv-fx__beam" />;
    case 'fireworks':
      return <span className="inv-fx__spark" />;
    case 'confetti':
      return <span className="inv-fx__strip" />;
    case 'shimmer':
      return <span className="inv-fx__band" />;
    case 'dots':
      return <span className="inv-fx__dot" />;
    case 'lines':
      return <span className="inv-fx__line" />;
  }
}
