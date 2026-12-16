import { build } from '../app/node_modules/esbuild/lib/main.js'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const tf = createRequire(import.meta.url).resolve('../app/node_modules/@tensorflow/tfjs')
const bundle = await build({
  stdin: { contents: `export * from './recognition/photoPipeline'
                      export * from './ocr/digitsV2'
`, resolveDir: 'app/src' },
  external: ['./upstreamRecognizer'], platform: 'node', format: 'esm', bundle: true, write: false,
  define: { 'import.meta.env.BASE_URL': '"/Sudoku/"' },
  plugins: [{ name: 'tfjs', setup(b) {
    b.onLoad({filter:/photoPipeline[.]ts$/},({path})=>({loader:"ts",contents:readFileSync(path,"utf8")+`
export function oracle(bitmap,corners){
  return cropsFromSquare(extractSquareFromRegion(greyFromBitmap(bitmap),PROCESSING_SIZE,
    findHomographicTransform(PROCESSING_SIZE,corners)))
}`}))
    b.onResolve({filter: /^@tensorflow\/tfjs$/}, () => ({path: pathToFileURL(tf).href, external:true}))
  }}]
})
export const { oracle, preprocess, digitsV2, readPuzzlePhoto, GridNotFoundError } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

globalThis.fetch = async input => {
  const path = input.url ?? input
  assert.match(path, /^\/Sudoku\/models\/digits-v2\/(model\.json|kind\.bin|weights\.bin)$/)
  return new Response(readFileSync('app/public' + path.slice('/Sudoku'.length)))
}
globalThis.ImageData = class {
  constructor(width, height) {
    this.width = width
    this.height = height
    this.data = new Uint8ClampedArray(width * height * 4)
  }
}
globalThis.createImageBitmap = async bitmap => ({...bitmap, close() {}})
globalThis.document = {createElement: () => ({
  getContext: () => ({
    drawImage(bitmap) { this.bitmap = bitmap },
    getImageData() { return this.bitmap }
  })
})}

