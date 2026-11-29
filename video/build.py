"""Assemble the Preflight demo: real dashboard recording from the QNX target + real terminal output +
result cards + voiceover + captions → video/preflight-demo.mp4 (1920×1080)."""
import json
import os
import re
import subprocess

from PIL import Image, ImageDraw, ImageFont

W, H = 1920, 1080
VX, VY, VW, VH = 233, 14, 1454, 864
GAP = 0.6
FB = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
F = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"
MONO = "/System/Library/Fonts/Menlo.ttc"
font = lambda p, s: ImageFont.truetype(p, s)
dur = lambda f: float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]))
run = lambda args: subprocess.run(args, check=True, capture_output=True)

lines = [l.strip() for l in open("video/lines.txt") if l.strip()]
marks = json.load(open("video/marks.json"))
frames = json.load(open("video/raw/frames.json"))
vo = [dur(f"video/vo{i + 1:02}.aiff") for i in range(len(lines))]
scene = [d + GAP for d in vo]
os.makedirs("video/seg", exist_ok=True)
os.makedirs("video/panels", exist_ok=True)

BG_TOP, BG_BOT = (8, 16, 34), (20, 44, 92)


def bg(d):
    for y in range(H):
        k = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(BG_TOP[i] + (BG_BOT[i] - BG_TOP[i]) * k) for i in range(3)))


def wrap(d, text, f, maxw):
    out, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= maxw:
            cur = t
        else:
            out.append(cur)
            cur = w
    out.append(cur)
    return out


def caption_text(line):
    return line.replace("eighty three of ninety", "83 of 90")


def chunks(line):
    parts = [p.strip() for p in re.split(r"(?<=[.!?:])\s+", caption_text(line)) if p.strip()]
    merged = []
    for p in parts:
        if merged and len(merged[-1]) + len(p) < 100:
            merged[-1] += " " + p
        else:
            merged.append(p)
    return merged


def caption_panel(path, title, text, frame=True):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    if frame:
        d.rounded_rectangle([VX - 6, VY - 6, VX + VW + 6, VY + VH + 6], radius=18, fill="#000000", outline="#2b4f8f", width=3)
    d.text((40, 910), title.upper(), font=font(FB, 26), fill="#9ec0ff")
    fc = font(F, 42)
    for i, l in enumerate(wrap(d, text, fc, W - 80)[:3]):
        d.text((40, 950 + i * 54), l, font=fc, fill="#ffffff")
    c.save(path)


def ecg(d, cx, cy, w, color="#ff5c5c", width=8):
    """A heartbeat trace: flat, P bump, QRS spike, T bump, flat."""
    pts = [(0, 0), (0.30, 0), (0.36, -0.10), (0.42, 0), (0.46, 0), (0.50, 0.25), (0.54, -1.0), (0.58, 0.45), (0.62, 0),
           (0.72, 0), (0.80, -0.22), (0.88, 0), (1, 0)]
    d.line([(cx - w / 2 + x * w, cy + y * w * 0.18) for x, y in pts], fill=color, width=width, joint="curve")


def card_title(path):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    for txt, f, y, col in [("✈", font(F, 120), 230, "#9ec0ff"), ("Preflight", font(FB, 120), 390, "#ffffff"),
                           ("Catch hackathon submission mistakes before the judges do.", font(F, 50), 560, "#dbe6ff"),
                           ("Silicon Valley Buildathon 2026", font(F, 32), 900, "#9ec0ff")]:
        d.text(((W - d.textlength(txt, font=f)) / 2, y), txt, font=f, fill=col)
    c.save(path)


