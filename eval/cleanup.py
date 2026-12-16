"""Reference implementation for raw cells. See docs/MODEL_CARD.md."""
import json
from math import ceil, floor

import numpy as np
from PIL import Image
from baseline import ROOT

DEFAULTS = json.loads((ROOT / 'app/src/ocr/cleanup.json').read_text())


def _stroke_invert(a, cfg):
    """Ink-vs-paper polarity. invertBelow <= 0 disables it; the value is not a cutoff."""
    if cfg['invertBelow'] <= 0:
        return False
    h, w = a.shape
    y0, x0 = ceil(h * cfg['edgeFraction']), ceil(w * cfg['edgeFraction'])
    mid = a[y0:h - y0, x0:w - x0]
    if mid.size < 16:
        mid = a
    flat = np.sort(mid, axis=None)
    n = flat.size
    paper = int(flat[n // 2])
    tail = cfg['strokeTail']
    dark = int(flat[floor(n * tail)])
    light = int(flat[min(n - 1, floor(n * (1 - tail)))])
    dark_gap, light_gap = paper - dark, light - paper
    if light_gap > dark_gap + cfg['polarityMargin']:
        return True
    if dark_gap > light_gap + cfg['polarityMargin']:
        return False
    return paper < cfg['darkBackground']


def clean(image, **options):
    cfg = {**DEFAULTS, **options}
    a = np.array(image.convert('L'))
    h, w = a.shape
    if _stroke_invert(a, cfg):
        a = 255 - a
    paper = int(np.sort(a.ravel())[floor(a.size * cfg['paperQuantile'])])
    limit = paper * cfg['inkRatio']
    mask = a < limit

    def inset(counts, length):
        band = counts[:ceil(len(counts) * cfg['edgeFraction'])]
        lines = np.flatnonzero(band >= length * cfg['lineCoverage'])
        return int(lines[-1]) + 1 + ceil(len(counts) * cfg['haloFraction']) if lines.size else 0

    for view, counts, length in [(a, mask.sum(1), w), (a.T, mask.sum(0), h)]:
        view[:inset(counts, length)] = paper
        view[::-1][:inset(counts[::-1], length)] = paper

    def bounds(cutoff):
        unseen = a < cutoff
        best, area = None, 0
        for y, x in zip(*np.where(unseen)):
            if not unseen[y, x]:
                continue
            queue = [(int(y), int(x))]
            unseen[y, x] = False
            interior = False
            for j, i in queue:
                if (min(i, w-1-i) >= w * cfg['edgeFraction'] and
                        min(j, h-1-j) >= h * cfg['edgeFraction']):
                    interior = True
                for v in range(max(0, j-1), min(h, j+2)):
                    for u in range(max(0, i-1), min(w, i+2)):
                        if unseen[v, u]:
                            unseen[v, u] = False
                            queue.append((v, u))
            ys, xs = zip(*queue)
            if interior and len(queue) > area and max(ys)-min(ys)+1 >= h * cfg['minSpan']:
                best = min(xs), max(xs)+1, min(ys), max(ys)+1
                area = len(queue)
        return best

    strong = bounds(limit)
    box = strong or bounds(paper * cfg['faintRatio'])
    if not box:
        return Image.new('L', (w, h), 255)
    l, r, t, b = box
    extra = max(0, ceil((b-t) * cfg['minAspect']) - (r-l))
    crop = np.pad(a[t:b, l:r], ((0, 0), (extra//2, extra-extra//2)), constant_values=paper)
    if not strong:
        dark = int(crop.min())
        crop = np.minimum(255, np.floor(255 * (crop.astype(float)-dark)/(paper-dark)+.5))
    return Image.fromarray(crop.astype('uint8'))
