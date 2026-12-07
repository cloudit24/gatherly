/**
 * Fixed product credit shown on every page and public invitation. Not configurable from settings —
 * workspace owners add their own branding via footerText / footerUrl instead.
 * Gatherly is a fork of FormCraft (MIT); the upstream credit lives in LICENSE and README.
 */
export const POWERED_BY_NAME = 'Gatherly';
/** Project home. Override at build time with NEXT_PUBLIC_GATHERLY_PROJECT_URL for your own fork. */
export const POWERED_BY_URL = process.env.NEXT_PUBLIC_GATHERLY_PROJECT_URL || 'https://github.com/cloudit24/gatherly';
/** The company behind Gatherly, credited after the product name. Override with NEXT_PUBLIC_GATHERLY_COMPANY_URL. */
export const POWERED_BY_COMPANY = 'Cloudit24';
export const POWERED_BY_COMPANY_URL = process.env.NEXT_PUBLIC_GATHERLY_COMPANY_URL || 'https://github.com/cloudit24';
