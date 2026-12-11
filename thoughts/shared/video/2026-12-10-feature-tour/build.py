#!/usr/bin/env python3
"""Writes index.html and compositions/*.html for the feature tour.

Edit the scene table below, then run `python3 build.py` and re-render (see README.md).
Coordinates in the scene scripts are CSS pixels of the 1440x810 captures in assets/shots.
"""
import json
import pathlib

HERE = pathlib.Path(__file__).parent
COMP = HERE / "compositions"
COMP.mkdir(exist_ok=True)

GROUND = "#fbfbf8"
INK = "#14201b"
GREEN = "#047857"

FONTS = """
@font-face{font-family:"TourOutfit";src:url("assets/fonts/outfit-latin-500-normal.woff2") format("woff2");font-weight:500}
@font-face{font-family:"TourOutfit";src:url("assets/fonts/outfit-latin-600-normal.woff2") format("woff2");font-weight:600}
@font-face{font-family:"TourOutfit";src:url("assets/fonts/outfit-latin-700-normal.woff2") format("woff2");font-weight:700}
@font-face{font-family:"TourInter";src:url("assets/fonts/inter-latin-400-normal.woff2") format("woff2");font-weight:400}
@font-face{font-family:"TourInter";src:url("assets/fonts/inter-latin-500-normal.woff2") format("woff2");font-weight:500}
@font-face{font-family:"TourInter";src:url("assets/fonts/inter-latin-600-normal.woff2") format("woff2");font-weight:600}
"""

BASE_CSS = """
#{id}{position:absolute;inset:0;background:%(g)s;overflow:hidden;font-family:"TourInter",sans-serif;color:%(i)s}
#{id} .win{position:absolute;left:192px;top:28px;width:1536px;height:908px;border-radius:18px;background:#fff;
  box-shadow:0 0 0 1px #e3e7e2,0 28px 70px rgba(20,32,27,.13);overflow:hidden}
#{id} .bar{position:absolute;left:0;top:0;width:1536px;height:44px;display:flex;align-items:center;gap:16px;padding:0 20px;
  border-bottom:1px solid #e3e7e2;background:#f4f6f3;box-sizing:border-box}
#{id} .lights{display:flex;gap:8px}
#{id} .lights i{display:block;width:12px;height:12px;border-radius:50%%;background:#d5dadf}
#{id} .url{width:620px;height:30px;border-radius:8px;background:#fff;border:1px solid #e3e7e2;box-sizing:border-box;
  font:500 17px/28px "TourInter",sans-serif;color:#44524b;padding:0 14px;white-space:nowrap;overflow:hidden}
#{id} .tag{margin-left:auto;font:500 17px "TourInter",sans-serif;color:#44524b;white-space:nowrap}
#{id} .vp{position:absolute;left:0;top:44px;width:1536px;height:864px;overflow:hidden;background:#fff}
#{id} .cam{position:absolute;left:0;top:0;width:1536px;height:864px;transform-origin:0 0}
#{id} .shot{position:absolute;left:0;top:0;width:1536px;height:864px;opacity:0}
#{id} .shot.on{opacity:1}
#{id} .hl{position:absolute;border:3px solid %(gr)s;border-radius:12px;background:rgba(16,185,129,.07);opacity:0;box-sizing:border-box}
#{id} .cur{position:absolute;left:0;top:0;width:46px;height:60px;transform-origin:4px 4px;z-index:20}
#{id} .ring{position:absolute;left:-28px;top:-28px;width:56px;height:56px;border-radius:50%%;border:3px solid %(gr)s;opacity:0;z-index:19}
#{id} .caps{position:absolute;left:192px;top:960px;width:1536px;height:90px}
#{id} .cap{position:absolute;left:0;top:8px;font:600 50px/1.1 "TourOutfit",sans-serif;letter-spacing:-0.01em;color:%(i)s;
  white-space:nowrap;clip-path:inset(0 100%% 0 0)}
#{id} .cap b{color:%(gr)s;font-weight:600}
""" % {"g": GROUND, "i": INK, "gr": GREEN}

CURSOR_SVG = (
    '<svg viewBox="0 0 23 30" width="46" height="60"><path d="M2 2 L2 24 L8 18.5 L12 27.5 L15.6 26 L11.7 17 L19.5 17 Z" '
    'fill="#14201b" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>'
)

