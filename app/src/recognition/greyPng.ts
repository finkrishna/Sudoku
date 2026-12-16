import { deflateSync, inflateSync } from "node:zlib";

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new TextEncoder().encode(type);
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(typeBytes, 4);
  out.set(data, 8);
  const crc = new Uint8Array(typeBytes.length + data.length);
  crc.set(typeBytes, 0);
  crc.set(data, typeBytes.length);
  view.setUint32(8 + data.length, crc32(crc));
  return out;
}

export function encodeGreyPng(width: number, height: number, grey: Uint8Array, comment: string): Uint8Array {
  if (grey.length !== width * height) throw new Error("grey buffer has the wrong length");
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8;
  const raw = new Uint8Array(height * (width + 1));
  for (let y = 0; y < height; y++) {
    raw.set(grey.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  const text = new Uint8Array(8 + comment.length);
  text.set(new TextEncoder().encode("Comment"), 0);
  text.set(new TextEncoder().encode(comment), 8);
  return concat([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk("IHDR", ihdr),
    chunk("tEXt", text),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array()),
  ]);
}

export function decodeGreyPng(png: Uint8Array): { width: number; height: number; grey: Uint8Array; comment: string } {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (sig.some((byte, i) => png[i] !== byte)) throw new Error("not a png");
  let width = 0;
  let height = 0;
  let comment = "";
  const idat: Uint8Array[] = [];
  let offset = 8;
  while (offset < png.length) {
    const length = new DataView(png.buffer, png.byteOffset + offset, 4).getUint32(0);
    const type = String.fromCharCode(png[offset + 4], png[offset + 5], png[offset + 6], png[offset + 7]);
    const data = png.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;
    if (type === "IHDR") {
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      width = view.getUint32(0);
      height = view.getUint32(4);
      if (data[8] !== 8 || data[9] !== 0) throw new Error("only 8-bit greyscale pngs are decoded here");
    } else if (type === "tEXt") {
      const nul = data.indexOf(0);
      comment = new TextDecoder().decode(data.subarray(nul + 1));
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
  }
  const raw = inflateSync(concat(idat));
  const grey = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width + 1);
    if (raw[row] !== 0) throw new Error("only filter 0 rows are decoded here");
    grey.set(raw.subarray(row + 1, row + 1 + width), y * width);
  }
  return { width, height, grey, comment };
}

/** Rendered blank grid. Not a photograph. 800×1000 page, 480px grid, 4px lines. */
export function renderSyntheticGrid(): { width: number; height: number; grey: Uint8Array } {
  const width = 800;
  const height = 1000;
  const grid = 480;
  const thickness = 4;
  const x0 = Math.round((width - grid) / 2);
  const y0 = Math.round((height - grid) / 2);
  const grey = new Uint8Array(width * height);
  grey.fill(255);
  const cell = grid / 9;
  const ink = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < width && y < height) grey[y * width + x] = 0;
  };
  for (let i = 0; i <= 9; i++) {
    const yLine = Math.round(y0 + i * cell);
    const xLine = Math.round(x0 + i * cell);
    for (let t = 0; t < thickness; t++) {
      for (let x = x0; x < x0 + grid; x++) ink(x, yLine + t);
      for (let y = y0; y < y0 + grid; y++) ink(xLine + t, y);
    }
  }
  return { width, height, grey };
}

export const SYNTHETIC_GRID_COMMENT = "synthetic rendered grid, not a photograph";

export function syntheticGridPng(): Uint8Array {
  const { width, height, grey } = renderSyntheticGrid();
  return encodeGreyPng(width, height, grey, SYNTHETIC_GRID_COMMENT);
}
