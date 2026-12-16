#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
sh eval/run.sh
npm install --prefix tensorflow/downloads/js --no-audit --no-fund @tensorflow/tfjs@4.22.0
python=tensorflow/.venv/bin/python
if [ "${1:-}" = --train ]; then
    "$python" -B eval/train_v2.py
    set -- --export
fi
"$python" -B eval/v2.py
node eval/v2.cjs "$@"
