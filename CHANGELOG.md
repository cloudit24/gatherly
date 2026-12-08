# Changelog

## 0.1.0 (unreleased)

First Gatherly release, forked from FormCraft.

### Fixed
- In the editor, clicking an opening, an effect or Play now plays it even when the computer asks for reduced motion (Windows with Animation effects off), so the host can see what they picked. Guests who turn motion off still get the page at once.
- The installers show a GATHERLY banner, "Invitations you host yourself" and the website link instead of FormCraft's. On Linux without Docker, `install.sh` offers to install it with Docker's official script (https://get.docker.com) and starts it; Windows points to Docker Desktop via winget.
- Invitations ignore the form's Split and Minimal looks, so the reply form no longer draws a second title panel inside its column. The template picker no longer offers a form look for invitations.
- The "Powered by" credit sits centred in the invitation footer instead of at the bottom edge of the pill.

### Changed
- The footer credit reads "Powered by Gatherly" and links to the Gatherly website, https://cloudit24.github.io/gatherly/ (override with `NEXT_PUBLIC_GATHERLY_PROJECT_URL`).

### Added
- README opens with an animated banner (an envelope opening to the Gatherly card, still for reduced motion), the one-line install for Linux, macOS and Windows, screenshots and a link to the website; the full feature list follows unchanged.
- A project website in `docs/` for GitHub Pages: the page opens like an invitation, shows the guest page, card designer and guest list from screenshots of placeholder invitations, and leads with the one-line install. Fonts are bundled; motion respects reduced-motion.
- Five more openings: curtains and doors that part when the guest opens them, and a card that unfolds, flips over or pops in.
- Card design plays an opening or effect on the card you're editing as soon as you click it, without switching to Preview.
- Page background in Card design: keep the tint from the card, pick your own colour, or upload a photo behind the card, softened none, light or strong. Changing template or preset keeps it.
- Google Maps location for the venue: paste a place's share link, or guests get an "Open in Google Maps" search for the venue and address. Links only, nothing embedded.
- Opening and effects: a guest page can open with a gentle reveal or an envelope the guest opens, then play glitter, confetti, balloons, fireworks, flowers, falling leaves or lasers once, or a quiet professional one: shimmer, rising dots or accent lines. Set in Card design, with a Play button for the preview. Guests with reduced motion, or without scripts, get the page at once.
- Change template on any invitation, published or not: swaps the card design and page layout and keeps the wording, questions, event, guests, replies, photo and opening line.
- Page layout: column widths sit first in the row panel, with a Swap columns button.
- Card shape in Card design: fit the words, portrait, square or landscape. Long text grows the card rather than being cut off.
- Text style: size (small to extra large), bold, italic and underline for heading and text blocks and for the card's title and message.
- Invitations: an event on any form (date, time zone, in person / online / hybrid, venue, meeting link, host, dress code, programme, guest limit, reply-by date) and nineteen invitation templates, seven of them for business meetings (board, client, webinar, product launch, away day, training, networking).
- Card designer with eleven presets, custom colours with contrast checks, four bundled typefaces, ornaments and a photo.
- Guest page: invitation card, details card, reply card, add to calendar (.ics, Google, Outlook), local-time hint.
- RSVP and party-size questions, questions shown only for certain answers, prefill from the guest list, private meeting links revealed after a "coming" reply, replies closed after the reply-by date or when full.
- Guest list: personal links, paste import, status, send links by email or WhatsApp, new link, CSV export.
- Calendar page and a private calendar feed with live headcounts.
- Headcount on the dashboard, in insights, in PDF and Excel reports; filter replies by RSVP answer.
- Page layouts: design the invitation page on a 12-column grid like Bootstrap. Rows of 1 to 4 columns, each with its own width (narrow to edge-to-edge), background (paper, white, accent or a picture) and spacing; blocks for the card, details (all or some of them), reply form, headings, text, pictures, buttons, dividers and space. Six starter layouts (Classic, Side by side, Hero banner, Split screen, Magazine, Letter) in a new Page layout tab with a phone preview.
- Each invitation template starts from its own layout, so templates differ in arrangement and not only in colour.
- Gatherly's own mark, a sealed envelope, in the favicon, header, loader and "Powered by" credit (replaces FormCraft's colour bars).

### Changed
- Renamed to Gatherly; the dashboard sorts by event date and filters upcoming and past events.
- The update check is off by default (`FC_UPDATE_CHECK=false`), so the app makes no outbound calls unless you turn it on.
