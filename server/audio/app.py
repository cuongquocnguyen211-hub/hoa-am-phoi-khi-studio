"""Hòa Âm Phối Khí – audio transcription server.

Receives a recording (MP3, WAV, M4A, AAC, OGG, FLAC, WebM), separates it into
stems with Demucs, transcribes melody and bass with Basic Pitch, and detects
beats, meter, key and chords (see transcribe.py). Returns times in seconds,
the beat grid and a confidence for every estimate; the app turns this into a
score and marks the measures to check. Nothing is kept after the request.
"""

from __future__ import annotations

import asyncio
import os
import re
import shutil
import tempfile
import time
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

import transcribe as tx

MAX_BYTES = int(os.environ.get("AUDIO_MAX_MB", "60")) * 1024 * 1024
MAX_SECONDS = float(os.environ.get("AUDIO_MAX_MINUTES", "10")) * 60
ALLOWED = {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".oga", ".flac", ".webm", ".mp4", ".opus", ".wma", ".aif", ".aiff"}

DEFAULT_ORIGINS = (
    "https://cuongquocnguyen211-hub.github.io,"
    "http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173"
)
ORIGINS = [o.strip() for o in os.environ.get("AUDIO_ALLOWED_ORIGINS", DEFAULT_ORIGINS).split(",") if o.strip()]

app = FastAPI(title="Hoa Am Phoi Khi audio transcription")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_origin_regex=r"https://.*\.claudeusercontent\.com",
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

# Separation uses all CPUs and several GB of memory: one job at a time.
_lock = asyncio.Lock()


def _engines() -> dict:
    out = {"transcription": "Basic Pitch (Spotify) 0.4", "separation": None}
    if tx.demucs_available():
        out["separation"] = f"Demucs {tx.DEMUCS_MODEL}"
    return out


@app.get("/")
@app.get("/health")
def health():
    e = _engines()
    return {"ok": True, "service": "audio", "engine": " + ".join(x for x in e.values() if x), **e, "busy": _lock.locked(),
            "maxMinutes": MAX_SECONDS / 60}


@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...), separate: str = Form("1")):
    name = Path(file.filename or "audio.mp3").name
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED:
        raise HTTPException(415, f"Unsupported file type {ext or '(none)'}; send MP3, WAV, M4A, AAC, OGG or FLAC.")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"File is larger than {MAX_BYTES // (1024 * 1024)} MB.")
    if not data:
        raise HTTPException(400, "Empty file.")
    async with _lock:
        work = Path(tempfile.mkdtemp(prefix="audio-"))
        try:
            stem = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(name).stem).strip("_") or "audio"
            src = work / f"{stem}{ext}"
            src.write_bytes(data)
            t0 = time.time()
            try:
                res = await asyncio.to_thread(tx.transcribe, src, work / "job", separate not in ("0", "false", "no"), MAX_SECONDS)
            except ValueError as e:
                raise HTTPException(422, str(e))
            res["seconds"] = round(time.time() - t0, 1)
            res["engine"] = health()["engine"]
            return res
        finally:
            shutil.rmtree(work, ignore_errors=True)
