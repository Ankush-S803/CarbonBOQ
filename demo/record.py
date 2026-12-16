#!/usr/bin/env python3
"""Record the CarbonBOQ demo video from the real running app.

Pipeline (one command):

1. Probe: open the running app in a headless browser, do the demo's clicks and read the
   live numbers off the screen (nothing is hard-coded).
2. Fill the narration in script.md with those numbers and make one voice clip per
   sentence (edge-tts en-IN-NeerjaNeural; falls back to piper, then pyttsx3).
3. Record: headed Chromium, fullscreen on a 1920x1080 X display (Xvfb), captured with
   ffmpeg x11grab. Each scene lasts exactly as long as its voiceover (at least the
   scene's `min:`), and each action is cued to the start of its sentence. The numbers on
   screen are read again and must match what the voice says.
4. Mix: place every clip at the wall-clock time its sentence started on screen, write
   captions.srt with the same times, and burn the captions into carbonboq-demo.mp4.
5. Check: duration 165-180 s (the entry limit is 3 minutes), no console errors, one frame per scene saved for review.

Start the app first (demo/run_app.sh, or `docker compose up`), then:

    python demo/record.py                      # writes demo/carbonboq-demo.mp4
    python demo/record.py --tts piper          # skip the edge-tts attempt

Work files (raw capture, audio clips, frames, live values) go to demo/out/ (git-ignored).
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import time
import urllib.request
import wave
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from playwright.async_api import Locator, Page, async_playwright

DEMO = Path(__file__).resolve().parent
ROOT = DEMO.parent
SAMPLES = ROOT / "samples"
OUT = DEMO / "out"
CACHE = DEMO / ".cache"

W, H = 1920, 1080          # recorded frame, device pixels
SCALE = 1.25               # page zoom: CSS viewport 1536 x 864, larger text on video
LEAD = 0.5                 # silence at the start of each scene (s)
GAP = 0.35                 # pause between sentences (s)
TAIL = 0.9                 # hold after the last sentence of a scene (s)
RATE = 24000               # audio sample rate for the mix

EDGE_VOICE = "en-IN-NeerjaNeural"
PIPER_URL = ("https://github.com/rhasspy/piper/releases/download/v0.0.2/"
             "voice-en-us-lessac-medium.tar.gz")
PIPER_MODEL = CACHE / "voices" / "en-us-lessac-medium.onnx"
PIPER_LENGTH = "1.13"       # >1 speaks slower; ~150 words per minute

ACCENT_RGB = "156,66,33"   # --accent #9c4221


def log(msg: str) -> None:
    print(f"[record] {msg}", flush=True)


# --------------------------------------------------------------------------- script.md

@dataclass
class Sentence:
    caption: str
    speech: str = ""
    wav: Path | None = None
    dur: float = 0.0
    offset: float = 0.0      # from scene start
    pause: float = 0.0       # extra silence before this sentence ("[+N]" in script.md)


@dataclass
class Scene:
    index: int
    title: str
    min_dur: float
    lines: list[str]
    sentences: list[Sentence] = field(default_factory=list)
    dur: float = 0.0
    start_wall: float = 0.0
    end_wall: float = 0.0


def parse_script(path: Path) -> list[Scene]:
    scenes: list[Scene] = []
    cur: Scene | None = None
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        m = re.match(r"^## Scene (\d+) · (.+)$", line)
        if m:
            cur = Scene(int(m.group(1)), m.group(2), 0.0, [])
            scenes.append(cur)
            continue
        if cur is None or not line:
            continue
        if line.startswith("min:"):
            cur.min_dur = float(line.split(":", 1)[1])
        elif not line.startswith(("#", "|")):
            cur.lines.append(line)
    if [s.index for s in scenes] != list(range(len(scenes))):
        raise SystemExit("script.md: scenes must be numbered 0, 1, 2, ...")
    return scenes


# Spoken form of words a TTS voice would misread. Captions keep the written form.
SPEECH_RULES: list[tuple[str, str]] = [
    (r"₹([\d,]+)", r"\1 rupees"),
    (r"(\d)%", r"\1 percent"),
    (r"A1–A3", "A 1 to A 3"),
    (r"\bA4\b", "A 4"),
    (r"\bA5\b", "A 5"),
    (r"EN 15978", "E N 1 5 9 7 8"),
    (r"\bBOQs\b", "B O Qs"),
    (r"\bBOQ\b", "B O Q"),
    (r"CO₂", "C O 2"),
    (r"\bGGBS\b", "G G B S"),
    (r"\bAAC\b", "A A C"),
    (r"\bIGBC\b", "I G B C"),
    (r"\bGRIHA\b", "Greeha"),
    (r"\bPDF\b", "P D F"),
    (r"\bM(\d\d)\b", r"M \1"),
    (r"Next\.js", "Next J S"),
    (r"FastAPI", "Fast A P I"),
    (r"PostgreSQL", "Postgres Q L"),
    (r"&", "and"),
    (r"\(([^)]*)\)", r", \1,"),
]


def to_speech(text: str) -> str:
    for pat, rep in SPEECH_RULES:
        text = re.sub(pat, rep, text)
    return re.sub(r"\s+,", ",", text)


# --------------------------------------------------------------------------- TTS

def wav_duration(path: Path) -> float:
    with wave.open(str(path)) as w:
        return w.getnframes() / float(w.getframerate())


def to_wav(src: Path, dst: Path) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-ac", "1",
                    "-ar", str(RATE), "-sample_fmt", "s16", str(dst)], check=True)


async def tts_edge(text: str, mp3: Path) -> None:
    import edge_tts  # type: ignore[import-not-found]

    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    comm = edge_tts.Communicate(text, EDGE_VOICE, rate="-5%", proxy=proxy)
    await asyncio.wait_for(comm.save(str(mp3)), timeout=60)
    if mp3.stat().st_size == 0:
        raise RuntimeError("edge-tts returned no audio")


def ensure_piper_model() -> Path:
    if PIPER_MODEL.exists():
        return PIPER_MODEL
    PIPER_MODEL.parent.mkdir(parents=True, exist_ok=True)
    tgz = PIPER_MODEL.parent / "voice.tar.gz"
    log(f"downloading piper voice from {PIPER_URL}")
    urllib.request.urlretrieve(PIPER_URL, tgz)
    with tarfile.open(tgz) as t:
        t.extractall(PIPER_MODEL.parent, filter="data")
    tgz.unlink()
    return PIPER_MODEL


def tts_piper(text: str, wav_out: Path) -> None:
    model = ensure_piper_model()
    subprocess.run([sys.executable, "-m", "piper", "-m", str(model), "--length-scale", PIPER_LENGTH,
                    "-f", str(wav_out)], input=text.encode(), check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def tts_pyttsx3(text: str, wav_out: Path) -> None:
    import pyttsx3  # type: ignore[import-not-found]

    eng = pyttsx3.init()
    eng.setProperty("rate", 150)
    eng.save_to_file(text, str(wav_out))
    eng.runAndWait()


async def synthesize(scenes: list[Scene], engine: str) -> str:
    """Make one wav per sentence; returns the engine used."""
    tts_dir = OUT / "tts"
    tts_dir.mkdir(parents=True, exist_ok=True)
    order = {"auto": ["edge", "piper", "pyttsx3"], "edge": ["edge"], "piper": ["piper"],
             "pyttsx3": ["pyttsx3"]}[engine]
    chosen: str | None = None
    for name in order:
        try:
            probe = tts_dir / f"probe-{name}.wav"
            await one_clip(name, "CarbonBOQ.", probe)
            chosen = name
            break
        except Exception as exc:  # noqa: BLE001 - fall through to the next engine
            log(f"TTS engine {name} unavailable: {str(exc).splitlines()[0][:160]}")
    if chosen is None:
        raise SystemExit("No TTS engine worked (edge-tts, piper, pyttsx3).")
    log(f"TTS engine: {chosen}")
    for sc in scenes:
        for s in sc.sentences:
            key = hashlib.sha1(f"{chosen}|{PIPER_LENGTH}|{s.speech}".encode()).hexdigest()[:16]
            s.wav = tts_dir / f"{key}.wav"
            if not s.wav.exists():
                await one_clip(chosen, s.speech, s.wav)
            s.dur = wav_duration(s.wav)
    return chosen


async def one_clip(engine: str, text: str, wav_out: Path) -> None:
    tmp = wav_out.with_suffix(".tmp")
    if engine == "edge":
        await tts_edge(text, tmp.with_suffix(".mp3"))
        to_wav(tmp.with_suffix(".mp3"), wav_out)
        tmp.with_suffix(".mp3").unlink()
    elif engine == "piper":
        tts_piper(text, tmp.with_suffix(".raw.wav"))
        to_wav(tmp.with_suffix(".raw.wav"), wav_out)
        tmp.with_suffix(".raw.wav").unlink()
    else:
        tts_pyttsx3(text, tmp.with_suffix(".raw.wav"))
        to_wav(tmp.with_suffix(".raw.wav"), wav_out)
        tmp.with_suffix(".raw.wav").unlink()


def plan(scenes: list[Scene]) -> None:
    for sc in scenes:
        t = LEAD
        for s in sc.sentences:
            t += s.pause
            s.offset = t
            t += s.dur + GAP
        speech_end = (t - GAP + TAIL) if sc.sentences else 0.0
        sc.dur = max(sc.min_dur, speech_end)


# --------------------------------------------------------------------------- browser helpers

CURSOR_JS = """
(() => {
  if (window.__demoInstalled) return; window.__demoInstalled = true;
  let store = null; try { store = window.sessionStorage; } catch (e) {}
  let pos = [-100, -100]; try { pos = JSON.parse(store?.getItem('__demoPos') || '[-100,-100]'); } catch (e) {}
  const css = `
    #__demo_cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;
      transform:translate(${pos[0]}px,${pos[1]}px);will-change:transform}
    #__demo_cursor .ring{position:absolute;left:-17px;top:-17px;width:34px;height:34px;border-radius:50%;
      background:rgba(%ACCENT%,.16);border:2px solid rgba(%ACCENT%,.45);transition:transform .18s ease-out,background .18s}
    #__demo_cursor.down .ring{transform:scale(1.45);background:rgba(%ACCENT%,.28)}
    #__demo_cursor svg{position:absolute;left:-2px;top:-1px;filter:drop-shadow(0 1px 1px rgba(0,0,0,.35))}`;
  const install = () => {
    if (document.getElementById('__demo_cursor')) return;
    const st = document.createElement('style'); st.textContent = css; document.documentElement.appendChild(st);
    const c = document.createElement('div'); c.id = '__demo_cursor';
    c.innerHTML = '<div class="ring"></div><svg width="22" height="28" viewBox="0 0 22 28">' +
      '<path d="M2 2 L2 22 L7.5 17 L11.5 26 L15 24.4 L11 15.6 L18.5 15.6 Z" fill="#1e1c18" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', install) : install();
  window.addEventListener('mousemove', e => {
    const c = document.getElementById('__demo_cursor'); if (!c) return;
    c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    try { store?.setItem('__demoPos', JSON.stringify([e.clientX, e.clientY])); } catch (err) {}
  }, true);
  window.addEventListener('mousedown', () => document.getElementById('__demo_cursor')?.classList.add('down'), true);
  window.addEventListener('mouseup', () => setTimeout(() => document.getElementById('__demo_cursor')?.classList.remove('down'), 160), true);
  window.__demoScroll = (top, ms) => new Promise(res => {
    const y0 = window.scrollY, max = document.documentElement.scrollHeight - innerHeight;
    const y1 = Math.max(0, Math.min(max, top)), d = y1 - y0, t0 = performance.now();
    if (Math.abs(d) < 2) return res();
    const step = t => { const p = Math.min(1, (t - t0) / ms);
      const e = p < .5 ? 4*p*p*p : 1 - Math.pow(-2*p + 2, 3) / 2;
      window.scrollTo({top: y0 + d * e, behavior: 'instant'});
      p < 1 ? requestAnimationFrame(step) : res(); };
    requestAnimationFrame(step);
  });
})();
""".replace("%ACCENT%", ACCENT_RGB)


class Actor:
    """Smooth, visible mouse and scroll actions on one page."""

    def __init__(self, page: Page):
        self.page = page
        self.x, self.y = 1300.0, 760.0

    async def move(self, x: float, y: float, ms: float | None = None) -> None:
        dist = ((x - self.x) ** 2 + (y - self.y) ** 2) ** 0.5
        ms = ms if ms is not None else min(1100.0, 320.0 + dist * 0.9)
        steps = max(2, int(ms / 16))
        x0, y0 = self.x, self.y
        t0 = time.monotonic()
        for i in range(1, steps + 1):
            p = i / steps
            e = p * p * (3 - 2 * p)
            await self.page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e)
            wait = t0 + ms / 1000 * p - time.monotonic()
            if wait > 0:
                await asyncio.sleep(wait)
        self.x, self.y = x, y

    async def box(self, loc: Locator) -> dict[str, float]:
        b = await loc.bounding_box()
        if b is None:
            raise RuntimeError(f"element not visible: {loc}")
        return b

    async def to(self, loc: Locator, fx: float = 0.5, fy: float = 0.5,
                 ms: float | None = None) -> None:
        await self.reveal(loc)
        b = await self.box(loc)
        await self.move(b["x"] + b["width"] * fx, b["y"] + b["height"] * fy, ms)

    async def click(self, loc: Locator, fx: float = 0.5, fy: float = 0.5) -> None:
        await self.to(loc, fx, fy)
        await asyncio.sleep(0.15)
        await self.page.mouse.down()
        await asyncio.sleep(0.12)
        await self.page.mouse.up()

    async def press_visual(self) -> None:
        await self.page.evaluate(
            "document.getElementById('__demo_cursor')?.classList.add('down');"
            "setTimeout(()=>document.getElementById('__demo_cursor')?.classList.remove('down'),220)")
        await asyncio.sleep(0.25)

    async def scroll_to(self, y: float, ms: float = 1200) -> None:
        await self.page.evaluate("([y, ms]) => window.__demoScroll(y, ms)", [y, ms])

    async def scroll_el(self, loc: Locator, top: float = 90, ms: float = 1200) -> None:
        y = await loc.evaluate("(el, top) => el.getBoundingClientRect().top + scrollY - top", top)
        await self.scroll_to(y, ms)

    async def reveal(self, loc: Locator, ms: float = 900) -> None:
        """Smooth-scroll only if the element is not fully on screen."""
        b = await loc.bounding_box()
        vh = await self.page.evaluate("innerHeight")
        if b is None or b["y"] < 60 or b["y"] + b["height"] > vh - 130:
            await self.scroll_el(loc, top=int(vh * 0.35), ms=ms)


async def wheel(page: Page, total: int, ms: float) -> None:
    """Slow wheel scroll (works inside Chrome's PDF viewer)."""
    steps = max(1, int(ms / 40))
    t0 = time.monotonic()
    for i in range(steps):
        await page.mouse.wheel(0, total / steps)
        wait = t0 + (i + 1) * ms / 1000 / steps - time.monotonic()
        if wait > 0:
            await asyncio.sleep(wait)


def tonnes_re(text: str) -> str:
    return text.strip()


# --------------------------------------------------------------------------- live values

async def read_values(page: Page, base: str, record: Actor | None = None) -> dict[str, str]:
    """Headless probe: same flow as the video, reading every narrated number off the page."""
    v: dict[str, str] = {}
    await page.goto(f"{base}/app")
    await page.get_by_test_id("file-input").set_input_files(str(SAMPLES / "messy_boq.xlsx"))
    await page.get_by_test_id("review-table").wait_for()
    btn = page.get_by_role("button", name=re.compile(r"^Needs check \(\d+\)$"))
    v["M_check"] = re.search(r"\((\d+)\)", await btn.inner_text()).group(1)  # type: ignore[union-attr]
    note = page.get_by_text(re.compile(r"No concrete grade in the description; assumed M\d+"))
    v["M_assumed"] = re.search(r"assumed (M\d+)", await note.first.inner_text()).group(1)  # type: ignore[union-attr]

    await page.get_by_role("button", name="Start a new BOQ").click()
    await page.get_by_role("button", name="Open sample: Three-storey building").click()
    await page.get_by_test_id("review-table").wait_for()
    await page.get_by_role("button", name="Calculate embodied carbon").click()
    await page.get_by_test_id("total-tonnes").wait_for()
    v.update(await read_results(page))
    await page.get_by_test_id("swap-M25_GGBS").click()
    await page.get_by_test_id("swap-M25_GGBS").and_(page.locator("[aria-pressed=true]")).wait_for()
    await page.get_by_test_id("swap-BRICK_AAC").click()
    await page.get_by_test_id("swap-BRICK_AAC").and_(page.locator("[aria-pressed=true]")).wait_for()
    v.update(await read_scenario(page))
    return v


async def settled_text(loc: Locator, tries: int = 40) -> str:
    """The text once it stops changing: the total counts up from zero when it appears."""
    last = (await loc.inner_text()).strip()
    for _ in range(tries):
        await asyncio.sleep(0.4)
        now = (await loc.inner_text()).strip()
        if now == last:
            return now
        last = now
    raise RuntimeError(f"{loc} kept changing: last {last!r}")


async def read_results(page: Page) -> dict[str, str]:
    total = await settled_text(page.get_by_test_id("total-tonnes"))
    rows = page.locator("section[aria-labelledby=by-element] table tbody tr")
    best, best_val = "", -1.0
    for i in range(await rows.count()):
        cells = rows.nth(i).locator("td")
        val = float((await cells.nth(4).inner_text()).replace(",", ""))
        if val > best_val:
            best, best_val = (await cells.nth(0).inner_text()).strip(), val
    return {"R_total": total, "R_top": best}


async def read_scenario(page: Page) -> dict[str, str]:
    await page.get_by_test_id("scenario-summary").wait_for()
    await page.wait_for_function(
        "() => document.querySelector('[data-testid=scenario-summary]')?.textContent.includes('With 2 swaps')")
    saved = (await page.get_by_test_id("scenario-saved").inner_text()).strip()
    m = re.match(r"^[−-]\s*([\d,.]+)\s*t\s*\(([\d.]+%)\)$", saved)
    if not m:
        raise RuntimeError(f"unexpected saving text: {saved!r}")
    cost = (await page.get_by_test_id("scenario-cost").inner_text()).strip()
    c = re.match(r"^([−+-])?\s*(₹[\d,]+)\*?$", cost)
    if not c:
        raise RuntimeError(f"unexpected cost text: {cost!r}")
    down = c.group(1) in ("−", "-")
    return {"S_saved": m.group(1), "S_pct": m.group(2), "S_cost": c.group(2),
            "S_cost_dir": "goes down" if down else "goes up"}


def check_same(expected: dict[str, str], got: dict[str, str]) -> None:
    for k, val in got.items():
        if expected.get(k) != val:
            raise SystemExit(f"Live value {k} changed during recording: narrated {expected.get(k)!r}, "
                             f"screen shows {val!r}. Re-run record.py.")


# --------------------------------------------------------------------------- cards

def card_html(kind: str, css_href: str) -> str:
    common = f"""<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="{css_href}">
<style>
 body{{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:var(--paper)}}
 .card{{width:1080px;border-top:2px solid var(--ink);border-bottom:1px solid var(--rule);padding:48px 0 40px}}
 .eyebrow{{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}}
 h1{{font-family:var(--font-serif);font-weight:600;font-size:92px;line-height:1;margin:18px 0 0;color:var(--ink)}}
 h1 span{{color:var(--accent)}}
 .sub{{font-size:25px;color:var(--ink-2);margin-top:22px;max-width:900px;line-height:1.4}}
 .mono{{font-family:var(--font-mono);font-size:26px;color:var(--accent-ink);margin-top:26px}}
 .stack{{font-size:18px;color:var(--ink-2);margin-top:28px;padding-top:16px;border-top:1px solid var(--rule)}}
 .built{{font-family:var(--font-serif);font-size:30px;margin-top:18px;color:var(--ink)}}
 .rule{{display:flex;gap:28px;margin-top:30px;font-size:16px;color:var(--ink-3)}}
 .rule b{{color:var(--ink);font-weight:600}}
 #__demo_cursor{{display:none}}
</style></head><body><div class="card">"""
    if kind == "title":
        body = """<p class="eyebrow">Demo · recorded from the running app</p>
<h1>Carbon<span>BOQ</span></h1>
<p class="sub">Embodied carbon for Indian construction BOQs: by building element, by EN 15978 stage,
with lower-carbon swaps and their cost.</p>
<div class="rule"><span><b>Upload</b> xlsx · csv · pdf</span><span><b>Match</b> to materials</span>
<span><b>Calculate</b> A1–A5</span><span><b>Swap</b> and export</span></div>"""
    else:
        body = """<p class="eyebrow">Open source</p>
<h1>Carbon<span>BOQ</span></h1>
<p class="mono">github.com/Ankush-S803/CarbonBOQ</p>
<p class="stack">Next.js · TypeScript · Tailwind · Recharts &nbsp;|&nbsp; FastAPI · pandas · SQLAlchemy · ReportLab &nbsp;|&nbsp; PostgreSQL</p>
<p class="built">Built with Next.js, FastAPI, PostgreSQL</p>"""
    return common + body + "</div></body></html>"


# --------------------------------------------------------------------------- scenes

class Clock:
    def __init__(self, scene: Scene):
        self.scene = scene
        self.t0 = time.time()
        scene.start_wall = self.t0
        self.late: list[str] = []

    async def cue(self, k: int, plus: float = 0.0) -> None:
        target = self.t0 + self.scene.sentences[k].offset + plus
        now = time.time()
        if now > target + 0.4:
            self.late.append(f"scene {self.scene.index} cue {k}+{plus}: {now - target:.2f}s late")
        await asyncio.sleep(max(0.0, target - now))

    async def end(self) -> None:
        target = self.t0 + self.scene.dur
        now = time.time()
        if now > target + 0.2:
            self.late.append(f"scene {self.scene.index} ran {now - target:.2f}s over its voiceover")
        await asyncio.sleep(max(0.0, target - now))
        self.scene.end_wall = time.time()


async def scene0(page: Page, a: Actor, c: Clock, base: str) -> None:
    pass  # title card is already on screen


async def scene1(page: Page, a: Actor, c: Clock, base: str) -> None:
    await page.goto(f"{base}/")
    await page.get_by_test_id("building").wait_for()
    await a.move(1150, 640, 900)
    await a.to(page.locator("#hero"), 0.4, 0.5, 1400)
    await c.cue(1)
    await a.to(page.locator("main p").first, 0.7, 0.4, 1600)
    await c.cue(2)
    await a.to(page.get_by_role("link", name="Upload a BOQ"), 0.5, 0.5, 1400)


async def scene2(page: Page, a: Actor, c: Clock, base: str) -> None:
    fig = page.get_by_test_id("building")
    await a.to(fig, 0.5, 0.35, 1200)
    await c.cue(1)
    for name, hold in (("Floor and roof slabs", 2.6), ("Brick walls", 2.2)):
        part = fig.get_by_role("button", name=name, exact=True)
        b = await a.box(part.locator("rect, path").first)
        await a.move(b["x"] + b["width"] * 0.5, b["y"] + b["height"] * 0.5, 900)
        await asyncio.sleep(hold)
    await c.cue(2)
    await a.click(page.get_by_role("switch", name="Use GGBS concrete"))
    await asyncio.sleep(1.4)
    await a.click(page.get_by_role("switch", name="Use AAC blocks"))
    await asyncio.sleep(1.2)
    await a.to(fig, 0.5, 0.3, 1000)
    await c.cue(3)
    await a.move(a.x + 200, a.y, 500)
    await a.scroll_el(page.locator("#ai-h"), top=60, ms=2400)
    await c.cue(4)
    await a.to(page.locator("#ai-h"), 0.3, 0.5, 900)
    await a.move(a.x + 120, a.y + 260, 1200)


async def scene3(page: Page, a: Actor, c: Clock, base: str) -> None:
    await a.scroll_to(0, 1200)
    await a.click(page.locator("header").get_by_role("link", name="Calculator", exact=True))
    await page.get_by_test_id("file-input").wait_for(state="attached")
    await asyncio.sleep(0.6)
    await a.to(page.get_by_text("Choose file", exact=True))
    await a.press_visual()
    await page.get_by_test_id("file-input").set_input_files(str(SAMPLES / "messy_boq.xlsx"))
    table = page.get_by_test_id("review-table")
    await table.wait_for()
    await a.move(a.x - 200, a.y + 120, 700)
    await c.cue(1)
    first = table.locator("tbody tr").nth(2)
    await a.to(first, 0.62, 0.5, 900)
    await a.scroll_el(table, top=170, ms=1600)
    await a.to(table.locator("tbody tr").nth(3), 0.7, 0.5, 900)
    await c.cue(2)
    await a.scroll_to(0, 900)
    await a.click(page.get_by_role("button", name=re.compile(r"^Needs check \(\d+\)$")))
    await c.cue(3)
    note = page.get_by_text(re.compile(r"No concrete grade in the description; assumed M\d+")).first
    await a.to(note, 0.3, 0.5)
    await c.cue(4)
    line7a = re.compile(r"^Material for line 7a:")
    await a.click(page.get_by_role("button", name=line7a))
    search = page.get_by_role("combobox", name="Search materials")
    await search.wait_for()
    await asyncio.sleep(0.3)
    await search.press_sequentially("m25 opc", delay=120)
    await asyncio.sleep(0.5)
    await a.click(page.get_by_role("option", name=re.compile("Ready-mix concrete M25, OPC")).first)
    await asyncio.sleep(0.9)
    # The fixed line leaves the "needs check" filter; show it again among all lines.
    await a.click(page.get_by_role("button", name=re.compile(r"^All lines")))
    await asyncio.sleep(0.4)
    await a.to(page.get_by_role("button", name=line7a), 0.5, 0.5)


async def scene4(page: Page, a: Actor, c: Clock, base: str, live: dict[str, str]) -> None:
    await a.click(page.get_by_role("button", name="Start a new BOQ"))
    sample = page.get_by_role("button", name="Open sample: Three-storey building")
    await sample.wait_for()
    await asyncio.sleep(0.4)
    await a.click(sample)
    await page.get_by_test_id("review-table").wait_for()
    await asyncio.sleep(0.4)
    calc = page.get_by_role("button", name="Calculate embodied carbon")
    await a.scroll_el(calc, top=520, ms=1400)
    await a.click(calc)
    total = page.get_by_test_id("total-tonnes")
    await total.wait_for()
    check_same(live, await read_results(page))
    await a.scroll_to(0, 500)
    await c.cue(1)
    await a.to(total, 0.5, 0.6)
    for k, label in ((2, "A1–A3 Product"), (3, "A4 Transport"), (4, "A5 Construction")):
        await c.cue(k)
        await a.to(page.get_by_text(label, exact=True).first, 0.5, 0.5, 700)
    await c.cue(5)
    chart = page.locator("section[aria-labelledby=by-element] .recharts-wrapper").first
    await a.scroll_el(page.locator("#by-element"), top=70, ms=1400)
    b = await a.box(chart)
    await a.move(b["x"] + b["width"] * 0.3, b["y"] + b["height"] * 0.5, 900)
    await c.cue(6)
    for fy, hold in ((0.09, 1.6), (0.2, 1.3), (0.31, 1.3)):
        await a.move(b["x"] + b["width"] * 0.5, b["y"] + b["height"] * fy, 650)
        await asyncio.sleep(hold)
    rows = page.locator("section[aria-labelledby=by-element] table tbody tr")
    await a.to(rows.first, 0.3, 0.5, 900)


async def scene5(page: Page, a: Actor, c: Clock, base: str, live: dict[str, str]) -> None:
    await a.move(a.x + 300, a.y, 600)
    await a.scroll_el(page.locator("#swaps-heading"), top=24, ms=2400)
    await c.cue(1)
    table = page.get_by_test_id("swap-table")
    for i in range(3):
        await a.to(table.locator("tbody tr").nth(i), 0.25, 0.35, 800)
        await asyncio.sleep(0.6)
    await a.to(table.locator("thead th").nth(2), 0.5, 0.5, 700)
    await c.cue(2)
    await a.click(page.get_by_test_id("swap-M25_GGBS"))
    await page.get_by_test_id("swap-M25_GGBS").and_(page.locator("[aria-pressed=true]")).wait_for()
    await c.cue(3)
    await a.click(page.get_by_test_id("swap-BRICK_AAC"))
    await page.get_by_test_id("swap-BRICK_AAC").and_(page.locator("[aria-pressed=true]")).wait_for()
    got = await read_scenario(page)
    check_same(live, got)
    await c.cue(4)
    await a.to(page.get_by_test_id("scenario-saved"), 0.5, 0.6)
    await c.cue(5)
    await a.to(page.get_by_test_id("scenario-cost"), 0.5, 0.6)
    await c.cue(6)
    note = page.get_by_text(re.compile(r"^\*Cost changes use indicative supply rates"))
    if await note.count():
        await a.to(note.first, 0.2, 0.5, 1200)
    else:
        await a.to(page.get_by_test_id("scenario-cost"), 0.5, 1.2)


async def scene6(page: Page, a: Actor, c: Clock, base: str, work: Path) -> None:
    await a.scroll_to(0, 1000)
    griha = page.get_by_label("GRIHA")
    await a.click(griha)
    await asyncio.sleep(0.3)
    async with page.expect_download() as info:
        await a.click(page.get_by_test_id("export-pdf"))
    dl = await info.value
    pdf = work / dl.suggested_filename
    await dl.save_as(pdf)
    data = pdf.read_bytes()
    if not data.startswith(b"%PDF"):
        raise SystemExit("Export did not return a PDF")
    await page.context.route("**/__demo/report/*", lambda r: r.fulfill(
        status=200, body=data, headers={"content-type": "application/pdf",
                                        "content-disposition": "inline"}))
    await asyncio.sleep(0.6)
    await page.goto(f"{base}/__demo/report/{dl.suggested_filename}")
    await asyncio.sleep(1.2)
    await page.mouse.move(1000, 520)
    await c.cue(1)
    await wheel(page, 300, 1500)
    await c.cue(2)
    await wheel(page, 700, 2200)      # scenario section, page 1
    await asyncio.sleep(0.8)
    await wheel(page, 1400, 2200)     # line items
    await c.cue(3)
    await wheel(page, 3600, 3000)     # method, factors, limitations


async def scene7(page: Page, a: Actor, c: Clock, base: str) -> None:
    await page.goto(f"{base}/methodology")
    await page.get_by_test_id("factor-table").wait_for()
    a.x, a.y = 1000, 520
    await page.mouse.move(a.x, a.y)
    await a.move(700, 300, 700)
    await a.scroll_el(page.locator("#factors"), top=40, ms=2200)
    await c.cue(1)
    badge = page.get_by_test_id("factor-table").get_by_text("verify", exact=True).first
    await a.to(badge, 0.5, 0.5)
    await c.cue(2)
    await a.scroll_el(page.locator("#limits"), top=40, ms=1500)
    await a.move(500, 330, 800)


async def scene8(page: Page, a: Actor, c: Clock, base: str) -> None:
    await page.goto(f"{base}/__demo/card/end")
    await page.wait_for_timeout(200)


# --------------------------------------------------------------------------- record

def start_display() -> subprocess.Popen[bytes] | None:
    if os.environ.get("DEMO_DISPLAY"):
        os.environ["DISPLAY"] = os.environ["DEMO_DISPLAY"]
        return None
    if not shutil.which("Xvfb"):
        raise SystemExit("Xvfb is required (apt install xvfb), or set DEMO_DISPLAY to a 1920x1080 X display.")
    disp = ":97"
    proc = subprocess.Popen(["Xvfb", disp, "-screen", "0", f"{W}x{H}x24", "-nolisten", "tcp"],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.0)
    os.environ["DISPLAY"] = disp
    return proc


def chromium_path() -> str | None:
    env = os.environ.get("CHROMIUM_PATH")
    if env:
        return env
    for p in sorted(Path("/opt/pw-browsers").glob("chromium-*/chrome-linux*/chrome"), reverse=True):
        return str(p)
    return None


async def record(scenes: list[Scene], base: str, live: dict[str, str], work: Path) -> dict[str, Any]:
    errors: list[str] = []
    late: list[str] = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            executable_path=chromium_path(), headless=False,
            args=[f"--window-size={int(W / SCALE)},{int(H / SCALE)}", "--window-position=0,0",
                  f"--force-device-scale-factor={SCALE}", "--hide-scrollbars", "--no-first-run",
                  "--disable-infobars", "--disable-background-networking", "--disable-component-update",
                  "--disable-sync", "--no-default-browser-check",
                  "--disable-features=DownloadBubble,DownloadBubbleV2,Translate,OptimizationHints"])
        ctx = await browser.new_context(no_viewport=True, accept_downloads=True)
        await ctx.add_init_script(CURSOR_JS)
        page = await ctx.new_page()
        page.on("console", lambda m: errors.append(f"console {m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

        html = await (await page.request.get(f"{base}/")).text()
        css = re.search(r'<link rel="stylesheet" href="([^"]+)"', html)
        css_href = css.group(1) if css else ""
        await ctx.route("**/__demo/card/*", lambda r: r.fulfill(
            status=200, content_type="text/html",
            body=card_html("title" if r.request.url.endswith("/title") else "end", css_href)))

        await page.goto(f"{base}/__demo/card/title")
        cdp = await ctx.new_cdp_session(page)
        win = await cdp.send("Browser.getWindowForTarget")
        await cdp.send("Browser.setWindowBounds",
                       {"windowId": win["windowId"], "bounds": {"windowState": "fullscreen"}})
        await page.mouse.move(1300, 760)
        await page.evaluate("document.fonts.ready")
        vp = await page.evaluate("[innerWidth, innerHeight, devicePixelRatio]")
        if [round(vp[0] * vp[2]), round(vp[1] * vp[2])] != [W, H]:
            raise SystemExit(f"Browser viewport is {vp}, expected {W}x{H} device pixels")
        await asyncio.sleep(5.0)   # let the "exit full screen" hint fade

        raw = work / "raw.mkv"
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-hide_banner", "-f", "x11grab", "-framerate", "30", "-draw_mouse", "0",
             "-video_size", f"{W}x{H}", "-i", os.environ["DISPLAY"], "-c:v", "libx264",
             "-preset", "ultrafast", "-crf", "14", "-pix_fmt", "yuv420p", str(raw)],
            stdin=subprocess.PIPE, stderr=subprocess.PIPE)
        assert ff.stderr is not None
        banner = b""
        while b"start:" not in banner:
            chunk = ff.stderr.readline()
            if not chunk:
                raise SystemExit("ffmpeg did not start: " + banner.decode(errors="replace"))
            banner += chunk
        ff_start = float(re.search(rb"start: ([0-9.]+)", banner).group(1))  # type: ignore[union-attr]
        drain = asyncio.get_running_loop().run_in_executor(None, ff.stderr.read)
        await asyncio.sleep(0.5)

        a = Actor(page)
        runners = [
            lambda c: scene0(page, a, c, base),
            lambda c: scene1(page, a, c, base),
            lambda c: scene2(page, a, c, base),
            lambda c: scene3(page, a, c, base),
            lambda c: scene4(page, a, c, base, live),
            lambda c: scene5(page, a, c, base, live),
            lambda c: scene6(page, a, c, base, work),
            lambda c: scene7(page, a, c, base),
            lambda c: scene8(page, a, c, base),
        ]
        if len(runners) != len(scenes):
            raise SystemExit(f"script.md has {len(scenes)} scenes; record.py drives {len(runners)}")
        for sc, run in zip(scenes, runners):
            log(f"scene {sc.index} · {sc.title} ({sc.dur:.1f}s)")
            clock = Clock(sc)
            await run(clock)
            await clock.end()
            late += clock.late
        await asyncio.sleep(0.4)
        assert ff.stdin is not None
        ff.stdin.write(b"q")
        ff.stdin.flush()
        ff.wait(timeout=60)
        tail = (await drain).decode(errors="replace")
        await browser.close()
    dropped = re.findall(r"drop=(\d+)", tail)
    return {"raw": raw, "ff_start": ff_start, "errors": errors, "late": late,
            "dropped": int(dropped[-1]) if dropped else 0}


