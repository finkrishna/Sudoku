"""Stream SYNTHETIC decoded JPEG boards to synthetic.mjs. Separate training mode for S6."""
import os
import io
from notes import notes
import json
import sys
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from baseline import TF, handwritten
from train_v2 import fonts, train_digits

seed = int(sys.argv[1]) if len(sys.argv) > 1 else 83
training = os.getenv('TRAIN_CROPS') == '1'
if training and seed != 630019:
    raise ValueError('Use the dedicated S6 training seed')
rng = np.random.default_rng(seed if training else 83)
samples = {i: [] for i in range(1, 10)}
for digit, sample in (train_digits() if training else handwritten()):
    samples[digit].append(sample)
for pool in samples.values():
    rng.shuffle(pool)
if not training and seed != 83:
    # S3b popped at most 222 per digit (largest handwritten row total).
    rng = np.random.default_rng(seed)
    for pool in samples.values():
        del pool[-222:]
        rng.shuffle(pool)


note_rng = np.random.default_rng([seed, 5])
note_pool = {d: pool[:250] for d, pool in samples.items()}


def board(font):
    page = Image.new('L', (1200, 1200), 250)
    draw = ImageDraw.Draw(page)
    for i in range(10):
        p = 150 + i * 100
        width = 5 if i % 3 == 0 else 2
        draw.line((150, p, 1050, p), 25, width)
        draw.line((p, 150, p, 1050), 25, width)
    digits = rng.permutation(9) + 1
    labels = []
    mistake = os.getenv("MISTAKE") == "1"
    for i, kind in enumerate(rng.permutation(['blank', 'printed', 'handwritten'] * 27)):
        row, col = divmod(i, 9)
        d = int(digits[(3 * row + row // 3 + col) % 9])
        x, y = 200 + col * 100, 200 + row * 100
        if kind == 'printed':
            draw.text((x, y), str(d), 20, font, anchor='mm')
        elif kind == 'handwritten':
            if mistake:
                d = d % 9 + 1
                mistake = False
            ink = samples[d].pop()
            h = int(rng.integers(55, 76))
            w = min(76, round(h * ink.width / ink.height))
            pos = tuple((x, y) + rng.integers(-7, 8, 2) - np.array([w, h]) // 2)
            page.paste(65, (*pos, pos[0]+w, pos[1]+h), Image.eval(ink.resize((w, h)), lambda v: 255-v))
        else:
            d = 0
            if os.getenv('NOTES') == '1':
                notes(page, x, y, note_pool, note_rng)
                kind = 'notes'
        labels.append((kind, d))
    return page, labels


def photograph(page):
    angle = np.deg2rad(rng.uniform(-6, 6))
    c, s = np.cos(angle), np.sin(angle)
    src = np.array([[150, 150], [1050, 150], [1050, 1050], [150, 1050]])
    dst = (src - 600) @ [[c, s], [-s, c]] + 600 + rng.uniform(-35, 35, (4, 2))
    # Pillow maps output coordinates back to the source page.
    rows = []
    for (x, y), (u, v) in zip(dst, src):
        rows.extend([[x,y,1,0,0,0,-u*x,-u*y], [0,0,0,x,y,1,-v*x,-v*y]])
    coeff = np.linalg.solve(rows, src.ravel())
    warped = page.transform(page.size, Image.Transform.PERSPECTIVE, coeff,
                            Image.Resampling.BILINEAR, fillcolor=250)
    blurred = warped.filter(ImageFilter.GaussianBlur(rng.uniform(.6, 2)))
    light = np.linspace(rng.uniform(.65, .85), 1, page.width)
    pixels = np.asarray(blurred) * light
    buf = io.BytesIO()
    Image.fromarray(pixels.astype('uint8')).save(buf, 'JPEG', quality=int(rng.integers(45, 86)))
    return Image.open(buf).convert('RGBA'), dst


with ZipFile(TF/'fonts/google.zip') as archive:
    for path in (fonts(False) * 3 if training else fonts(True)):
        font = ImageFont.truetype(io.BytesIO(archive.read(path)), 80)
        page, labels = board(font)
        photo, corners = photograph(page)
        meta = json.dumps([labels, corners.tolist()]).encode()
        sys.stdout.buffer.write(len(meta).to_bytes(4, 'big') + meta + photo.tobytes())
