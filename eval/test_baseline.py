import unittest

import numpy as np
from PIL import Image

from baseline import printed, score, upstream


class BaselineTests(unittest.TestCase):
    def test_batch_boundary_and_matrix_direction(self):
        samples = [(2, Image.new("L", (12, 12), 7))] * 128
        samples.append((9, Image.new("L", (10, 10), 1)))
        result = score(samples, lambda x: x[:, 0, 0])
        self.assertEqual(result.sum(), 129)
        self.assertEqual(result[1, 6], 128)
        self.assertEqual(result[8, 0], 1)

    def test_font_split(self):
        labels = [digit for digit, _ in printed()]
        self.assertEqual(labels, [i % 9 + 1 for i in range(2100, 5193, 10)])

    def test_shipped_weights_and_normalization(self):
        samples = list(printed())[:9]
        cells = np.stack([np.asarray(im.resize((20, 20), Image.Resampling.BILINEAR))
                          for _, im in samples]).astype("float32")
        predict = upstream()
        expected = [digit for digit, _ in samples]
        np.testing.assert_array_equal(predict(cells), expected)
        np.testing.assert_array_equal(predict(cells * 0.5 + 30), expected)
