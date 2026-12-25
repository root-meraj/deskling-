// Reads cartoon colours from a face photo. Pure functions on ImageData-like pixels: no DOM, no network, nothing stored.
// It measures colour only. It does not guess who someone is, or their gender, age or ethnicity.

const MAX_MB = 25;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const ACCEPT = TYPES.join(',');
export const MAX_PIXELS = 80e6; // decoded size matters more than file size for memory

/** @returns {string} a friendly problem, or '' when the file is fine to open */
export function checkFile({ type, size }) {
  if (!TYPES.includes(type)) return 'That file type will not work here. Please use a JPG, PNG or WebP picture.';
  if (!size) return 'That file is empty. Please pick another picture.';
  if (size > MAX_MB * 1024 * 1024) return `That picture is over ${MAX_MB} MB. Please pick a smaller one.`;
  return '';
}

export function fitWithin(width, height, max) {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

const linear = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

// Oklab, so "how different do these look" means the same for dark colours as for light ones.
function pixel(R, G, B) {
  const r = linear(R), g = linear(G), b = linear(B);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    rgb: [R, G, B],
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

const distance = (p, q) => Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);
const median = (list) => list.sort((x, y) => x - y)[list.length >> 1];
const toHex = ({ rgb }) => '#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join('');

/** Evenly spaced opaque pixels of a region. u, v are oval units: the oval's edge is at distance 1, +v is down. */
function collect({ data, width, height }, { cx, cy, rx, ry }, [u0, v0, u1, v1], inside = () => true) {
  const out = [];
  const step = Math.max(1, Math.sqrt(((u1 - u0) * rx * (v1 - v0) * ry) / 500));
  for (let y = cy + v0 * ry; y < cy + v1 * ry; y += step) {
    for (let x = cx + u0 * rx; x < cx + u1 * rx; x += step) {
      const px = Math.floor(x), py = Math.floor(y);
      if (px < 0 || py < 0 || px >= width || py >= height || !inside((x - cx) / rx, (y - cy) / ry)) continue;
      const i = (py * width + px) * 4;
      if (data[i + 3] > 128) out.push(pixel(data[i], data[i + 1], data[i + 2]));
    }
  }
  return out;
}

/** The colour most of the region shares: the densest spot, then the median around it. Glare and shadow are outvoted. */
function dominant(pixels) {
  if (!pixels.length) return null;
  // Clipped pixels carry no colour, but keep them when they are most of what there is (a white wall, a black shirt).
  const usable = pixels.filter(({ rgb }) => Math.min(...rgb) < 250 && Math.max(...rgb) > 5);
  const pool = usable.length > pixels.length * 0.4 ? usable : pixels;
  let best = [];
  for (const p of pool) {
    const near = pool.filter((q) => distance(p, q) < 0.06);
    if (near.length > best.length) best = near;
  }
  return pixel(...[0, 1, 2].map((c) => median(best.map((q) => q.rgb[c]))));
}

/** Pixels unlike `colour`, or all of them when too few would be left to trust. */
function without(pixels, colour, minShare) {
  const rest = colour ? pixels.filter((p) => distance(p, colour) > 0.07) : pixels;
  return rest.length >= pixels.length * minShare ? rest : pixels;
}

// A bald head carries on smoothly from the forehead. Shine can make its top lighter than the cheeks, so extra
// lightness counts for less there. The forehead check, tighter for darker colours, keeps dark hair on dark skin from passing as bald.
const isBareHead = (p, skin, forehead) =>
  distance(p, forehead) < 0.012 + 0.035 * skin.L && Math.hypot((p.L - skin.L) * (p.L > skin.L ? 0.4 : 1), p.a - skin.a, p.b - skin.b) < 0.05;

/**
 * @param image {data, width, height} RGBA pixels
 * @param oval  {cx, cy, rx, ry} in pixels: chin at the bottom, hairline at the top
 * @returns {{skin, hair, shirt, hairStyle}|null} null when the oval holds no picture; shirt is null when out of frame
 */
export function sampleColors(image, oval) {
  // Cheeks, nose and mid forehead: away from eyes, glasses, beard, lips and fringe.
  const skin = dominant(collect(image, oval, [-0.65, -0.7, 0.65, 0.35], (u, v) => {
    const x = Math.abs(u);
    return (x > 0.25 && v > 0) || (x < 0.2 && v > -0.1) || (x < 0.45 && v < -0.45);
  }));
  if (!skin) return null;

  const wall = dominant(collect(image, oval, [-2.5, -2, 2.5, 0], (u, v) => Math.abs(u) > 1.75 || v < -1.5));
  const isWall = (p) => wall && distance(p, wall) < 0.07;

  const crown = collect(image, oval, [-0.6, -1.32, 0.6, -1.06]);
  let hair = dominant(without(crown, wall, 0.08));
  let hairStyle = 'short';
  // Eyebrows stand in for hair colour when there is no hair on top to measure. They can be lighter or darker than skin.
  const brows = collect(image, oval, [-0.6, -0.42, 0.6, -0.15], (u) => Math.abs(u) > 0.2);
  const brow = dominant(brows.filter((p) => distance(p, skin) > 0.07)) ?? pixel(...skin.rgb.map((c) => Math.round(c * 0.4)));
  const forehead = dominant(collect(image, oval, [-0.45, -0.98, 0.45, -0.8], (u, v) => Math.hypot(u, v) < 0.98)) ?? skin;
  if (!hair || isBareHead(hair, skin, forehead) || (isWall(hair) && distance(hair, brow) > 0.2)) {
    hair = brow;
    hairStyle = 'bald';
  } else if (!isWall(hair)) {
    const share = (side) => {
      const p = collect(image, oval, side < 0 ? [-1.4, 0.3, -1.12, 0.95] : [1.12, 0.3, 1.4, 0.95]);
      return p.filter((q) => distance(q, hair) < 0.08).length / (p.length || 1);
    };
    if (Math.min(share(-1), share(1)) > 0.5) hairStyle = 'long';
  }

  const chest = collect(image, oval, [-0.9, 1.6, 0.9, 2.15]);
  const shirt = dominant(without(without(chest, skin, 0.25), hairStyle === 'long' ? hair : null, 0.3));
  return { skin: toHex(skin), hair: toHex(hair), shirt: shirt && toHex(shirt), hairStyle };
}

export const FACE = { w: 128, h: 160 }; // must match characters.js
/**
 * Turns the face inside the oval into a small cartoon: flat areas of colour, darker outlines, a little more colour.
 * Returns raw RGB pixels as base64, so nothing but these 128 x 160 pixels is ever kept.
 */
export function cartoonFace({ data, width, height }, { cx, cy, rx, ry }) {
  const { w, h } = FACE, n = w * h;
  let a = new Float32Array(n * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = Math.min(width - 1, Math.max(0, Math.round(cx + ((x + 0.5) / w * 2 - 1) * rx))), py = Math.min(height - 1, Math.max(0, Math.round(cy + ((y + 0.5) / h * 2 - 1) * ry)));
    for (let k = 0; k < 3; k++) a[(y * w + x) * 3 + k] = data[(py * width + px) * 4 + k];
  }
  const light = (p, i) => 0.3 * p[i * 3] + 0.59 * p[i * 3 + 1] + 0.11 * p[i * 3 + 2];
  // Kuwahara filter: every pixel takes the average of its calmest neighbouring square. That is what makes it look painted.
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(n * 3), R = 3;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let best = Infinity, r = 0, g = 0, b = 0;
      for (const [ox, oy] of [[-R, -R], [0, -R], [-R, 0], [0, 0]]) {
        let sr = 0, sg = 0, sb = 0, s = 0, s2 = 0;
        for (let j = 0; j <= R; j++) for (let i = 0; i <= R; i++) {
          const q = Math.min(h - 1, Math.max(0, y + oy + j)) * w + Math.min(w - 1, Math.max(0, x + ox + i)), l = light(a, q);
          sr += a[q * 3]; sg += a[q * 3 + 1]; sb += a[q * 3 + 2]; s += l; s2 += l * l;
        }
        const m = (R + 1) ** 2, spread = s2 / m - (s / m) ** 2;
        if (spread < best) { best = spread; r = sr / m; g = sg / m; b = sb / m; }
      }
      out.set([r, g, b], (y * w + x) * 3);
    }
    a = out;
  }
  let text = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, l = light(a, i), at = (u, v) => light(a, Math.min(h - 1, Math.max(0, y + v)) * w + Math.min(w - 1, Math.max(0, x + u)));
    const edge = Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)), ink = 1 - 0.45 * Math.min(1, Math.max(0, (edge - 22) / 60));
    for (let k = 0; k < 3; k++) text += String.fromCharCode(Math.min(255, Math.max(0, Math.round((l + (a[i * 3 + k] - l) * 1.18) * ink))));
  }
  return btoa(text);
}
