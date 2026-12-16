const tf = require('../tensorflow/downloads/js/node_modules/@tensorflow/tfjs')
const fs = require('node:fs')
const cache = 'tensorflow/downloads/'
const dir = 'app/public/models/digits-v2/'

async function exportModel() {
  const model = tf.sequential()
  model.add(tf.layers.flatten({inputShape: [20, 20, 1]}))
  for (const units of [192, 96, 10]) {
    model.add(tf.layers.dense({units, activation: units === 10 ? 'softmax' : 'relu'}))
  }
  const bytes = fs.readFileSync(cache + 'v2.bin')
  let offset = 0
  model.setWeights(model.weights.map(({shape}) => {
    const length = tf.util.sizeFromShape(shape)
    const data = new Float32Array(bytes.buffer, bytes.byteOffset + offset, length)
    offset += length * 4
    return tf.tensor(data, shape)
  }))
  if (offset !== bytes.length) throw Error('unexpected weight size')
  fs.mkdirSync(dir, {recursive:true})
  await model.save(tf.io.withSaveHandler(async artifacts => {
    const {weightSpecs, weightData, ...metadata} = artifacts
    const weightsManifest = [{paths:['weights.bin'], weights:weightSpecs}]
    fs.writeFileSync(dir+'model.json', JSON.stringify({...metadata, weightsManifest}))
    fs.writeFileSync(dir+'weights.bin', Buffer.from(weightData))
    return {modelArtifactsInfo:tf.io.getModelArtifactsInfoForJSON(artifacts)}
  }))
  model.dispose()
}

async function main() {
  await tf.setBackend('cpu')
  if (process.argv.includes('--export')) await exportModel()
  const json = fs.readFileSync(dir+'model.json')
  const {modelTopology, weightsManifest:[manifest]} = JSON.parse(json)
  const bytes = fs.readFileSync(dir+manifest.paths[0])
  const model = await tf.loadLayersModel(tf.io.fromMemory({
    modelTopology, weightSpecs:manifest.weights, weightData:Uint8Array.from(bytes).buffer
  }))
  console.log(tf.version.tfjs, tf.getBackend(), process.version, process.arch,
              require('os').cpus()[0].model, (json.length+bytes.length)/1000, 'KB')
  for (const name of ['reserved','original','mnist','blanks']) {
    const data = fs.readFileSync(cache+name)
    const count = data.length/401
    const matrix = Array.from({length:10}, () => Array(10).fill(0))
    let correct = 0
    for (let start=0; start<count; start+=81) {
      const n = Math.min(81,count-start)
      const cells = new Float32Array(n*400)
      for (let i=0; i<n; i++) {
        for (let j=0; j<400; j++) cells[i*400+j] = 1-data[(start+i)*401+1+j]/255
      }
      const x = tf.tensor4d(cells,[n,20,20,1])
      if (name==='mnist' && !start) {
        const run = () => tf.tidy(() => model.predict(x).dataSync())
        for (let i=0;i<5;i++) run()
        const times = Array.from({length:31}, () => {
          const t = performance.now()
          run()
          return performance.now()-t
        })
        console.log('81 cells median ms',times.sort((a,b)=>a-b)[15].toFixed(3))
      }
      const predictions = tf.tidy(() => model.predict(x).argMax(1).dataSync())
      x.dispose()
      predictions.forEach((guess,i) => {
        const label = data[(start+i)*401]
        matrix[label][guess]++
        if (label===guess) correct++
      })
    }
    console.log(name, correct+'/'+count, (100*correct/count).toFixed(2)+'%', 'rows true, columns predicted 0–9')
    console.log(matrix.map(row=>row.join(' ')).join('\n'))
  }
}
main().catch(error=>{console.error(error); process.exitCode=1})