def card_problem(path, caption):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    d.text((140, 90), "Three near-misses in one week", font=font(FB, 64), fill="#ffffff")
    rows = [("QNX Global Hackathon", "“must be uploaded to YouTube and made public”", "I uploaded it as Unlisted"),
            ("AWS MSP AI Hackathon", "“employed by or authorized to act on behalf of an organization… registered with the AWS Partner Network”", "I’m a student"),
            ("Back-to-back rules", "“The repository must be private and must be shared with…” vs “must be public and open source”", "easy to mix up")]
    y = 230
    for name, rule, miss in rows:
        d.rounded_rectangle([140, y, W - 140, y + 180], radius=18, fill="#0d1a38", outline="#2b4f8f", width=3)
        d.text((180, y + 22), name, font=font(FB, 38), fill="#9ec0ff")
        fr = font(F, 30)
        for k, l in enumerate(wrap(d, rule, fr, W - 420)[:2]):
            d.text((180, y + 78 + k * 40), l, font=fr, fill="#e8eefb")
        d.text((W - 180 - d.textlength(miss, font=font(FB, 30)), y + 26), miss, font=font(FB, 30), fill="#ff7b87")
        y += 210
    d.text((40, 910), "THE PROBLEM", font=font(FB, 26), fill="#9ec0ff")
    fc = font(F, 42)
    for i, l in enumerate(wrap(d, caption, fc, W - 80)[:3]):
        d.text((40, 950 + i * 54), l, font=fc, fill="#ffffff")
    c.save(path)


def card_testing(path, caption):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    d.text((140, 80), "How testing shaped it", font=font(FB, 64), fill="#ffffff")
    rows = [("Devpost blocked automated fetching (403)", "→ paste became the main input"),
            ("Extractor v1: 83/90 fields on 6 real hackathons", "→ fixed 7 misses: prize conditions, rules split across lines, legal text…"),
            ("Extractor v2: 90/90 on the same 6", "→ tuned, so not a generalisation claim"),
            ("Live site: YouTube bot check → v1 said “private” for a public video", "→ Data API + oEmbed, and ask instead of guessing"),
            ("With the Data API key", "→ exact: public 2:24 · unlisted 1:05 caught · missing")]
    y = 210
    for a, b in rows:
        d.text((150, y), a, font=font(FB, 36), fill="#e8eefb"); d.text((190, y + 48), b, font=font(F, 32), fill="#9ec0ff")
        y += 132
    d.text((40, 910), "DEMO AND ITERATION", font=font(FB, 26), fill="#9ec0ff")
    fc = font(F, 42)
    for i, l in enumerate(wrap(d, caption, fc, W - 80)[:3]):
        d.text((40, 950 + i * 54), l, font=fc, fill="#ffffff")
    c.save(path)


def card_outro(path):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    for txt, f, y, col in [("Preflight", font(FB, 110), 300, "#ffffff"), ("preflight-mu-lake.vercel.app", font(F, 52), 460, "#9ec0ff"),
                           ("github.com/shineyrbl-byte/preflight", font(F, 38), 550, "#dbe6ff"),
                           ("Free · no account · rules stay in your browser · not legal advice", font(F, 32), 720, "#9ec0ff")]:
        d.text(((W - d.textlength(txt, font=f)) / 2, y), txt, font=f, fill=col)
    c.save(path)


def still_mp4(png, seconds, out):
    run(["ffmpeg", "-y", "-loop", "1", "-t", f"{seconds:.3f}", "-i", png, "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "18", out])


def rec_mp4(a, b, seconds, out):
    """Frames from recording time a..b, sped up to fit `seconds` if longer, last frame held if shorter."""
    t0 = marks["t0"]
    keep = [f for f in frames if a <= f["t"] - t0 <= b]
    before = [f for f in frames if f["t"] - t0 < a]
    if before:
        keep = [dict(before[-1], t=t0 + a)] + keep
    lst = "video/seg/list.txt"
    with open(lst, "w") as fh:
        for i, f in enumerate(keep):
            nxt = keep[i + 1]["t"] if i + 1 < len(keep) else t0 + b
            fh.write(f"file '../raw/{os.path.basename(f['name'])}'\nduration {max(0.001, nxt - f['t']):.4f}\n")
        fh.write(f"file '../raw/{os.path.basename(keep[-1]['name'])}'\n")
    length = b - a
    speed = max(1.0, length / seconds)
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-vf",
         f"setpts=PTS/{speed:.4f},fps=30,scale={VW}:{VH},tpad=stop_mode=clone:stop_duration={seconds:.3f},format=yuv420p",
         "-t", f"{seconds:.3f}", "-c:v", "libx264", "-crf", "18", out])
    return speed