# --------------------------------------------------------------------------- mix

def srt_time(t: float) -> str:
    ms = round(t * 1000)
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def wrap(text: str, width: int = 62) -> str:
    if len(text) <= width:
        return text
    words, best = text.split(), None
    for i in range(1, len(words)):
        a, b = " ".join(words[:i]), " ".join(words[i:])
        score = max(len(a), len(b))
        if best is None or score < best[0]:
            best = (score, a + "\n" + b)
    return best[1] if best else text


def mix(scenes: list[Scene], t_origin: float, total: float, audio: Path, srt: Path) -> None:
    n = int(total * RATE)
    buf = bytearray(n * 2)
    cues: list[tuple[float, float, str]] = []
    for sc in scenes:
        for s in sc.sentences:
            assert s.wav is not None
            start = sc.start_wall - t_origin + s.offset
            with wave.open(str(s.wav)) as w:
                frames = w.readframes(w.getnframes())
            i = int(start * RATE) * 2
            if i + len(frames) > len(buf):
                raise SystemExit(f"Audio for scene {sc.index} runs past the end of the video")
            buf[i:i + len(frames)] = frames
            cues.append((start, start + s.dur, s.caption))
    with wave.open(str(audio), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(bytes(buf))
    lines = []
    for i, (st, en, text) in enumerate(cues, 1):
        nxt = cues[i][0] if i < len(cues) else total
        en = min(en + 0.25, nxt - 0.05)
        lines.append(f"{i}\n{srt_time(st)} --> {srt_time(en)}\n{wrap(text)}\n")
    srt.write_text("\n".join(lines), encoding="utf-8")


def font_dir() -> Path | None:
    src = ROOT / "frontend/node_modules/@fontsource/ibm-plex-sans/files"
    if not src.exists():
        return None
    d = OUT / "fonts"
    d.mkdir(parents=True, exist_ok=True)
    for name in ("ibm-plex-sans-latin-500-normal.woff", "ibm-plex-sans-latin-ext-500-normal.woff"):
        if (src / name).exists():
            shutil.copy(src / name, d / name)
    return d


def render(raw: Path, offset: float, total: float, audio: Path, srt: Path, out: Path) -> None:
    style = ("FontName=IBM Plex Sans,FontSize=12,PrimaryColour=&H00FFFFFF,BorderStyle=3,"
             "OutlineColour=&H3A1A1C1E,BackColour=&H3A1A1C1E,Outline=7,Shadow=0,MarginV=18")
    fonts = font_dir()
    sub = f"subtitles={srt.as_posix()}" + (f":fontsdir={fonts.as_posix()}" if fonts else "")
    sub += f":force_style='{style}'"
    vf = f"{sub},fade=t=in:st=0:d=0.6,fade=t=out:st={total - 0.8:.3f}:d=0.8"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{offset:.3f}", "-i", str(raw), "-i", str(audio),
         "-t", f"{total:.3f}", "-map", "0:v", "-map", "1:a", "-vf", vf,
         "-af", f"loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=out:st={total - 0.6:.3f}:d=0.6",
         "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30",
         "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart", str(out)],
        check=True)


