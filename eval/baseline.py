"""Evaluate the shipped nine-class network on isolated digits."""
import gzip
import hashlib
import io
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
TF = ROOT / "tensorflow"


def render(font, digit, rng):
    # generate_training_data.ipynb, including the inclusive ink bounds.
    bg = min(int(200 + rng.normal() * 20), 255)
    fg = int(20 + rng.normal() * 20)
    image = Image.new("L", (100, 100), bg)
    left, _, right, bottom = font.getbbox(digit)
    ImageDraw.Draw(image).text(((100-right+left)/2, (100-bottom)/2),
                               digit, fg, font=font)
    x, y, end_x, end_y = ImageChops.difference(
        image, Image.new("L", image.size, bg)).getbbox()
    crop = image.filter(ImageFilter.GaussianBlur(1)).crop(
        (x-2, y-2, end_x+1, end_y+1))
    noisy = np.asarray(crop) + rng.normal(size=crop.size).T * 2
    return Image.fromarray(noisy.clip(0, 255).astype("uint8"))


def printed(seed=0):
    rng = np.random.default_rng(seed)
    with ZipFile(TF / "fonts/google.zip") as archive:
        for row in (TF / "image_to_font_map.txt").read_text().splitlines():
            index, path = row.split(":", 1)
            i = int(index)
            if i % 10 or "/fonts/google/" not in path:
                continue
            name = path.split("/fonts/")[1]
            folder = name.rsplit("/", 1)[0]
            if not any(folder + "/" + f in archive.namelist()
                       for f in ("OFL.txt", "LICENSE.txt")):
                raise ValueError(f"Missing license for {name}")
            font = ImageFont.truetype(io.BytesIO(archive.read(name)), 50)
            digit = i % 9 + 1
            yield digit, render(font, str(digit), rng)


def idx(name, digest, offset):
    path = TF / "downloads" / name
    path.parent.mkdir(exist_ok=True)
    if path.exists():
        data = path.read_bytes()
    else:
        with urlopen("https://storage.googleapis.com/cvdf-datasets/mnist/" + name,
                     timeout=60) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Checksum mismatch for {path}")
    if not path.exists():
        path.write_bytes(data)
    return np.frombuffer(gzip.decompress(data), dtype="uint8", offset=offset)


def handwritten():
    images = idx("t10k-images-idx3-ubyte.gz",
                 "8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6",
                 16).reshape(10000, 28, 28)
    labels = idx("t10k-labels-idx1-ubyte.gz",
                 "f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6", 8)
    for digit, pixels in zip(labels, images):
        if digit:
            image = Image.fromarray(pixels)
            yield int(digit), Image.fromarray(255 - np.asarray(image.crop(image.getbbox())))


def upstream():
    directory = ROOT / "app/public/tfjs_model"
    manifest, = json.loads((directory / "model.json").read_text())["weightsManifest"]
    with (directory / manifest["paths"][0]).open("rb") as stream:
        kernel, bias, hidden, hb, output, ob = [
            np.fromfile(stream, "<f4", count=np.prod(w["shape"])).reshape(w["shape"])
            for w in manifest["weights"]]

    def predict(batch):
        x = batch.astype("float32")
        axes = (1, 2)
        x = (x - x.mean(axes, keepdims=True)) / x.std(axes, keepdims=True)
        padded = np.pad(x, ((0, 0), (1, 1), (1, 1)))
        windows = np.lib.stride_tricks.sliding_window_view(padded, (3, 3), axes)
        conv = windows.reshape(-1, 9) @ kernel.reshape(9, 16) + bias
        pooled = conv.reshape(len(x), 10, 2, 10, 2, 16).max((2, 4))
        features = np.maximum(pooled, 0).reshape(len(x), -1)
        logits = np.maximum(features @ hidden + hb, 0) @ output + ob
        return logits.argmax(1) + 1  # softmax preserves ordering

    return predict


def score(samples, predict):
    labels, images = zip(*samples)
    cells = np.stack([np.asarray(im.resize((20, 20), Image.Resampling.BILINEAR))
                      for im in images])
    guesses = np.concatenate([predict(cells[i:i+128]) for i in range(0, len(cells), 128)])
    matrix = np.zeros((9, 9), dtype=int)
    np.add.at(matrix, (np.array(labels)-1, guesses-1), 1)
    return matrix


if __name__ == "__main__":
    predict = upstream()
    for name, samples in [("Upstream Google Fonts test subset", printed()),
                          ("MNIST test digits 1–9", handwritten())]:
        matrix = score(samples, predict)
        print(f"{name} — {matrix.trace()}/{matrix.sum()} ({matrix.trace()/matrix.sum():.2%})")
        print("Rows true 1–9, columns predicted 1–9")
        print(matrix)
