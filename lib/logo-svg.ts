/**
 * The Gatherly mark ("Sealed envelope"): a cream envelope with its flap closed by a round seal, on the
 * app's deep red tile. Readable from a 16px favicon up to the phone app icon. It keeps fixed colours so it
 * reads the same with every accent; the `LogoColors` argument is kept for compatibility with older callers
 * and is ignored. The master artwork is public/brand/gatherly-icon.svg.
 */
export interface LogoColors {
  light: string;
  mid: string;
  dark: string;
}

const TILE = '#9B1B22';
const PAPER = '#FBF5EC';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function logoSvgBody(_c?: LogoColors, _id?: string) {
  return `
<rect width="32" height="32" rx="7.7" fill="${TILE}"/>
<rect x="5.5" y="9" width="21" height="14.5" rx="1.6" fill="${PAPER}"/>
<path d="M6.2 10 16 17.2 25.8 10" fill="none" stroke="${TILE}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>
<circle class="fc-seal" cx="16" cy="17.4" r="3" fill="${TILE}" stroke="${PAPER}" stroke-width="1.1"/>`;
}

export function logoSvg(c: LogoColors) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${logoSvgBody(c, 'sha')}</svg>`;
}
