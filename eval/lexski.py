import json, sys, struct
from pathlib import Path
from PIL import Image, ImageOps

root = Path('../Sudoku-photos/lexski')
for split in sys.argv[1:]:
    folder = root/'data'/split
    sheet = Image.new('RGB', (1200, 1000))
    for i, line in enumerate((folder/'metadata.jsonl').read_text().splitlines()):
        path = folder/json.loads(line)['file_name'].replace('\\', '/')
        with Image.open(path) as src:
            im = ImageOps.exif_transpose(src).convert('RGBA')
        with (root/f'{split}{i}.rgba').open('wb') as out:
            out.write(struct.pack('<II', *im.size))
            out.write(im.tobytes())
        im.thumbnail((118,98))
        sheet.paste(im,(120*(i%10),100*(i//10%10)))
        if i%100 == 99:
            sheet.save(root/f'{split}{i//100}.jpg',quality=90)
            sheet.paste('black',(0,0,1200,1000))