# Shared helpers for every scene script. `P` is the scene's id prefix.
HELPERS = r"""
const K = 1536 / 1440;
const q = (s) => document.getElementById(P + "-" + s);
const tl = gsap.timeline({ paused: true });
let C = { scale: 1, x: 0, y: 0 };
let CUR = null;
function camState(s, cx, cy, h) {
  h = h || 810;
  let x = 768 - s * K * cx, y = 432 - s * K * cy;
  x = Math.min(0, Math.max(1536 - s * 1536, x));
  y = Math.min(0, Math.max(864 - s * K * h, y));
  return { scale: s, x: x, y: y };
}
function pt(c, cx, cy) { return { x: c.x + c.scale * K * cx, y: c.y + c.scale * K * cy }; }
function camSet(s, cx, cy, h) { C = camState(s, cx, cy, h); tl.set(q("cam"), C, 0); }
function camTo(t, s, cx, cy, d, h) {
  const c = camState(s, cx, cy, h);
  tl.to(q("cam"), { scale: c.scale, x: c.x, y: c.y, duration: d || 0.55, ease: "power3.inOut" }, t);
  if (CUR) { const p = pt(c, CUR[0], CUR[1]); tl.to(q("cur"), { x: p.x, y: p.y, duration: d || 0.55, ease: "power3.inOut" }, t); }
  C = c;
}
function curIn(t, fromX, fromY) { tl.set(q("cur"), { x: fromX, y: fromY, opacity: 1 }, t); }
function curTo(t, cx, cy, d) {
  CUR = [cx, cy];
  const p = pt(C, cx, cy);
  tl.to(q("cur"), { x: p.x, y: p.y, duration: d || 0.5, ease: "power2.inOut" }, t);
}
function click(t) {
  const p = pt(C, CUR[0], CUR[1]);
  tl.to(q("cur"), { scale: 0.86, duration: 0.07, ease: "power1.out" }, t)
    .to(q("cur"), { scale: 1, duration: 0.12, ease: "power1.out" }, t + 0.07)
    .fromTo(q("ring"), { x: p.x, y: p.y, scale: 0.4, opacity: 0.9 }, { x: p.x, y: p.y, scale: 1.5, opacity: 0, duration: 0.45, ease: "power2.out", immediateRender: false }, t);
}
function show(t, id) { tl.set(q(id), { opacity: 1 }, t); }
function hide(t, id) { tl.set(q(id), { opacity: 0 }, t); }
function cap(t0, t1, id) {
  tl.fromTo(q(id), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.45, ease: "power2.out" }, t0)
    .to(q(id), { opacity: 0, duration: 0.2, ease: "power1.in" }, t1 - 0.2);
}
function hl(t, id, t1) {
  tl.fromTo(q(id), { opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1, duration: 0.25, ease: "power2.out" }, t);
  if (t1) tl.to(q(id), { opacity: 0, duration: 0.2 }, t1);
}
function winIn(kind, t) {
  t = t || 0;
  const w = q("win");
  if (kind === "up") tl.fromTo(w, { y: 1100 }, { y: 0, duration: 0.65, ease: "power3.out" }, t);
  else if (kind === "right") tl.fromTo(w, { x: 1950 }, { x: 0, duration: 0.6, ease: "power3.out" }, t);
  else if (kind === "zoom") tl.fromTo(w, { scale: 0.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: "power2.out" }, t);
  else tl.set(w, { x: 0, y: 0 }, t);
}
function winOut(kind, t) {
  const w = q("win");
  if (kind === "left") tl.to(w, { x: -1950, duration: 0.5, ease: "power3.in" }, t);
  else if (kind === "up") tl.to(w, { y: -1100, duration: 0.5, ease: "power3.in" }, t);
  else if (kind === "zoom") tl.to(w, { scale: 1.12, opacity: 0, duration: 0.4, ease: "power2.in" }, t);
}
"""


def box(px, cid, x, y, w, h, pad=8):
    return (
        f'<div id="{px}-{cid}" class="hl" style="left:{K(x - pad)}px;top:{K(y - pad)}px;'
        f'width:{K(w + 2 * pad)}px;height:{K(h + 2 * pad)}px"></div>'
    )


def K(v):
    return round(v * 1536 / 1440, 1)


