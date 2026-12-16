"""Summarize numeric predictions. Curve points are [threshold, flagged, errors caught]."""
import json, sys
from pathlib import Path
from collections import Counter
from PIL import Image, ImageDraw, ImageOps

split=sys.argv[1]
assert split in ('val','test')
base=Path('eval/s4_'+split)
files=[base/f'{i}.json' for i in range(200)]
rows=[json.loads(f.read_text()) for f in files]
result=dict(missing=sum('xy' not in r for r in rows),
            outside=sum('xy' in r and 'pipeline' not in r for r in rows))
if split=='test':
    threshold=json.loads(Path('eval/s4_val.json').read_text())['threshold']
    folder=Path('../Sudoku-photos/lexski/data/test')
    meta=list(map(json.loads,(folder/'metadata.jsonl').read_text().splitlines()))

def gallery(name, ranked):
    for value,i in sorted(ranked,reverse=True)[:5]:
        m=meta[i]
        im=ImageOps.exif_transpose(Image.open(folder/m['file_name'].replace(chr(92),'/'))).convert('RGB')
        draw=ImageDraw.Draw(im)
        for points,color in [(m['keypoints'],'lime'),(rows[i].get('xy'),'red')]:
            if points:
                draw.line(points+points[:2],fill=color,width=4)
        im.thumbnail((900,900))
        im.save(f'../Sudoku-photos/s4-errors/{name}-{i}.jpg',quality=90)
if split=='test':
    gallery('offset',[(r['offset'],i) for i,r in enumerate(rows) if 'xy' in r and 'pipeline' not in r])
for mode in ['pipeline','oracle']:
    matrix=[[0]*10 for _ in range(10)]
    groups=[[0,0] for _ in range(3)]
    scores=[]
    boards=[]
    for i,r in enumerate(rows):
        if mode not in r:
            continue
        assert len(r[mode])==len(r['truth'])==81
        errors=0
        for y,(d,c) in zip(r['truth'],r[mode]):
            t=max(y,0)
            matrix[t][d]+=1
            group=groups[2 if y>0 else -y]
            group[0]+=int(t==d)
            group[1]+=1
            scores.append((c,t!=d))
            errors+=int(t!=d)
        boards.append((errors,i))
    def point(t):
        flags=[e for c,e in scores if c<t]
        return [t,len(flags),sum(flags)]
    curve=[point(k/100) for k in range(101)]
    if split=='val' and mode=='pipeline':
        # Maximize F1 of error detection. Ties favor fewer flags.
        total=sum(e for _,e in scores)
        threshold=max(curve,key=lambda p:2*p[2]/(total+p[1]))[0]
    counts=Counter(min(2,n) for n,i in boards)
    top=sorted(([n,t,d] for t,row in enumerate(matrix) for d,n in enumerate(row) if t!=d),reverse=True)[:5]
    data=dict(groups=groups,boards=[counts[k] for k in range(3)],top=top,
              errors=sum(n for n,i in boards),review=point(threshold))
    print(mode,data)
    result[mode]=dict(**data,matrix=matrix,curve=curve if split=='val' else [])
    if split=='test':
        gallery(mode,boards)
print(result['missing'],result['outside'])
result['threshold']=threshold
base.with_suffix('.json').write_text(json.dumps(result,indent=1)+'\n')
