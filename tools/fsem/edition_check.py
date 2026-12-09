#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import sys
import os

# FSEM (Минюст РФ) official list check for Ibn Kathir / As-Saadi editions
# № 5160: Мухтасар Тафсир Ибн Касир (Том 2: Суры 3-4)
# № 5161: Мухтасар Тафсир Ибн Касир (Том 3: Суры 5-8)
# № 5162: Тафсир Ас-Саади

def check_edition(title, volume=None):
    t = title.lower()
    if "ибн касир" in t or " ibn kathir" in t:
        if volume in [2, 3]:
            print(f"BANNED (FSEM #5160/#5161): Ibn Kathir Volume {volume} is listed in Ministry of Justice extremist list.")
            sys.exit(2)
        elif volume in [1, 4, 5]:
            print(f"ALLOWED: Ibn Kathir Volume {volume} is not in the FSEM list.")
            sys.exit(0)
        else:
            print("ALLOWED: Ibn Kathir edition not matching banned volumes 2 or 3.")
            sys.exit(0)
    elif "саади" in t or "saadi" in t:
        print("BANNED (FSEM #5162): As-Saadi commentary is listed under FSEM #5162.")
        sys.exit(2)
    else:
        print("ALLOWED: Not in FSEM restriction list.")
        sys.exit(0)

if __name__ == '__main__':
    title = "Мухтасар Тафсир Ибн Касир"
    vol = 1
    import argparse
    parser = argparse.ArgumentParser(description="Check FSEM edition restrictions")
    parser.add_argument("--title", default="Мухтасар Тафсир Ибн Касир")
    parser.add_argument("--volume", type=int, default=1)
    args = parser.parse_args()
    check_edition(args.title, args.volume)
