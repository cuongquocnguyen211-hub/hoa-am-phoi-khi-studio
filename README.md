# Hòa Âm Phối Khí – AI Music Arranger Studio

An installable web app (PWA) for **Windows and iPhone** that analyses music, maps its emotional journey, harmonizes, orchestrates, and writes a **playable part for every instrument** plus a **synchronized conductor score**, with playback, editing and exports.

## What works in v0.1
- Projects saved on the device (offline) and optionally synced to the cloud (same projects on PC and iPhone).
- Upload MusicXML (.musicxml/.xml/.mxl), MIDI, audio (MP3/WAV/M4A), PDF and images; record audio on the phone.
- Analysis: key (with confidence and evidence), meter, tempo, melody range, chords + roman numerals (notated or inferred with confidence), secondary dominants/borrowed chords, phrases, form, cadences. Uncertain information is listed, never invented.
- Emotional Journey Map: per-phrase emotions with the musical evidence kept separate from the interpretation.
- Instrument recommendations by style and emotion; add/remove/replace instruments and set skill level.
- Arranger, 9 styles (**Modern Worship**, Simple Worship Band, Faithful, Acoustic, Contemporary Band, Cinematic Orchestra, Gospel, Classical, Contemporary Worship): intro, verses with an intensity arc, ending tag, melody-safe reharmonization, countermelodies, call-and-response, fills, SATB choir part-writing, correct ranges and transpositions.
- Conductor score (transposed or concert pitch) and individual parts rendered as notation; note editor (changes update score and parts together).
- Timeline (who plays what, where), quality control with auto-fix, playback with solo/mute/volume and a moving cursor.
- **Read notes from PDF and photos (OMR)**: a "Read notes" button sends printed sheet music to your own free Audiveris server (see below) and imports the result as MusicXML. Every measure is checked (beats vs time signature, range); suspicious measures are listed for checking against the page, never silently "fixed".
- Export: MusicXML (full score, concert-pitch score, every part), MIDI (full and per part), WAV, MP3, ZIP package, chord chart, ChordPro, performance instructions, print/PDF. **Export for FL Studio**: a type-1 MIDI package (named track per instrument, GM programs, drums on channel 10, tempo, time signature, section markers, pickup aligned to the bar grid) plus per-instrument MIDI files and a song map; Vietnamese guide [`docs/FL-STUDIO.md`](docs/FL-STUDIO.md).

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

## Sheet music reading server (OMR, one-time setup, ~15 minutes)
Reading PDF/JPG/PNG uses [Audiveris](https://github.com/Audiveris/audiveris) in Docker (`server/omr`), CI-tested on sample scores by `.github/workflows/omr-server.yml`. Default host: **Google Cloud Run** (bills per request; light use fits the free tier). Step-by-step guide (Vietnamese): [`docs/OMR-SETUP.md`](docs/OMR-SETUP.md).

**Modern Worship style** (Vietnamese guide: [`docs/THO-PHUONG-HIEN-DAI.md`](docs/THO-PHUONG-HIEN-DAI.md)): modern worship song form (intro · verse / pre-chorus / chorus · interlude · breakdown verse · bridge that builds 3–4 times · anthem final chorus · spontaneous loop · pad ending), pad in the key, ambient piano, Rhodes with melody-safe 7th/9th colors, ambient guitar with tempo-synced dotted-8th delay, lead/rhythm guitar, synth bass, acoustic + electronic drums, strings, backing vocals and SATB choir; at most four accompanying instruments in quiet sections; plus a production & mix sheet (pan, EQ, dynamics, reverb/delay from the tempo, mastering and live targets) in the Mixer, the instructions and the FL Studio package.

**Worship band in one step** (Vietnamese guide: [`docs/BAN-NHAC-THO-PHUONG.md`](docs/BAN-NHAC-THO-PHUONG.md)): drop a PDF → notes and lyrics are read, repeats/endings/D.C. written out, a *Simple Worship Band* arrangement is made with plain-language mood cues (STILL · BUILD · STRONG · CLIMAX) on every part, and real PDF files are exported: one book (leader's guide + lyrics & chords + full score + all parts) or one PDF per instrument, each part with the melody and Vietnamese/English lyrics above it. Lyrics can be taken exactly from the PDF's own text layer or typed per verse and language.
1. Google Cloud console: accept terms and create a billing account.
2. [Open this repository in Cloud Shell](https://shell.cloud.google.com/cloudshell/editor?cloudshell_git_repo=https://github.com/cuongquocnguyen211-hub/hoa-am-phoi-khi-studio&cloudshell_git_branch=main&cloudshell_workspace=.) and run `bash server/omr/deploy-cloud-run.sh` (creates/uses a project, enables Cloud Run/Build/Artifact Registry, deploys 2 vCPU / 4 GiB, concurrency 1, scale to zero) – it prints the `https://….run.app` address.
3. In the app: Settings → Sheet music reading → paste the address → Save and test.

Other hosts: any Docker host with ~2 GB RAM (`docker build -t omr server/omr && docker run -p 7860:7860 omr`). A Hugging Face Space deploy is available in the workflow (Docker Spaces need a PRO plan): set repository variable `OMR_DEPLOY_HF=true` and secret `HF_TOKEN`. Allowed browser origins: `OMR_ALLOWED_ORIGINS`.
