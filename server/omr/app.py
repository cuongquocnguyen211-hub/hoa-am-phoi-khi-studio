"""Hòa Âm Phối Khí – OMR server.

Receives a PDF or image of printed sheet music, runs Audiveris in batch mode
and returns the MusicXML it produced, together with the warnings Audiveris
logged, so the app can show which passages need checking. Nothing is kept
after the request: every job runs in its own temporary folder.
"""

from __future__ import annotations

import asyncio
import os
import re
import shutil
import subprocess
import tempfile
import time
import zipfile
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

AUDIVERIS = os.environ.get("AUDIVERIS_BIN", "/opt/audiveris/bin/Audiveris")
OCR_LANGS = os.environ.get("OMR_OCR_LANGS", "vie+eng")
MAX_BYTES = int(os.environ.get("OMR_MAX_MB", "25")) * 1024 * 1024
TIMEOUT_S = int(os.environ.get("OMR_TIMEOUT_S", "600"))
ALLOWED = {".pdf", ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp"}

# The app is a static site; it may be served from GitHub Pages, a local dev
# server or the installed PWA. Only the origins below may call this server.
DEFAULT_ORIGINS = (
    "https://cuongquocnguyen211-hub.github.io,"
    "http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173"
)
ORIGINS = [o.strip() for o in os.environ.get("OMR_ALLOWED_ORIGINS", DEFAULT_ORIGINS).split(",") if o.strip()]

app = FastAPI(title="Hoa Am Phoi Khi OMR")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_origin_regex=r"https://.*\.claudeusercontent\.com",
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

# Audiveris uses a lot of memory; one job at a time keeps a free host stable.
_lock = asyncio.Lock()

JAVA_OPTS = "-Djava.awt.headless=true -Xmx3g"


def _engine_version() -> str:
    try:
        out = subprocess.run([AUDIVERIS, "-batch", "-version"], capture_output=True, text=True, timeout=120,
                             env={**os.environ, "JAVA_TOOL_OPTIONS": JAVA_OPTS})
        m = re.search(r"Version:\s*(\S+)", out.stdout + out.stderr)
        return f"Audiveris {m.group(1)}" if m else "Audiveris"
    except Exception as e:  # pragma: no cover - diagnostic only
        return f"Audiveris (version unknown: {e})"


_VERSION: str | None = None


@app.get("/")
@app.get("/health")
def health():
    global _VERSION
    if _VERSION is None:
        _VERSION = _engine_version()
    return {"ok": True, "engine": _VERSION, "ocr": OCR_LANGS, "busy": _lock.locked()}


# Lines worth showing to the musician: problems Audiveris found on a page,
# system or measure. Plain progress lines are dropped.
_INTERESTING = re.compile(r"\b(WARN|ERROR)\b|abnormal|no staff|not recognized|failed|invalid", re.I)
_NOISE = re.compile(r"Tesseract|tessdata|JAVA_TOOL_OPTIONS|Picked up|font|SLF4J|Illegal reflective", re.I)


def _clean_log(text: str) -> list[str]:
    lines = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or not _INTERESTING.search(line) or _NOISE.search(line):
            continue
        line = re.sub(r"^\d{2}:\d{2}:\d{2}\.\d+\s*", "", line)  # drop timestamps
        line = re.sub(r"\[[^\]]*\]\s*", "", line, count=1)       # drop thread name
        if line not in lines:
            lines.append(line)
    return lines[:200]


def _read_musicxml(path: Path) -> str:
    if path.suffix.lower() == ".mxl":
        with zipfile.ZipFile(path) as z:
            root = None
            if "META-INF/container.xml" in z.namelist():
                m = re.search(r'full-path="([^"]+)"', z.read("META-INF/container.xml").decode("utf-8", "replace"))
                root = m.group(1) if m else None
            if not root:
                root = next(n for n in z.namelist() if n.lower().endswith((".xml", ".musicxml")) and not n.startswith("META-INF"))
            return z.read(root).decode("utf-8")
    return path.read_text(encoding="utf-8")


def _movement_key(p: Path):
    m = re.search(r"\.mvt(\d+)\.", p.name)
    return (int(m.group(1)) if m else 0, p.name)


def _run(input_path: Path, out_dir: Path) -> tuple[int, str]:
    cmd = [
        AUDIVERIS, "-batch", "-transcribe", "-export",
        "-output", str(out_dir),
        "-constant", f"org.audiveris.omr.text.Language.defaultSpecification={OCR_LANGS}",
        "-constant", "org.audiveris.omr.sheet.BookManager.useCompression=false",
        "-constant", "org.audiveris.omr.sheet.BookManager.useSeparateBookFolders=false",
        "--", str(input_path),
    ]
    env = {**os.environ, "JAVA_TOOL_OPTIONS": JAVA_OPTS, "HOME": str(out_dir.parent)}
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=TIMEOUT_S, env=env)
    return proc.returncode, proc.stdout + "\n" + proc.stderr


@app.post("/omr")
async def omr(file: UploadFile = File(...)):
    name = Path(file.filename or "score.pdf").name
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED:
        raise HTTPException(415, f"Unsupported file type {ext or '(none)'}; send PDF, PNG, JPG or TIFF.")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"File is larger than {MAX_BYTES // (1024 * 1024)} MB.")
    if not data:
        raise HTTPException(400, "Empty file.")

    async with _lock:
        work = Path(tempfile.mkdtemp(prefix="omr-"))
        try:
            # A plain ASCII name avoids any trouble with accents in file names.
            stem = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(name).stem).strip("_") or "score"
            inp = work / f"{stem}{ext}"
            inp.write_bytes(data)
            out = work / "out"
            out.mkdir()
            t0 = time.time()
            try:
                code, log = await asyncio.to_thread(_run, inp, out)
            except subprocess.TimeoutExpired:
                raise HTTPException(504, f"Recognition took longer than {TIMEOUT_S} s and was stopped. Try fewer pages.")
            files = sorted([p for p in out.rglob("*") if p.suffix.lower() in (".xml", ".mxl", ".musicxml")
                            and not p.name.endswith((".opus.xml",))], key=_movement_key)
            movements = []
            for p in files:
                try:
                    movements.append({"name": p.name, "musicxml": _read_musicxml(p)})
                except Exception as e:  # keep going; report it
                    log += f"\nWARN could not read {p.name}: {e}"
            if not movements:
                tail = [ln for ln in log.strip().splitlines() if ln.strip() and not _NOISE.search(ln)][-12:]
                detail = _clean_log(log)[-15:] or [f"Audiveris exited with code {code} and produced no MusicXML.", *tail]
                raise HTTPException(422, {"message": "No music could be recognized in this file.", "log": detail})
            return {
                "engine": _VERSION or "Audiveris",
                "movements": movements,
                "log": _clean_log(log),
                "seconds": round(time.time() - t0, 1),
            }
        finally:
            shutil.rmtree(work, ignore_errors=True)
