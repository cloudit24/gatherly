import type { PageLayout } from './page-layout';
import type { TextStyle } from './text-style';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'email'
  | 'phone'
  | 'radio'
  | 'checkbox'
  | 'select'
  | 'date'
  | 'rating'
  | 'scale'
  | 'terms'
  | 'file'
  /** Invitation reply: stored as 'yes' | 'maybe' | 'no' (see lib/rsvp.ts). */
  | 'rsvp'
  /** Party size: how many people are coming, the guest included. */
  | 'guests';

export interface FieldOption {
  id: string;
  /** Primary-language label; also the stored answer value. */
  label: string;
  /** Display-only label in the respondent's language (set at render time, never stored). */
  display?: string;
  /** Quiz mode: marks this option as a correct answer. */
  correct?: boolean;
  /** Quiz mode: points awarded when this option is selected. */
  points?: number;
}

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  placeholder?: string;
  helpText?: string;
  required: boolean;
  /** email / phone / text: reject a response whose answer was already submitted to this form. */
  unique?: boolean;
  /** radio / checkbox / select */
  options?: FieldOption[];
  /** rating / scale */
  min?: number;
  max?: number;
  minLabel?: string;
  maxLabel?: string;
  /** terms: the terms & conditions text shown in a scrollable box. */
  terms?: string;
  /** terms: optional http(s) link to the full terms. */
  termsUrl?: string;
  /** terms: text next to the agreement checkbox. */
  agreeLabel?: string;
  /** file: allowed kinds ('image' | 'pdf' | 'document' | 'spreadsheet' | 'any'). */
  fileKinds?: string[];
  /** file: how many files a respondent may attach (1–10). */
  maxFiles?: number;
  /** file: size limit per file in MB (1–25). */
  maxFileMb?: number;
  /** rsvp: offer "Maybe" as a third answer. */
  allowMaybe?: boolean;
  /** Only ask this question when another question's answer is one of `values` (e.g. meal choice only when attending). */
  showWhen?: FieldCondition;
  /** Personal guest links fill this question in from the guest list. */
  prefill?: GuestPrefill;
}

export interface FieldCondition {
  fieldId: string;
  values: string[];
}

export type GuestPrefill = 'name' | 'email' | 'phone';

export interface FormBranding {
  /** Uploaded image (/api/uploads/…) or absolute URL. */
  logoUrl?: string;
  /** Alignment of the whole header (logo, title, description). */
  logoAlign?: 'left' | 'center';
  /** Logo above the title (default) or beside it. */
  logoPlacement?: 'above' | 'inline';
  logoSize?: 'sm' | 'md' | 'lg';
  /** Hide the title on the form, e.g. when the logo already shows the name. */
  hideTitle?: boolean;
  /** Banner image shown at the top of the form. */
  coverUrl?: string;
  /** Accent palette key; empty means "use the workspace accent". */
  accent?: string;
}

/** How the public form is laid out (see lib/form-layout.ts). */
export type FormLayout = 'classic' | 'minimal' | 'steps' | 'split';

export interface FormSettings {
  submitLabel: string;
  successMessage: string;
  /** Enables correct-answer and point tracking on choice fields. */
  quiz: boolean;
  showScore: boolean;
  branding?: FormBranding;
  /** Form languages; the first one is the primary language the form is written in. */
  languages?: string[];
  /** Colour theme for respondents: follow their device, or force light / dark. */
  theme?: 'auto' | 'light' | 'dark';
  /** Form look for respondents; missing = classic. */
  layout?: FormLayout;
  /** One-tap questions (choice, dropdown, scale, rating) fold to one line once answered; tap to open again. */
  collapseAnswered?: boolean;
  /** Language the form opens in; empty = the visitor's browser language (then the primary language). */
  openLanguage?: string;
  /** How many times one person (device, optionally network) may respond; 0 / missing = unlimited. */
  perPersonLimit?: number;
  /** Also count responses from the same network (IP address). */
  limitByIp?: boolean;
  /** Shown to someone who already used up their responses. */
  limitMessage?: string;
  /** Extra alert recipients for this form who don't need a Gatherly account. */
  alerts?: FormAlertRecipient[];
  /** When set, new-response alerts for this form (team members' and extra recipients') only fire if it matches. */
  alertWhen?: FormAlertCondition;
  /** Extra recipients get each response straight away, or one summary a day. */
  alertDelivery?: FormAlertDelivery;
  /** Message sent to the person who filled the form. */
  confirm?: FormConfirm;
  /** How the invitation card looks (lib/design.ts). */
  design?: InvitationDesign;
  /** The invitation page's rows, columns and blocks (lib/page-layout.ts); missing = the classic stack. */
  page?: PageLayout;
}

