/**
 * Size and emphasis for the words a host writes: headings, text blocks, and the card's title and
 * message. The whole piece of text gets the style (no rich text), so guest pages stay plain text.
 */
export type TextSize = 's' | 'm' | 'l' | 'xl';
export const TEXT_SIZES: TextSize[] = ['s', 'm', 'l', 'xl'];
export const TEXT_SIZE_LABELS: Record<TextSize, string> = { s: 'Small', m: 'Medium', l: 'Large', xl: 'Extra large' };

export interface TextStyle {
  size?: TextSize;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export function sanitizeTextStyle(v: unknown): TextStyle | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const s: TextStyle = {};
  if (TEXT_SIZES.includes(o.size as TextSize)) s.size = o.size as TextSize;
  if (o.bold === true) s.bold = true;
  if (o.italic === true) s.italic = true;
  if (o.underline === true) s.underline = true;
  return Object.keys(s).length ? s : undefined;
}

/** Data attributes the invitation CSS styles; unset values leave the design's own look. */
export function textStyleAttrs(s: TextStyle | undefined) {
  return {
    'data-size': s?.size,
    'data-bold': s?.bold || undefined,
    'data-italic': s?.italic || undefined,
    'data-underline': s?.underline || undefined,
  };
}
