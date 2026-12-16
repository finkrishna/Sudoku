# S1 · Upstream digit baseline

Run `sh eval/run.sh` from the repository root with Python 3.9.6 (tested on macOS arm64).
The script creates the ignored tensorflow/.venv, installs the pinned dependencies,
runs the harness tests and prints both confusion matrices. See [results](../eval/results.txt).
Only the two MNIST test files are downloaded, SHA-256 checked and cached in tensorflow/downloads.

## Method and limits

The [upstream project](https://github.com/atomic14/ar-browser-sudoku) (CC0)
supplies the shipped app/public/tfjs_model weights and generator. NumPy runs the
fixed float32 convolution, ReLU, max pooling and dense layers, skipping inference-time
dropout and taking argmax before softmax. Inputs are grayscale, dark on light,
resized with Pillow bilinear to 20×20 and standardized per image. This measures
isolated digit classification. Browser interpolation and numerical parity were
not verified. There is no blank class or grid detection in this evaluation.

* **Printed, 310/310 (100.00%).** The original PNGs and random state are absent.
  Reconstructed every Google Fonts test entry from tensorflow/image_to_font_map.txt
  (index divisible by ten, label index modulo nine plus one) with the notebook's
  drawing, blur, crop and noise recipe, choosing seed 0 for reproducibility.
  [Google Fonts](https://fonts.google.com/) licences are bundled per family in
  tensorflow/fonts/google.zip (SIL OFL or Apache 2.0). Excluded win and vi archives
  because redistribution rights were unclear. Full original set NOT MEASURED.
  Training used overlapping fonts and train.ipynb includes a final all_data fit.
  Independence from training cannot be assumed.
* **Handwritten, 6,716/9,020 (74.46%).** [MNIST](https://keras.io/api/datasets/mnist/)
  by LeCun, Cortes and Burges (CC BY-SA 3.0), official test IDX files from
  https://storage.googleapis.com/cvdf-datasets/mnist/ . All nonzero labels,
  cropped to nonzero ink bounds and inverted. No training or tuning. The most
  frequent error was 1 read as 7 (328). These are isolated digits, with no
  pencil marks, shadows or grid-line interference from Sudoku photos.
* **Real cells** — NOT MEASURED — no real photos yet (PM message 2).

## Evaluation dependencies

[NumPy 1.26.4](https://pypi.org/project/numpy/1.26.4/) (BSD-3-Clause) and
[Pillow 11.3.0](https://pypi.org/project/pillow/11.3.0/) (MIT-CMU).
