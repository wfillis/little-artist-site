"""Builds the gallery video: published pictures in time with an original piano piece.

Usage: ~/venvs/local-image/bin/python scripts/make_video.py "output/video/Little Artist Gallery v1.mp4"
Uses only src/assets/art, which has already been checked for private details.
The music is composed below and synthesised from sine waves: no samples or recordings.
"""
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "src/assets/art"
FONT = "/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf"
ORDER = [20, 14, 19, 12, 15, 17, 13, 11, 4, 18, 2, 6, 16, 21, 8, 7, 9, 10, 3, 1, 5]
W, H, FPS, RATE = 1920, 1080, 30, 44100
BLUE, PURPLE, RED = (31, 95, 208), (107, 63, 181), (212, 42, 60)
INK, TINT = (36, 27, 58), (250, 248, 255)
BEAT = 60 / 84
BAR = 3 * BEAT
FADE = 0.8
INTRO_BARS, PICTURE_BARS, END_BARS = 2, 2, 4

# Melody as (note, beats) per bar; None is a rest. Chords are bass plus three upper notes.
A = [[("G4", 1), ("C5", 1), ("E5", 1)], [("D5", 2), ("B4", 1)], [("C5", 1), ("E5", 1), ("A5", 1)], [("G5", 3)],
     [("A5", 1.5), ("G5", .5), ("F5", 1)], [("E5", 2), ("C5", 1)], [("D5", 1), ("F5", 1), ("E5", 1)], [("D5", 3)]]
A_CLOSE = A[:6] + [[("D5", 1), ("E5", 1), ("B4", 1)], [("C5", 3)]]
B = [[("A4", 1), ("C5", 1), ("F5", 1)], [("A5", 2), ("G5", 1)], [("E5", 1), ("G5", 1), ("C6", 1)], [("G5", 3)],
     [("F5", 1.5), ("E5", .5), ("D5", 1)], [("E5", 2), ("C5", 1)], [("D5", 1), ("A4", 1), ("C5", 1)], [("B4", 3)]]
C_ = {"C": "C3 G3 C4 E4", "G/B": "B2 G3 B3 D4", "Am": "A2 E3 A3 C4", "Em": "E3 G3 B3 E4", "F": "F2 C3 A3 C4",
      "C/E": "E3 G3 C4 E4", "Dm": "D3 A3 D4 F4", "G": "G2 D3 B3 D4"}
CH_A = ["C", "G/B", "Am", "Em", "F", "C/E", "Dm", "G"]
CH_CLOSE = CH_A[:6] + ["G", "C"]
CH_B = ["F", "F", "C", "Em", "Dm", "Am", "Dm", "G"]
MELODY = [[], []] + A + A_CLOSE + B + A + A_CLOSE + [[("A4", 1), ("C5", 1), ("F5", 1)], [("E5", 1), ("D5", 2)]]
CHORDS = ["C", "G"] + CH_A + CH_CLOSE + CH_B + CH_A + CH_CLOSE + ["F", "G"]


def freq(note):
    semitone = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[note[0]] + 12 * (int(note[1]) + 1)
    return 440 * 2 ** ((semitone - 69) / 12)


def strike(note, held, loud, rng):
    """One soft piano note: stretched partials, two strings and a two-stage decay."""
    f0, ring = freq(note), 0.45
    t = np.arange(int((held + ring) * RATE)) / RATE
    out = np.zeros_like(t)
    for n in range(1, 15):
        f = n * f0 * np.sqrt(1 + 0.0004 * n * n)
        if f > 9000:
            break
        level = np.exp(-0.62 * (n - 1) * (1.25 - loud)) * (1 if n % 7 else .3) / np.sqrt(n)
        slow = 0.35 + f / 2600
        env = 0.65 * np.exp(-t * slow * 3.2) + 0.35 * np.exp(-t * slow)
        phase = rng.uniform(0, 2 * np.pi)
        out += level * env * (np.sin(2 * np.pi * f * t + phase) + .7 * np.sin(2 * np.pi * f * 1.0006 * t + phase))
    thump = rng.normal(size=t.size) * np.exp(-t * 90)
    out += .05 * np.convolve(thump, np.ones(40) / 40, "same")
    out *= np.minimum(t / .006, 1) * np.where(t < held, 1, np.exp(-(t - held) * 11))
    return out * loud * (300 / (f0 + 200)) ** .25


def music(total):
    rng = np.random.default_rng(7)
    dry = np.zeros((int((total + 1) * RATE), 2))

    def play(note, beat, beats, loud):
        start = max(0, beat * BEAT + rng.normal(0, .006))
        s = strike(note, beats * BEAT, loud * rng.uniform(.93, 1.05), rng)
        i = int(start * RATE)
        s = s[: len(dry) - i]
        pan = np.clip(.5 + (np.log2(freq(note)) - np.log2(330)) * .09, .3, .7)
        dry[i:i + len(s), 0] += s * np.cos(pan * np.pi / 2)
        dry[i:i + len(s), 1] += s * np.sin(pan * np.pi / 2)

    for bar, (tune, chord) in enumerate(zip(MELODY, CHORDS)):
        lift = 1.1 if 18 <= bar < 26 else 1
        notes = C_[chord].split()
        for k, i in enumerate((0, 1, 2, 3, 2, 1)):
            play(notes[i], bar * 3 + k / 2, 3 - k / 2, (.42 if k == 0 else .25) * lift)
        beat = bar * 3
        for note, beats in tune:
            play(note, beat, beats + .15, .62 * lift)
            beat += beats
    end = len(MELODY) * 3
    for k, note in enumerate(["C3", "G3", "C4", "E4", "G4", "C5"]):  # closing chord, rolled slowly
        play(note, end + k * .5, END_BARS * 3 - k * .5, .4)
    n = int(1.8 * RATE)
    t = np.arange(n) / RATE
    size = 1 << int(np.ceil(np.log2(len(dry) + n)))
    wet = np.zeros_like(dry)
    for ch in range(2):
        room = np.convolve(rng.normal(size=n), np.ones(6) / 6, "same") * np.exp(-t * 3.6) * np.minimum(t / .02, 1)
        room /= np.sqrt((room ** 2).sum())
        wet[:, ch] = np.fft.irfft(np.fft.rfft(dry[:, ch], size) * np.fft.rfft(room, size), size)[: len(dry)]
    mix = (dry + .28 * wet)[: int(total * RATE)]
    tail = int(2.5 * RATE)
    mix[-tail:] *= np.linspace(1, 0, tail)[:, None] ** 1.5
    return mix / np.abs(mix).max() * .7


