import { inflateSync } from 'node:zlib';

// Minimal decoder for 8-bit paletted PNGs (GIBS classified tiles): returns palette indexes, which are the colormap classes.
export function decodePalettedPng(buffer) {
  const bytes = Buffer.from(buffer);
  if (bytes.toString('latin1', 1, 4) !== 'PNG') throw new Error('Not a PNG');
  let offset = 8, header;
  const data = [];
  while (offset < bytes.length) {
    const length = bytes.readUInt32BE(offset), type = bytes.toString('latin1', offset + 4, offset + 8);
    const chunk = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') header = { width: chunk.readUInt32BE(0), height: chunk.readUInt32BE(4), depth: chunk[8], colorType: chunk[9], interlace: chunk[12] };
    if (type === 'IDAT') data.push(chunk);
    offset += 12 + length;
  }
  if (!header || header.depth !== 8 || header.colorType !== 3 || header.interlace !== 0) throw new Error('Unsupported PNG: expected 8-bit paletted, non-interlaced');
  const { width, height } = header, raw = inflateSync(Buffer.concat(data)), pixels = new Uint8Array(width * height);
  if (raw.length !== height * (width + 1)) throw new Error('PNG data size mismatch');
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (width + 1)], row = y * width;
    for (let x = 0; x < width; x++) {
      const value = raw[y * (width + 1) + 1 + x], left = x ? pixels[row + x - 1] : 0, up = y ? pixels[row - width + x] : 0, upLeft = x && y ? pixels[row - width + x - 1] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft, pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - upLeft);
        predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      } else if (filter !== 0) throw new Error('Unknown PNG filter');
      pixels[row + x] = (value + predictor) & 255;
    }
  }
  return { width, height, at: (x, y) => pixels[y * width + x] };
}
