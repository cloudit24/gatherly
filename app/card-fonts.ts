// Faces for invitation cards and the guest-facing pages. next/font downloads them at build time and
// serves them from this server, so no guest's browser ever asks a font CDN for anything.
import { Bricolage_Grotesque, Hanken_Grotesk, Pinyon_Script, Young_Serif } from 'next/font/google';

const serif = Young_Serif({ weight: '400', subsets: ['latin'], variable: '--font-card-serif', display: 'swap' });
const script = Pinyon_Script({ weight: '400', subsets: ['latin'], variable: '--font-card-script', display: 'swap', preload: false });
const sans = Hanken_Grotesk({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-card-sans', display: 'swap' });
const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-card-display', display: 'swap', preload: false });

/** Class names that declare the --font-card-* variables; set once on <html>. */
export const cardFontVars = [serif.variable, script.variable, sans.variable, display.variable].join(' ');