def shot(px, sid, src, top=0, on=False):
    cls = "shot on" if on else "shot"
    return f'<img id="{px}-{sid}" class="{cls}" src="assets/shots/{src}.jpg" style="top:{K(top)}px" alt="">'


def window(px, url, tag, cam_html, cam_h=810):
    return f"""
  <div id="{px}-win" class="win">
    <div class="bar"><div class="lights"><i></i><i></i><i></i></div>
      <div id="{px}-url" class="url">{url}</div><div id="{px}-tag" class="tag">{tag}</div></div>
    <div class="vp">
      <div id="{px}-cam" class="cam" data-layout-allow-overflow style="height:{K(cam_h)}px">{cam_html}</div>
      <div id="{px}-ring" class="ring"></div>
      <div id="{px}-cur" class="cur" style="opacity:0">{CURSOR_SVG}</div>
    </div>
  </div>"""


def captions(px, items):
    return '<div class="caps">' + "".join(f'<div id="{px}-{cid}" class="cap">{text}</div>' for cid, text in items) + "</div>"


def scene(sid, body, script, extra_css=""):
    css = FONTS + BASE_CSS.replace("{id}", sid) + extra_css.replace("{id}", sid)
    html = f"""<template>
  <style>{css}</style>
  <div id="{sid}" data-composition-id="{sid}" data-width="1920" data-height="1080">
{body}
  </div>
  <script>
  (function () {{
  const P = "{sid}";
{HELPERS}
{script}
  window.__timelines["{sid}"] = tl;
  }})();
  </script>
</template>
"""
    (COMP / f"{sid}.html").write_text(html)


SCENES = []  # (id, start, duration)


def add(sid, dur):
    start = SCENES[-1][1] + SCENES[-1][2] if SCENES else 0
    SCENES.append((sid, round(start, 2), dur))


FICTIONAL = "Fictional example: Maya Ortiz"

# ---------------------------------------------------------------- 1 hook
add("hook", 5.0)
words = ["What", "do", "employers", "call", "your", "job", "now?"]
spans = "".join(
    f'<span class="w"><span id="hook-w{i}" class="wi{" g" if w == "now?" else ""}">{w}</span></span> ' + ("<br>" if i == 2 else "")
    for i, w in enumerate(words)
)
scene(
    "hook",
    f'<div id="hook-t" class="ht">{spans}</div>',
    """
const ws = [0,1,2,3,4,5,6].map(i => q("w" + i));
ws.forEach((w, i) => tl.fromTo(w, { yPercent: 110 }, { yPercent: 0, duration: 0.5, ease: "power3.out" }, 0.25 + i * 0.16));
tl.to(q("t"), { y: -1100, duration: 0.55, ease: "power3.in" }, 4.45);
""",
    """
#{id} .ht{position:absolute;left:192px;top:330px;font:700 132px/1.08 "TourOutfit",sans-serif;letter-spacing:-0.025em;color:#14201b}
#{id} .w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:6px}
#{id} .wi{display:inline-block}
#{id} .g{color:#047857}
""",
)

