# Decisions

Hard-to-reverse choices only.

## 2026-12-05: Fork FormCraft instead of starting fresh
Gatherly is a fork of FormCraft (MIT). An invitation is a form whose schema has an `event`, so the builder, renderer, validation, reports, roles, notifications and backups are reused. Upstream fixes can be merged from the `upstream` remote. The original copyright notice stays in LICENSE.

## 2026-12-05: Schema changes through `prisma db push`, additive only
FormCraft creates and updates tables with `prisma db push` on start and has no migration history; Gatherly keeps that. Changes so far only add (the `Guest` table, `Submission.guestId`). Any change that drops or renames a column needs a proper migration path and a backup step first.

## 2026-12-05: No outbound calls by default
The update check (GitHub) is off unless `FC_UPDATE_CHECK=true`. Next.js telemetry is disabled in the image and `.env.example`. Fonts are downloaded at build time and served locally. Calendar links to Google and Outlook are plain links opened by the guest.

## 2026-12-05: Guest links are bearer tokens
A guest's link carries a 128-bit random token (`?g=`). Anyone with the link can reply as that guest; hosts can replace it. The calendar feed link is a 192-bit token of which only a SHA-256 hash is stored.

## 2026-12-05: Event times are wall time plus an IANA zone
`event.start` is stored as the local time where the event happens (`2027-03-06T17:00`) with `event.timezone`. Conversions use `Intl`, with no date library.
