import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {oracle,preprocess} from './oracle.mjs'

const root='../Sudoku-photos/lexski/'
for(const split of process.argv.slice(2)){
 const rows=readFileSync(root+'data/'+split+'/metadata.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x))
 assert.equal(rows.length,split==='train'?1000:200)
 const buffers=[[],[]]
 for(const [i,row] of rows.entries()){
   const raw=readFileSync(root+split+i+'.rgba')
   const bitmap={width:raw.readUInt32LE(),height:raw.readUInt32LE(4),data:raw.subarray(8)}
   const corners=Object.fromEntries(['topLeft','bottomLeft','bottomRight','topRight'].map((k,j)=>
     [k,{x:row.keypoints[j*2],y:row.keypoints[j*2+1]}]))
   const crops=oracle(bitmap,corners)
   const truth=row.cells.flat().map(([s,...d])=>s?d.indexOf(1)+1:-Number(d.includes(1)))
   assert.equal(truth.length,81)
   for(const mode of split==='train'?[1]:[0,1]){
     const data=Buffer.alloc(81*401)
     crops.forEach((crop,j)=>{
       data.writeInt8(truth[j],401*j)
       data.set(Uint8Array.from(preprocess(crop,mode?{}:{invertBelow:0}),p=>Math.round(255*(1-p))),401*j+1)
     })
     buffers[mode].push(data)
   }
 }
 buffers.forEach((b,m)=>{if(b.length)writeFileSync(root+split+m+'.bin',Buffer.concat(b))})
}
