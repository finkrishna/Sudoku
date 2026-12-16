#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ ! -x tensorflow/.venv/bin/python ]; then
    python3 -m venv tensorflow/.venv
fi
python=tensorflow/.venv/bin/python
"$python" -m pip install --disable-pip-version-check --no-cache-dir -q -r tensorflow/baseline.txt
"$python" -B -m unittest discover -s eval
"$python" -B eval/baseline.py
