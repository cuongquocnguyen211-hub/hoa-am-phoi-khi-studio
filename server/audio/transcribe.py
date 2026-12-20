"""Audio -> notes for Hòa Âm Phối Khí.

Pipeline (every step reports how sure it is; nothing is filled in by guessing):

1. Decode any audio file with ffmpeg (MP3, WAV, M4A, AAC, OGG, FLAC, WebM).
2. Separate the recording into stems with Demucs (vocals, drums, bass, other)
   when it is installed. Without stems the melody is taken from the full mix
   and flagged as less reliable.
3. Transcribe notes with Spotify's Basic Pitch (ONNX model, CPU):
   - melody: the vocal stem, reduced to one line (the loudest note at a time);
     if the vocal stem is silent (instrumental), the top line of "other".
   - bass: the bass stem, reduced to its lowest line.
   - harmony: Basic Pitch's pitch-salience map of "other" + "bass", folded into
     a 12-tone chroma per beat (overtones are already removed by the model).
4. Beats and tempo with librosa (drum stem when available); meter (3 or 4 beats
   per bar) and the downbeat are chosen where chord changes and bass onsets
   line up best, with a confidence.
5. Chords per beat by template matching against a small vocabulary
   (major, minor, 7, maj7, m7, dim, sus4) with Viterbi smoothing, so one
   noisy beat does not create a chord; the bass note gives inversions.
6. Key from the whole chroma (Krumhansl–Kessler profiles).

Times are returned in seconds together with the beat grid; the app converts
them to measures and beats and marks low-confidence measures.
"""

from __future__ import annotations

import logging
import os
import subprocess
from dataclasses import dataclass
from pathlib import Path

import numpy as np

log = logging.getLogger("transcribe")

SR = 22050  # analysis sample rate (Basic Pitch resamples internally to 22050 as well)

# ----------------------------------------------------------------- decoding


def decode(src: Path, dst: Path, sr: int = 44100) -> float:
    """Decodes any audio to 16-bit stereo WAV with ffmpeg; returns duration in seconds."""
    cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", str(src),
           "-vn", "-ac", "2", "-ar", str(sr), "-c:a", "pcm_s16le", str(dst)]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    if p.returncode != 0 or not dst.exists():
        raise ValueError(f"Could not decode the audio file: {p.stderr.strip()[-300:] or 'unknown format'}")
    import soundfile as sf
    info = sf.info(str(dst))
    return float(info.frames) / float(info.samplerate)


def load_mono(path: Path, sr: int = SR) -> np.ndarray:
    import librosa
    y, _ = librosa.load(str(path), sr=sr, mono=True)
    return y.astype(np.float32)


# ----------------------------------------------------------------- separation


def demucs_available() -> bool:
    try:
        import demucs  # noqa: F401
        import torch  # noqa: F401
        return True
    except Exception:
        return False


DEMUCS_MODEL = os.environ.get("DEMUCS_MODEL", "htdemucs")


def separate(wav: Path, out_dir: Path) -> dict[str, Path]:
    """Splits a 44.1 kHz stereo WAV into vocals/drums/bass/other WAV stems."""
    import soundfile as sf
    import torch
    from demucs.apply import apply_model
    from demucs.pretrained import get_model

    torch.set_num_threads(max(1, os.cpu_count() or 1))
    model = get_model(DEMUCS_MODEL)
    model.eval()
    data, sr = sf.read(str(wav), dtype="float32", always_2d=True)
    mix = torch.from_numpy(data.T.copy())
    if sr != model.samplerate:
        import julius
        mix = julius.resample_frac(mix, sr, model.samplerate)
    ref = mix.mean(0)
    mean, std = ref.mean(), ref.std() + 1e-8
    with torch.no_grad():
        est = apply_model(model, ((mix - mean) / std)[None], split=True, overlap=0.25, shifts=0, progress=False)[0]
    est = est * std + mean
    stems: dict[str, Path] = {}
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, wav_t in zip(model.sources, est):
        p = out_dir / f"{name}.wav"
        sf.write(str(p), wav_t.numpy().T, model.samplerate, subtype="PCM_16")
        stems[name] = p
    return stems


def mix_stems(paths: list[Path], dst: Path) -> Path:
    import soundfile as sf
    total = None
    sr = 44100
    for p in paths:
        d, sr = sf.read(str(p), dtype="float32", always_2d=True)
        total = d if total is None else total[: len(d)] + d[: len(total)]
    sf.write(str(dst), total, sr, subtype="PCM_16")
    return dst