# ---------------------------------------------------------------- 2 map
add("map", 19.0)
type_imgs = "".join(
    f'<img id="map-ty{i}" class="shot" src="assets/type/mapform_t{i}.png" style="left:{K(682)}px;top:{K(396)}px;width:{K(575)}px;height:{K(272)}px" alt="">'
    for i in range(12)
)
cam = (
    shot("map", "empty", "mapform_empty", on=True)
    + shot("map", "focus", "mapform_focus")
    + type_imgs
    + shot("map", "full", "mapform_full")
    + shot("map", "rtop", "result_top")
    + shot("map", "card", "result_card")
    + shot("map", "hover", "result_card_hover")
    + box("map", "hTitle", 192, 168, 1056, 48)
    + box("map", "hCount", 217, 306, 1006, 26)
    + box("map", "hLinks", 217, 397, 258, 36, 6)
)
scene(
    "map",
    window("map", "myaiskilltutor.com/map", "Live capture", cam)
    + captions(
        "map",
        [
            ("c1", "Paste your résumé. Free, no account."),
            ("c2", "One click to remap it."),
            ("c3", "See the titles employers <b>post</b> for your work."),
            ("c4", "US postings, last 30 days. Checked Dec 10, 2026."),
            ("c5", "Then search LinkedIn, Indeed and Google."),
        ],
    ),
    """
winIn("up", 0);
camSet(1, 720, 405);
cap(0.7, 4.7, "c1");
curIn(0.9, 1500, 860);
curTo(0.9, 900, 520, 0.6);
click(1.6); show(1.6, "focus");
camTo(1.75, 1.75, 970, 532, 0.55);
for (let i = 0; i < 12; i++) show(2.3 + i * 0.27, "ty" + i);
camTo(5.55, 1, 720, 405, 0.55);
cap(4.8, 7.3, "c2");
curTo(6.1, 812, 739, 0.5);
show(6.6, "full");
click(6.75);
[...Array(12).keys()].forEach(i => hide(6.85, "ty" + i));
show(6.85, "rtop"); tl.set(q("url"), { textContent: "myaiskilltutor.com/map" }, 6.85);
tl.set(q("tag"), { textContent: "Faithful rebuild · """ + FICTIONAL + """" }, 6.85);
tl.to(q("cur"), { opacity: 0, duration: 0.2 }, 7.0); CUR = null;
camTo(7.2, 1.3, 720, 192, 0.6);
hl(7.8, "hTitle", 10.0);
cap(7.4, 10.4, "c3");
camTo(10.1, 1, 720, 405, 0.5);
tl.to(q("rtop"), { opacity: 0, duration: 0.3 }, 10.35); show(10.35, "card");
tl.fromTo(q("card"), { y: 90 }, { y: 0, duration: 0.45, ease: "power3.out" }, 10.35);
camTo(10.9, 1.36, 720, 320, 0.6);
hl(11.5, "hCount", 14.7);
cap(10.6, 14.8, "c4");
camTo(14.8, 1.9, 420, 415, 0.6);
curIn(15.0, 1500, 900);
curTo(15.4, 262, 418, 0.55);
show(15.95, "hover");
hl(16.2, "hLinks", 18.4);
cap(15.0, 18.6, "c5");
winOut("left", 18.45);
""",
)

# ---------------------------------------------------------------- 3 catalog
add("catalog", 11.0)
cam = (
    shot("catalog", "r1", "roles_top", 0, on=True)
    + shot("catalog", "r2", "roles_2", 640, on=True)
    + shot("catalog", "r3", "roles_3", 640)
    + box("catalog", "hLede", 160, 213, 680, 90)
)
tools = '<img id="catalog-tools" class="shot" src="assets/shots/tools_top.jpg" style="z-index:5" alt="">'
scene(
    "catalog",
    window("catalog", "myaiskilltutor.com/roles", "Live capture, Dec 10, 2026", cam, cam_h=1450).replace(
        '<div id="catalog-ring"', tools + '<div id="catalog-ring"'
    )
    + captions(
        "catalog",
        [
            ("c1", "<b>137</b> job families. <b>471</b> posted titles."),
            ("c2", "Counts refreshed every day."),
            ("c3", "Free tools. No account needed."),
        ],
    ),
    """
winIn("right", 0);
camSet(1, 720, 405, 1450);
camTo(0.8, 1.6, 500, 258, 0.6, 1450);
hl(1.4, "hLede", 3.7);
cap(0.7, 4.4, "c1");
camTo(3.9, 1, 720, 405 + 640, 1.3, 1450);
tl.fromTo(q("r3"), { opacity: 0, y: 100 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, 5.6);
cap(4.6, 7.4, "c2");
tl.fromTo(q("tools"), { opacity: 0, x: 1536 }, { opacity: 1, x: 0, duration: 0.55, ease: "power3.inOut" }, 7.3);
tl.set(q("url"), { textContent: "myaiskilltutor.com/tools" }, 7.55);
cap(7.7, 10.6, "c3");
winOut("zoom", 10.55);
""",
)

# ---------------------------------------------------------------- 4 connector
add("connector", 9.0)
cam = (
    shot("connector", "mcp", "mcp_add", on=True)
    + box("connector", "hClaude", 330, 84, 790, 72, 6)
    + box("connector", "hGpt", 330, 196, 790, 44, 6)
)
chat = """
  <div id="connector-chat" class="chat" data-layout-allow-overflow>
    <div class="bar"><div class="lights"><i></i><i></i><i></i></div>
      <div class="url">chatgpt.com</div><div class="tag">Real ChatGPT session with the free connector</div></div>
    <div class="cbody">
      <div class="crop"><img id="connector-a" src="assets/shots/chatgpt_a.jpg" alt=""></div>
      <div class="crop"><img id="connector-b" src="assets/shots/chatgpt_b.jpg" alt=""></div>
      <div id="connector-hSrc" class="hl" style="left:94px;top:636px;width:880px;height:60px"></div>
    </div>
  </div>"""