def text(draw, y, words, size, colours):
    font = ImageFont.truetype(FONT, size)
    x = (W - draw.textlength(words, font=font)) / 2
    for i, letter in enumerate(words):
        draw.text((x + draw.textlength(words[:i], font=font), y), letter, font=font, fill=colours[i % len(colours)])


def card(lines):
    im = Image.new("RGB", (W, H), TINT)
    d = ImageDraw.Draw(im)
    d.rectangle((0, H - 26, W, H), fill=PURPLE)
    for y, words, size, colours in lines:
        text(d, y, words, size, colours)
    return np.array(im)


def picture(number, colour):
    """The whole picture in a coloured frame, never cropped."""
    art = Image.open(ART / f"picture-{number:02d}.jpg").convert("RGB")
    scale = min(1500 / art.width, 900 / art.height, 1.3)
    w, h = round(art.width * scale), round(art.height * scale)
    im = Image.new("RGB", (W, H), TINT)
    x, y, b = (W - w) // 2, (H - h) // 2, 16
    ImageDraw.Draw(im).rounded_rectangle((x - b, y - b, x + w + b, y + h + b), 26, fill=colour)
    im.paste(art.resize((w, h), Image.LANCZOS), (x, y))
    return np.array(im)


def main(out):
    out = Path(out)
    if out.exists():
        sys.exit(f"{out} already exists: use the next version number")
    published = {int(p.stem[8:]) for p in ART.glob("picture-??.jpg")}
    if published != set(ORDER) or len(MELODY) != len(CHORDS):
        sys.exit(f"picture order does not match the gallery: {published ^ set(ORDER)}")
    if len(MELODY) != INTRO_BARS + PICTURE_BARS * len(ORDER):
        sys.exit("the music and the pictures are different lengths")
    letters = [BLUE, PURPLE, RED]
    scenes = [(card([(330, "Little Artist", 230, letters), (640, "My drawings and paintings", 76, [INK])]), INTRO_BARS * BAR)]
    scenes += [(picture(n, letters[i % 3]), PICTURE_BARS * BAR) for i, n in enumerate(ORDER)]
    scenes += [(card([(270, "Thank you for watching!", 104, [PURPLE]), (500, "See more of my pictures at", 60, [INK]),
                      (610, "littleartistgallery.com", 104, [BLUE])]), END_BARS * BAR)]
    starts = np.cumsum([0] + [s[1] for s in scenes])
    total = float(starts[-1])
    with tempfile.TemporaryDirectory() as tmp:
        wav = f"{tmp}/music.wav"
        with wave.open(wav, "wb") as f:
            f.setnchannels(2), f.setsampwidth(2), f.setframerate(RATE)
            f.writeframes((music(total) * 32767).astype("<i2").tobytes())
        enc = subprocess.Popen(
            ["ffmpeg", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
             "-i", wav, "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709",
             "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v", "libx264", "-crf", "17", "-preset", "fast",
             "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "-map_metadata", "-1", "-shortest", str(out)],
            stdin=subprocess.PIPE)

        def view(i, t):
            image, length = scenes[i]
            if i in (0, len(scenes) - 1):
                return image
            z = .97 + .03 * np.clip((t - starts[i] + FADE / 2) / (length + FADE), 0, 1)
            m = np.float32([[z, 0, W / 2 * (1 - z)], [0, z, H / 2 * (1 - z)]])
            return cv2.warpAffine(image, m, (W, H), flags=cv2.INTER_LINEAR, borderValue=TINT)

        for k in range(round(total * FPS)):
            t = k / FPS
            i = int(np.searchsorted(starts, t, "right")) - 1
            frame = view(i, t)
            for j, edge in ((i - 1, starts[i]), (i + 1, starts[i + 1])):
                if 0 <= j < len(scenes) and abs(t - edge) < FADE / 2:
                    mix = .5 - abs(t - edge) / FADE
                    mix = mix * mix * (3 - 2 * mix)
                    frame = cv2.addWeighted(frame, 1 - mix, view(j, t), mix, 0)
            dark = min(1, t / .6, (total - t) / 1.2)
            enc.stdin.write((frame * dark).astype(np.uint8).tobytes() if dark < 1 else frame.tobytes())
        enc.stdin.close()
        if enc.wait():
            sys.exit("ffmpeg failed")
    print(f"{out}: {total:.1f} s, {len(ORDER)} pictures")


if __name__ == "__main__":
    main(sys.argv[1])
