import defaults from "./cleanup.json" with { type: "json" };

// Defaults and rationale in MODEL_CARD. Operates on a private grayscale copy.
// invertBelow is an off switch: 0 skips polarity. A positive value runs the
// stroke rule below. It is not a gray cutoff.
function strokeInvert(gray: Uint8Array, w: number, h: number, cfg: typeof defaults) {
  if (cfg.invertBelow <= 0) return false;
  const y0 = Math.ceil(h * cfg.edgeFraction), x0 = Math.ceil(w * cfg.edgeFraction);
  const y1 = h - y0, x1 = w - x0;
  const boxed = y1 > y0 && x1 > x0;
  let n = boxed ? (y1 - y0) * (x1 - x0) : 0;
  const useFull = n < 16;
  if (useFull) n = gray.length;
  const flat = new Uint8Array(n);
  if (useFull) flat.set(gray);
  else {
    let k = 0;
    for (let y = y0; y < y1; y++) {
      flat.set(gray.subarray(y * w + x0, y * w + x1), k);
      k += x1 - x0;
    }
  }
  flat.sort();
  const paper = flat[Math.floor(n / 2)];
  const dark = flat[Math.floor(n * cfg.strokeTail)];
  const light = flat[Math.min(n - 1, Math.floor(n * (1 - cfg.strokeTail)))];
  const darkGap = paper - dark, lightGap = light - paper;
  if (lightGap > darkGap + cfg.polarityMargin) return true;
  if (darkGap > lightGap + cfg.polarityMargin) return false;
  return paper < cfg.darkBackground;
}

export function clean(gray: Uint8Array, w: number, h: number, options: Partial<typeof defaults> = {}) {
  const cfg = { ...defaults, ...options };
  if (strokeInvert(gray, w, h, cfg))
    gray.forEach((p, i) => { gray[i] = 255 - p });
  const paper = gray.slice().sort()[Math.floor(gray.length * cfg.paperQuantile)];
  const cutoff = paper * cfg.inkRatio;
  const rows = new Uint32Array(h), cols = new Uint32Array(w);
  gray.forEach((p, i) => {
    if (p < cutoff) {
      rows[Math.floor(i / w)]++;
      cols[i % w]++;
    }
  });

  // Use both projections of the original crop, so corner intersections are symmetric.
  function inset(counts: Uint32Array, length: number, reverse: boolean) {
    let depth = 0;
    for (let i = 0; i < Math.ceil(counts.length * cfg.edgeFraction); i++) {
      if (counts[reverse ? counts.length - 1 - i : i] >= length * cfg.lineCoverage)
        depth = i + 1 + Math.ceil(counts.length * cfg.haloFraction);
    }
    return depth;
  }
  const x0 = inset(cols, h, false), x1 = w - inset(cols, h, true);
  const y0 = inset(rows, w, false), y1 = h - inset(rows, w, true);
  gray.forEach((_, i) => {
    const x = i % w, y = Math.floor(i / w);
    if (x < x0 || x >= x1 || y < y0 || y >= y1) gray[i] = paper;
  });

  // A connected stroke must span enough of the cell to justify magnification.
  function bounds(limit: number) {
    const seen = new Uint8Array(gray.length);
    let best, area = 0;
    for (let i = 0; i < gray.length; i++) {
      if (seen[i] || gray[i] >= limit) continue;
      const queue = [i];
      seen[i] = 1;
      let interior = false;
      let l = w, r = -1, t = h, b = -1;
      for (const index of queue) {
        const x = index % w, y = Math.floor(index / w);
        if (Math.min(x, w - 1 - x) >= w * cfg.edgeFraction &&
            Math.min(y, h - 1 - y) >= h * cfg.edgeFraction) interior = true;
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
        for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) {
          for (let k = Math.max(0, x - 1); k <= Math.min(w - 1, x + 1); k++) {
            const n = j * w + k;
            if (!seen[n] && gray[n] < limit) {
              queue.push(n);
              seen[n] = 1;
            }
          }
        }
      }
      if (interior && queue.length > area && b - t + 1 >= h * cfg.minSpan) {
        area = queue.length;
        best = { l, r, t, b };
      }
    }
    return best;
  }
  const strong = bounds(cutoff);
  const box = strong ?? bounds(paper * cfg.faintRatio);
  if (!box) return { pixels: gray.fill(255), width: w, height: h };
  const { l, r, t, b } = box;
  const height = b - t + 1, span = r - l + 1;
  const width = Math.max(span, Math.ceil(height * cfg.minAspect));
  const offset = Math.floor((width - span) / 2);
  const pixels = new Uint8Array(width * height).fill(paper);
  for (let y = t; y <= b; y++)
    pixels.set(gray.subarray(y * w + l, y * w + r + 1), (y - t) * width + offset);
  if (!strong) {
    const dark = pixels.reduce((a, b) => Math.min(a, b));
    pixels.forEach((p, i) => pixels[i] = Math.min(255, Math.round(255 * (p - dark) / (paper - dark))));
  }
  return { pixels, width, height };
}
