"""Writes a synthetic test song with a known answer (used by CI and local tests).

8 bars of 4/4 at 96 BPM in C major, chords C | Am | F | G | C | F | G7 | C,
a melody line (harmonic tone with slight vibrato; Demucs usually files it under
"other", not "vocals", so CI exercises the instrumental fallback), a bass on chord roots,
sustained chord pads and a kick/snare pattern. Writes song.wav and truth.json.
"""

import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 44100
BPM = 96
BEAT = 60 / BPM
CHORDS = [(0, "maj"), (9, "min"), (5, "maj"), (7, "maj"), (0, "maj"), (5, "maj"), (7, "7"), (0, "maj")]
IV = {"maj": [0, 4, 7], "min": [0, 3, 7], "7": [0, 4, 7, 10]}
# melody (midi, beats) per bar, each bar sums to 4 beats
MELODY = [
    [(64, 1), (67, 1), (72, 2)], [(69, 1), (67, 1), (64, 2)], [(65, 1), (69, 1), (72, 1), (69, 1)], [(67, 3), (71, 1)],
    [(72, 2), (67, 2)], [(69, 1), (72, 1), (77, 2)], [(74, 1), (71, 1), (67, 2)], [(72, 4)],
]
LEAD_IN = 1.0  # seconds of silence before bar 1


def tone(f, dur, amp, harmonics=6, vib=0.0):
    t = np.arange(int(dur * SR)) / SR
    ph = 2 * np.pi * f * t + (vib * np.sin(2 * np.pi * 5.5 * t) / 5.5 if vib else 0)
    y = sum((0.6 ** k) * np.sin((k + 1) * ph) for k in range(harmonics))
    env = np.minimum(1, t / 0.02) * np.minimum(1, (dur - t) / 0.05).clip(0)
    return amp * y * env


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def main(out: Path):
    out.mkdir(parents=True, exist_ok=True)
    total = LEAD_IN + 8 * 4 * BEAT + 1.5
    n = int(total * SR)
    stems = {k: np.zeros(n) for k in ("vocals", "drums", "bass", "other")}
    cur = ["other"]

    def add(sig, at):
        i = int(at * SR)
        stems[cur[0]][i:i + len(sig)] += sig[: n - i]

    for b, (root, q) in enumerate(CHORDS):
        t0 = LEAD_IN + b * 4 * BEAT
        cur[0] = "other"
        for iv in IV[q]:
            add(tone(hz(48 + root + iv + (12 if root + iv < 7 else 0)), 4 * BEAT, 0.05, 4), t0)
        cur[0] = "bass"
        for k in range(2):
            add(tone(hz(36 + root), 2 * BEAT * 0.95, 0.18, 3), t0 + k * 2 * BEAT)
        cur[0] = "drums"
        for k in range(4):  # kick on 1 and 3, snare on 2 and 4
            tt = np.arange(int(0.12 * SR)) / SR
            if k % 2 == 0:
                add(0.5 * np.sin(2 * np.pi * (60 + 80 * np.exp(-tt * 40)) * tt) * np.exp(-tt * 25), t0 + k * BEAT)
            else:
                add(0.15 * np.random.default_rng(b * 4 + k).standard_normal(len(tt)) * np.exp(-tt * 30), t0 + k * BEAT)
        cur[0] = "vocals"
        pos = 0.0
        for m, d in MELODY[b]:
            add(tone(hz(m), d * BEAT * 0.92, 0.12, 6, vib=3), t0 + pos * BEAT)
            pos += d
    y = sum(stems.values())
    g = 1 / (np.max(np.abs(y)) * 1.1)
    sf.write(str(out / "song.wav"), np.stack([y * g, y * g], 1), SR)
    for k, v in stems.items():  # what a perfect separation would give (to test the stem path without Demucs)
        sf.write(str(out / f"{k}.wav"), np.stack([v * g, v * g], 1), SR)
    truth = {"bpm": BPM, "beatsPerBar": 4, "leadIn": LEAD_IN, "keyTonic": 0, "keyMode": "major",
             "chords": [[r, q] for r, q in CHORDS], "melody": [m for bar in MELODY for m, _ in bar]}
    (out / "truth.json").write_text(json.dumps(truth))


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "."))
