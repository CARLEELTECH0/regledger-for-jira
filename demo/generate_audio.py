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
        "caption": "1/6 · U.S. Data Breach Crisis ($11.5M Avg) → RegLedger for Jira",
        "text": (
            "In the United States, software teams face a multi-million-dollar compliance crisis. "
            "According to I-B-M's July twenty twenty-six Cost of a Data Breach Report, the average U.S. breach now hits eleven point five million dollars—"
            "with Healthcare number one at six point six four million, and Financial Services number two at six point two nine million. "
            "The U.S. H-H-S O-C-R Breach Portal logged over one hundred forty-one million individuals exposed in twenty twenty-five, and ninety-one million more in twenty twenty-six, "
            "while mandatory P-C-I D-S-S four point zero Requirement six point five audits keep flagging unvetted Jira changes. "
            "That's why we built RegLedger for Jira on Atlassian Forge."
        ),
    },
    {
        "id": "scene_02",
        "caption": "2/6 · Negation-Aware Engine Catches 'No Rollback' & Blocker Traps",
        "text": (
            "Look at U.S. Fintech ticket FIN-42, a payment payout webhook update. "
            "The description reads: We have no rollback plan yet, testing is T-B-D, and P-I-I assessment is pending. "
            "A naive keyword tool sees the word rollback and falsely passes it. "
            "RegLedger's negation-aware engine catches every deferral, flags the Separation of Duties conflict, "
            "detects the unresolved SEC-101 blocker, and blocks release automatically."
        ),
    },
    {
        "id": "scene_03",
        "caption": "3/6 · Remediation, Forge Auto-Trigger & Dual CISO Sign-Off",
        "text": (
            "Once the engineer adds the feature-flag kill switch, links the Confluence S-O-P, "
            "and clears the blocker, RegLedger's event-driven Forge trigger re-audits the ticket in the background. "
            "Then an independent C-I-S-O records a dual compliance sign-off, lifting the score to one hundred out of one hundred PASS, "
            "posting an A-D-F audit comment, and applying the regledger-passed label."
        ),
    },
    {
        "id": "scene_04",
        "caption": "4/6 · 1-Click Confluence Audit Certificate & Teamwork Graph Context",
        "text": (
            "When auditors ask for formal documentation, one click on Publish Confluence Certificate "
            "creates a formatted Confluence page with every control result, "
            "Teamwork Graph relationship context across Jira and Confluence, "
            "and the cryptographic ledger digest—linked straight back to the Jira issue."
        ),
    },
    {
        "id": "scene_05",
        "caption": "5/6 · Rovo Agent + Atlassian MCP Server (6 Reusable Tools)",
        "text": (
            "RegLedger also powers autonomous workflows. Inside Rovo Chat and over the Atlassian M-C-P server, "
            "six Forge action tools—including audit-issue-compliance, generate-evidence-packet, "
            "and inspect-teamwork-context—let A-I agents verify regulatory readiness and export Markdown evidence packets."
        ),
    },
    {
        "id": "scene_06",
        "caption": "6/6 · SHA-256 Hash-Chained Ledger & Live Tamper Detection",
        "text": (
            "Finally, on the Jira Project Audit Ledger, teams can switch seamlessly between Fintech P-C-I D-S-S, "
            "Healthcare HIPAA, and SOC two. Every audit and sign-off lives in a SHA-256 hash-chained ledger inside Forge Key-Value Store. "
            "If anyone alters a historical block, RegLedger detects the broken chain immediately. "
            "Build with context, ship with confidence—that's RegLedger for Jira."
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
        pad_ms = 450 if idx < len(SCENES) - 1 else 900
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
            stability=0.48,
            similarity_boost=0.85,
            style=0.12,
        )
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(mp3_path), "-ar", "24000", "-ac", "1", str(wav_path)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        speech_ms = duration_ms(wav_path)
        pad_ms = 450 if idx < len(SCENES) - 1 else 900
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
    parser.add_argument("--speed", type=float, default=1.03)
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
