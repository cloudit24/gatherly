/**
 * Invitation card designs: six presets a host starts from, then tunes (colours, face, ornament, photo).
 * Colours are plain hex values because hosts pick them; every preset passes WCAG AA for ink on paper
 * and accent on paper (checked in tests/design.test.ts), and custom picks are checked in the designer.
 */
import { sanitizeTextStyle } from './text-style.ts';
import type { BackgroundDim, PageBackground, CardShape, InvitationEffect, InvitationOpening, DesignFont, DesignOrnament, DesignPreset, EventKind, FormSchema, InvitationDesign } from './types';

export interface PresetDef {
  id: DesignPreset;
  name: string;
  /** One line under the name in the picker. */
  note: string;
  paper: string;
  ink: string;
  accent: string;
  font: DesignFont;
  ornament: DesignOrnament;
  align: 'center' | 'start';
}

export const PRESETS: PresetDef[] = [
  { id: 'letterpress', name: 'Letterpress', note: 'Navy ink and a vermilion rule on cotton white', paper: '#F4F1EA', ink: '#1D2A44', accent: '#B23A26', font: 'serif', ornament: 'rule', align: 'center' },
  { id: 'garden', name: 'Garden', note: 'Sage paper, a script name, a rose accent', paper: '#E9EEE2', ink: '#203A2A', accent: '#9C3D62', font: 'script', ornament: 'corners', align: 'center' },
  { id: 'midnight', name: 'Midnight', note: 'Deep blue with a coral line, for evenings', paper: '#16223B', ink: '#F4ECDD', accent: '#F49A86', font: 'serif', ornament: 'frame', align: 'center' },
  { id: 'confetti', name: 'Confetti', note: 'Sunny yellow and big type, for parties', paper: '#FFD84D', ink: '#1B1B1B', accent: '#B3123A', font: 'display', ornament: 'none', align: 'start' },
  { id: 'memo', name: 'Memo', note: 'Plain and clear, for meetings and calls', paper: '#FFFFFF', ink: '#15171C', accent: '#1F4FC9', font: 'sans', ornament: 'rule', align: 'start' },
  { id: 'deco', name: 'Deco', note: 'Teal and brass, a framed card', paper: '#0F3D3E', ink: '#F6E7C8', accent: '#E2B457', font: 'serif', ornament: 'frame', align: 'center' },
  { id: 'blossom', name: 'Blossom', note: 'Blush paper and plum ink, a script name', paper: '#F7E4E1', ink: '#46182F', accent: '#A3355A', font: 'script', ornament: 'corners', align: 'center' },
  { id: 'sky', name: 'Sky', note: 'Pale blue and soft type, for little ones', paper: '#E2EDF6', ink: '#17304A', accent: '#2C6699', font: 'sans', ornament: 'none', align: 'center' },
  { id: 'slate', name: 'Slate', note: 'Graphite and teal, clean sans, for business', paper: '#23272E', ink: '#EEF1F4', accent: '#4FB3A9', font: 'sans', ornament: 'rule', align: 'start' },
  { id: 'harbour', name: 'Harbour', note: 'Blue-grey paper and navy ink, a quiet serif', paper: '#E6ECF1', ink: '#142A44', accent: '#2D5F8B', font: 'serif', ornament: 'rule', align: 'center' },
  { id: 'laurel', name: 'Laurel', note: 'Deep green and gold, for milestones', paper: '#1E3A2C', ink: '#F3EBD3', accent: '#DDB75C', font: 'serif', ornament: 'frame', align: 'center' },
];

