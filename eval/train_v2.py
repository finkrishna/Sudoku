"""Train from scratch. Only the training IDX pair is read here."""
import io
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from cleanup import clean
from baseline import TF, idx, render

HOLDOUT = set("Anton Arimo Bevan Cabin Cabin_Condensed Comfortaa Cousine Exo "
              "Inconsolata Lora Oswald Pridi Quicksand Roboto Roboto_Condensed "
              "Roboto_Slab Spectral Tinos".split())
SIZE = 20


def fonts(held):
    paths = {line.split('/fonts/')[1] for line in
             (TF/'image_to_font_map.txt').read_text().splitlines()
             if '/fonts/google/' in line}
    return sorted(p for p in paths if (p.split('/')[1] in HOLDOUT) == held)


def printed_split(held, rng):
    with ZipFile(TF/'fonts/google.zip') as archive:
        for path in fonts(held):
            font = ImageFont.truetype(io.BytesIO(archive.read(path)), 50)
            for digit in range(1, 10):
                yield digit, render(font, str(digit), rng)


def cell(image, *, raw_cell=True):
    if raw_cell:
        image = clean(image)
    # S2 reproduction uses already cropped glyphs, without cell borders.
    return np.asarray(image.resize((SIZE, SIZE), Image.Resampling.BILINEAR))


def augment(image, rng):
    canvas = Image.new('L', (20, 20), 255)
    if image is not None:
        w, h = rng.integers([10, 15], [21, 21])
        pos = tuple((20-np.array([w, h]))//2 + rng.integers(-2, 3, 2))
        canvas.paste(image.resize((w, h), Image.Resampling.BILINEAR), pos)
        a, b = rng.uniform(-.007, .007, 2)
        canvas = canvas.transform(canvas.size, Image.Transform.PERSPECTIVE,
                                  (1, 0, 0, 0, 1, 0, a, b),
                                  Image.Resampling.BILINEAR, fillcolor=255)
        canvas = canvas.rotate(rng.uniform(-10, 10), Image.Resampling.BILINEAR,
                               fillcolor=255)
    draw = ImageDraw.Draw(canvas)
    for _ in range(rng.integers(3)):
        edge = rng.choice([0, 1, 18, 19])
        line = [(edge, rng.integers(8)), (edge, rng.integers(12, 20))]
        draw.line(line if rng.random() < .5 else [(y, x) for x, y in line],
                  int(rng.integers(30, 200)))
    if image is None:
        for _ in range(rng.integers(4)):
            x, y = rng.integers(16, size=2)
            draw.line((x, y, x+3, y+2), int(rng.integers(135, 230)), width=2)
    pixels = np.asarray(canvas.filter(ImageFilter.GaussianBlur(rng.uniform(0, .85))))
    light = np.linspace(*rng.uniform(.65, 1.05, 2), 20)
    return (pixels*light + rng.normal(0, 6, pixels.shape)).clip(0, 255).astype('uint8')


def train_digits():
    x = idx('train-images-idx3-ubyte.gz',
            '440fcabf73cc546fa21475e81ea370265605f56be210a4024d2ca8f203523609',
            16).reshape(-1, 28, 28)
    y = idx('train-labels-idx1-ubyte.gz',
            '3552534a0a558bbed6aed32b30c495cca23d567ec52cac8be1a0730e8010255c', 8)
    for pixels, digit in zip(x, y):
        if digit:
            im = Image.fromarray(pixels)
            crop = Image.fromarray(255-np.asarray(im.crop(im.getbbox())))
            yield digit, crop


def training(rng):
    for digit, crop in train_digits():
        yield digit, cell(crop, raw_cell=False)
        yield digit, augment(crop, rng)
    for digit, im in printed_split(False, rng):
        yield digit, cell(im, raw_cell=False)
        for _ in range(4):
            yield digit, augment(im, rng)
    for _ in range(12000):
        yield 0, augment(None, rng)


def fit(rng, epochs=12):
    fit_network(training(rng), rng, epochs, (192, 96, 10), TF/'downloads/v2.bin')


def fit_network(examples, rng, epochs, shape, destination, *, initial=None, rate_scale=1., checkpoint=None):
    labels, pixels = zip(*examples)
    x = 1 - np.stack(pixels).reshape(-1, 400).astype('f')/255
    y = np.eye(shape[-1], dtype='f')[list(labels)]
    params = []
    for n, m in zip((400, *shape), shape):
        params.extend([rng.normal(0, (2/n)**.5, (n, m)).astype('f'), np.zeros(m, 'f')])
    if initial is not None:
        with initial.open('rb') as source:
            for p in params:
                p[:] = np.fromfile(source, '<f4', p.size).reshape(p.shape)
            assert not source.read(1)
    first = [np.zeros_like(p) for p in params]
    second = [np.zeros_like(p) for p in params]
    step = 0
    for epoch in range(epochs):
        order = rng.permutation(len(x))
        for start in range(0, len(x), 256):
            ids = order[start:start+256]
            layers = [x[ids]]
            for i in (0, 2):
                layers.append(np.maximum(layers[-1] @ params[i] + params[i+1], 0))
            logits = layers[-1] @ params[4] + params[5]
            probs = np.exp(logits-logits.max(1, keepdims=True))
            delta = (probs/probs.sum(1, keepdims=True)-y[ids])/len(ids)
            step += 1
            rate = rate_scale * (.001 if epoch < 9 else .0003)*(1-.999**step)**.5/(1-.9**step)
            for i in (4, 2, 0):
                inputs = layers[i//2]
                grads = (inputs.T @ delta, delta.sum(0))
                if i:
                    delta = (delta @ params[i].T)*(inputs > 0)
                for j, grad in enumerate(grads, i):
                    first[j] = .9*first[j]+.1*grad
                    second[j] = .999*second[j]+.001*grad**2
                    params[j] -= rate*first[j]/(np.sqrt(second[j])+1e-8)
        print(epoch+1, len(x), flush=True)
        if checkpoint:
            checkpoint(epoch+1, params)
    with destination.open('wb') as output:
        for p in params:
            p.astype('<f4').tofile(output)


if __name__ == '__main__':
    fit(np.random.default_rng(42))
