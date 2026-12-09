#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tools/check_data_sources.py — Source policy, religious manifest & tafsir provenance gate.
"""

import hashlib
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
VALID_POLICY_STATUSES = {"allowed", "pending_owner", "blocked"}
VALID_TAFSIR_STATUSES = {"text_verified", "verified", "placeholder"}


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def check_sources_policy(errors: list[str]) -> None:
    policy_path = os.path.join(ROOT, "tools", "sources_policy.json")
    if not os.path.exists(policy_path):
        errors.append("Missing tools/sources_policy.json")
        return
    with open(policy_path, "r", encoding="utf-8") as f:
        policy = json.load(f)

    if policy.get("default_policy") != "deny":
        errors.append(f"tools/sources_policy.json default_policy must be 'deny', got {policy.get('default_policy')!r}")

    sources = policy.get("sources")
    if not isinstance(sources, list) or not sources:
        errors.append("tools/sources_policy.json 'sources' must be a non-empty list")
        return

    seen_ids = set()
    for idx, src in enumerate(sources):
        sid = src.get("id")
        if not sid or not isinstance(sid, str):
            errors.append(f"sources_policy.json[{idx}] missing string id")
            continue
        if sid in seen_ids:
            errors.append(f"sources_policy.json[{idx}] duplicate id: {sid}")
        seen_ids.add(sid)

        if src.get("status") not in VALID_POLICY_STATUSES:
            errors.append(f"sources_policy.json[{sid}] invalid status: {src.get('status')!r}")
        for req in ("category", "author_or_source", "work_or_resource", "basis", "date"):
            if not src.get(req):
                errors.append(f"sources_policy.json[{sid}] missing field '{req}'")


def check_religious_manifest(errors: list[str]) -> None:
    manifest_path = os.path.join(ROOT, "data", "religious_manifest.json")
    if not os.path.exists(manifest_path):
        errors.append("Missing data/religious_manifest.json")
        return
    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    files = manifest.get("files", {})
    if not files:
        errors.append("data/religious_manifest.json has no 'files' entries")
        return

    for rel, meta in files.items():
        fpath = os.path.join(ROOT, rel)
        if not os.path.exists(fpath):
            errors.append(f"Manifest file missing on disk: {rel}")
            continue
        actual_sha = sha256_file(fpath)
        actual_bytes = os.path.getsize(fpath)
        if meta.get("sha256") != actual_sha:
            errors.append(f"SHA-256 mismatch for {rel}: manifest={meta.get('sha256')} actual={actual_sha}")
        if meta.get("bytes") != actual_bytes:
            errors.append(f"Byte length mismatch for {rel}: manifest={meta.get('bytes')} actual={actual_bytes}")


def check_tafsir_files(errors: list[str]) -> None:
    for rel in ("data/tafsirs.json", "data/tafsirs_fatiha.json"):
        fpath = os.path.join(ROOT, rel)
        if not os.path.exists(fpath):
            errors.append(f"Missing {rel}")
            continue
        with open(fpath, "r", encoding="utf-8") as f:
            doc = json.load(f)
        entries = doc.get("tafsirs", [])
        if not entries:
            errors.append(f"{rel} contains 0 tafsir entries")
        for idx, t in enumerate(entries):
            s = t.get("surah")
            a = t.get("ayah")
            status = t.get("status")
            if status not in VALID_TAFSIR_STATUSES:
                errors.append(f"{rel}[{idx}] ({s}:{a}) invalid status {status!r}")
            if not isinstance(t.get("source"), dict) or not t["source"].get("scholar"):
                errors.append(f"{rel}[{idx}] ({s}:{a}) missing source.scholar")
            if not t.get("legal_audit") or not t.get("edition_check"):
                errors.append(f"{rel}[{idx}] ({s}:{a}) missing legal_audit or edition_check")
            if status != "placeholder":
                if not str(t.get("tafsir_text", "")).strip():
                    errors.append(f"{rel}[{idx}] ({s}:{a}) empty tafsir_text on non-placeholder entry")
                ar = t.get("secondary_arabic_ibn_kathir") or t.get("arabic_original") or {}
                if not str(ar.get("text", "")).strip():
                    errors.append(f"{rel}[{idx}] ({s}:{a}) missing secondary_arabic_ibn_kathir.text on non-placeholder entry")

    split_manifest = os.path.join(ROOT, "data", "tafsir", "manifest.json")
    if not os.path.exists(split_manifest):
        errors.append("Missing data/tafsir/manifest.json")
        return
    with open(split_manifest, "r", encoding="utf-8") as f:
        sm = json.load(f)
    for lang, lang_map in sm.get("files", {}).items():
        if not isinstance(lang_map, dict):
            continue
        for s_key, meta in lang_map.items():
            rel_path = meta.get("path")
            if not rel_path:
                errors.append(f"Missing path in data/tafsir/manifest.json for {lang}/{s_key}")
                continue
            fpath = os.path.join(ROOT, rel_path)
            if not os.path.exists(fpath):
                errors.append(f"Missing split tafsir file: {rel_path}")
                continue
            if meta.get("sha256") != sha256_file(fpath):
                errors.append(f"SHA-256 mismatch in data/tafsir/manifest.json for {rel_path}")


def main() -> int:
    errors: list[str] = []
    check_sources_policy(errors)
    check_religious_manifest(errors)
    check_tafsir_files(errors)

    if errors:
        print("FAILED check_data_sources.py:")
        for err in errors[:30]:
            print("  -", err)
        if len(errors) > 30:
            print(f"  ... and {len(errors) - 30} more errors")
        return 1

    print("✓ check_data_sources.py passed: policy (default=deny), manifest SHA-256, and tafsir provenance verified.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