export const PRESET_MAP = Object.fromEntries(PRESETS.map((p) => [p.id, p])) as Record<DesignPreset, PresetDef>;
export const DESIGN_FONTS: DesignFont[] = ['serif', 'script', 'sans', 'display'];
export const FONT_NAMES: Record<DesignFont, string> = { serif: 'Young Serif', script: 'Pinyon Script', sans: 'Hanken Grotesk', display: 'Bricolage Grotesque' };
export const ORNAMENTS: DesignOrnament[] = ['none', 'rule', 'frame', 'corners'];
export const CARD_SHAPES: CardShape[] = ['auto', 'portrait', 'square', 'landscape'];
export const BACKGROUNDS: PageBackground[] = ['card', 'colour', 'photo'];
export const BACKGROUND_DIMS: BackgroundDim[] = ['none', 'light', 'strong'];
/** How far a background photo is washed toward the page tint, 0 to 1. */
export const DIM_AMOUNT: Record<BackgroundDim, number> = { none: 0, light: 0.35, strong: 0.65 };
export const OPENINGS: InvitationOpening[] = ['none', 'reveal', 'envelope', 'curtains', 'doors', 'unfold', 'flip', 'pop'];
/** Openings that cover the page until the guest opens them (the rest move the card in with CSS). */
export const COVER_OPENINGS: InvitationOpening[] = ['envelope', 'curtains', 'doors'];
export const EFFECTS: InvitationEffect[] = ['none', 'glitter', 'confetti', 'balloons', 'fireworks', 'flowers', 'leaves', 'lasers', 'shimmer', 'dots', 'lines'];
/** Quiet effects for business invitations; the rest are for celebrations. */
export const PROFESSIONAL_EFFECTS: InvitationEffect[] = ['shimmer', 'dots', 'lines'];

/** The preset each kind of event starts with. */
export const PRESET_FOR_KIND: Record<EventKind, DesignPreset> = {
  wedding: 'garden',
  party: 'confetti',
  birthday: 'confetti',
  meeting: 'memo',
  conference: 'memo',
  other: 'letterpress',
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const isPreset = (v: unknown): v is DesignPreset => typeof v === 'string' && v in PRESET_MAP;

/** A design with every value filled in from its preset. */
type OptionalLook = 'imageUrl' | 'eyebrow' | 'titleStyle' | 'messageStyle' | 'backgroundColour' | 'backgroundUrl';
export type ResolvedDesign = Required<Omit<InvitationDesign, OptionalLook>> & Pick<InvitationDesign, OptionalLook>;

export function resolveDesign(d: InvitationDesign | undefined, kind: EventKind = 'other'): ResolvedDesign {
  const p = PRESET_MAP[isPreset(d?.preset) ? d!.preset : PRESET_FOR_KIND[kind]];
  return {
    preset: p.id,
    paper: d?.paper && HEX_RE.test(d.paper) ? d.paper : p.paper,
    ink: d?.ink && HEX_RE.test(d.ink) ? d.ink : p.ink,
    accent: d?.accent && HEX_RE.test(d.accent) ? d.accent : p.accent,
    font: d?.font && DESIGN_FONTS.includes(d.font) ? d.font : p.font,
    ornament: d?.ornament && ORNAMENTS.includes(d.ornament) ? d.ornament : p.ornament,
    shape: d?.shape && CARD_SHAPES.includes(d.shape) ? d.shape : 'auto',
    opening: d?.opening && OPENINGS.includes(d.opening) ? d.opening : 'none',
    effect: d?.effect && EFFECTS.includes(d.effect) ? d.effect : 'none',
    align: d?.align === 'start' || d?.align === 'center' ? d.align : p.align,
    imageUrl: d?.imageUrl,
    eyebrow: d?.eyebrow,
    titleStyle: d?.titleStyle,
    messageStyle: d?.messageStyle,
    background: d?.background && BACKGROUNDS.includes(d.background) ? d.background : 'card',
    backgroundColour: d?.backgroundColour && HEX_RE.test(d.backgroundColour) ? d.backgroundColour : undefined,
    backgroundUrl: d?.backgroundUrl,
    backgroundDim: d?.backgroundDim && BACKGROUND_DIMS.includes(d.backgroundDim) ? d.backgroundDim : 'light',
  };
}

/**
 * Gives an existing invitation another template's look: its card design and page layout. The words,
 * questions, event, guests and replies stay, and so do the host's photo, opening line and background.
 */
export function withTemplateLook(target: FormSchema, template: FormSchema): FormSchema {
  const mine = target.settings.design;
  const look = template.settings.design;
  return {
    ...target,
    settings: {
      ...target.settings,
      design: look ? { ...look, ...hostBackground(mine), imageUrl: mine?.imageUrl, eyebrow: mine?.eyebrow } : mine,
      page: template.settings.page ?? target.settings.page,
    },
  };
}

/** The host's own page background, carried across preset and template changes. */
export function hostBackground(d: InvitationDesign | undefined): Partial<InvitationDesign> {
  const all: Partial<InvitationDesign> = { background: d?.background, backgroundColour: d?.backgroundColour, backgroundUrl: d?.backgroundUrl, backgroundDim: d?.backgroundDim };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined));
}

