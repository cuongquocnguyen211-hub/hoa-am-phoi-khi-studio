# Hòa Âm Phối Khí – audio transcription server

Turns a recording (MP3, WAV, M4A, AAC, OGG, FLAC) into the material the app
analyses and arranges: melody, bass line, chords, key, tempo, meter and beat
grid, each with a confidence.

- Separation: [Demucs](https://github.com/adefossez/demucs) `htdemucs` (vocals, drums, bass, other)
- Notes: [Basic Pitch](https://github.com/spotify/basic-pitch) (ONNX model, CPU)
- Beats, chroma: [librosa](https://librosa.org)

Endpoints:

- `GET /health` → `{ "ok": true, "engine": "Basic Pitch … + Demucs htdemucs" }`
- `POST /transcribe` (multipart: `file`, optional `separate=0|1`) →
  `{ duration, tempo, beats[], beatsPerBar, downbeatPhase, meterConfidence, key, melody[], bass[], chords[], notes[] }`
  Times are in seconds; `conf` values are 0..1.

Deploy: in Google Cloud Shell run `bash server/audio/deploy-cloud-run.sh`.
Test: `.github/workflows/audio-server.yml` builds the image and transcribes a
synthetic song with a known answer (`tests/make_test_audio.py`).
Files are processed in a temporary folder and deleted after each request.
