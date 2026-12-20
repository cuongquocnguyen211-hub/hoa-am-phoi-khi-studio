# Hòa Âm Phối Khí – AI Music Arranger Studio

An installable web app (PWA) for **Windows and iPhone** that analyses music, maps its emotional journey, harmonizes, orchestrates, and writes a **playable part for every instrument** plus a **synchronized conductor score**, with playback, editing and exports.

## What works in v0.1
- Projects saved on the device (offline) and optionally synced to the cloud (same projects on PC and iPhone).
- Upload MusicXML (.musicxml/.xml/.mxl), MIDI, audio (MP3/WAV/M4A), PDF and images; record audio on the phone.
- Analysis: key (with confidence and evidence), meter, tempo, melody range, chords + roman numerals (notated or inferred with confidence), secondary dominants/borrowed chords, phrases, form, cadences. Uncertain information is listed, never invented.
- Emotional Journey Map: per-phrase emotions with the musical evidence kept separate from the interpretation.
- Instrument recommendations by style and emotion; add/remove/replace instruments and set skill level.
- Arranger, 7 styles (Faithful, Acoustic, Contemporary Band, Cinematic Orchestra, Gospel, Classical, Contemporary Worship): intro, verses with an intensity arc, ending tag, melody-safe reharmonization, countermelodies, call-and-response, fills, SATB choir part-writing, correct ranges and transpositions.
- Conductor score (transposed or concert pitch) and individual parts rendered as notation; note editor (changes update score and parts together).
- Timeline (who plays what, where), quality control with auto-fix, playback with solo/mute/volume and a moving cursor.
- **Read notes from PDF and photos (OMR)**: a "Read notes" button sends printed sheet music to your own free Audiveris server (see below) and imports the result as MusicXML. Every measure is checked (beats vs time signature, range); suspicious measures are listed for checking against the page, never silently "fixed".
- Export: MusicXML (full score, concert-pitch score, every part), MIDI (full and per part), WAV, MP3, ZIP package, chord chart, ChordPro, performance instructions, print/PDF.

Not yet (planned, see `docs/ARCHITECTURE.md`): audio-to-notes transcription, studio-quality server audio rendering, engraved PDFs via MuseScore.

## Run locally
```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (theory, MusicXML round-trip, analysis, all 7 styles)
npm run build    # production build in dist/
```

## Publish (free) so it works on Windows and iPhone
**GitHub Pages**: the workflow `.github/workflows/pages.yml` builds and deploys on every push to `main`. In the repository: Settings → Pages → Source: *GitHub Actions*. (GitHub Pages needs a public repository on the free plan.) Alternatives: Cloudflare Pages, Netlify or Vercel (connect the repo, build command `npm run build`, output folder `dist`) – these also work with a private repository.

Then:
- **Windows**: open the site in Edge or Chrome → install icon in the address bar.
- **iPhone**: open in Safari → Share → *Add to Home Screen*.

## Cloud sync (one-time setup, ~5 minutes)
1. Create a free project at supabase.com.
2. SQL editor → paste and run `supabase/schema.sql`.
3. Authentication → URL configuration: add your site URL as a redirect URL.
4. Project settings → API: copy the *Project URL* and the *anon public* key.
5. In the app: Settings → paste both → Save → create an account / sign in. Do the same sign-in on the other device.

(Or set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build variables so users only need to sign in.)

## Sheet music reading server (OMR, one-time setup, ~10 minutes)
Reading PDF/JPG/PNG uses [Audiveris](https://github.com/Audiveris/audiveris) in Docker (`server/omr`), hosted on a free Hugging Face Space. Step-by-step guide (Vietnamese): [`docs/OMR-SETUP.md`](docs/OMR-SETUP.md).
1. Create a free account at huggingface.co and an access token with **Write** permission.
2. GitHub repository → Settings → Secrets and variables → Actions → New repository secret `HF_TOKEN` = the token.
3. Actions → *OMR server (Audiveris)* → Run workflow (it also runs on every change to `server/omr` on `main`). It tests the server on sample scores, creates the Space `<your-hf-name>/hoa-am-phoi-khi-omr` and prints its address.
4. In the app: Settings → Sheet music reading → paste `https://<your-hf-name>-hoa-am-phoi-khi-omr.hf.space` → Save and test.

Any Docker host with ~2 GB RAM works too: `docker build -t omr server/omr && docker run -p 7860:7860 omr`. Allowed browser origins are set with `OMR_ALLOWED_ORIGINS`.