def probe_duration(path: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                        "csv=p=0", str(path)], capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


def frames(scenes: list[Scene], t_origin: float, video: Path, work: Path) -> list[Path]:
    out = []
    fdir = work / "frames"
    fdir.mkdir(exist_ok=True)
    for sc in scenes:
        # the moment the scene's last sentence starts: its key action is on screen by then
        t = sc.start_wall - t_origin + (sc.sentences[-1].offset + 1.0 if sc.sentences else sc.dur / 2)
        f = fdir / f"scene{sc.index}.png"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{t:.2f}", "-i", str(video),
                        "-frames:v", "1", "-update", "1", str(f)], check=True)
        out.append(f)
    return out


# --------------------------------------------------------------------------- main

async def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base-url", default=os.environ.get("DEMO_BASE_URL", "http://127.0.0.1:3000"))
    ap.add_argument("--tts", choices=["auto", "edge", "piper", "pyttsx3"], default="auto")
    ap.add_argument("--output", type=Path, default=DEMO / "carbonboq-demo.mp4")
    args = ap.parse_args()
    base = args.base_url.rstrip("/")
    OUT.mkdir(parents=True, exist_ok=True)

    try:
        with urllib.request.urlopen(f"{base}/api/health", timeout=10) as r:
            assert json.load(r)["status"] == "ok"
    except Exception as exc:  # noqa: BLE001
        raise SystemExit(f"CarbonBOQ is not running at {base} ({exc}). Start it with demo/run_app.sh.")

    scenes = parse_script(DEMO / "script.md")

    log("probing live values from the running app")
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=chromium_path(), headless=True)
        pg = await b.new_page(viewport={"width": int(W / SCALE), "height": int(H / SCALE)})
        live = await read_values(pg, base)
        await b.close()
    (OUT / "live_values.json").write_text(json.dumps(live, indent=2, ensure_ascii=False))
    log(f"live values: {live}")

    for sc in scenes:
        for line in sc.lines:
            m = re.match(r"^\[\+([\d.]+)\]\s*(.*)$", line)
            pause, line = (float(m.group(1)), m.group(2)) if m else (0.0, line)
            text = line.format(**live)
            sc.sentences.append(Sentence(caption=text, speech=to_speech(text), pause=pause))
    engine = await synthesize(scenes, args.tts)
    plan(scenes)
    words = sum(len(s.caption.split()) for sc in scenes for s in sc.sentences)
    speech = sum(s.dur for sc in scenes for s in sc.sentences)
    planned = sum(sc.dur for sc in scenes)
    log(f"narration: {words} words, {speech:.1f}s of speech ({words / speech * 60:.0f} wpm), "
        f"planned video {planned:.1f}s")
    if not 165 <= planned <= 180:
        raise SystemExit(f"Planned length {planned:.1f}s is outside 165-180 s; edit script.md")

    xvfb = start_display()
    try:
        rec = await record(scenes, base, live, OUT)
    finally:
        if xvfb:
            xvfb.terminate()

    t_origin = scenes[0].start_wall
    total = scenes[-1].end_wall - t_origin
    offset = t_origin - rec["ff_start"]
    audio, srt = OUT / "voice.wav", DEMO / "captions.srt"
    mix(scenes, t_origin, total, audio, srt)
    render(rec["raw"], offset, total, audio, srt, args.output)
    dur = probe_duration(args.output)
    shots = frames(scenes, t_origin, args.output, OUT)

    report = {
        "video": str(args.output), "duration_s": round(dur, 2), "tts_engine": engine,
        "live_values": live, "console_errors": rec["errors"], "late_cues": rec["late"],
        "dropped_frames": rec["dropped"], "frames": [str(f) for f in shots],
        "scenes": [{"scene": sc.index, "title": sc.title,
                    "start": round(sc.start_wall - t_origin, 2),
                    "length": round(sc.end_wall - sc.start_wall, 2),
                    "voice": round(sum(s.dur for s in sc.sentences), 2),
                    "sentences": [{"at": round(sc.start_wall - t_origin + s.offset, 2),
                                   "dur": round(s.dur, 2), "text": s.caption}
                                  for s in sc.sentences]} for sc in scenes],
    }
    (OUT / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(json.dumps(report, indent=2, ensure_ascii=False))
    problems = []
    if not 170 <= dur <= 190:
        problems.append(f"duration {dur:.1f}s outside 170-190 s")
    if rec["errors"]:
        problems.append(f"{len(rec['errors'])} console errors")
    if rec["late"]:
        problems.append(f"{len(rec['late'])} late cues")
    if problems:
        raise SystemExit("Recorded, but check: " + "; ".join(problems))
    log(f"done: {args.output} ({dur:.1f}s)")


if __name__ == "__main__":
    asyncio.run(main())
