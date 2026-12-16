"""Independent style classifier. Only MNIST train and non-held fonts."""
import io
from itertools import islice
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from baseline import ROOT, TF
from notes import notes
from train_v2 import cell, fit_network, fonts, train_digits

WEIGHTS = ROOT/'app/public/models/digits-v2/kind.bin'


def examples(rng):
    pools = {d: [] for d in range(1, 10)}
    for d, ink in islice(train_digits(), 12000):
        pools[d].append(ink)
    with ZipFile(TF/'fonts/google.zip') as archive:
        faces = [ImageFont.truetype(io.BytesIO(archive.read(path)), 80)
                 for path in fonts(False)]
    for i in range(12000):
        d = int(rng.integers(1, 10))
        for label in range(3 if i < 2000 else 2):
            im = Image.new('L', (100, 100), 250)
            if label == 0:
                ImageDraw.Draw(im).text((50, 50), str(d), int(rng.integers(15, 81)),
                                        faces[i % len(faces)], anchor='mm')
            elif label == 1:
                ink = pools[d][rng.integers(len(pools[d]))]
                h = int(rng.integers(55, 76))
                w = min(76, round(h * ink.width / ink.height))
                x, y = 50-w//2, 50-h//2
                im.paste(int(rng.integers(15, 81)), (x, y, x+w, y+h),
                         Image.eval(ink.resize((w, h)), lambda v: 255-v))
            else:
                notes(im, 50, 50, pools, rng)
            im = im.filter(ImageFilter.GaussianBlur(rng.uniform(.6, 2)))
            im = im.resize((50, 50), Image.Resampling.BILINEAR)
            yield label, cell(Image.fromarray((np.asarray(im)*rng.uniform(.65, 1)).astype('uint8')))


if __name__ == '__main__':
    rng = np.random.default_rng(505)
    fit_network(examples(rng), rng, 12, (64, 32, 3), WEIGHTS)
