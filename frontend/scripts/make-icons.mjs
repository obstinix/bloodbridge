// Draws every icon file from the one mark. Run it after changing the shape: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const MARK = '<path fill-rule="evenodd" d="M58.488 17.916A30 25.500 -28 1 0 5.512 46.084A30 25.500 -28 1 0 58.488 17.916ZM45.602 21.370A17 10.500 -28 1 0 15.582 37.332A17 10.500 -28 1 0 45.602 21.370Z"/>';
const svg = (inside, size = 64) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">${inside}</svg>`;
const plain = `<g fill="#C41E3A">${MARK}</g>`;
/** On a dark tile, with the room round it that phones need before they cut the corners. */
const tile = (scale) => `<rect width="64" height="64" fill="#1C0405"/><g fill="#C41E3A" transform="translate(32 32) scale(${scale}) translate(-32 -32)">${MARK}</g>`;
const png = (inside, size) => sharp(Buffer.from(svg(inside, size))).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

/** An .ico file is a short list of sizes followed by ordinary PNG pictures. */
async function ico(sizes) {
  const pictures = await Promise.all(sizes.map((s) => png(plain, s)));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let at = head.length;
  sizes.forEach((s, i) => {
    const row = 6 + 16 * i;
    head.writeUInt8(s, row); head.writeUInt8(s, row + 1); head.writeUInt16LE(1, row + 4); head.writeUInt16LE(32, row + 6);
    head.writeUInt32LE(pictures[i].length, row + 8); head.writeUInt32LE(at, row + 12);
    at += pictures[i].length;
  });
  return Buffer.concat([head, ...pictures]);
}

writeFileSync('src/app/icon.svg', svg(plain).replace(' width="64" height="64"', '') + '\n');
writeFileSync('src/app/favicon.ico', await ico([16, 32, 48]));
writeFileSync('src/app/apple-icon.png', await png(tile(0.72), 180));
writeFileSync('public/icons/icon-192.png', await png(tile(0.62), 192));
writeFileSync('public/icons/icon-512.png', await png(tile(0.62), 512));
