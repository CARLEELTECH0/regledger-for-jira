#!/usr/bin/env python3
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = Path(os.getenv("KOKORO_MODELS_DIR", str(ROOT / "models")))

SCENES = [
    {
        "id": "scene_01",
        "caption": "1/6 · The Problem: From Lagos to New York, One Rushed Change Costs Millions",
        "text": (
            "Across the world, a single rushed software update can trigger a financial disaster. "
            "In Nigeria, banks and fintechs lost over fifty-two billion Naira to payment fraud in twenty twenty-four, "
            "followed by half-billion-Naira privacy fines and compliance audits on more than thirteen hundred companies. "
            "And globally, healthcare and financial breaches now cost six to eleven million dollars each. "
            "Why does this keep happening? Because engineering teams move fast in Jira, while safety rules sit ignored."
        ),
    },
    {
        "id": "scene_02",
        "caption": "2/6 · The Issue: A Friday Hotfix That Looks Fine—Until Auditors Look Closer",
        "text": (
            "Picture a Friday evening hotfix on a payment ticket, FIN-42. "
            "The developer writes: we have no rollback plan yet, testing later, and approves their own ticket—while a security blocker is still open. "
            "Simple keyword tools get fooled by words like rollback and let it ship. "
            "That is where RegLedger for Jira steps in. It reads the real meaning, catches the skipped safety steps, spots the self-approval, and blocks the release immediately."
        ),
    },
    {
        "id": "scene_03",
        "caption": "3/6 · How RegLedger Solves It: Automatic Re-Checks & Independent Sign-Off",
        "text": (
            "Once the engineer adds a real safety switch, links the team's policy page, and clears the security blocker, "
            "RegLedger automatically re-checks the ticket in the background. "
            "Then a security lead records an independent sign-off—flipping the score to one hundred percent ready, "
            "posting the full trail on the ticket, and marking it safe to ship."
        ),
    },
    {
        "id": "scene_04",
        "caption": "4/6 · Instant Audit Proof Inside Confluence—No More Spreadsheet Panic",
        "text": (
            "When regulators or partner banks ask for proof weeks later, teams usually spend nights hunting through spreadsheets. "
            "With RegLedger, one click publishes a clean audit certificate straight into Confluence, "
            "bringing together the people, approvals, and policy links connected to that change."
        ),
    },
    {
        "id": "scene_05",
        "caption": "5/6 · Plain-English Release Checks for Any Teammate via Rovo",
        "text": (
            "Non-technical managers and reviewers don't have to dig through tickets either. "
            "Inside Rovo, anyone can simply ask if a release is safe to ship, "
            "and RegLedger hands back a clear summary and ready-to-share evidence report in seconds."
        ),
    },
    {
        "id": "scene_06",
        "caption": "6/6 · Tamper-Proof History & What Solving This Prevents",
        "text": (
            "Finally, every check and approval is locked into a tamper-proof history. "
            "If anyone tries to alter an old record, RegLedger catches it right away. "
            "Solving this prevents rushed hotfix breaches, stops crippling regulatory fines, protects bank partnerships, "
            "and lets fintech and healthcare teams ship fast with confidence."
        ),
    },
]


def duration_ms(path: Path) -> int:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return int(round(float(out) * 1000))


def generate_kokoro(out_dir: Path, voice: str, speed: float) -> list[dict]:
    import soundfile as sf
    from kokoro_onnx import Kokoro

    kokoro = Kokoro(
        str(MODELS_DIR / "kokoro-v1.0.onnx"),
        str(MODELS_DIR / "voices-v1.0.bin"),
    )

    manifest = []
    for idx, scene in enumerate(SCENES):
        wav_path = out_dir / f"{scene['id']}.wav"
        samples, sr = kokoro.create(scene["text"], voice=voice, speed=speed, lang="en-us")
        sf.write(str(wav_path), samples, sr)
        speech_ms = duration_ms(wav_path)
        pad_ms = 400 if idx < len(SCENES) - 1 else 900
        total_ms = speech_ms + pad_ms
        print(f"[kokoro:{voice}] {scene['id']} -> {speech_ms/1000:.2f}s (+{pad_ms}ms pad)")
        manifest.append(
            {
                "id": scene["id"],
                "caption": scene["caption"],
                "provider": f"kokoro:{voice}",
                "file": str(wav_path),
                "speech_ms": speech_ms,
                "pad_ms": pad_ms,
                "duration_ms": total_ms,
            }
        )
    return manifest


def generate_elevenlabs(out_dir: Path, voice: str) -> list[dict]:
    script_dir = os.getenv("ELEVENLABS_SCRIPT_DIR")
    if script_dir:
        sys.path.insert(0, script_dir)
    from elevenlabs_vo import generate_speech

    manifest = []
    for idx, scene in enumerate(SCENES):
        mp3_path = out_dir / f"{scene['id']}.mp3"
        wav_path = out_dir / f"{scene['id']}.wav"
        generate_speech(
            text=scene["text"],
            output_path=str(mp3_path),
            voice=voice,
            stability=0.45,
            similarity_boost=0.85,
            style=0.15,
        )
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(mp3_path), "-ar", "24000", "-ac", "1", str(wav_path)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        speech_ms = duration_ms(wav_path)
        pad_ms = 400 if idx < len(SCENES) - 1 else 900
        manifest.append(
            {
                "id": scene["id"],
                "caption": scene["caption"],
                "provider": f"elevenlabs:{voice}",
                "file": str(wav_path),
                "speech_ms": speech_ms,
                "pad_ms": pad_ms,
                "duration_ms": speech_ms + pad_ms,
            }
        )
    return manifest


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", choices=["kokoro", "elevenlabs"], default="kokoro")
    parser.add_argument("--voice", default=None)
    parser.add_argument("--speed", type=float, default=1.05)
    args = parser.parse_args()

    out_dir = ROOT / "demo" / "audio"
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.provider == "kokoro":
        manifest = generate_kokoro(out_dir, args.voice or "am_michael", args.speed)
    else:
        manifest = generate_elevenlabs(out_dir, args.voice or "khalil")

    total_ms = sum(m["duration_ms"] for m in manifest)
    durations_file = out_dir / "durations.json"
    durations_file.write_text(
        json.dumps({"total_ms": total_ms, "total_seconds": round(total_ms / 1000, 3), "scenes": manifest}, indent=2)
    )
    print(f"All {len(manifest)} scenes generated! Total audio duration: {total_ms/1000:.2f}s")


if __name__ == "__main__":
    main()
