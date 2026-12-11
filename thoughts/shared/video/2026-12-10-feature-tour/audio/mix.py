#!/usr/bin/env python3
"""Lays the narration and the music bed under the feature tour and muxes them in.

The picture is copied untouched (-c:v copy); only an AAC track is added.
Usage, from this folder:  python3 mix.py SILENT_16x9.mp4 SILENT_9x16.mp4 OUT_DIR
"""
import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE = os.path.join(HERE, "voice")
MUSIC = os.path.join(HERE, "music-bed.mp3")

# (file, start second on the film's timeline). Start = first audible syllable.
MASTER = [
    ("01-hook", 0.60), ("02-paste", 5.60), ("03-titles", 12.20), ("04-counts", 15.80),
    ("05-search", 20.50), ("06-catalog", 24.10), ("07-date", 29.90),
    ("09-inside", 35.50), ("10-connector", 39.30), ("11-proof", 44.40), ("12-offer", 45.90),
    ("13-site", 50.15), ("14-style", 55.35), ("15-tool", 58.50), ("16-cover", 62.80),
    ("17-badge", 66.90), ("18-voice", 70.90), ("19-learn", 77.90), ("20-secret", 84.50),
    ("21-close", 91.60),
]
MASTER_LEN = 97.0
# The vertical is master 0-24 s, then master 84-91.4 s, then ends.
VERTICAL = [(n, t) for n, t in MASTER if t < 24] + [("20-secret", 24.50)]
VERTICAL_LEN = 31.4

VOICE_LUFS = -16.0       # each line is levelled to this before mixing
DUCK_DB = -20.0          # music under speech, relative to the voice
OPEN_DB = -12.0          # music in the gaps and the tail, relative to the voice
TARGET = -16.0           # final integrated loudness


def run(cmd):
    return subprocess.run(cmd, check=True, capture_output=True, text=True)


def trimmed_len(path):
    out = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af",
                          "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                          "silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    h, m, s = re.findall(r"time=(\d+):(\d+):([\d.]+)", out)[-1]
    return int(h) * 3600 + int(m) * 60 + float(s)


