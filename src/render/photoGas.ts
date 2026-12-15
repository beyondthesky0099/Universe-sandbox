/**
 * Photograph helpers with no DOM or Three.js, shared by the ray-marched volumes
 * (nebulaRaymarch.ts) and the point clouds built in a worker (photoPoints.ts).
 */

/**
 * The gas in a photograph, without its stars: a star is a pixel far brighter than the glow
 * around it (9×9 box mean), so it is clipped to that glow; then a light 3×3 blur. RGBA pixels in,
 * RGBA pixels out, same size, rows in the same order.
 */
export function starlessGas(pixels: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = (0.3 * pixels[i * 4] + 0.5 * pixels[i * 4 + 1] + 0.2 * pixels[i * 4 + 2]) / 255;
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += lum[y * w + x];
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row;
    }
  }
  const clipped = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - 4), x1 = Math.min(w, x + 5), y0 = Math.max(0, y - 4), y1 = Math.min(h, y + 5);
      const local = (sat[y1 * (w + 1) + x1] - sat[y0 * (w + 1) + x1] - sat[y1 * (w + 1) + x0] + sat[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const i = y * w + x;
      const k = lum[i] > 0 ? Math.min(1, (local * 1.5 + 0.02) / lum[i]) : 0;
      for (let c = 0; c < 3; c++) clipped[i * 3 + c] = (pixels[i * 4 + c] / 255) * k;
    }
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            sum += clipped[(yy * w + xx) * 3 + c];
            n++;
          }
        }
        out[(y * w + x) * 4 + c] = Math.round((sum / n) * 255);
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
  }
  return out;
}

/** Mean brightness (0–1) of a square RGBA picture inside its central disc (70% of its width). */
export function centralGlow(pixels: Uint8ClampedArray, size: number): number {
  let glow = 0, n = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) > size * 0.35) continue;
      const k = (y * size + x) * 4;
      glow += (0.3 * pixels[k] + 0.5 * pixels[k + 1] + 0.2 * pixels[k + 2]) / 255;
      n++;
    }
  }
  return glow / Math.max(1, n);
}