/* ------------------------------- invitations ------------------------------- */

export type EventKind = 'wedding' | 'party' | 'birthday' | 'meeting' | 'conference' | 'other';
export type EventMode = 'in_person' | 'online' | 'hybrid';

export interface EventVenue {
  name?: string;
  address?: string;
  /** http(s) link to a map (OpenStreetMap, Google Maps, …). Nothing is embedded, so no map provider sees your guests. */
  mapUrl?: string;
  notes?: string;
}

export interface EventOnline {
  /** http(s) meeting link: Zoom, Google Meet, Teams, Jitsi or any other. */
  url?: string;
  /** Shown on the button, e.g. "Zoom". Empty = detected from the link. */
  provider?: string;
  /** Meeting ID, passcode, dial-in. */
  details?: string;
  /** Keep the link private until the guest replies "Attending". */
  revealAfterRsvp?: boolean;
}

export interface AgendaItem {
  id: string;
  /** "HH:MM" in the event's time zone. */
  time: string;
  title: string;
}

export interface EventDetails {
  kind: EventKind;
  /** Local wall time in `timezone`, "YYYY-MM-DDTHH:MM" (all-day: "YYYY-MM-DD"). */
  start: string;
  end?: string;
  allDay?: boolean;
  /** IANA time zone, e.g. "Asia/Dubai". */
  timezone: string;
  mode: EventMode;
  venue?: EventVenue;
  online?: EventOnline;
  /** "Hosted by …" */
  host?: string;
  dressCode?: string;
  agenda?: AgendaItem[];
  /** Most people who can attend (party sizes added up); 0 / missing = no limit. */
  capacity?: number;
  /** Last day to reply, "YYYY-MM-DD" in the event's time zone (inclusive). */
  rsvpBy?: string;
}

export type DesignPreset = 'letterpress' | 'garden' | 'midnight' | 'confetti' | 'memo' | 'deco' | 'blossom' | 'sky' | 'laurel' | 'slate' | 'harbour';
export type DesignFont = 'serif' | 'script' | 'sans' | 'display';
export type DesignOrnament = 'none' | 'rule' | 'frame' | 'corners';
/** Card proportions: auto fits the words; the others keep a printed card's shape (a minimum, never cropping). */
export type CardShape = 'auto' | 'portrait' | 'square' | 'landscape';
/** How the guest page appears when opened, and the effect that plays once it is open. */
/** What sits behind the card: a tint of the card colour, the host's colour, or the host's photo. */
export type PageBackground = 'card' | 'colour' | 'photo';
/** How much a background photo is washed toward the page tint so the page around the card stays calm. */
export type BackgroundDim = 'none' | 'light' | 'strong';
export type InvitationOpening = 'none' | 'reveal' | 'envelope' | 'curtains' | 'doors' | 'unfold' | 'flip' | 'pop';
export type InvitationEffect = 'none' | 'glitter' | 'balloons' | 'flowers' | 'leaves' | 'lasers' | 'fireworks' | 'confetti' | 'shimmer' | 'dots' | 'lines';

export interface InvitationDesign {
  preset: DesignPreset;
  /** Overrides of the preset's colours, as #rrggbb. */
  paper?: string;
  ink?: string;
  accent?: string;
  font?: DesignFont;
  ornament?: DesignOrnament;
  shape?: CardShape;
  opening?: InvitationOpening;
  effect?: InvitationEffect;
  align?: 'center' | 'start';
  /** Photo or artwork on the card (/api/uploads/…). */
  imageUrl?: string;
  /** Small line above the title, e.g. "Together with their families". */
  eyebrow?: string;
  /** Size and emphasis of the card's title and of its message. */
  titleStyle?: TextStyle;
  messageStyle?: TextStyle;
  /** The page around the card ('card' = a tint of the card's paper). */
  background?: PageBackground;
  backgroundColour?: string;
  /** Uploaded photo behind the card (/api/uploads/…). */
  backgroundUrl?: string;
  backgroundDim?: BackgroundDim;
}

