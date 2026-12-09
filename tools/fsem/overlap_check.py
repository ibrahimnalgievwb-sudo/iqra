#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tools/fsem/overlap_check.py — N-gram (shingle) overlap detector per TZ_MASTER §4.2.

Computes 5-word shingle Jaccard and Containment metrics between a candidate text
and a reference text (supplied temporarily via CLI paths, never committed to repo).

Thresholds (TZ_MASTER §4.2):
  >= 0.50 : SAME_TEXT_EXCLUDE (high likelihood of identical translation)
  0.15..0.50 : MANUAL_REVIEW
  < 0.15  : DIFFERENT_TRANSLATIONS
"""

import argparse
import json
import re
import sys


def tokenize(text: str) -> list[str]:
    text = text.lower().replace("ё", "е")
    text = re.sub(r"[^\w\s]", " ", text)
    return [tok for tok in text.split() if tok]


def make_shingles(tokens: list[str], n: int = 5) -> set[tuple[str, ...]]:
    if len(tokens) < n:
        return {tuple(tokens)} if tokens else set()
    return {tuple(tokens[i : i + n]) for i in range(len(tokens) - n + 1)}


def compute_overlap(candidate_text: str, reference_text: str, n: int = 5) -> dict:
    cand_shingles = make_shingles(tokenize(candidate_text), n=n)
    ref_shingles = make_shingles(tokenize(reference_text), n=n)

    if not cand_shingles or not ref_shingles:
        return {
            "shingle_n": n,
            "candidate_shingles": len(cand_shingles),
            "reference_shingles": len(ref_shingles),
            "intersection": 0,
            "jaccard": 0.0,
            "containment_candidate_in_ref": 0.0,
            "containment_ref_in_candidate": 0.0,
            "max_metric": 0.0,
            "classification": "DIFFERENT_TRANSLATIONS",
        }

    inter = len(cand_shingles & ref_shingles)
    union = len(cand_shingles | ref_shingles)
    jaccard = inter / union if union else 0.0
    cont_cand = inter / len(cand_shingles)
    cont_ref = inter / len(ref_shingles)
    max_metric = max(jaccard, cont_cand, cont_ref)

    if max_metric >= 0.50:
        classification = "SAME_TEXT_EXCLUDE"
    elif max_metric >= 0.15:
        classification = "MANUAL_REVIEW"
    else:
        classification = "DIFFERENT_TRANSLATIONS"

    return {
        "shingle_n": n,
        "candidate_shingles": len(cand_shingles),
        "reference_shingles": len(ref_shingles),
        "intersection": inter,
        "jaccard": round(jaccard, 4),
        "containment_candidate_in_ref": round(cont_cand, 4),
        "containment_ref_in_candidate": round(cont_ref, 4),
        "max_metric": round(max_metric, 4),
        "classification": classification,
    }


def run_self_test() -> int:
    a = "во имя аллаха милостивого милосердного хвала аллаху господу миров"
    b_same = "во имя аллаха милостивого милосердного хвала аллаху господу миров"
    b_diff = "совершенно другой текст не имеющий общих последовательностей из пяти слов"
    b_partial = "во имя аллаха милостивого милосердного а затем идут иные предложения совсем другого смысла и стиля"

    res_same = compute_overlap(a, b_same, n=5)
    assert res_same["max_metric"] >= 0.50 and res_same["classification"] == "SAME_TEXT_EXCLUDE", res_same

    res_diff = compute_overlap(a, b_diff, n=5)
    assert res_diff["max_metric"] < 0.15 and res_diff["classification"] == "DIFFERENT_TRANSLATIONS", res_diff

    res_part = compute_overlap(a, b_partial, n=5)
    assert 0.15 <= res_part["max_metric"] < 0.50 and res_part["classification"] == "MANUAL_REVIEW", res_part

    res_empty = compute_overlap("", a, n=5)
    assert res_empty["max_metric"] == 0.0, res_empty

    print("✓ overlap_check.py self-test passed (5-word shingle Jaccard & Containment).")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="5-word shingle overlap checker (TZ_MASTER §4.2)")
    parser.add_argument("--candidate", help="Path to candidate text/JSON file")
    parser.add_argument("--reference", help="Path to temporary reference text/JSON file")
    parser.add_argument("--surah", type=int, default=None, help="Optional surah number label")
    parser.add_argument("--n", type=int, default=5, help="Shingle size in words (default: 5)")
    parser.add_argument("--json", action="store_true", help="Output JSON report")
    parser.add_argument("--self-test", action="store_true", help="Run built-in unit self-test")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    if not args.candidate or not args.reference:
        parser.error("Provide --candidate and --reference, or run --self-test")

    with open(args.candidate, "r", encoding="utf-8") as f:
        cand_raw = f.read()
    with open(args.reference, "r", encoding="utf-8") as f:
        ref_raw = f.read()

    report = compute_overlap(cand_raw, ref_raw, n=args.n)
    if args.surah is not None:
        report["surah"] = args.surah

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(
            f"Surah={report.get('surah', '-')}: max={report['max_metric']:.4f} "
            f"(jaccard={report['jaccard']:.4f}, cont_cand={report['containment_candidate_in_ref']:.4f}) "
            f"-> {report['classification']}"
        )

    return 2 if report["classification"] == "SAME_TEXT_EXCLUDE" else 0


if __name__ == "__main__":
    sys.exit(main())