def rec_scene(i, title, a, b):
    """Recording overlaid on caption panels (one per caption chunk)."""
    seconds = scene[i]
    speed = rec_mp4(a, b, seconds, f"video/seg/rec{i}.mp4")
    if speed > 1.3:
        title += f" · {speed:.0f}× speed"
    parts = chunks(lines[i]); total = sum(len(p) for p in parts)
    lst = f"video/seg/cap{i}.txt"
    with open(lst, "w") as fh:
        t = 0
        for j, p in enumerate(parts):
            span = vo[i] * len(p) / total if j < len(parts) - 1 else seconds - t
            png = f"video/panels/{i:02}_{j}.png"
            caption_panel(png, title, p)
            fh.write(f"file '../panels/{os.path.basename(png)}'\nduration {span:.3f}\n")
            t += span
        fh.write(f"file '../panels/{os.path.basename(png)}'\n")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-i", f"video/seg/rec{i}.mp4", "-filter_complex",
         f"[0:v]fps=30,format=yuv420p[bg];[bg][1:v]overlay={VX}:{VY}:shortest=1,format=yuv420p", "-t", f"{seconds:.3f}",
         "-c:v", "libx264", "-crf", "18", f"video/seg/s{i}.mp4"])


# ---- scenes
m = marks
card_title("video/panels/title.png"); still_mp4("video/panels/title.png", scene[0], "video/seg/s0.mp4")
card_problem("video/panels/problem.png", "Three near-misses in one week of hackathons."); still_mp4("video/panels/problem.png", scene[1], "video/seg/s1.mp4")
rec_scene(2, "Paste the rules", m["hero"], m["links"])
rec_scene(3, "Check your links live", m["links"], m["oldrepo"])
rec_scene(4, "Old repo: two failures", m["oldrepo"], m["aws"])
rec_scene(5, "The eligibility trap", m["aws"], m["end"])
card_testing("video/panels/testing.png", "Every test changed the build."); still_mp4("video/panels/testing.png", scene[6], "video/seg/s6.mp4")
card_outro("video/panels/outro.png"); still_mp4("video/panels/outro.png", scene[7] + 1.5, "video/seg/s7.mp4")
N = 8

with open("video/seg/all.txt", "w") as fh:
    for i in range(N):
        fh.write(f"file 's{i}.mp4'\n")
run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", "video/seg/all.txt", "-c", "copy", "video/seg/video.mp4"])

starts = [sum(scene[:i]) for i in range(N)]
END = sum(scene) + 1.5
inputs, filt = [], []
for i in range(N):
    inputs += ["-i", f"video/vo{i + 1:02}.aiff"]
    delay = int(round((starts[i] + 0.25) * 1000))
    filt.append(f"[{i}:a]aresample=44100,adelay={delay}|{delay}[a{i}]")
filt.append("".join(f"[a{i}]" for i in range(N)) + f"amix=inputs={N}:normalize=0,apad,atrim=0:{END:.3f}[aout]")
run(["ffmpeg", "-y", *inputs, "-filter_complex", ";".join(filt), "-map", "[aout]", "-ac", "2", "video/voice.wav"])
run(["ffmpeg", "-y", "-i", "video/seg/video.mp4", "-i", "video/voice.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy",
     "-c:a", "aac", "-b:a", "160k", "-t", f"{END:.3f}", "-movflags", "+faststart", "video/preflight-demo.mp4"])

# subtitles
def ts(x):
    ms = int(round(x * 1000)); return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"
with open("video/preflight-demo.srt", "w") as fh:
    k = 1
    for i in range(N):
        parts = chunks(lines[i]); total = sum(len(p) for p in parts); t = starts[i]
        for p in parts:
            span = vo[i] * len(p) / total
            fh.write(f"{k}\n{ts(t)} --> {ts(t + span)}\n{p}\n\n"); k += 1; t += span
print(f"done: {END:.1f}s")
