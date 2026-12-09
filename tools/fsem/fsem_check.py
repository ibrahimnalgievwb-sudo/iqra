#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tools/fsem/fsem_check.py — Runtime compliance gate for RF Minjust FSEM rules
(№ 5160 Vol. 2 Surahs 3–4, № 5161 Vol. 3 Surahs 5–8, № 5162 As-Saadi).
"""

import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

BANNED_TAFSIR_PATTERNS = [
    re.compile(r"тафсир(?:е|а|у)?\s+(?:ас-)?саади|толковани[ея]\s+(?:ас-)?саади|абдуррахман\s+(?:ибн\s+насир\s+)?ас-саади", re.IGNORECASE),
    re.compile(r"издательский\s+дом\s+«?китаб»?", re.IGNORECASE),
    re.compile(r"издание\s+«?(?:китаб|нур)»?", re.IGNORECASE),
]

BANNED_RUNTIME_PATTERNS = [
    re.compile(r"тафсир(?:е|а|у)?\s+(?:ас-)?саади|толковани[ея]\s+(?:ас-)?саади|абдуррахман\s+(?:ибн\s+насир\s+)?ас-саади", re.IGNORECASE),
    re.compile(r"№\s*516[012]\b"),
    re.compile(r"проверено\s*\(\s*том\s*1\s*\)", re.IGNORECASE),
    re.compile(r"памятка\s+об\s+исраилят", re.IGNORECASE),
]


def check_tafsir_entries(rel_path: str) -> list[str]:
    errors = []
    full_path = os.path.join(ROOT, rel_path)
    if not os.path.exists(full_path):
        return [f"Missing file: {rel_path}"]
    with open(full_path, "r", encoding="utf-8") as f:
        doc = json.load(f)
    entries = doc.get("tafsirs", [])
    for idx, entry in enumerate(entries):
        surah = entry.get("surah")
        ayah = entry.get("ayah")
        status = entry.get("status")
        ru_text = entry.get("tafsir_text") or entry.get("text") or ""

        # Surahs 3-8 strictly placeholder (Vol. 2 & 3 overlap rule, TZ_MASTER §4.2)
        if isinstance(surah, int) and 3 <= surah <= 8:
            if status != "placeholder":
                errors.append(
                    f"{rel_path}[{idx}] ({surah}:{ayah}): Surah {surah} must have status='placeholder', got {status!r}"
                )
            if len(ru_text) > 160 or "quran-online" in ru_text.lower():
                errors.append(
                    f"{rel_path}[{idx}] ({surah}:{ayah}): Surah {surah} must not contain published Ibn Kathir text"
                )

        for pat in BANNED_TAFSIR_PATTERNS:
            if pat.search(ru_text):
                errors.append(f"{rel_path}[{idx}] ({surah}:{ayah}): banned pattern {pat.pattern!r}")
    return errors


def check_split_dir() -> list[str]:
    errors = []
    ru_dir = os.path.join(ROOT, "data", "tafsir", "ru", "ibn_kathir")
    if os.path.isdir(ru_dir):
        for s in range(3, 9):
            banned_file = os.path.join(ru_dir, f"s{s:03d}.json")
            if os.path.exists(banned_file):
                errors.append(f"Forbidden Surah {s} split RU file exists: data/tafsir/ru/ibn_kathir/s{s:03d}.json")
    return errors


def scan_runtime_files() -> list[str]:
    errors = []
    targets = ["index.html", "privacy.html"]
    for folder in ["js", "data"]:
        base = os.path.join(ROOT, folder)
        if not os.path.isdir(base):
            continue
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [d for d in dirnames if d != "snapshots"]
            for fn in filenames:
                if fn.endswith((".js", ".json")):
                    rel = os.path.relpath(os.path.join(dirpath, fn), ROOT)
                    # Header metadata of tafsirs.json explicitly documents checked_against IDs
                    if rel in ("data/tafsirs.json", "data/tafsirs_fatiha.json"):
                        continue
                    targets.append(rel)

    for rel in targets:
        full_path = os.path.join(ROOT, rel)
        if not os.path.exists(full_path):
            continue
        with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
        for pat in BANNED_RUNTIME_PATTERNS:
            if pat.search(content):
                errors.append(f"{rel}: matched banned runtime pattern {pat.pattern!r}")
    return errors


def main() -> int:
    errors = []
    errors.extend(check_tafsir_entries("data/tafsirs.json"))
    errors.extend(check_tafsir_entries("data/tafsirs_fatiha.json"))
    errors.extend(check_split_dir())
    errors.extend(scan_runtime_files())

    if errors:
        print("FAILED FSEM runtime compliance check:")
        for e in errors:
            print("  -", e)
        return 1

    print("✓ FSEM check passed: zero banned FSEM editions (#5160/#5161/#5162), Surahs 3-8 strictly placeholder.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
