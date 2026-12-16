import { build } from '../app/node_modules/esbuild/lib/main.js'
import { writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import {oracle,digitsV2,readPuzzlePhoto,GridNotFoundError} from './oracle.mjs'
const [split,tol='0.05'] = process.argv.slice(2)
assert(['val','test'].includes(split))
const dir='../Sudoku-photos/lexski/data/'+split+'/'
const rows=readFileSync(dir+'metadata.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x))
assert.equal(rows.length,200)
const keys=['topLeft','bottomLeft','bottomRight','topRight']
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
await digitsV2.load()
for(const [i,row] of rows.entries()){
 const file='eval/s4_'+split+'/'+i+'.json'
 const raw=execFileSync('tensorflow/.venv/bin/python',['-B','-c',`
from PIL import Image,ImageOps
import sys,struct
im=ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('RGBA')
sys.stdout.buffer.write(struct.pack('<II',*im.size)+im.tobytes())`,dir+row.file_name.replaceAll('\\','/')],{maxBuffer:256*1024**2})
 const bitmap={width:raw.readUInt32LE(),height:raw.readUInt32LE(4),data:raw.subarray(8)}
 const p=keys.map((k,j)=>({x:row.keypoints[j*2],y:row.keypoints[j*2+1]}))
 const size=p.reduce((s,a,j)=>s+dist(a,p[(j+1)%4]),0)/4
 const corners=Object.fromEntries(keys.map((k,j)=>[k,p[j]]))
 const truth=row.cells.flat().map(([s,...d])=>s?d.indexOf(1)+1:-Number(d.includes(1)))
 const scores=c=>c.map(x=>[x.digit,x.confidence])
 const out={truth,oracle:scores(await digitsV2.recognize(oracle(bitmap,corners)))}
 try{
   const r=await readPuzzlePhoto(bitmap)
   out.xy=keys.flatMap(k=>[r.corners[k].x,r.corners[k].y])
   out.offset=Math.max(...keys.map((k,j)=>dist(r.corners[k],p[j])))/size
   if(out.offset<=Number(tol))out.pipeline=scores(r.cells)
 }catch(e){if(!(e instanceof GridNotFoundError))throw e}
 writeFileSync(file,JSON.stringify(out),{flag:'wx'})
}
