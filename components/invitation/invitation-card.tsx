import { textStyleAttrs } from '@/lib/text-style';
import type { CSSProperties } from 'react';
import { DIM_AMOUNT, onColor, readableOn, resolveDesign, SHEET_COLOR, type ResolvedDesign } from '@/lib/design';
import { accentVarsFromHex } from '@/lib/theme';
import { eventDateText, eventTimeText } from '@/lib/event-format';
import type { EventDetails, InvitationDesign } from '@/lib/types';

const FONT_VAR = { serif: 'var(--font-card-serif)', script: 'var(--font-card-script)', sans: 'var(--font-card-sans)', display: 'var(--font-card-display)' } as const;

/** CSS variables that theme one invitation (card colours, face, accent for buttons). Set on .inv-page or any wrapper. */
export function designVars(design: InvitationDesign | undefined, event?: EventDetails): CSSProperties {
  const d = resolveDesign(design, event?.kind);
  const sheetAccent = readableOn(d.accent, SHEET_COLOR);
  return {
    // The reply form's controls use the brand scale: built from the accent as it reads on the white reply card.
    ...accentVarsFromHex(sheetAccent),
    '--inv-sheet-accent': sheetAccent,
    '--inv-sheet-on-accent': onColor(sheetAccent),
    '--inv-paper': d.paper,
    '--inv-ink': d.ink,
    '--inv-accent': d.accent,
    '--inv-on-accent': onColor(d.accent),
    '--inv-font': FONT_VAR[d.font],
    ...backgroundVars(d),
  } as CSSProperties;
}

/** The host's own page background: a colour, or a photo washed toward the page tint by the dim setting. */
function backgroundVars(d: ResolvedDesign): Record<string, string> {
  if (d.background === 'colour' && d.backgroundColour) return { '--inv-table': d.backgroundColour };
  if (d.background === 'photo' && d.backgroundUrl) {
    // The URL is already vetted to /api/uploads/…; quotes, backslashes and line breaks are dropped anyway.
    const url = d.backgroundUrl.replace(/["\\\n\r]/g, '');
    return { '--inv-table-image': `url("${url}")`, '--inv-table-dim': `${DIM_AMOUNT[d.backgroundDim] * 100}%` };
  }
  return {};
}

/**
 * The host's invitation card, set like a printed card: their own opening line, the title in the
 * design's face, the date large, then the place. Used on the guest page, in the builder preview and
 * (with `compact`) as the thumbnail in the design picker.
 */
export function InvitationCard({
  title,
  description,
  event,
  design,
  locale,
  compact,
}: {
  title: string;
  description?: string;
  event?: EventDetails;
  design?: InvitationDesign;
  locale?: string;
  compact?: boolean;
}) {
  const d = resolveDesign(design, event?.kind);
  const date = event ? eventDateText(event, locale) : '';
  const time = event ? eventTimeText(event, locale) : '';
  const place = event?.mode === 'online' ? event.online?.provider || '' : event?.venue?.name || '';
  return (
    <article
      className="inv-card"
      data-font={d.font}
      data-ornament={d.ornament}
      data-shape={compact ? undefined : d.shape}
      data-align={d.align}
      style={compact ? { padding: '28px 20px', transform: 'none', boxShadow: 'none' } : undefined}
      aria-label={title}
    >
      {d.imageUrl && !compact && (
        <div className="inv-card__photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={d.imageUrl} alt="" />
        </div>
      )}
      {d.eyebrow && <p className="inv-card__lead">{d.eyebrow}</p>}
      <h1 className="inv-card__title" {...textStyleAttrs(d.titleStyle)} style={compact ? { fontSize: d.font === 'script' ? 40 : 30 } : undefined}>
        {title}
      </h1>
      {d.ornament === 'rule' && <span className="inv-card__rule" aria-hidden />}
      {description && !compact && <p className="inv-card__desc" {...textStyleAttrs(d.messageStyle)}>{description}</p>}
      {date && (
        <p className="inv-card__when" style={compact ? { fontSize: 16, marginTop: 12 } : undefined}>
          {date}
          {time && (
            <>
              <br />
              {time}
            </>
          )}
        </p>
      )}
      {place && !compact && <p className="inv-card__where">{place}</p>}
    </article>
  );
}
