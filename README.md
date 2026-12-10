# Mahad Course Player & Free Arabic AI Study Studio

A fast, dark-themed course player for eMahad Alim recordings (Lugha, Sarf, Nahw, and Fiqh) with a built-in **Free Arabic AI Study Studio** and zero-cost **Cloudflare Pages** deployment.

## Features

- **Upgraded Course Player**: Resume last watched lesson, jump to next unwatched, filter by Unwatched / Completed / Bookmarked / Notes, sort oldest/newest, cross-subject search, Theater Mode, and keyboard shortcuts (`?`).
- **Personal Notes & Arabic Harakat Bar**: Auto-saved per-lesson notes with clickable Arabic vowel marks and Markdown export.
- **Study Timer, Streak & Backup**: Built-in Pomodoro focus timer (25/15/5 min), daily study streak, subject progress dashboard, JSON backup/restore, and in-app **+ Add Recording** manager.
- **Free Arabic AI Study Studio**:
  - **AI Arabic Tutor**: Context-aware chat powered by **Cloudflare Workers AI** (free tier: 10,000 Neurons/day, no paid API keys) with an automatic built-in offline Arabic fallback.
  - **Sarf Verb Conjugator**: 14-pronoun tables for Past, Present, and Imperative + interactive conjugation drills for preset or custom 3-letter Arabic roots.
  - **Nahw & I'rab Guide**: Searchable grammar cards with vowelized examples.
  - **Flashcards & Quiz**: Curated Lugha/Sarf/Nahw/Fiqh decks, custom card creator, mastery tracking, and multiple-choice quiz mode.

## Deploy Free on Cloudflare Pages

1. Push these project files to your GitHub repository (`setupmyhp-del/Class-recs`) — put `index.html`, `styles.css`, `app.js`, `arabic-study.js`, `videos.js`, `videos.json`, and `functions/` at the root of the repo.
2. Go to [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Select your `Class-recs` repository.
4. Use these build settings:
   - **Framework preset**: `None`
   - **Build command**: *(leave blank)*
   - **Build output directory**: `/`
5. Click **Save and Deploy**. Your site will be live on `*.pages.dev` for free!
6. **Enable the Free AI Tutor (Workers AI)**:
   - Open your new Cloudflare Pages project → **Settings** → **Bindings** (or **Functions** → **Workers AI bindings**).
   - Click **Add** → **Workers AI** → set **Variable name** to `AI` → Save.
   - Trigger one redeploy (or push any commit) so `/api/ai-tutor` activates with Cloudflare's free Llama 3.1 model!

## Weekly Auto-Sync from eMahad (100% Free)

This project includes a GitHub Actions workflow (`.github/workflows/sync-recordings.yml`) and zero-dependency sync script (`scripts/sync-emahad.mjs`) that automatically checks eMahad's **Lugha Class**, **Sarf Class**, **Nahw Class**, and **Fiqh Class** pages every Sunday night, adds any new recordings to `videos.json` and `videos.js`, and pushes to GitHub—which automatically redeploys Cloudflare Pages.

To turn it on:
1. In your GitHub repo (`Class-recs`), go to **Settings → Secrets and variables → Actions → New repository secret**.
2. Add two secrets:
   - `EMAHAD_USERNAME` — your eMahad Campus username
   - `EMAHAD_PASSWORD` — your eMahad Campus password
3. *(Optional)* Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (Workers AI free tier) if you also want AI-generated short subtitles on new recordings.
4. Go to the **Actions** tab → **Weekly eMahad Recordings Sync** → click **Run workflow** anytime to test it immediately!