def lufs(path, start=None, end=None):
    af = "ebur128=framelog=quiet"
    cmd = ["ffmpeg", "-hide_banner", "-nostats"]
    if start is not None:
        cmd += ["-ss", str(start), "-to", str(end)]
    cmd += ["-i", path, "-af", af, "-f", "null", "-"]
    out = subprocess.run(cmd, capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", out)[-1])


def line_lufs(path):
    """Loudness of a line with its edge silence removed."""
    out = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af",
                          "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                          "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                          "ebur128=framelog=quiet", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", out)[-1])


def build(lines, length, tmp, tag):
    # 1. voice stem: each line trimmed of edge silence, levelled, placed.
    ins, chains, labels, windows = [], [], [], []
    for i, (name, t) in enumerate(lines):
        p = os.path.join(VOICE, name + ".mp3")
        d = trimmed_len(p)
        if any(t < b < t + d for b in BOUNDS[tag]):
            sys.exit(f"{name} at {t}s runs over a scene change")
        windows.append((t, t + d))
        ins += ["-i", p]
        chains.append(
            f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,"
            f"silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
            f"silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
            f"volume={VOICE_LUFS - line_lufs(p):.2f}dB,"
            f"adelay={int(t*1000)}|{int(t*1000)}[v{i}]")
        labels.append(f"[v{i}]")
    vstem = os.path.join(tmp, f"{tag}-voice.wav")
    # amix's first frame carries the first line's delay as its timestamp; the WAV muxer
    # drops that offset, so the whole stem would slide early. first_pts=0 fills from 0 s.
    fc = ";".join(chains) + ";" + "".join(labels) + \
        f"amix=inputs={len(labels)}:normalize=0,aresample=async=1:first_pts=0," \
        f"apad,atrim=0:{length}[out]"
    run(["ffmpeg", "-y", "-v", "error", *ins, "-filter_complex", fc, "-map", "[out]", vstem])

    # 2. music stem. Under each line the music is set so its loudness there sits
    #    DUCK_DB under that line as placed; in gaps of 0.7 s or more it returns to
    #    OPEN_DB under the voice, with 0.35 s ramps. Across shorter gaps the gain glides
    #    straight from one line's level to the next. Gain is a piecewise-linear curve.
    m_lufs = lufs(MUSIC)
    open_db = VOICE_LUFS + OPEN_DB - m_lufs
    ramp = 0.35
    pts = [(0.0, open_db)]
    prev_end = None
    for a, b in windows:
        here = lufs(MUSIC, a, min(b, length))
        g = min(lufs(vstem, a, b) + DUCK_DB - here, open_db)
        if prev_end is None or a - prev_end >= 2 * ramp:
            if prev_end is not None:
                pts.append((prev_end + ramp, open_db))
            pts.append((a - ramp, open_db))
        pts += [(a, g), (b, g)]
        prev_end = b
    pts += [(prev_end + ramp, open_db), (length + 1, open_db)]
    segs = []
    for (t0, g0), (t1, g1) in zip(pts, pts[1:]):
        if t1 > t0:
            segs.append(f"gte(t,{t0:.3f})*lt(t,{t1:.3f})*"
                        f"({g0:.2f}+({g1 - g0:.2f})*(t-{t0:.3f})/{t1 - t0:.3f})")
    gain = "pow(10,(" + "+".join(segs) + ")/20)"
    fade_out = 3.0
    mstem = os.path.join(tmp, f"{tag}-music.wav")
    run(["ffmpeg", "-y", "-v", "error", "-i", MUSIC, "-af",
         f"aresample=48000,aformat=channel_layouts=stereo,atrim=0:{length},"
         f"volume='{gain}':eval=frame,afade=t=in:d=1.5,"
         f"afade=t=out:st={length - fade_out}:d={fade_out},apad,atrim=0:{length}", mstem])

    # 3. sum, then a linear loudness pass to the target, peaks held under -1 dBTP.
    raw = os.path.join(tmp, f"{tag}-raw.wav")
    run(["ffmpeg", "-y", "-v", "error", "-i", vstem, "-i", mstem, "-filter_complex",
         "[0][1]amix=inputs=2:normalize=0[o]", "-map", "[o]", raw])
    first = subprocess.run(["ffmpeg", "-hide_banner", "-i", raw, "-af",
                            f"loudnorm=I={TARGET}:TP=-1.5:LRA=11:print_format=json",
                            "-f", "null", "-"], capture_output=True, text=True).stderr
    j = json.loads(first[first.rindex("{"):first.rindex("}") + 1])
    mix = os.path.join(tmp, f"{tag}-mix.wav")
    run(["ffmpeg", "-y", "-v", "error", "-i", raw, "-af",
         f"loudnorm=I={TARGET}:TP=-1.5:LRA=11:linear=true:measured_I={j['input_i']}:"
         f"measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
         f"measured_thresh={j['input_thresh']}:offset={j['target_offset']},aresample=48000",
         "-ar", "48000", mix])
    return mix, vstem, mstem, windows


# Scene changes; no line may straddle one.
BOUNDS = {
    "master": [5, 24, 35, 44, 50, 58, 62.5, 66.5, 70.5, 77.5, 84, 91.5],
    "vertical": [5, 24],
}

if __name__ == "__main__":
    src16, src9, out = sys.argv[1:4]
    tmp = os.path.join(out, "_mix")
    os.makedirs(tmp, exist_ok=True)
    for tag, lines, length, src, dst in [
        ("master", MASTER, MASTER_LEN, src16, "feature-tour-16x9.mp4"),
        ("vertical", VERTICAL, VERTICAL_LEN, src9, "feature-tour-9x16.mp4"),
    ]:
        mix, vstem, mstem, windows = build(lines, length, tmp, tag)
        run(["ffmpeg", "-y", "-v", "error", "-i", src, "-i", mix, "-map", "0:v", "-map", "1:a",
             "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", "48000",
             "-movflags", "+faststart", "-shortest", os.path.join(out, dst)])
        with open(os.path.join(tmp, f"{tag}-windows.json"), "w") as f:
            json.dump(windows, f)
        print(tag, "done")
