"""Regenerate English word-frequency bands using wordfreq 3.1.1."""
import json
from importlib.metadata import version
from pathlib import Path

from wordfreq import zipf_frequency

if version("wordfreq") != "3.1.1":
    raise RuntimeError("Install wordfreq==3.1.1 before regenerating.")
data = Path(__file__).resolve().parents[1] / "src" / "data"
words = (data / "allowed_words.txt").read_text().split()
# Quarter-point bins. Omit the bottom bin to keep the browser asset small.
bands = {word: band for word in words if (band := int(zipf_frequency(word, "en") * 4))}
(data / "zipf.json").write_text(json.dumps(bands, separators=(",", ":")) + "\n")
