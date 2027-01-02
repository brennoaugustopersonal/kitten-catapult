"""Render the original Dayglass and Mouse March loops with Python and ffmpeg."""

from array import array
from math import exp, pi, sin, tanh
from pathlib import Path
from random import Random
from subprocess import run


RATE = 22050
OUT = Path(__file__).resolve().parents[1] / "public" / "assets" / "audio"


def render(name, bpm, chords, melody, boss=False):
    beat = 60 / bpm
    length = round(len(chords) * 4 * beat * RATE)
    mix = [0.0] * length
    random = Random(45)

    def add(at, note, beats, level, voice):
        start = round(at * beat * RATE)
        duration = beats * beat
        freq = 440 * 2 ** ((note - 69) / 12)
        for k in range(round(duration * RATE)):
            t = k / RATE
            env = min(1, t / .009, (duration - t) / .048)
            phase = 2 * pi * freq * t
            if voice == "bell":
                value = (sin(phase) + .23 * sin(phase * 2) * exp(-12 * t)
                         + .13 * sin(phase * 3.01) * exp(-21 * t)) * exp(-4.4 * t)
            elif voice == "bass":
                value = (sin(phase) + .35 * sin(2 * phase) + .15 * sin(3 * phase)) * exp(-4 * t)
            elif voice == "kick":
                value = sin(2 * pi * (45 * t + 1.9 * (1 - exp(-23 * t)))) * exp(-19 * t)
            elif voice == "brush":
                value = (random.random() * 2 - 1) * exp(-35 * t)
            else:
                value = (sin(phase) + .15 * sin(phase * 2)) * min(1, t / .13, (duration - t) / .16)
            mix[(start + k) % length] += level * value * env

    for bar, (root, third, fifth, seventh) in enumerate(chords):
        start = bar * 4
        chord = [root, third, fifth, seventh]
        for note in chord[1:]:
            add(start, note, 3.95, .065 if boss else .10, "pad")
        for i, at in enumerate((0, 1.5, 2, 3.5) if boss else (0, 2.5)):
            add(start + at, root - 12 if i % 2 == 0 else fifth - 24, .72, .44 if boss else .25, "bass")
        for i, note in enumerate(melody[bar]):
            if note is not None:
                add(start + i * .5, note, 1.5, .37 if boss else .46, "bell")
                add(start + i * .5 + .75, note, 1, .055, "bell")
        for i in range(8):
            if boss or i % 2:
                add(start + i * .5, 0, .22, (.10 if i % 2 else .05) if boss else .022, "brush")
        if boss:
            for at in (0, 1.75, 2.5):
                add(start + at, 0, .48, .42, "kick")

    pcm = array("h", (int(tanh(s) * 26000) for s in mix))
    run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
         "-i", "-", "-b:a", "80k", str(OUT / f"{name}.mp3")], input=pcm.tobytes(), check=True)


if __name__ == "__main__":
    render("adventure", 92,
           [(60, 64, 67, 71), (57, 60, 64, 67), (53, 57, 60, 64), (55, 59, 62, 69)] * 2,
           [(76, None, 79, 83, None, 79, 76, None), (72, None, 76, 81, 79, None, 76, None),
            (77, None, 76, 72, 74, None, 76, None), (79, None, 81, 79, None, 74, 71, None),
            (76, 79, 84, None, 83, 79, None, 76), (81, None, 79, 76, None, 72, 76, None),
            (77, 81, 84, None, 81, 77, None, 76), (74, 76, 79, None, 76, 74, 71, None)])
    render("boss", 126,
           [(57, 60, 64, 67), (53, 57, 60, 64), (55, 59, 62, 65), (52, 56, 59, 62)] * 2,
           [(69, None, 72, 64, 67, None, 69, None), (65, None, 69, 72, 67, 65, None, 64),
            (67, None, 71, 74, None, 71, 67, None), (68, 71, None, 74, 71, None, 68, 64),
            (69, 72, None, 76, 72, 67, None, 69), (77, None, 76, 72, 69, 65, None, 69),
            (74, 71, None, 67, 71, 74, None, 77), (76, None, 74, 71, 68, None, 64, 68)], True)