def rms(path: Path) -> float:
    y = load_mono(path, 11025)
    return float(np.sqrt(np.mean(y ** 2))) if len(y) else 0.0


# ----------------------------------------------------------------- Basic Pitch


@dataclass
class NoteEv:
    start: float
    end: float
    pitch: int
    amp: float

    def as_dict(self):
        return {"start": round(self.start, 3), "end": round(self.end, 3), "pitch": int(self.pitch), "conf": round(float(self.amp), 3)}


_MODEL = None


def _bp_model():
    global _MODEL
    if _MODEL is None:
        from basic_pitch import FilenameSuffix, build_icassp_2022_model_path
        from basic_pitch.inference import Model
        _MODEL = Model(build_icassp_2022_model_path(FilenameSuffix.onnx))
    return _MODEL


def basic_pitch(path: Path, fmin: float | None = None, fmax: float | None = None,
                onset: float = 0.5, frame: float = 0.3, min_ms: float = 90.0):
    """Runs Basic Pitch; returns (notes, note posteriorgram [frames x 88], frame rate)."""
    from basic_pitch.inference import predict
    out, _midi, events = predict(str(path), _bp_model(), onset_threshold=onset, frame_threshold=frame,
                                 minimum_note_length=min_ms, minimum_frequency=fmin, maximum_frequency=fmax,
                                 multiple_pitch_bends=False, melodia_trick=True)
    notes = [NoteEv(float(s), float(e), int(p), float(a)) for (s, e, p, a, _b) in events]
    notes.sort(key=lambda n: (n.start, n.pitch))
    # Basic Pitch frames: 22050 Hz / 256 hop = 86.13 fps
    return notes, np.asarray(out["note"], dtype=np.float32), 22050.0 / 256.0


def drop_overtones(notes: list[NoteEv]) -> list[NoteEv]:
    """Removes notes that are most likely the octave / twelfth overtone of a stronger lower note."""
    keep = []
    for n in notes:
        dur = n.end - n.start
        ghost = False
        for m in notes:
            if m is n or (n.pitch - m.pitch) not in (12, 19, 24):
                continue
            overlap = min(n.end, m.end) - max(n.start, m.start)
            if overlap > 0.5 * dur and abs(n.start - m.start) < 0.08 and m.amp >= 0.8 * n.amp:
                ghost = True
                break
        if not ghost:
            keep.append(n)
    return keep


def one_line(notes: list[NoteEv], prefer: str) -> list[NoteEv]:
    """Reduces polyphonic notes to one line.

    prefer="loud": at any moment keep the note with the highest amplitude (vocals);
    prefer="high": the highest note (top line of an instrumental part);
    prefer="low":  the lowest note (bass line).
    A note that overlaps a kept note is dropped when it starts while the kept one
    sounds; otherwise the kept note is shortened so the line stays monophonic.
    """
    if not notes:
        return []
    notes = drop_overtones(notes)
    key = {"loud": lambda n: n.amp * min(1.0, (n.end - n.start) / 0.25),
           "high": lambda n: n.pitch + n.amp,
           "low": lambda n: -n.pitch + n.amp}[prefer]
    # group notes whose onsets are within 50 ms: choose the best of each group
    groups: list[list[NoteEv]] = []
    for n in sorted(notes, key=lambda n: n.start):
        if groups and n.start - groups[-1][0].start < 0.05:
            groups[-1].append(n)
        else:
            groups.append([n])
    line: list[NoteEv] = []
    for g in groups:
        if prefer == "high":  # the top line among the clearly audible notes, not a faint harmonic
            loud = max(n.amp for n in g)
            g = [n for n in g if n.amp >= 0.6 * loud]
        best = max(g, key=key)
        if line and best.start < line[-1].end - 1e-3:
            prev = line[-1]
            # a weaker note starting inside a stronger, longer note is an overtone / bleed
            if key(best) < key(prev) and best.start - prev.start < 0.5 * (prev.end - prev.start):
                continue
            prev.end = best.start
            if prev.end - prev.start < 0.06:
                line.pop()
        line.append(NoteEv(best.start, best.end, best.pitch, best.amp))
    return [n for n in line if n.end - n.start >= 0.06]


# ----------------------------------------------------------------- beats, meter


