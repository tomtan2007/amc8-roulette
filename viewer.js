// Shows one problem from the official exam PDF, read live from its host and cropped to that problem.
const WORKER = new URL('assets/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
let lib, open = {}, turn = 0;

async function exam(url) {
  lib ??= await import('./assets/pdfjs/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = WORKER;
  if (open.url !== url) {
    open.task?.destroy();
    const task = lib.getDocument({ url });
    open = { url, task };
  }
  return open.task.promise;
}

// Top edge of each problem number on a page, in PDF points from the page bottom.
async function marks(page) {
  const { items } = await page.getTextContent(), found = new Map();
  for (const { str, transform: [, , , , x, y] } of items) {
    if (x > page.view[2] * 0.12) continue;
    // The "Solutions:" line after problem 25 marks the end, like a problem 26 would.
    const n = /^\s*Solutions:/.test(str) ? 26 : +/^\s*(\d{1,2})\s?\.(?!\d)/.exec(str)?.[1];
    if (n && !found.has(n)) found.set(n, y + 24); // clear of tall fractions in the first line
  }
  return found;
}

// The strips of page that hold problem n: usually one, two when it runs over a page break.
export async function locate(pdf, n, first) {
  const parts = [];
  for (let i = first; i <= Math.min(first + 2, pdf.numPages); i++) {
    const page = await pdf.getPage(i), at = await marks(page), top = i === first ? at.get(n) : page.view[3];
    if (top === undefined) throw new Error(`Problem ${n} is not on page ${i}`);
    const end = at.get(n + 1);
    parts.push({ page, top, bottom: end ?? 0 });
    if (end !== undefined) break;
  }
  return parts;
}

function ink(ctx, w, h) {
  const px = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
  let l = w, r = -1, t = h, b = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = px[y * w + x];
    if ((v & 255) < 235 || (v >> 8 & 255) < 235 || (v >> 16 & 255) < 235) {
      if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; b = y;
    }
  }
  return b < 0 ? null : { l, t, w: r - l + 1, h: b - t + 1 };
}

// Resolves true once drawn, false if a newer problem replaced it.
export async function draw(box, url, n, first, name) {
  const mine = ++turn, pdf = await exam(url), scale = 2.5, strips = [];
  for (const { page, top, bottom } of await locate(pdf, n, first)) {
    const vp = page.getViewport({ scale }), H = page.view[3];
    const c = document.createElement('canvas');
    c.width = Math.ceil(vp.width); c.height = Math.ceil((top - bottom) * scale);
    if (c.height < 4) continue;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    await page.render({ canvasContext: ctx, viewport: vp, transform: [1, 0, 0, 1, 0, -(H - top) * scale] }).promise;
    const area = ink(ctx, c.width, c.height);
    if (area) strips.push({ c, ...area });
  }
  if (mine !== turn) return false;
  const l = Math.min(...strips.map(s => s.l)), r = Math.max(...strips.map(s => s.l + s.w)), gap = 14 * scale;
  const out = document.createElement('canvas');
  out.width = r - l; out.height = strips.reduce((h, s) => h + s.h, gap * (strips.length - 1));
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height);
  let y = 0;
  for (const s of strips) { ctx.drawImage(s.c, l, s.t, r - l, s.h, 0, y, r - l, s.h); y += s.h + gap; }
  out.style.width = `${Math.round(out.width / scale * 1.35)}px`;
  out.setAttribute('role', 'img');
  out.setAttribute('aria-label', `${name}. For readable text, open the exam PDF.`);
  box.replaceChildren(out);
  return true;
}
