# Heavenly Order

A phone-first web app where readers explore the ring, mirror, and parallel literary structures of the Quran, sūrah by sūrah, powered by live Quran Foundation content.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server
- `pnpm --filter @workspace/heavenly-order run dev` — run the web app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- Required secrets: `QF_CLIENT_ID`, `QF_CLIENT_SECRET` (Quran Foundation Production Content API credentials)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind CSS + Wouter (`artifacts/heavenly-order`)
- API: Express 5 (`artifacts/api-server`)
- Validation & API codegen: OpenAPI 3.1 + Orval (`lib/api-spec`, `lib/api-zod`, `lib/api-client-react`)

## Where things live

- `artifacts/api-server/data/surahs/` — per-sūrah structure JSON files (author's literary structures only; never store Quran text here)
- `artifacts/api-server/src/lib/quran-foundation.ts` — server-only Quran Foundation OAuth2 + Content API v4 client
- `artifacts/api-server/src/lib/surah-loader.ts` — reads available sūrah JSON files dynamically
- `artifacts/api-server/src/routes/surahs.ts` — `GET /api/surahs` and `GET /api/surahs/:surahNumber`
- `artifacts/heavenly-order/src/pages/home.tsx` — Home page listing available sūrahs
- `artifacts/heavenly-order/src/pages/surah.tsx` — Generic sūrah page (`/:surahNumber`)
- `artifacts/heavenly-order/src/lib/pairs.ts` — Twin-pair color palette (A–J)

## Architecture decisions

- **No Quran text stored in the project or database:** All Arabic text (`text_uthmani`) and Sahih International translation (translation ID 20) are fetched live on the server from Quran Foundation's Production Content API.
- **Server-only credentials:** `QF_CLIENT_ID` and `QF_CLIENT_SECRET` live only in Replit Secrets and are never exposed to the browser.
- **Generic sūrah pages:** Quran text and chapter metadata load live for all 114 sūrahs; adding a JSON structure file in `artifacts/api-server/data/surahs/` automatically enables its structure views.
- **Share-card pair labels are display-only:** Renumber pairs from A outward in the rendered image; keep source labels and sūrah-page labels unchanged.
- **Scope fallback:** The OAuth2 token client requests granular scopes (`content.quran.read content.translations.read`) and falls back to `content` automatically if `invalid_scope` is returned.

## Product

- Step 1 (complete): Foundation setup, Quran Foundation credentials in Secrets, `/` home listing, and generic `/:surahNumber` page (tested with `/80` Sūrah ʿAbasa) showing section titles, āyah ranges, and live Sahih International translation and Arabic text.
- Step 2 (complete): Full reading experience matching `phone.html` — sticky header with proportional pinned bar + Map sheet, reading settings (`Aa`: text size 16–24px + Light/Dark), compact fold map with dismissible first-time note and How to read sheet, clean section headers (depth line + dots, solid letter chip, Inner structure tag, Twin with 6s Back button, Connections), Connections bottom sheet (Both texts / Inner structure tabs, multi-view switch with credits, expandable inner connections), and āyah number pop-up (Quran.com link + Share copy/toast). Always spell `sūrah`/`sūrahs` with the macron, wrap Arabic end-of-āyah markers from Quran Foundation in ornate parentheses, and place English `﴾n﴿` markers after the translation text.
- Step 3 (complete): Responsive Tablet upright (768–1023px), Tablet sideways (1024–1299px), Desktop (1300–1399px), and three-column desktop (1400px+) layouts — fixed left shape panel (300px / 360px), middle reading column up to 700px, and a right Connections panel that slides in below 1400px and stays pinned to the active section at 1400px+ (380px). "Both" mode uses side-by-side English/Arabic rows whenever the text column is at least 560px wide.
- Step 4 (complete): Quran.com (Quran ID) OAuth2 + PKCE sign-in (`openid profile bookmark`, callback `/api/auth/callback`), AES-256-GCM encrypted server-side sessions in PostgreSQL (`user_sessions`) with HTTP-only `ho_session` cookies, token revocation on sign-out, "Delete my data" account wipe, Account menu on all pages, and live synced Quran.com āyah bookmarks (`mushafId=4`) in the āyah pop-up with tinted bookmarked āyah markers.
- Step 5 (complete): Live Quran Foundation chapter recitation player (`GET /api/surahs/:surahNumber/audio/:reciterId`) with per-āyah millisecond timestamps, floating player bar across all screen sizes, reciter chooser defaulting to Mahmoud Khalil Al-Husary (Murattal) and excluding Mishary, real-time āyah highlighting + smooth auto-scroll (including Arabic-anchored scroll in stacked Both mode), "Recite from here" in the āyah number pop-up, pinned bar & sidebar syncing, and reciter attribution in the footer.
- Step 6 (complete): Share the open reading as a server-rendered PNG from `GET /api/share/:surahNumber.png?reading=:readingId`. Cards use 1080×1350, or 1080×1920 when a deep structure needs the extra height; text scales from 36px down to 25px before switching to Compact spacing. Pair colors repeat after J, and the selected reading controls the share sheet preview and page metadata.

## User preferences

- Non-developer user: explain changes in plain language and ask before big decisions.
- Follow the build order step by step; do not jump ahead to later steps before the user confirms the current step works on their phone.

## Gotchas

- Avoid JSX generic type arguments like `<Segmented<Mode> />` in Vite files — Replit's `cartographer` plugin injects attributes after the tag name and breaks Babel parsing on `<Tag<T>>`. Use typed `options` + inferred generics instead.