def beat_grid(y: np.ndarray, sr: int = SR):
    import librosa
    env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=512)
    tempo, frames = librosa.beat.beat_track(onset_envelope=env, sr=sr, hop_length=512, units="frames", tightness=100)
    tempo = float(np.atleast_1d(tempo)[0])
    beats = librosa.frames_to_time(frames, sr=sr, hop_length=512)
    if len(beats) < 4:
        return tempo, beats, 0.0, []
    ibi = np.diff(beats)
    med = float(np.median(ibi))
    # Prefer a beat between 60 and 140 BPM: hymns and worship songs are usually counted in quarters there.
    bpm = 60.0 / med
    if bpm > 150:
        beats = beats[::2]
    elif bpm < 55 and len(beats) > 1:
        mids = (beats[:-1] + beats[1:]) / 2
        beats = np.sort(np.concatenate([beats, mids]))
    ibi = np.diff(beats)
    med = float(np.median(ibi))
    tempo = 60.0 / med
    dev = np.abs(ibi - med) / med
    steadiness = float(np.clip(1.0 - np.mean(dev) * 3, 0, 1))
    unsteady = [i for i, d in enumerate(dev) if d > 0.15]  # beat indices where the pulse wobbles
    return tempo, beats, steadiness, unsteady


def beat_chroma(sal: np.ndarray, fps: float, beats: np.ndarray, end: float) -> np.ndarray:
    """Folds an 88-key salience map into a 12-bin chroma per beat interval."""
    edges = np.concatenate([beats, [end]])
    out = np.zeros((len(beats), 12), dtype=np.float32)
    for i in range(len(beats)):
        a, b = int(edges[i] * fps), max(int(edges[i] * fps) + 1, int(edges[i + 1] * fps))
        seg = sal[a:b]
        if not len(seg):
            continue
        v = seg.mean(0)
        for k in range(88):
            out[i, (k + 21) % 12] += v[k]
    return out


def bass_per_beat(bass: list[NoteEv], beats: np.ndarray, end: float) -> list[int | None]:
    edges = np.concatenate([beats, [end]])
    res: list[int | None] = []
    for i in range(len(beats)):
        a, b = edges[i], edges[i + 1]
        best, dur = None, 0.0
        for n in bass:
            o = min(b, n.end) - max(a, n.start)
            if o > dur:
                best, dur = n.pitch % 12, o
        res.append(best if dur > 0.3 * (b - a) else None)
    return res


def meter_and_phase(chroma: np.ndarray, bass_onset: np.ndarray, accent: np.ndarray):
    """Chooses 3 or 4 beats per bar and the downbeat offset.

    Downbeats tend to carry chord changes, new bass notes and stronger accents.
    Returns (beats_per_bar, phase, confidence 0..1).
    """
    n = len(chroma)
    if n < 8:
        return 4, 0, 0.0
    norm = chroma / (np.linalg.norm(chroma, axis=1, keepdims=True) + 1e-9)
    change = np.concatenate([[1.0], 1 - np.sum(norm[1:] * norm[:-1], axis=1)])
    z = lambda v: (v - v.mean()) / (v.std() + 1e-9)  # noqa: E731
    novelty = z(change) + 0.7 * z(bass_onset) + 0.5 * z(accent)
    scores = []
    for m in (4, 3):
        for p in range(m):
            on = novelty[p::m]
            off = np.delete(novelty, np.arange(p, n, m))
            scores.append(((on.mean() - off.mean()) * (1.0 if m == 4 else 0.92), m, p))  # mild prior for 4/4
    scores.sort(reverse=True)
    best, second = scores[0], scores[1]
    conf = float(np.clip((best[0] - max(second[0], 0)) / (abs(best[0]) + 1e-9), 0, 1)) if best[0] > 0 else 0.0
    return best[1], best[2], conf


# ----------------------------------------------------------------- chords

PC_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
QUALITIES = {  # intervals; weights favour the triad so sevenths need real evidence
    "maj": [0, 4, 7], "min": [0, 3, 7], "7": [0, 4, 7, 10], "maj7": [0, 4, 7, 11],
    "min7": [0, 3, 7, 10], "dim": [0, 3, 6], "sus4": [0, 5, 7],
}
PRIOR = {"maj": 1.0, "min": 1.0, "7": 0.93, "maj7": 0.9, "min7": 0.92, "dim": 0.85, "sus4": 0.85}


