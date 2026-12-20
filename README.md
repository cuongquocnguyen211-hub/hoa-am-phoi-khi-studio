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
- Export: MusicXML (full score, concert-pitch score, every part), MIDI (full and per part), WAV, MP3, ZIP package, chord chart, ChordPro, performance instructions, print/PDF.

Not yet (planned, see `docs/ARCHITECTURE.md`): reading printed notation from PDF/photos (OMR), audio-to-notes transcription, studio-quality server audio rendering, engraved PDFs via MuseScore.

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
