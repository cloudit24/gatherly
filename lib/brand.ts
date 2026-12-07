/**
 * Fixed product credit shown on every page and public invitation. Not configurable from settings —
 * workspace owners add their own branding via footerText / footerUrl instead.
 * Gatherly is a fork of FormCraft (MIT); the upstream credit lives in LICENSE and README.
 */
export const POWERED_BY_NAME = 'Gatherly';
/** Gatherly's website, where "Powered by Gatherly" links. Override at build time with NEXT_PUBLIC_GATHERLY_PROJECT_URL for your own fork. */
export const POWERED_BY_URL = process.env.NEXT_PUBLIC_GATHERLY_PROJECT_URL || 'https://cloudit24.github.io/gatherly/';
