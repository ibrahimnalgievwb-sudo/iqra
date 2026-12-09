#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tools/validate_graph.py — Smart Book graph schema and integrity gate (TZ_MASTER §5.4).
"""

import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
VALID_PREFIXES = ("ayah:", "theme:", "hadith:", "dua:", "tasbih:", "scholar:", "tafsir:", "mood:")


def load_json(rel: str):
    with open(os.path.join(ROOT, rel), "r", encoding="utf-8") as f:
        return json.load(f)


def main() -> int:
    errors: list[str] = []

    edges = load_json("data/graph/edges.json")
    themes = load_json("data/graph/themes.json")
    scholars_doc = load_json("data/graph/scholars.json")
    kb_doc = load_json("data/knowledge-base.json")
    quran_doc = load_json("data/quran.json")
    hadiths_doc = load_json("data/hadiths.json")
    duas_doc = load_json("data/duas.json")
    tasbihs_doc = load_json("data/tasbihs.json")

    if not isinstance(themes, list) or not themes:
        errors.append("data/graph/themes.json must be a non-empty array")
    theme_ids = set()
    for t in themes:
        tid = t.get("id")
        if not tid or tid in theme_ids:
            errors.append(f"Invalid or duplicate theme id: {tid!r}")
        theme_ids.add(tid)
        if not t.get("title") or not t.get("description"):
            errors.append(f"Theme {tid!r} missing title or description")

    scholars = scholars_doc.get("scholars", [])
    if not isinstance(scholars, list) or not scholars:
        errors.append("data/graph/scholars.json must contain non-empty 'scholars' list")
    scholar_ids = {s.get("id") for s in scholars if s.get("id")}

    mood_ids = set(kb_doc.get("moods", [])) if isinstance(kb_doc, dict) else set()
    quran_ids = {q.get("id") for q in quran_doc.get("quran", []) if q.get("id")}
    hadith_ids = {h.get("id") for h in hadiths_doc.get("hadiths", []) if h.get("id")}
    dua_ids = {d.get("id") for d in duas_doc.get("duas", []) if d.get("id")}
    tasbih_ids = {t.get("id") for t in tasbihs_doc.get("defaults", []) if t.get("id")}

    def node_exists(node_id: str) -> bool:
        if node_id.startswith("theme:"):
            return node_id[6:] in theme_ids
        if node_id.startswith("scholar:"):
            return node_id[8:] in scholar_ids
        if node_id.startswith("mood:"):
            m = node_id[5:]
            return (m in mood_ids) if mood_ids else bool(m)
        if node_id.startswith("hadith:"):
            return node_id[7:] in hadith_ids
        if node_id.startswith("dua:"):
            return node_id[4:] in dua_ids
        if node_id.startswith("tasbih:"):
            return node_id[7:] in tasbih_ids
        if node_id.startswith("ayah:"):
            qid = node_id[5:].split("#", 1)[0]
            return qid in quran_ids
        if node_id.startswith("tafsir:"):
            return bool(re.match(r"^tafsir:[a-z0-9_]+_\d+_\d+$", node_id))
        return False

    if not isinstance(edges, list) or not edges:
        errors.append("data/graph/edges.json must be a non-empty array")
        edges = []

    seen_triples = set()
    for idx, edge in enumerate(edges):
        src = edge.get("from", "")
        dst = edge.get("to", "")
        etype = edge.get("type", "")
        ev_src = edge.get("evidence_source", "")
        weight = edge.get("weight")

        if not src or not dst or not etype:
            errors.append(f"Edge[{idx}] missing from/to/type")
            continue
        if not src.startswith(VALID_PREFIXES) or not dst.startswith(VALID_PREFIXES):
            errors.append(f"Edge[{idx}] invalid node prefix: {src} -> {dst}")
        if not ev_src or not isinstance(ev_src, str):
            errors.append(f"Edge[{idx}] ({src} -> {dst}) missing evidence_source")
        if not isinstance(weight, (int, float)) or not (0 < weight <= 1):
            errors.append(f"Edge[{idx}] ({src} -> {dst}) invalid weight: {weight!r}")

        triple = (src, dst, etype)
        if triple in seen_triples:
            errors.append(f"Edge[{idx}] duplicate triple: {triple}")
        seen_triples.add(triple)

        if not node_exists(src):
            errors.append(f"Edge[{idx}] dangling source node: {src}")
        if not node_exists(dst):
            errors.append(f"Edge[{idx}] dangling target node: {dst}")

    if errors:
        print("FAILED validate_graph.py:")
        for e in errors[:30]:
            print("  -", e)
        return 1

    print(
        f"✓ validate_graph.py passed: {len(edges)} edges, {len(theme_ids)} themes, "
        f"{len(scholar_ids)} scholars verified with zero dangling nodes or duplicates."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