scene(
    "connector",
    window("connector", "myaiskilltutor.com/mcp", "Live capture", cam)
    + chat
    + captions(
        "connector",
        [
            ("c1", "Works inside Claude and ChatGPT."),
            ("c2", "The free connector: Job Titles Employers Post."),
        ],
    ),
    """
winIn("zoom", 0);
camSet(1, 720, 405);
camTo(0.5, 1.45, 720, 150, 0.6);
hl(1.2, "hClaude", 3.6); hl(1.9, "hGpt", 3.6);
cap(0.5, 3.9, "c1");
tl.fromTo(q("chat"), { x: 1950 }, { x: 0, duration: 0.6, ease: "power3.inOut" }, 3.7);
tl.set(q("win"), { opacity: 0 }, 4.32);
tl.fromTo(q("a"), { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.9, ease: "power1.inOut" }, 4.05);
tl.fromTo(q("b"), { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.8, ease: "power1.inOut" }, 5.3);
hl(6.3, "hSrc");
cap(4.1, 8.95, "c2");
""",
    """
#{id} .chat{position:absolute;left:192px;top:28px;width:1536px;height:908px;border-radius:18px;background:#fff;overflow:hidden;
  box-shadow:0 0 0 1px #e3e7e2,0 28px 70px rgba(20,32,27,.16);z-index:5}
#{id} .cbody{position:absolute;left:0;top:44px;width:1536px;height:864px;background:#fff}
#{id} .crop{position:relative;margin:34px 0 0 88px;width:1360px}
#{id} .crop img{display:block;width:1360px}
""",
)

# ---------------------------------------------------------------- 5 offer
add("offer", 6.0)
cam = shot("offer", "p", "pricing", on=True) + box("offer", "hPrice", 760, 250, 500, 80, 8)
scene(
    "offer",
    window("offer", "myaiskilltutor.com", "Live capture", cam)
    + captions(
        "offer",
        [("c1", "Then build the proof."), ("c2", "<b>90-Day Career Switch</b>: $99 one-time, for 90 days.")],
    ),
    """
winIn("right", 0);
camSet(1, 720, 405);
cap(0.5, 2.7, "c1");
camTo(1.0, 1.5, 1010, 360, 0.6);
hl(1.9, "hPrice");
cap(2.8, 5.95, "c2");
""",
)

# ---------------------------------------------------------------- 6 site builder
add("site", 8.0)
cam = (
    shot("site", "plain", "site_plain", on=True)
    + shot("site", "ledger", "site_ledger")
    + shot("site", "night", "site_night")
    + shot("site", "signal", "site_signal")
)
scene(
    "site",
    window("site", "myaiskilltutor.com/dashboard/proof", "Faithful rebuild · " + FICTIONAL, cam)
    + captions(
        "site",
        [("c1", "Your own site at <b>yourname.myaiskilltutor.app</b>"), ("c2", "Pick a style. See your real page.")],
    ),
    """
winIn("zoom", 0);
camSet(1.12, 760, 470);
cap(0.4, 4.0, "c1");
curIn(0.6, 1500, 900);
curTo(0.7, 618, 440, 0.6);
click(1.5); show(1.5, "ledger");
curTo(2.5, 437, 690, 0.5);
click(3.2); show(3.2, "night");
curTo(4.2, 618, 690, 0.45);
click(4.9); show(4.9, "signal");
camTo(5.4, 1.5, 1090, 330, 0.7);
cap(4.2, 7.95, "c2");
""",
)

# ---------------------------------------------------------------- 7 proof tool
add("tool", 4.5)
cam = shot("tool", "d", "demo_tool", on=True) + box("tool", "hKpi", 285, 470, 915, 105, 8)
scene(
    "tool",
    window("tool", "myaiskilltutor.com/u/demo", "Live capture · sample page", cam)
    + captions("tool", [("c1", "A live proof tool visitors can try.")]),
    """
winIn("right", 0);
camSet(1, 720, 405);
camTo(0.6, 1.35, 740, 440, 0.6);
hl(1.4, "hKpi");
cap(0.5, 4.45, "c1");
""",
)

