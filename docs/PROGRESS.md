# Progress

## Done
- Published at https://github.com/cloudit24/gatherly (image `ghcr.io/cloudit24/gatherly`).
- Rebrand to Gatherly, update check off by default.
- Invitations core: event model, guest page, RSVP and party size, conditional questions, ICS, capacity and reply-by checks.
- Builder: event editor, card designer, RSVP settings, invitation preview.
- Guest list page and API, sending links by email or WhatsApp.
- Calendar page and private feed.
- Dashboard cards, insights, reports.
- Page layouts (branch `feat/page-layouts`): grid model and sanitizer (`lib/page-layout.ts`), shared renderer (`components/invitation/page-renderer.tsx`), Page layout tab (`components/builder/page-designer.tsx`), a starter per template.
- Text style, card shape, change template, twelve templates, opening and effects (branch `feat/invitation-motion`): `lib/text-style.ts`, `components/invitation/motion.tsx`, `withTemplateLook` in `lib/design.ts`.
- Fireworks, confetti, professional effects (shimmer, rising dots, accent lines), seven Business templates, Slate and Harbour presets, Google Maps venue link (branch `feat/pro-templates-effects`): `venueMapLink` in `lib/calendar.ts`.
- Gatherly Powered by Cloudit24 credit, own page background (colour or photo), openings and effects playing in the editing canvas, five more openings (branch `feat/background-openings`): `hostBackground` in `lib/design.ts`, `trigger` on `InvitationMotion`.

- Project website (branch `docs/github-page`): `docs/index.html`, `docs/site.css`, `docs/site.js`, tokens from the Hallmark Specimen theme with the app's own Young Serif and Hanken Grotesk; screenshots in `docs/shots/` come from dev demo data only. Served by GitHub Pages from `main` `/docs` once Pages is switched on.

## Open
- Arabic and Tamil translations for the new strings (English shows until then).
- The Android app in `mobile/` still carries FormCraft's name.
- Internal environment variables keep the `FC_` prefix for compatibility.

- Every invitation template passing `sanitizePage` is not unit-tested: `lib/invitation-templates.ts` imports modules Node's test runner can't load without `.ts` extensions.

## Commands
- `npm test`, `npm run typecheck`, `npm run dev`
- `docker build -t gatherly:local .`
