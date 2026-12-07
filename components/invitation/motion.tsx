'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useT } from '@/components/i18n';
import type { InvitationEffect, InvitationOpening } from '@/lib/types';

/** Fired by the builder's Play button so the preview replays the opening and effect. */
export const REPLAY_EVENT = 'gatherly:replay-opening';

const EFFECT_MS = 7000;
const AUTO_OPEN_MS = 2600;
const OPEN_MS = 1500;

/**
 * The moment a guest opens the invitation: an envelope to open (or nothing; the gentle reveal is pure
 * CSS on .inv-page), then one effect over the page. Decoration only: everything sits above the page,
 * which is complete in the HTML underneath, so guests without scripts or with reduced motion get the
 * page at once (the CSS hides the envelope and effects for them).
 * `contained` keeps it inside its parent (the builder preview) instead of covering the window.
 */
export function InvitationMotion({ opening, effect, title, contained }: { opening: InvitationOpening; effect: InvitationEffect; title: string; contained?: boolean }) {
  const t = useT();
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open'>(opening === 'envelope' ? 'closed' : 'open');
  const [playing, setPlaying] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  // Replays from the builder.
  useEffect(() => {
    const replay = () => setRun((n) => n + 1);
    window.addEventListener(REPLAY_EVENT, replay);
    return () => window.removeEventListener(REPLAY_EVENT, replay);
  }, []);

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      setPhase('open');
      setPlaying(false);
      return;
    }
    if (opening === 'envelope') {
      setPhase('closed');
      setPlaying(false);
      button.current?.focus({ preventScroll: true });
      const auto = window.setTimeout(() => setPhase((p) => (p === 'closed' ? 'opening' : p)), AUTO_OPEN_MS);
      return () => window.clearTimeout(auto);
    }
    setPhase('open');
    setPlaying(effect !== 'none');
  }, [opening, effect, run]);

  // Envelope: flap, card out, cover fades; then the effect.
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
      {playing && effect !== 'none' && <Effect key={run} effect={effect} contained={contained} />}
    </>
  );
}

const COUNT: Record<Exclude<InvitationEffect, 'none'>, number> = { glitter: 40, balloons: 16, flowers: 26, leaves: 24, lasers: 6 };

/** A seeded spread so every piece differs but the server and client never need to agree (client only). */
function pieces(effect: Exclude<InvitationEffect, 'none'>) {
  return Array.from({ length: COUNT[effect] }, (_, i) => {
    const r = (k: number) => {
      const x = Math.sin((i + 1) * 9301 + k * 49297) * 233280;
      return x - Math.floor(x);
    };
    return {
      i,
      style: {
        '--x': `${Math.round(r(1) * 100)}%`,
        '--drift': `${Math.round((r(2) - 0.5) * 160)}px`,
        '--spin': `${Math.round((r(3) - 0.5) * 720)}deg`,
        '--delay': `${(r(4) * (effect === 'lasers' ? 0.6 : 2.4)).toFixed(2)}s`,
        '--dur': `${(effect === 'balloons' ? 4.5 + r(5) * 2 : effect === 'lasers' ? 2.2 : 3.2 + r(5) * 2.2).toFixed(2)}s`,
        '--size': `${Math.round((effect === 'balloons' ? 34 : effect === 'glitter' ? 8 : 16) + r(6) * (effect === 'balloons' ? 22 : 12))}px`,
        '--tone': i % 3,
        '--side': i % 2 ? 1 : -1,
      } as CSSProperties,
    };
  });
}

function Effect({ effect, contained }: { effect: Exclude<InvitationEffect, 'none'>; contained?: boolean }) {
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

function Shape({ effect }: { effect: Exclude<InvitationEffect, 'none'> }) {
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
  }
}
