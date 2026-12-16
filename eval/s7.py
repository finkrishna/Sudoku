"""S7 reading eval. Oracle corners only.

Dataset root ../Sudoku-photos/lexski is the same directory as .scratch/lexski.
`train` fine-tunes from tensorflow/downloads/s6.bin on polarity-on train cells
(labels below 0 clipped to blank), finetune.examples(), and 500 narrow ones.
The checkpoint with the fewest validation cell errors is written to
app/public/models/digits-v2/weights.bin. `val` then `test` only score a frozen
model. Thresholds come from the validation curve.
"""
import json, sys
from pathlib import Path
import numpy as np
from finetune import cache, examples, fit_network

root = Path('../Sudoku-photos/lexski')
# kind_labels.json is a visual medium label, not a file-type or EXIF rule.
# photo: the puzzle is on physical paper (book, newsprint, notebook, loose sheet).
# screenshot: the puzzle is on a display, including a phone UI capture and a
# photograph of a monitor. The dataset directory is read-only, so the two
# validation mistakes found in a full review of all 58 photo labels (2/58)
# are applied here. val 25 is a phone UI. val 135 is a photograph of a monitor.
# An 8-image screenshot sample had 0 disagreements. Screenshot census NOT DONE.
CORRECTIONS = {
    'val': {
        'images\\5kkwnia2v9yc1.webp': 'screenshot',
        'images\\oj7aa5ao7nxc1.webp': 'screenshot',
    }
}
dest = Path('app/public/models/digits-v2/weights.bin')
shape = (192,96,10)


def data(split, mode=1):
    n = 1000 if split == 'train' else 200
    return np.fromfile(root/f'{split}{mode}.bin','u1').reshape(n*81,401)


def predict(rows, params):
    x = 1 - rows[:,1:].astype('f')/255
    for w,b in zip(params[::2],params[1::2]):
        x = x @ w + b
        if len(b)!=10:
            x = np.maximum(x,0)
    p = np.exp(x-x.max(1,keepdims=True))
    return p.argmax(1), 1/p.sum(1)


def train():
    val = data('val')
    best = float('inf')
    def select(epoch, params):
        nonlocal best
        d,_ = predict(val,params)
        errors = (d!=np.maximum(val[:,0].view('i1'),0)).sum()
        print('validation',epoch,errors,flush=True)
        if errors < best:
            best = errors
            with dest.open('wb') as f:
                for p in params:
                    p.astype('<f4').tofile(f)

    def replay():
        for row in data('train'):
            yield max(0,int(row[:1].view('i1')[0])),row[1:].reshape(20,20)
        yield from examples()
        # Narrow sans-serif ones at varying widths, slopes and contrasts.
        from PIL import Image, ImageDraw
        from train_v2 import cell
        rng = np.random.default_rng(714)
        for _ in range(500):
            image = Image.new('L',(50,50),255)
            x = int(rng.integers(16,34))
            ImageDraw.Draw(image).line((x, int(rng.integers(5,13)),
                x+int(rng.integers(-4,3)), int(rng.integers(37,45))),
                int(rng.integers(0,130)), int(rng.integers(2,6)))
            yield 1, cell(image)

    fit_network(replay(),np.random.default_rng(713),8,shape,root/'last.bin',
                initial=cache/'s6.bin',rate_scale=.25,checkpoint=select)


if __name__=='__main__' and sys.argv[1]=='train':
    train()


def weights(path):
    with path.open('rb') as f:
        for n,m in zip((400,*shape),shape):
            yield np.fromfile(f,'<f4',n*m).reshape(n,m)
            yield np.fromfile(f,'<f4',m)
        assert not f.read(1)


def summarize(y,d,c,t):
    truth = np.maximum(y,0)
    bad = truth!=d
    matrix = np.bincount(10*truth+d,minlength=100).reshape(10,10)
    boards = np.bincount(np.minimum(2,bad.reshape(-1,81).sum(1)),minlength=3)
    groups = [[int((g & ~bad).sum()),int(g.sum())] for g in (y==0,y==-1,y>0)]
    top = sorted(([int(matrix[i,j]),i,j] for i in range(10) for j in range(10)
                  if i!=j and matrix[i,j]),reverse=True)[:5]
    def point(v):
        return [v,int((c<v).sum()),int(((c<v)&bad).sum())]
    return dict(groups=groups,boards=boards.tolist(),errors=int(bad.sum()),
                matrix=matrix.tolist(),top=top,review=point(t),
                curve=[point(k/100) for k in range(101)])


def evaluate(split):
    labels = json.loads((root/'kind_labels.json').read_text())[split]
    labels.update(CORRECTIONS.get(split, {}))
    files = (root/'data'/split/'metadata.jsonl').read_text().splitlines()
    paper = np.repeat([labels[json.loads(line)['file_name']]=='photo' for line in files],81)
    output = {}
    for name,mode,path in [('before',0,cache/'s6.bin'),('polarity',1,cache/'s6.bin'),('after',1,dest)]:
        rows = data(split,mode)
        y = rows[:,0].view('i1')
        d,c = predict(rows,list(weights(path)))
        if split=='val':
            stats = summarize(y,d,c,0)
            t = max(stats['curve'],key=lambda p:2*p[2]/(stats['errors']+p[1]))[0]
        else:
            t = json.loads(Path('eval/s7_val.json').read_text())[name]['all']['review'][0]
        output[name] = {}
        for kind,mask in [('all',np.ones_like(paper)),('photo',paper),('screenshot',~paper)]:
            r = summarize(y[mask],d[mask],c[mask],t)
            if split=='test':
                del r['curve']
            output[name][kind] = r
            print(name,kind,r['groups'],r['boards'],r['errors'],r['review'])
    Path(f'eval/s7_{split}.json').write_text(json.dumps(output)+'\n')


if __name__=='__main__' and sys.argv[1] in ('val','test'):
    evaluate(sys.argv[1])
