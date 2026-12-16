"""Prepare identical source crops for both classifiers."""
import numpy as np
from baseline import handwritten, printed, score, upstream, TF
from train_v2 import augment, cell, printed_split


def prepare(name, samples):
    labels, crops = zip(*samples)
    with (TF/'downloads'/name).open('wb') as out:
        for label, crop in zip(labels, crops):
            out.write(bytes([label]))
            out.write(crop.tobytes())


if __name__ == '__main__':
    held = list(printed_split(True, np.random.default_rng(81)))
    matrix = score(held, upstream())
    print('S1 on v2 reserved fonts (overlap possible for S1), rows/columns 1–9')
    print(f'{matrix.trace()}/{matrix.sum()} ({matrix.trace()/matrix.sum():.2%})')
    print(matrix)
    for name, samples in [('reserved', held), ('original', printed()),
                          ('mnist', handwritten())]:
        prepare(name, ((digit, cell(im, raw_cell=False)) for digit, im in samples))
    rng = np.random.default_rng(82)
    prepare('blanks', ((0, augment(None, rng)) for _ in range(2000)))
