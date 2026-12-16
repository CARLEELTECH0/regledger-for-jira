#!/usr/bin/env python3
import json
import os
import subprocess
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DEMO_DIR = ROOT / "demo"
AUDIO_DIR = DEMO_DIR / "audio"
RAW_DIR = DEMO_DIR / "raw"
OUT_MP4 = DEMO_DIR / "regledger-codegeist-2026-demo.mp4"
PORT = int(os.getenv("DEMO_PORT", "4173"))
BASE_URL = f"http://127.0.0.1:{PORT}"


def wait_for_server(timeout_s: float = 20.0) -> None:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(f"{BASE_URL}/api/state", timeout=1.5) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.3)
    raise RuntimeError("Demo server did not become ready in time")


def build_concat_audio(scenes: list[dict]) -> Path:
    full_wav = AUDIO_DIR / "full_narration.wav"
    cmd = ["ffmpeg", "-y"]
    filter_parts = []
    for i, sc in enumerate(scenes):
        cmd.extend(["-i", sc["file"]])
        pad_sec = sc["pad_ms"] / 1000.0
        filter_parts.append(f"[{i}:a]aresample=24000,apad=pad_dur={pad_sec:.3f}[a{i}]")

    concat_inputs = "".join(f"[a{i}]" for i in range(len(scenes)))
    filter_complex = ";".join(filter_parts) + f";{concat_inputs}concat=n={len(scenes)}:v=0:a=1[aout]"
    cmd.extend(["-filter_complex", filter_complex, "-map", "[aout]", str(full_wav)])
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return full_wav


def wait_until(target_epoch: float) -> None:
    remaining = target_epoch - time.monotonic()
    if remaining > 0:
        time.sleep(remaining)


def main() -> None:
    durations = json.loads((AUDIO_DIR / "durations.json").read_text())
    scenes = durations["scenes"]
    by_id = {s["id"]: s for s in scenes}

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    for old in RAW_DIR.glob("*.webm"):
        old.unlink()

    print("Concatenating 6 scene audio tracks...")
    full_wav = build_concat_audio(scenes)

    env = {**os.environ, "DEMO_PORT": str(PORT)}
    server_proc = subprocess.Popen(
        ["npx", "tsx", "demo/server.ts"],
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        wait_for_server()
        print(f"Demo server ready at {BASE_URL}")

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": 1920, "height": 1080},
                record_video_dir=str(RAW_DIR),
                record_video_size={"width": 1920, "height": 1080},
            )
            page = context.new_page()

            # Reset demo state before recording starts
            page.goto(BASE_URL, wait_until="networkidle")
            page.evaluate("fetch('/api/reset', { method: 'POST' })")
            page.reload(wait_until="networkidle")

            t0 = time.monotonic()
            cursor = t0

            # Scene 1: U.S. Data Breach Crisis & RegLedger Overview
            sc1 = by_id["scene_01"]
            page.evaluate("(c) => window.setCaption(c)", sc1["caption"])
            page.click("#tab-story")
            cursor += sc1["duration_ms"] / 1000.0
            wait_until(cursor)

            # Scene 2: FIN-42 Negation Trap + SoD + Blocker
            sc2 = by_id["scene_02"]
            page.evaluate("(c) => window.setCaption(c)", sc2["caption"])
            page.click("#tab-jira")
            cursor += sc2["duration_ms"] / 1000.0
            wait_until(cursor)

            # Scene 3: Remediation + Auto-Trigger + Dual Sign-Off + Audit Comment
            sc3 = by_id["scene_03"]
            dur3 = sc3["duration_ms"] / 1000.0
            page.evaluate("(c) => window.setCaption(c)", sc3["caption"])
            time.sleep(min(2.2, dur3 * 0.15))
            page.click("#btn-remediate")
            time.sleep(min(4.8, dur3 * 0.30))
            page.click("#btn-signoff")
            time.sleep(min(3.5, dur3 * 0.25))
            page.click("#btn-comment")
            cursor += dur3
            wait_until(cursor)

            # Scene 4: 1-Click Confluence Audit Certificate & Teamwork Graph
            sc4 = by_id["scene_04"]
            dur4 = sc4["duration_ms"] / 1000.0
            page.evaluate("(c) => window.setCaption(c)", sc4["caption"])
            page.click("#btn-publish-cert")
            page.wait_for_selector("#view-confluence:not(.hidden)")
            cursor += dur4
            wait_until(cursor)

            # Scene 5: Rovo Agent + Atlassian MCP Server
            sc5 = by_id["scene_05"]
            dur5 = sc5["duration_ms"] / 1000.0
            page.evaluate("(c) => window.setCaption(c)", sc5["caption"])
            page.click("#tab-rovo")
            time.sleep(1.5)
            page.click("#btn-rovo-audit")
            time.sleep(min(4.5, dur5 * 0.30))
            page.click("#btn-rovo-packet")
            time.sleep(min(4.5, dur5 * 0.30))
            page.click("#btn-rovo-twg")
            cursor += dur5
            wait_until(cursor)

            # Scene 6: Project Audit Ledger + Healthcare HIPAA + Live Tamper Attack + Outcome
            sc6 = by_id["scene_06"]
            dur6 = sc6["duration_ms"] / 1000.0
            page.evaluate("(c) => window.setCaption(c)", sc6["caption"])
            page.click("#tab-ledger")
            time.sleep(min(4.0, dur6 * 0.22))
            page.select_option("#frameworkSelect", "healthcare_hipaa")
            time.sleep(min(4.0, dur6 * 0.22))
            page.click("#btn-tamper")
            time.sleep(min(3.5, dur6 * 0.20))
            page.evaluate("window.showOutcome()")
            cursor += dur6
            wait_until(cursor)

            video_path = page.video.path()
            context.close()
            browser.close()

        print(f"Muxing {video_path} + {full_wav} -> {OUT_MP4}...")
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(video_path),
                "-i",
                str(full_wav),
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "18",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-movflags",
                "+faststart",
                "-shortest",
                str(OUT_MP4),
            ],
            check=True,
        )
        print(f"Final MP4 created: {OUT_MP4} ({OUT_MP4.stat().st_size / (1024*1024):.2f} MB)")
    finally:
        server_proc.terminate()
        try:
            server_proc.wait(timeout=5)
        except Exception:
            server_proc.kill()


if __name__ == "__main__":
    main()
