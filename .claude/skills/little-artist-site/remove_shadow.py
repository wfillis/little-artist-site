"""Removes a phone, hand or body shadow (or reflection) from paper, leaving the artwork alone.

Usage: ~/venvs/local-image/bin/python remove_shadow.py IN.jpg OUT.png SPEC.json
SPEC: {"shadows": [[[x, y], ...], ...],   outlines drawn just OUTSIDE each shadow; go past the image edge
       "solid":   [[[x, y], ...], ...],   optional: thick objects to leave exactly as they are
       "keep":    [[x0, y0, x1, y1], ...]} optional: faint drawing or stamps to protect
The paper's lighting is rebuilt from its surroundings and the difference is added back, so grain,
glitter and pen marks stay. Always compare OUT with IN by eye. Where a shadow edge crosses solid
paint or felt, this is not enough: match the shaded part of that material to its lit part.
"""
import json
import sys

import cv2
import numpy as np


def lin(v):
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)


def srgb(v):
    return np.where(v <= .0031308, v * 12.92, 1.055 * np.clip(v, 0, None) ** (1 / 2.4) - .055)


def disc(k):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))


def masked_blur(v, keep, sigma):
    """Average of the kept pixels nearby, looking further out where few are close."""
    keep, out = keep.astype(np.float64), None
    for scale in (12, 4, 1):
        weight = cv2.GaussianBlur(keep, (0, 0), sigma * scale)
        mean = cv2.GaussianBlur(v * keep[..., None], (0, 0), sigma * scale) / np.maximum(weight, 1e-6)[..., None]
        trust = np.clip(weight / .1, 0, 1)[..., None]
        out = mean if out is None else out * (1 - trust) + mean * trust
    return out


def shape(size, outlines, value):
    m = np.zeros(size, np.uint8)
    for p in outlines:
        cv2.fillPoly(m, [np.array(p, np.int32)], value)
    return m


def remove(src, spec):
    h, w = src.shape[:2]
    m, solid = shape((h, w), spec["shadows"], 255), shape((h, w), spec.get("solid", []), 1)
    grey = cv2.GaussianBlur(cv2.cvtColor(src, cv2.COLOR_BGR2GRAY), (0, 0), 1)
    paper_level = cv2.medianBlur(cv2.dilate(grey, disc(9)), 41)
    lab = cv2.cvtColor(src, cv2.COLOR_BGR2LAB).astype(int)
    marks = ((grey.astype(int) < paper_level.astype(int) - 22) | (abs(lab[..., 1] - 128) > 14)).astype(np.uint8)
    art = cv2.dilate(marks, disc(5)) | (cv2.blur(marks.astype(np.float32), (31, 31)) > .10).astype(np.uint8) | solid
    for x0, y0, x1, y1 in spec.get("keep", []):
        art[y0:y1, x0:x1] = 1
    paper = art == 0
    filled = src.astype(float)
    filled[~paper] = masked_blur(filled, paper, 14)[~paper]
    # A median follows the shadow's edge, so no outline is left behind.
    now = cv2.GaussianBlur(cv2.medianBlur(np.clip(filled, 0, 255).round().astype(np.uint8), 31).astype(float), (0, 0), 2)
    unknown = cv2.dilate(m, disc(29)) > 0
    k = 4
    small = cv2.resize(cv2.GaussianBlur(now, (0, 0), 4), (w // k, h // k), interpolation=cv2.INTER_AREA)
    u = cv2.resize(unknown.astype(np.uint8), (w // k, h // k), interpolation=cv2.INTER_NEAREST) > 0
    small[u] = small[~u].mean(0)
    for _ in range(14000):  # smooth fill from the surrounding paper
        p = np.pad(small, ((1, 1), (1, 1), (0, 0)), "edge")
        small[u] = ((p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)[u]
    want = cv2.resize(small, (w, h), interpolation=cv2.INTER_CUBIC)
    blend = cv2.GaussianBlur(cv2.dilate(m, disc(17)).astype(float) / 255, (0, 0), 6)
    blend *= 1 - cv2.GaussianBlur(solid.astype(float), (0, 0), 1.5)
    for rows in (range(0, 30), range(h - 30, h)):  # carry the paper's edge shading across the gap
        ref = 34 if rows[0] == 0 else h - 35
        clear = ~unknown[rows[0]] & ~unknown[rows[-1]] & ~unknown[ref]
        if clear.sum() > 50:
            for y in rows:
                want[y] = want[ref] + np.median(now[y, clear] - now[ref, clear], 0)
    out = lin(src / 255.) + (lin(np.clip(want, 0, 255) / 255) - lin(now / 255)) * blend[..., None]
    out = np.clip(srgb(np.clip(out, 0, 1)) * 255, 0, 255).round().astype(np.uint8)
    out[blend < .003] = src[blend < .003]
    return out


if __name__ == "__main__":
    image = cv2.imread(sys.argv[1])
    if image is None:
        sys.exit(f"cannot read {sys.argv[1]}")
    with open(sys.argv[3], encoding="utf-8") as f:
        cv2.imwrite(sys.argv[2], remove(image, json.load(f)))