def _templates():
    labels, T = [], []
    for q, iv in QUALITIES.items():
        for r in range(12):
            v = np.zeros(12)
            for k, i in enumerate(iv):
                v[(r + i) % 12] = 1.0 if k < 3 else 0.7
            v[r] += 0.3  # root emphasis
            labels.append((r, q))
            T.append(v / np.linalg.norm(v))
    return labels, np.array(T)


def detect_chords(chroma: np.ndarray, bass_pc: list[int | None], switch_penalty: float = 0.12):
    labels, T = _templates()
    prior = np.array([PRIOR[q] for _, q in labels])
    energy = chroma.sum(1)
    norm = chroma / (np.linalg.norm(chroma, axis=1, keepdims=True) + 1e-9)
    sim = (norm @ T.T) * prior  # beats x labels
    # bass supports chords containing it, especially as root
    for i, b in enumerate(bass_pc):
        if b is None:
            continue
        for j, (r, q) in enumerate(labels):
            if b == r:
                sim[i, j] += 0.08
            elif (b - r) % 12 in QUALITIES[q]:
                sim[i, j] += 0.03
    n, k = sim.shape
    # Viterbi: staying costs nothing, switching costs switch_penalty
    score = sim[0].copy()
    back = np.zeros((n, k), dtype=np.int32)
    for i in range(1, n):
        best_prev = int(np.argmax(score))
        stay = score
        switch = score[best_prev] - switch_penalty
        choose_switch = switch > stay
        back[i] = np.where(choose_switch, best_prev, np.arange(k))
        score = np.where(choose_switch, switch, stay) + sim[i]
    path = [int(np.argmax(score))]
    for i in range(n - 1, 0, -1):
        path.append(int(back[i, path[-1]]))
    path.reverse()
    quiet = energy < 0.08 * (np.median(energy[energy > 0]) if np.any(energy > 0) else 1)
    out = []
    for i, j in enumerate(path):
        r, q = labels[j]
        row = np.sort(sim[i])[::-1]
        margin = float(row[0] - row[1])
        fit = float(sim[i, j])
        conf = float(np.clip(0.35 + (fit - 0.6) * 1.2 + margin * 3, 0.05, 0.97))
        if quiet[i]:
            out.append(None)
            continue
        b = bass_pc[i]
        out.append({"root": r, "quality": q, "bass": b if b is not None and b != r and (b - r) % 12 in QUALITIES[q] else None,
                    "conf": round(conf, 2)})
    return out


def merge_chords(per_beat: list, beats: np.ndarray, end: float):
    """Joins consecutive beats with the same chord; the bass note heard on most of them gives the inversion."""
    edges = np.concatenate([beats, [end]])
    res = []
    for i, c in enumerate(per_beat):
        if c is None:
            continue
        if res and res[-1]["root"] == c["root"] and res[-1]["quality"] == c["quality"] and res[-1]["_end"] == i:
            res[-1]["_end"] = i + 1
            res[-1]["_conf"].append(c["conf"])
            res[-1]["_bass"].append(c["bass"])
        else:
            res.append({**c, "_start": i, "_end": i + 1, "_conf": [c["conf"]], "_bass": [c["bass"]]})
    out = []
    for c in res:
        bs = c["_bass"]
        top = max(set(bs), key=bs.count)
        out.append({"start": round(float(edges[c["_start"]]), 3), "end": round(float(edges[c["_end"]]), 3), "beat": c["_start"],
                    "beats": c["_end"] - c["_start"], "root": c["root"], "quality": c["quality"],
                    "bass": top if bs.count(top) * 2 > len(bs) else None,
                    "conf": round(float(np.mean(c["_conf"])), 2)})
    return out


# ----------------------------------------------------------------- key

KK_MAJ = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
KK_MIN = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def estimate_key(chroma_total: np.ndarray):
    res = []
    for mode, prof in (("major", KK_MAJ), ("minor", KK_MIN)):
        for t in range(12):
            r = float(np.corrcoef(chroma_total, np.roll(prof, t))[0, 1])
            res.append((r, t, mode))
    res.sort(reverse=True)
    conf = float(np.clip((res[0][0] - res[1][0]) * 4 + 0.4, 0.1, 0.97))
    return {"tonic": res[0][1], "mode": res[0][2], "r": round(res[0][0], 3), "conf": round(conf, 2),
            "alternatives": [{"tonic": t, "mode": m, "r": round(r, 3)} for r, t, m in res[1:3]]}


