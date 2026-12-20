# Hòa Âm Phối Khí Studio – Architecture

## 1. Platform decision: one installable PWA for Windows and iPhone

| Option | Windows | iPhone | Verdict |
|---|---|---|---|
| **Progressive Web App (chosen)** | Installs from Edge/Chrome as a desktop app, full screen, file handling for .musicxml/.mid | Installs from Safari via *Add to Home Screen*; full-screen, offline cache, mic recording, Web Audio | One codebase, one URL, instant updates, no App Store review |
| Native iOS + Windows apps | Best integration | Best integration | Two codebases, App Store fees/review, slower iteration |
| React Native / Capacitor wrapper | Possible later | Possible later | Can wrap this same web app later if App Store distribution is wanted |

Implications:
- **iPhone**: audio only starts after a tap (handled: the Play button unlocks Web Audio); Safari may evict storage of sites not used for weeks, so the app asks for persistent storage and cloud sync is the real backup; heavy tools (MuseScore, FluidSynth, Demucs, Basic Pitch-Python, Audiveris OMR) cannot run on the phone and belong to the server phase.
- **Windows**: large-screen layout with sidebar, multi-column panels, wide timeline and full conductor score; keyboard and mouse.
- The iPhone UI is a separate layout (bottom tab bar, mini player, single column, 44 px touch targets, safe-area insets), not a shrunken desktop.

## 2. Layers

```
UI (React)            Project · Analysis · Emotion · Arrange · Score & Parts · Timeline · Mixer · Quality · Export · Settings
Music engine (TS)     core/        model, theory, MusicXML read/write, MIDI import, demo
                      analysis/    key (Krumhansl–Kessler), chord inference (Viterbi), phrases/form, cadences, emotion, audio
                      arrange/     styles, plan (form/intensity/reharmonization), voicing, SATB part-writing, generators, QC, recommendations, instructions
Playback/export       playback/    look-ahead Web Audio scheduler, mixer, GM soundfonts + offline synth
                      export/      MusicXML, MIDI, WAV, MP3, ZIP (all parts), chord chart, ChordPro, performance notes
Storage               storage/db   IndexedDB (offline-first: projects, file blobs)
                      storage/sync Supabase Auth + Postgres + Storage, realtime change notifications
omr/                 OMR client (server address, upload, merge page movements) + reviewer (per-measure beat/range checks embedded in the MusicXML)
OMR server (done)     server/omr: Docker, Audiveris 5.11 batch → MusicXML, Tesseract eng+vie for lyrics, FastAPI; Google Cloud Run via server/omr/deploy-cloud-run.sh (Cloud Shell), CI-tested
audio/               audio-transcription client (server address, upload), transcription → Score (beat-grid time map, 16th quantization, pickup) + reviewer (doubtful measures embedded in the MusicXML as audio-review fields)
Audio server (done)   server/audio: Docker, Demucs htdemucs (stems) + Basic Pitch ONNX (melody/bass/salience) + librosa (beats); meter/downbeat from chord changes + bass onsets; Viterbi chord templates; Google Cloud Run via server/audio/deploy-cloud-run.sh, CI-tested on a synthetic song
Server (Phase 3)      Python worker: music21, MuseScore CLI (PDF engraving), FluidSynth (realistic audio)
```

**Single source of truth**: every arrangement is one `Score` object (notes in concert pitch). The conductor score, every individual part, the timeline, playback and every export are generated from it, so editing a note in a part changes the full score and vice-versa.

**MusicXML** is the interchange/editing format (import, export, transposed parts with `<transpose>`, chord symbols, lyrics, dynamics, rehearsal marks). **MIDI** is used for playback data exchange.

## 3. Database schema (Supabase / PostgreSQL)

See `supabase/schema.sql`.
- `projects(id uuid pk, user_id → auth.users, title, data jsonb, rev int, deleted bool, created_at, updated_at)` with row-level security (owner only) and realtime.
- Storage bucket `project-files` (private), path `user_id/project_id/file_id`, owner-only policies.
- `data` holds the source score, arrangements (scores + options + arranger notes) and file metadata.

