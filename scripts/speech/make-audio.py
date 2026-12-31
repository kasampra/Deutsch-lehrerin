"""Speaks every sentence in sentences.json with an open German voice (Piper, Thorsten)."""
import json
import subprocess
import sys
import wave
from pathlib import Path

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
sentences = json.loads(Path(__file__).with_name("sentences.json").read_text(encoding="utf-8"))
for number, sentence in enumerate(sentences):
    subprocess.run(
        [sys.executable, "-m", "piper", "-m", "de_DE-thorsten-medium", "-f", str(out / f"{number}.wav"), "--", sentence["text"]],
        check=True,
    )

# One microphone recording: silence, a correct sentence, a pause, a sentence with a mistake, silence
recordings = {}
for number in (0, 6):
    with wave.open(str(out / f"{number}.wav")) as spoken:
        parameters = spoken.getparams()
        recordings[number] = spoken.readframes(spoken.getnframes())
with wave.open(str(out / "lesson.wav"), "wb") as lesson:
    lesson.setparams(parameters)
    silence = b"\0\0" * parameters.framerate
    lesson.writeframes(silence * 6 + recordings[0] + silence * 10 + recordings[6] + silence * 15)
