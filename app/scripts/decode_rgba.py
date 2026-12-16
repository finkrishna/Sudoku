"""Stream EXIF-oriented RGBA frames for one Lexski split. Read-only.

Each frame is little-endian uint32 width, uint32 height, then width*height*4
RGBA bytes. The app path reads the green channel of this bitmap.

Usage: python decode_rgba.py <dataset-root> <train|val|test> [limit]
"""
import json
import struct
import sys
from PIL import Image, ImageOps

root = sys.argv[1]
split = sys.argv[2]
limit = int(sys.argv[3]) if len(sys.argv) > 3 else 0
folder = root + "/data/" + split
rows = open(folder + "/metadata.jsonl", encoding="utf-8").read().splitlines()
if limit:
    rows = rows[:limit]
out = sys.stdout.buffer
for line in rows:
    row = json.loads(line)
    path = folder + "/" + row["file_name"].replace("\\", "/")
    image = ImageOps.exif_transpose(Image.open(path)).convert("RGBA")
    width, height = image.size
    out.write(struct.pack("<II", width, height))
    out.write(image.tobytes())
out.flush()
