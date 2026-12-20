"""CI helper: summarise an /omr response and fail if no notes came back."""
import json
import sys

r = json.load(open(sys.argv[1]))
if "movements" not in r:
    print(json.dumps(r, indent=1)[:3000])
    sys.exit(1)
xml = r["movements"][0]["musicxml"]
print("movements:", len(r["movements"]), "seconds:", r["seconds"], "notes:", xml.count("<note"),
      "measures:", xml.count("<measure "), "lyrics:", xml.count("<lyric"))
print("log:", *r["log"][:20], sep="\n  ")
assert xml.count("<note") > 20, "too few notes recognized"
