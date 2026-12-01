# Wedding Webapp

Local CMS (SQLite) → auto-built static site in `docs/` (`/` → `index.html`, `/thiep-moi/`, `/dang-ky/`, `/chuc-phuc/`;
the old `invite.html` / `rsvp.html` only redirect, keeping `?khach=…`).
Specs: `openspec/`, domain rules: `okf/`, plan: `PLAN.md`.

## Commands

```bash
npm install
npm run dev        # local CMS + Bulk Studio at http://127.0.0.1:4321 (auto-rebuilds docs/ on every change)
npm run build      # one-off build of data/wedding.db into docs/
npm test           # unit + integration (vitest)
npm run test:e2e   # Playwright, Mobile 390x844 + FullHD 1920x1080
npm run typecheck
```

Background music: upload tracks in the CMS (**Nhạc nền**). They are copied to `docs/assets/music/` and play in
order on the announcement and invitation pages (browsers that block autoplay start on the first tap).

Deploy with `npm run deploy` (commits `docs/` on `main` and pushes `main`; GitHub Pages serves `main:/docs`). `data/` (SQLite, original photos) stays on your machine.

## Languages (Vietnamese, English)

Every page has a VI / EN switcher. Vietnamese is the default; the choice is kept in `localStorage` and
`?lang=en` / `?lang=vi` selects a language from the link.

- Fixed wording: `tr('<Vietnamese>')` in the code, translated by hand in `src/shared/i18n/ui.ts`.
- CMS content: `npm run build` translates new or changed Vietnamese text with the local Claude Code CLI
  (`claude -p`, model `TRANSLATE_MODEL`, default `sonnet`) and stores it in `i18n/content.json`. Edit that file to
  correct a translation (existing entries are never overwritten), then build again. `TRANSLATE=off` skips the step.
  The CMS auto-rebuild only reads the file, so text edited in the CMS stays Vietnamese in English until the next
  `npm run build` (or `npm run deploy`).
- Guest names are shown as entered; the bulk JPEG cards stay Vietnamese.

## Google Sheets (RSVP + guest roster)

1. Create a spreadsheet, open **Extensions → Apps Script**, paste `src/gas/Code.gs`.
2. **Project Settings → Script Properties**: add `ADMIN_TOKEN` = a long random string.
3. **Deploy → New deployment → Web app** (Execute as: Me, Access: Anyone). Copy the `/exec` URL.
4. In the CMS, set `rsvpWebhookUrl` to that URL and `siteBaseUrl` to your public site URL.
5. Fill the `Invitation_List` sheet (created on first sync) with columns
   `Row_ID, Salutation, Guest_Name, Relationship, Count, Phone, Email`.

The RSVP form only uses the public upsert action. Roster sync / write-back require the admin token,
so guest phone numbers and emails are never exposed through the public URL.

## Wishes (`/chuc-phuc/`)

Wishes go to their own Google Form (CMS → **Google Form nhận lời chúc**: Form ID and the entry IDs of the name,
contact and message questions). Link that form to the RSVP spreadsheet (**Responses → Link to Sheets → Select
existing spreadsheet**) and its answers get their own tab. Without a complete form config the page posts to the
Apps Script Web App (`rsvpWebhookUrl`) instead, which writes the `Loi_Chuc` tab (`src/gas/Code.gs`).

## Environment variables (local CMS)

| Variable | Purpose |
| --- | --- |
| `SHEETS_ADMIN_TOKEN` | Same value as the Apps Script `ADMIN_TOKEN` (required for Bulk Studio sync) |
| `SHEETS_WEBHOOK_URL` | Optional override of `config.rsvpWebhookUrl` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Bulk email dispatch |
| `PORT`, `WEDDING_DB`, `WEDDING_DIST`, `WEDDING_MEDIA` | Paths/port overrides |

Bulk JPEG cards are written to `output/invitations-jpg/<Row_ID>_<Short_ID>_<slug>.jpg`.
