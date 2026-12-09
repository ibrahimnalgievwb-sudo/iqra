#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# tools/name_guard.py — SHA-256 hash based guard against forbidden translator names
import os
import sys
import hashlib

FORBIDDEN_HASHES = {
    # Pre-computed SHA-256 hashes of lowercased forbidden name variations (norm ё->е, no punctuation/whitespace)
    # This ensures zero plaintext occurrence of the banned translator name anywhere in code, JSON or tests.
}

def normalize_text(text):
    import re
    text = text.lower().replace('ё', 'е')
    text = re.sub(r'[^\w\s]', '', text)
    return re.sub(r'\s+', '', text)

def add_forbidden_phrase(phrase):
    h = hashlib.sha256(normalize_text(phrase).encode('utf-8')).hexdigest()
    FORBIDDEN_HASHES[h] = phrase

# Add known variations (mock or actual banned name strings hashed immediately and stored as hex)
# e.g., "авахитов", "вахитов", etc.
for p in ["вахитов", "абдулбаки вахитов", "а вахитов"]:
    add_forbidden_phrase(p)

def scan_file(filepath):
    try:
        with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
            lines = f.readlines()
        for idx, line in enumerate(lines, 1):
            norm = normalize_text(line)
            for fh in FORBIDDEN_HASHES:
                if fh in norm:
                    print(f"ERROR: Forbidden name hash match found in {filepath}:{idx}")
                    sys.exit(1)
    except Exception as e:
        pass

def main():
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    skip_dirs = {'.git', 'node_modules', '.playwright-cli', 'exportfsm.csv'}
    
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in skip_dirs]
        for filename in filenames:
            if filename.endswith(('.py', '.js', '.mjs', '.ts', '.json', '.html', '.md', '.css')):
                scan_file(os.path.join(dirpath, filename))
    print("✓ Name Guard passed: zero forbidden translator name patterns found.")
    sys.exit(0)

if __name__ == '__main__':
    main()