# ----------------------------------------------------------------- pipeline


def transcribe(src: Path, work: Path, separate_stems: bool = True, max_seconds: float = 600,
               given_stems: dict[str, Path] | None = None) -> dict:
    """given_stems: pre-separated stems (tests only)."""
    work.mkdir(parents=True, exist_ok=True)
    wav = work / "mix.wav"
    duration = decode(src, wav)
    if duration < 2:
        raise ValueError("The recording is shorter than 2 seconds.")
    if duration > max_seconds:
        raise ValueError(f"The recording is longer than {int(max_seconds // 60)} minutes; trim it and try again.")
    notes: list[str] = []
    stems = given_stems
    if stems:
        pass
    elif separate_stems and demucs_available():
        try:
            stems = separate(wav, work / "stems")
        except Exception as e:  # keep going on the full mix, but say so
            log.exception("separation failed")
            notes.append(f"separation-failed: {e}")
    elif separate_stems:
        notes.append("separation-unavailable")

    if stems:
        vocal_level = rms(stems["vocals"])
        mix_level = rms(wav) + 1e-9
        has_vocals = vocal_level / mix_level > 0.12
        melody_src = stems["vocals"] if has_vocals else stems["other"]
        harmony_src = mix_stems([stems["other"], stems["bass"]], work / "harmony.wav")
        bass_src = stems["bass"]
        beat_src = mix_stems([stems["drums"], stems["bass"]], work / "rhythm.wav") if rms(stems["drums"]) / mix_level > 0.05 else wav
        melody_from = "vocals" if has_vocals else "instrumental"
    else:
        melody_src = harmony_src = bass_src = beat_src = wav
        melody_from = "mix"

    # melody
    # From a full mix the bass would leak into the melody, so start higher (about B2).
    mel_raw, _, _ = basic_pitch(melody_src, fmin=80 if stems else 120, fmax=1400, onset=0.5, frame=0.3, min_ms=100)
    melody = one_line(mel_raw, "high" if melody_from == "instrumental" else "loud")
    # bass
    bass_raw, _, _ = basic_pitch(bass_src, fmin=30, fmax=300, onset=0.45, frame=0.3, min_ms=110)
    bass = one_line(bass_raw, "low")
    # harmony salience
    _, sal, fps = basic_pitch(harmony_src, onset=0.5, frame=0.3)

    # beats
    y_beat = load_mono(beat_src)
    tempo, beats, steadiness, unsteady = beat_grid(y_beat)
    if len(beats) < 8:
        # too few beats (free rhythm / very short): fall back to an even grid and say so
        notes.append("no-steady-beat")
        step = 60.0 / (tempo if 40 < tempo < 220 else 90.0)
        beats = np.arange(0, duration, step)
        steadiness = 0.0
    chroma = beat_chroma(sal, fps, beats, duration)
    bpc = bass_per_beat(bass, beats, duration)
    edges = np.concatenate([beats, [duration]])
    bass_onset = np.array([sum(1 for n in bass if edges[i] - 0.07 <= n.start < edges[i] + 0.12) for i in range(len(beats))], dtype=float)
    import librosa
    env = librosa.onset.onset_strength(y=y_beat, sr=SR, hop_length=512)
    bf = np.clip(librosa.time_to_frames(beats, sr=SR, hop_length=512), 0, len(env) - 1)
    accent = env[bf]
    beats_per_bar, phase, meter_conf = meter_and_phase(chroma, bass_onset, accent)
    per_beat = detect_chords(chroma, bpc)
    chords = merge_chords(per_beat, beats, duration)
    key = estimate_key(chroma.sum(0) + 1e-6)

    return {
        "duration": round(duration, 2),
        "separated": bool(stems),
        "melodyFrom": melody_from,
        "tempo": round(tempo, 1),
        "steadiness": round(steadiness, 2),
        "unsteadyBeats": unsteady,
        "beats": [round(float(b), 3) for b in beats],
        "beatsPerBar": beats_per_bar,
        "downbeatPhase": phase,
        "meterConfidence": round(meter_conf, 2),
        "key": key,
        "melody": [n.as_dict() for n in melody],
        "bass": [n.as_dict() for n in bass],
        "chords": chords,
        "notes": notes,
    }
