"""Compares a /transcribe JSON result with truth.json from make_test_audio.py.

Exits non-zero when the transcription misses the known answer by too much.
"""

import json
import sys

PC = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]


def main(result_path: str, truth_path: str) -> int:
    r = json.load(open(result_path))
    t = json.load(open(truth_path))
    print(f"separated={r['separated']} melodyFrom={r['melodyFrom']} tempo={r['tempo']} meter={r['beatsPerBar']} "
          f"(conf {r['meterConfidence']}) key={PC[r['key']['tonic']]} {r['key']['mode']} notes={r['notes']}")
    print("melody:", [n["pitch"] for n in r["melody"]])
    print("chords:", [f"{PC[c['root']]}{c['quality']}@{c['start']:.1f}" for c in r["chords"]])
    ok = True
    if abs(r["tempo"] - t["bpm"]) > 4:
        print(f"FAIL tempo {r['tempo']} != {t['bpm']}"); ok = False
    if (r["key"]["tonic"], r["key"]["mode"]) != (t["keyTonic"], t["keyMode"]):
        print("FAIL key"); ok = False
    want = t["melody"]
    got = [n["pitch"] for n in r["melody"]]
    # longest common subsequence ratio
    import difflib
    ratio = difflib.SequenceMatcher(None, want, got).ratio()
    print(f"melody match {ratio:.2f}")
    # A clean separated voice must give the tune; the fallbacks (no voice found, or no
    # separation) read a polyphonic texture and are only expected to be roughly right.
    need = 0.8 if r["melodyFrom"] == "vocals" else 0.4
    if ratio < need:
        print(f"FAIL melody (need {need} for melodyFrom={r['melodyFrom']})"); ok = False
    # chord root per bar (sampled at the middle of each bar)
    bar = 4 * 60 / t["bpm"]
    hits = 0
    for i, (root, _q) in enumerate(t["chords"]):
        mid = t["leadIn"] + (i + 0.5) * bar
        c = next((c for c in r["chords"] if c["start"] <= mid < c["end"]), None)
        hits += bool(c and c["root"] == root)
    print(f"chord roots {hits}/{len(t['chords'])}")
    if hits < len(t["chords"]) - 1:
        print("FAIL chords"); ok = False
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
