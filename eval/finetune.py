"""S6. Start from S5 flat TFJS weights and replay clean training handwriting."""
import numpy as np

from train_v2 import TF, cell, fit_network, train_digits

cache = TF / 'downloads'


def examples():
    rows = np.fromfile(cache/'pipeline.bin', 'uint8').reshape(828 * 81, 401)
    for row in rows:
        yield row[0], row[1:].reshape(20, 20)
    for digit, crop in train_digits():
        yield digit, cell(crop, raw_cell=False)


if __name__ == '__main__':
    fit_network(examples(), np.random.default_rng(630020), 12, (192, 96, 10),
                cache/'s6.bin', initial=cache/'s5.bin', rate_scale=.35)
