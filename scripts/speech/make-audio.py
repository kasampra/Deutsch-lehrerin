"""Speaks every sentence in sentences.json with an open German voice (Piper, Thorsten)."""
import json
import subprocess
import sys
from pathlib import Path

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
sentences = json.loads(Path(__file__).with_name("sentences.json").read_text(encoding="utf-8"))
for number, sentence in enumerate(sentences):
    subprocess.run(
        [sys.executable, "-m", "piper", "-m", "de_DE-thorsten-medium", "-f", str(out / f"{number}.wav"), "--", sentence["text"]],
        check=True,
    )