/** Cleans a design from the builder; `safeImage` vets the photo URL (lib/uploads safeImageUrl). */
export function sanitizeDesign(v: unknown, safeImage: (u: unknown) => string): InvitationDesign | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (!isPreset(o.preset)) return undefined;
  const hex = (x: unknown) => (typeof x === 'string' && HEX_RE.test(x) ? x.toUpperCase() : undefined);
  return {
    preset: o.preset,
    paper: hex(o.paper),
    ink: hex(o.ink),
    accent: hex(o.accent),
    font: DESIGN_FONTS.includes(o.font as DesignFont) ? (o.font as DesignFont) : undefined,
    ornament: ORNAMENTS.includes(o.ornament as DesignOrnament) ? (o.ornament as DesignOrnament) : undefined,
    shape: CARD_SHAPES.includes(o.shape as CardShape) && o.shape !== 'auto' ? (o.shape as CardShape) : undefined,
    opening: OPENINGS.includes(o.opening as InvitationOpening) && o.opening !== 'none' ? (o.opening as InvitationOpening) : undefined,
    effect: EFFECTS.includes(o.effect as InvitationEffect) && o.effect !== 'none' ? (o.effect as InvitationEffect) : undefined,
    align: o.align === 'start' || o.align === 'center' ? o.align : undefined,
    imageUrl: safeImage(o.imageUrl) || undefined,
    eyebrow: typeof o.eyebrow === 'string' ? o.eyebrow.trim().slice(0, 120) || undefined : undefined,
    titleStyle: sanitizeTextStyle(o.titleStyle),
    messageStyle: sanitizeTextStyle(o.messageStyle),
    background: BACKGROUNDS.includes(o.background as PageBackground) && o.background !== 'card' ? (o.background as PageBackground) : undefined,
    backgroundColour: hex(o.backgroundColour),
    backgroundUrl: safeImage(o.backgroundUrl) || undefined,
    backgroundDim: BACKGROUND_DIMS.includes(o.backgroundDim as BackgroundDim) && o.backgroundDim !== 'light' ? (o.backgroundDim as BackgroundDim) : undefined,
  };
}

/* ------------------------------- contrast check ------------------------------- */

function luminance(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** WCAG contrast ratio between two #rrggbb colours. */
export function contrastRatio(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Readable text colour (near-black or white) on a background, for buttons in the accent colour. */
export function onColor(bg: string) {
  return contrastRatio(bg, '#FFFBF7') >= contrastRatio(bg, '#111111') ? '#FFFBF7' : '#111111';
}

/** The accent darkened (or lightened) just enough to read on `bg` at WCAG AA, e.g. a coral accent on the white reply card. */
export function readableOn(accent: string, bg: string, min = 4.5): string {
  let c = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  const darker = luminance(bg) > 0.4;
  for (let i = 0; i < 40 && contrastRatio(toHex(c), bg) < min; i++) c = c.map((v) => (darker ? v * 0.92 : v + (255 - v) * 0.12));
  return toHex(c);
}
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();

/** Background of the details and reply cards (keep in step with --inv-sheet in app/invitation.css). */
export const SHEET_COLOR = '#FDFCFA';
