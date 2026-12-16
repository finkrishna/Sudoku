"""Run directly to regenerate the synthetic S3 crops and training tensors."""
import json
import unittest

import numpy as np
from PIL import Image, ImageDraw
from baseline import ROOT
from train_v2 import cell
from train_kind import WEIGHTS

FIXTURE = ROOT / 'app/src/ocr/parity.json'


def images():
    for width, height, channels in [(20, 20, 1), (7, 11, 4), (37, 29, 1), (31, 9, 4)]:
        pixels = bytes((i * 73 + i * i // 7) % 256 for i in range(width * height * channels))
        image = Image.frombytes('L' if channels == 1 else 'RGBA', (width, height), pixels)
        yield 'texture', image
    notes = Image.new('L', (50, 50), 250)
    for x, y in [(4, 4), (22, 35)]:
        ImageDraw.Draw(notes).line((x, y, x+8, y, x+3, y+11), 70, 2)
    yield 'notes', notes
    for case in ['pencil', 'touching', 'thin-one', 'specks']:
        image = Image.new('L', (50, 50), 240)
        draw = ImageDraw.Draw(image)
        if case == 'specks':
            for x, y in [(8, 7), (19, 23), (40, 38)]:
                draw.rectangle((x, y, x+1, y+1), 0)
        elif case == 'thin-one':
            draw.line((32, 9, 32, 40), 20, 2)
        else:
            if case == 'touching':
                draw.rectangle((0, 0, 2, 49), 0)
            draw.line((2 if case == 'touching' else 11, 10, 36, 10, 18, 39),
                      204 if case == 'pencil' else 20, 4)
        if case == "thin-one":
            yield "inverted-one", Image.fromarray(255 - np.asarray(image))
        yield case, image.convert('RGBA') if case == 'touching' else image


def kind_scores(tensor):
    weights = np.fromfile(WEIGHTS, '<f4')
    for width in (64, 32, 3):
        n = tensor.size * width
        tensor = tensor @ weights[:n].reshape(-1, width) + weights[n:n+width]
        weights = weights[n+width:]
        if width != 3:
            tensor = np.maximum(0, tensor)
    assert not weights.size
    exp = np.exp(tensor - tensor.max())
    return (exp / exp.sum()).tolist()


def fixtures():
    for name, image in images():
        width, height = image.size
        pixels = image.tobytes()
        tensor = 1 - cell(image).reshape(400).astype('f') / 255
        yield dict(name=name, width=width, height=height, pixels=list(pixels), expected=tensor.tolist(),
                   style=kind_scores(tensor))


class ParityTests(unittest.TestCase):
    def test_training_reference(self):
        self.assertEqual(json.loads(FIXTURE.read_text()), list(fixtures()))


if __name__ == '__main__':
    FIXTURE.write_text(json.dumps(list(fixtures()), separators=(',', ':')) + '\n')