Sync: local-first. Every local save bumps `rev`; the sync pushes dirty projects, pulls changed remote ones, uploads files, and if both sides changed it keeps the remote version and saves the local one as a "(conflict copy)" project so no work is lost. Sync runs on start, 3 s after edits, on focus/online, every 60 s and on realtime notifications.

## 4. AI workflow (how the arranger "thinks")

1. **Read** MusicXML/MIDI → model; record every uncertainty (missing tempo, repeats not expanded, tuplets, key changes).
2. **Analyse** key (profile correlation + key signature + final note), harmonic rhythm & chords (notated symbols are authoritative; otherwise beat-level Viterbi over diatonic, secondary-dominant and borrowed candidates with functional transition preferences, with confidence), roman numerals, phrases (4-bar default with cadential extension), melodic similarity → form letters, cadence types.
3. **Emotion**: per phrase, measurable cues → valence/arousal/tension → ranked emotions with the evidence listed separately from the interpretation; Journey Map of intensity and tension; never claims composer intent.
4. **Plan**: style → form (intro from the last phrase, N verses, ending tag), an intensity arc per verse (e.g. worship: soft → build → breakdown → full), climax placement from the analysis, melody-safe reharmonization per style.
5. **Orchestrate**: per section and instrument choose a role (melody, countermelody, pad, rhythm, bass, groove, SATB, descant, tacet). Generators write idiomatic parts: piano patterns (arpeggio, pulse, Alberti, gospel walk-ups), guitar barre-shape voicings with fingerpicking/strumming, bass approach notes, drum grooves with fills and crashes at transitions, string section voice-leading, countermelodies that move when the melody holds (call & response, echo motifs) and avoid parallels, SATB by dynamic programming over voice-leading rules.
6. **Check**: QC for ranges, transposition, breathing, low-register mud, monophonic overlaps, choir parallels/crossing/spacing, doubling of the vocal line, texture density in quiet sections; auto-fix for range problems.

## 5. Roadmap

- **Phase 1 (done in v0.1)**: PWA shell, offline DB, cloud sync, uploads/recording, MusicXML/MIDI import, analysis, emotion map, recommendations.
- **Phase 2 (v0.1 first version, continuing)**: arranger with 7 styles, individual parts, conductor score, timeline, playback/mixer, note editor, exports. Next: richer editing (drag notes, copy/paste, re-generate one section/instrument), multiple lyric verses, modulation tracking, more idioms per style, swing playback.
- **OMR (done, Dec 2026)**: PDF/JPG/PNG → Audiveris server → reviewed MusicXML → analysis/arranging. Next: show flagged measures highlighted on the score next to the page image; in-app correction of misread notes.
- **Audio → notes (done, Dec 2026)**: MP3/WAV/M4A → Demucs + Basic Pitch server → melody, bass, chords, key, tempo, meter with per-measure doubts → MusicXML → analysis/arranging. Next: lyrics (speech recognition), playing the separated stems in the mixer, triplet/swing quantization, highlighting doubtful measures on the score.
- **Phase 3**: server worker (Docker): music21 validation, MuseScore engraved PDFs, FluidSynth/high-quality sample rendering, performance optimization (Web Worker for arranging).

## 6. Reference material status

Available and used: Open Music Theory; Belkin *Artistic Orchestration*, *Theory of Orchestration*, *Principles of Counterpoint*; MIT 21M.302 chromatic-harmony overview and strict counterpoint summaries; TROMPA-MER (music emotion dataset paper); *Music Theory for the 21st-Century Classroom*.

Issues: the four Fankhauser *Harmony* volumes are scanned images without a text layer (need OCR to be searchable); `bk-O-O.pdf` is uploaded twice.

Missing references worth adding: an instrument range/transposition chart (e.g. Adler, *The Study of Orchestration*, or Rimsky-Korsakov's *Principles of Orchestration*, public domain); a vocal/choral arranging guide (ranges, divisi, worship-choir practice); a contemporary worship/gospel band arranging reference (rhythm-section idioms, gospel voicings); the music-emotion cue literature (Gabrielsson & Lindström 2010, Juslin & Laukka 2004); Gould, *Behind Bars* (notation/engraving rules).
