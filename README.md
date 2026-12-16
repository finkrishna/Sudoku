# Sudoku photo solver

**Try it:** https://finkrishna.github.io/Sudoku/

Take or upload a photo of a partly solved Sudoku, which may include handwritten entries. The page reads the grid, lets you check and correct every cell, flags rule conflicts, and solves the puzzle. Everything runs in your browser and photos never leave your device.

- Digit reader: a small TF.js model trained on printed fonts and handwritten digits (MNIST), with cell cleanup and pencil-mark handling. Data sources, licences and measured accuracy (synthetic only so far) are in [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).
- Solver: Dancing Links (Algorithm X). It reports "no solution" and "multiple solutions" instead of guessing.
- Known limits: accuracy on real photos is still being measured, so always check the review grid before solving.

## Credits

Full list of everything used, with licences: [ACKNOWLEDGEMENTS.md](ACKNOWLEDGEMENTS.md).


Forked from [atomic14/ar-browser-sudoku](https://github.com/atomic14/ar-browser-sudoku) by atomic14 (CC0), which provided the grid detection, homography, the original printed-digit model and the DLX solver. The original project's write-up: https://atomic14.com/2020/07/25/browser-ar-sudoku.html

## Development

```
cd app
npm ci
npm run dev        # local dev server
npm test           # unit tests
npm run test:e2e   # Playwright browser tests (npx playwright install chromium first)
npm run build      # static build under /Sudoku/
```

## Upstream README (original project)

# This project consists of two folders:

- app - the JavaScript application that runs in the browser using a phone's camera or webcam
- tensorflow - the training and test code for the neural network used for the OCR

# Building the App

To build the application you will need to have node and yarn installed.

## Setup

```
cd app
yarn
yarn start
```

If you want to run the app locally then you will need to use something like `ngrok` to proxy `https` connections from your phone to your local server (most phones will not allow access to the camera unless the page is served over https).

Running in your desktop browser should work so long as you use the `localhost` connection as this bypasses the `https` requirement.

## Building

```
yarn build
```

# Training the neural network

The application invluces a pretrained network so you only need to do this if you want to train the network on new images.

## Setup

```
cd tensorflow
python3 -m venv venv
. ./venv/bin/activate
pip install -r requirements.txt
```

You may need to upgrade `pip` to the latest version if you have errors during the `pip install` phase.

```
pip install --upgrade pip
```

You will need to go into the `tensorflow/fonts` folder and unzip the fonts files. You'll then need to run the `list.sh` script to update the list of fonts.

```
sh list.sh
```

## Running the notebooks

```
jupyter notebook .
```

There are three notebooks - `train.ipynb`, `test-model.ipynb` and `generate_training_data.ipynb`

`train.ipynb` containts the training code. This is a very simple model so should be trainable on a CPU.

`test-model.ipynb` contains some code for showing which images the network is failing on.

`generate_training_data.ipynb` contains code for creating the training and test set data.
