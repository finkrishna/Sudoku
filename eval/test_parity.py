"""Run directly to regenerate the synthetic S3 crops and training tensors."""
import json
import unittest

import numpy as np
from PIL import Image
from baseline import ROOT
from train_v2 import cell

FIXTURE = ROOT / 'app/src/ocr/parity.json'


def fixtures():
    for width, height, channels in [(20, 20, 1), (7, 11, 4), (37, 29, 1), (31, 9, 4)]:
        pixels = bytes((i * 73 + i * i // 7) % 256 for i in range(width * height * channels))
        image = Image.frombytes('L' if channels == 1 else 'RGBA', (width, height), pixels)
        tensor = 1 - cell(image.convert('L')).reshape(400).astype('f') / 255
        yield dict(width=width, height=height, pixels=list(pixels), expected=tensor.tolist())


class ParityTests(unittest.TestCase):
    def test_training_reference(self):
        self.assertEqual(json.loads(FIXTURE.read_text()), list(fixtures()))


if __name__ == '__main__':
    FIXTURE.write_text(json.dumps(list(fixtures()), separators=(',', ':')) + '\n')