# ---------------------------------------------------------------- 8 cover
add("cover", 4.0)
cam = shot("cover", "a", "site_cover", on=True) + shot("cover", "b", "site_cover_drawing")
scene(
    "cover",
    window("cover", "myaiskilltutor.com/dashboard/proof", "Faithful rebuild · " + FICTIONAL, cam)
    + captions("cover", [("c1", "Generated cover pictures.")]),
    """
winIn("cut", 0);
camSet(1.9, 480, 320);
cap(0.2, 3.95, "c1");
curIn(0.3, 1400, 760);
curTo(0.4, 400, 376, 0.6);
click(1.2); show(1.25, "b");
""",
)

# ---------------------------------------------------------------- 9 badge
add("badge", 4.0)
cam = shot("badge", "b", "badge_top", on=True)
scene(
    "badge",
    window("badge", "myaiskilltutor.com/verify/demo-ai-workflow-ops", "Live capture · showcase sample", cam)
    + captions("badge", [("c1", "Verified skill badges anyone can check.")]),
    """
winIn("right", 0);
camSet(1, 720, 405);
camTo(0.5, 1.4, 720, 330, 0.7);
cap(0.4, 3.95, "c1");
""",
)

# ---------------------------------------------------------------- 10 voice model
add("voice", 7.0)
cam = (
    shot("voice", "m", "public_model", on=True)
    + box("voice", "hBase", 240, 309, 281, 124, 6)
    + box("voice", "hTuned", 537, 309, 281, 124, 6)
)
scene(
    "voice",
    window("voice", "maya-ortiz.myaiskilltutor.app", "Faithful rebuild · " + FICTIONAL, cam)
    + captions(
        "voice",
        [("c1", "Your voice model, <b>tuned in context</b>."), ("c2", "Visitors compare it with the base model.")],
    ),
    """
winIn("zoom", 0);
camSet(1, 720, 405);
camTo(0.5, 1.3, 720, 330, 0.7);
cap(0.4, 3.6, "c1");
hl(3.7, "hBase", 5.2);
hl(5.0, "hTuned");
cap(3.7, 6.95, "c2");
""",
)

# ---------------------------------------------------------------- 11 log + tutor
add("learn", 6.5)
cam = shot("learn", "log", "log_edit", on=True) + shot("learn", "les", "lesson_top") + shot("learn", "tut", "lesson_tutor")
scene(
    "learn",
    window("learn", "myaiskilltutor.com/dashboard/proof/log", "Faithful rebuild · " + FICTIONAL, cam)
    + captions("learn", [("c1", "A build log of what you made."), ("c2", "Guided lessons, with an AI tutor.")]),
    """
winIn("right", 0);
camSet(1.3, 860, 440);
cap(0.4, 3.1, "c1");
tl.fromTo(q("les"), { opacity: 0, x: 1536 }, { opacity: 1, x: 0, duration: 0.5, ease: "power3.inOut" }, 3.0);
tl.set(q("url"), { textContent: "myaiskilltutor.com/dashboard/course" }, 3.25);
camTo(3.0, 1.35, 640, 220, 0.5);
cap(3.3, 6.45, "c2");
tl.to(q("tut"), { opacity: 1, duration: 0.4 }, 4.9);
camTo(4.9, 1.2, 900, 300, 0.6);
""",
)