export type AlertChannel = 'email' | 'whatsapp' | 'telegram';

export interface FormAlertRecipient {
  channel: AlertChannel;
  /** Email address, WhatsApp number (+country code) or Telegram chat ID / @channel. */
  to: string;
  /** Attach the response as a file (email / WhatsApp only). */
  attach: 'none' | 'pdf' | 'xlsx';
}

export interface FormAlertCondition {
  fieldId: string;
  op: 'is' | 'contains';
  value: string;
}

export interface FormAlertDelivery {
  mode: 'instant' | 'daily';
  /** "HH:MM", server time (daily only). */
  time: string;
}

export interface FormConfirm {
  whatsapp?: { enabled: boolean; fieldId: string; message: string };
  email?: { enabled: boolean; fieldId: string; subject: string; message: string };
  /** Attach the person's own response as a PDF. */
  attachPdf?: boolean;
}

/** Per-language overrides. Anything missing falls back to the primary language. */
export interface FieldTranslation {
  label?: string;
  placeholder?: string;
  helpText?: string;
  minLabel?: string;
  maxLabel?: string;
  terms?: string;
  agreeLabel?: string;
  /** option id → label */
  options?: Record<string, string>;
}

export interface FormTranslation {
  title?: string;
  description?: string;
  submitLabel?: string;
  successMessage?: string;
  /** field id → overrides */
  fields?: Record<string, FieldTranslation>;
}

export interface FormSchema {
  fields: FormField[];
  settings: FormSettings;
  /** language code → translations of the form's text */
  translations?: Record<string, FormTranslation>;
  /** Present on invitations: when and where the event happens. */
  event?: EventDetails;
}

export type FormStatus = 'DRAFT' | 'ACTIVE';

export type AnswerValue = string | string[] | number;
export type Answers = Record<string, AnswerValue>;

/** A form as it travels between server and client. */
export interface FormDTO {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  status: FormStatus;
  schema: FormSchema;
  slug: string | null;
  port: number | null;
  customDomain: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubmissionDTO {
  id: string;
  data: Answers;
  score: number | null;
  maxScore: number | null;
  language: string | null;
  /** Set when the reply came through a personal guest link. */
  guestId?: string | null;
  createdAt: string;
}

export interface HubForm {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  status: FormStatus;
  fieldCount: number;
  quiz: boolean;
  responses: number;
  lastResponseAt: string | null;
  updatedAt: string;
  /** Daily response counts for the last 14 days, oldest first. */
  spark: number[];
  /** Whether the current user may edit/delete this form. */
  canEdit: boolean;
  logoUrl: string | null;
  slug: string | null;
  port: number | null;
  customDomain: string | null;
  /** Invitations: event start as an ISO instant (UTC) and the headline RSVP numbers. */
  eventStart: string | null;
  eventKind: EventKind | null;
  /** The event's own time zone and whether it is all day, to show the start as the host set it. */
  eventTimezone: string | null;
  eventAllDay: boolean;
  /** The event has ended (worked out on the server, so the dashboard's filters don't depend on the browser clock). */
  eventPast: boolean;
  rsvp: RsvpSummary | null;
}

export interface RsvpSummary {
  /** Replies counted (latest per guest link, every open-link reply). */
  replies: number;
  attending: number;
  maybe: number;
  declined: number;
  /** People coming: party sizes of "attending" replies added up. */
  headcount: number;
  /** People who might come: party sizes of "maybe" replies. */
  maybeHeadcount: number;
  /** Guests on the guest list. */
  invited: number;
  /** Guests on the list who haven't replied yet. */
  pending: number;
  /** Guests who opened their personal link. */
  opened: number;
  capacity: number | null;
}
