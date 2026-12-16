"""Place 1–4 small MNIST notes on the perimeter of a 100 px cell."""
import numpy as np
from PIL import Image


def notes(page, x, y, pools, rng):
    sites = [(a, b) for a in (-31, 0, 31) for b in (-31, 0, 31) if a or b]
    count = int(rng.integers(1, 5))
    for index, digit in zip(rng.choice(8, count, replace=False),
                            rng.choice(9, count, replace=False) + 1):
        pool = pools[digit]
        ink = pool[rng.integers(len(pool))]
        h = int(rng.integers(16, 27))
        w = min(25, max(1, round(h * ink.width / ink.height)))
        dx, dy = sites[index]
        pos = (x + dx - w//2, y + dy - h//2)
        mask = Image.eval(ink.resize((w, h)), lambda v: 255-v)
        page.paste(int(rng.integers(60, 151)), (*pos, pos[0]+w, pos[1]+h), mask)
