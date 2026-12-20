---
title: Hoa Am Phoi Khi OMR
emoji: 🎼
colorFrom: indigo
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

# Hòa Âm Phối Khí – OMR server

Reads printed sheet music (PDF, PNG, JPG) with [Audiveris](https://github.com/Audiveris/audiveris)
and returns MusicXML to the Hòa Âm Phối Khí Studio app.

- `GET /health` → `{ "ok": true, "engine": "Audiveris …" }`
- `POST /omr` (multipart field `file`) → `{ "movements": [{ "name", "musicxml" }], "log": [...], "seconds" }`

Uploaded files are processed in a temporary folder and deleted immediately after.
This folder is deployed automatically from the app's GitHub repository
(`server/omr`) by the workflow `.github/workflows/omr-server.yml`.