# ---------------------------------------------------------------- 12 secret weapon
add("secret", 7.5)
pub = shot("secret", "pub", "public_top", on=True) + box("secret", "hPub", 280, 179, 349, 31, 8)
mapw = '<img class="shot on" src="assets/shots/result_top.jpg" alt="">'
secret_body = (
    window("secret", "maya-ortiz.myaiskilltutor.app", "Public page", pub)
    + f"""
  <div id="secret-map" class="win mapwin">
    <div class="bar"><div class="lights"><i></i><i></i><i></i></div>
      <div class="url">myaiskilltutor.com/map</div><div class="tag">Your Career Map</div></div>
    <div class="vp"><div class="cam">{mapw}</div></div>
  </div>"""
    + captions(
        "secret",
        [("c1", "Your public page shows your <b>new title</b>."), ("c2", "How you got there stays yours.")],
    )
)
scene(
    "secret",
    secret_body,
    """
winIn("up", 0);
camSet(1, 720, 405);
camTo(0.6, 1.5, 560, 250, 0.7);
hl(1.3, "hPub");
cap(0.5, 3.6, "c1");
tl.to(q("win"), { x: -300, y: 120, scale: 0.68, duration: 0.7, ease: "power3.inOut" }, 3.4);
tl.fromTo(q("map"), { x: 1950, y: 120, scale: 0.68 }, { x: 300, y: 120, scale: 0.68, duration: 0.7, ease: "power3.inOut" }, 3.4);
cap(3.8, 7.45, "c2");
tl.to(q("map"), { x: 1950, duration: 0.5, ease: "power3.in" }, 6.9);
tl.to(q("win"), { scale: 0.5, opacity: 0, duration: 0.45, ease: "power2.in" }, 7.0);
""",
    """
#{id} .mapwin{z-index:4;transform-origin:50% 0}
#{id} #secret-win{transform-origin:50% 0}
""",
)

# ---------------------------------------------------------------- 13 close
add("close", 5.5)
logo = (HERE / "assets" / "logo-mark.svg").read_text()
logo = logo.replace("<svg ", '<svg id="close-svg" width="168" height="168" ', 1)
logo = logo.replace('<rect ', '<rect id="close-sq" ', 1)
for i, cx in enumerate(["18", "27", "33", "35", "45"]):
    logo = logo.replace(f'<circle cx="{cx}"', f'<circle id="close-d{i}" cx="{cx}"', 1)
logo = logo.replace('<circle cx="45" cy="19" r="3.75"', '<circle id="close-d5" cx="45" cy="19" r="3.75"')
scene(
    "close",
    f"""
  <div class="lock">
    <div id="close-mark" class="mark">{logo}</div>
    <div class="wmwrap"><div id="close-wm" class="wm">My AI Skill Tutor</div></div>
  </div>
  <div id="close-cta" class="cta">Get your free Career Map</div>
  <div id="close-urlt" class="urlt">myaiskilltutor.com/map</div>
""",
    """
tl.fromTo(q("mark"), { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.55, ease: "back.out(1.6)" }, 0.2);
[0,1,2,3,4,5].forEach(i => tl.fromTo(q("d" + i), { opacity: 0, scale: 0.3, transformOrigin: "50% 50%" }, { opacity: 1, scale: 1, duration: 0.25, ease: "back.out(2)" }, 0.55 + i * 0.08));
tl.fromTo(q("wm"), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.6, ease: "power2.out" }, 1.0);
tl.fromTo(q("cta"), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, 1.9);
tl.fromTo(q("urlt"), { opacity: 0 }, { opacity: 1, duration: 0.4 }, 2.3);
""",
    """
#{id} .lock{position:absolute;left:0;right:0;top:330px;display:flex;justify-content:center;align-items:center;gap:36px}
#{id} .mark{width:168px;height:168px}
#{id} .wm{font:700 92px/1 "TourOutfit",sans-serif;letter-spacing:-0.02em;color:#14201b;white-space:nowrap}
#{id} .cta{position:absolute;left:50%;top:600px;margin-left:-330px;width:660px;height:96px;border-radius:16px;background:#047857;color:#fff;
  font:600 42px/96px "TourOutfit",sans-serif;text-align:center}
#{id} .urlt{position:absolute;left:0;right:0;top:730px;text-align:center;font:500 40px "TourInter",sans-serif;color:#44524b}
""",
)

# ---------------------------------------------------------------- root
total = round(SCENES[-1][1] + SCENES[-1][2], 2)
hosts = "\n".join(
    f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" '
    f'data-start="{start}" data-duration="{dur}" data-track-index="1" data-track-kind="graphics" '
    f'data-width="1920" data-height="1080"></div>'
    for sid, start, dur in SCENES
)
index = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="assets/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: 1920px; height: 1080px; overflow: hidden; background: {GROUND}; }}
      #root {{ position: relative; width: 1920px; height: 1080px; background: {GROUND}; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{total}" data-width="1920" data-height="1080">
{hosts}
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
"""
(HERE / "index.html").write_text(index)
(HERE / "scenes.json").write_text(json.dumps([{"id": s, "start": a, "duration": d} for s, a, d in SCENES], indent=1))
print("total", total, "s;", len(SCENES), "scenes")
