import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';

const root = resolve('dist');
// Retired Fourth Avenue URLs. Astro builds them as redirect pages, which carry a noindex
// meta tag by design; these are the only public pages allowed to be non-indexable.
const retiredRedirects = new Map([
  ['locations/glebe-fourth/index.html', '/locations/centretown-gladstone/'],
  ['fr/lieux/glebe-fourth/index.html', '/fr/lieux/centre-ville-gladstone/'],
]);
const required = [
  'index.html',
  'fr/index.html',
  'meet-sabrina/index.html',
  'fr/rencontrez-sabrina/index.html',
  'services/index.html',
  'fr/services/index.html',
  'faq/index.html',
  'fr/faq/index.html',
  'contact/index.html',
  'fr/contact/index.html',
  'privacy/index.html',
  'fr/confidentialite/index.html',
  'locations/centretown-gladstone/index.html',
  ...retiredRedirects.keys(),
  'fr/lieux/centre-ville-gladstone/index.html',
  'robots.txt',
  'sitemap-index.xml',
  'admin/index.html',
  'admin/config.yml',
  '404.html',
  'apple-touch-icon.png',
];

const files = new Map();
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) await walk(full);
    else files.set(relative(root, full).replaceAll('\\', '/'), full);
  }
}
await walk(root);

for (const path of required) {
  if (!files.has(path)) throw new Error(`Missing required build output: ${path}`);
}

const adminHtml = await readFile(files.get('admin/index.html'), 'utf8');
if (!adminHtml.includes('id="nc-root"')) {
  throw new Error('The FAQ editor must mount inside #nc-root so its loading message is replaced.');
}

const knownPaths = new Set(
  [...files.keys()]
    .filter((path) => path.endsWith('index.html'))
    .map((path) => `/${path.replace(/index\.html$/, '')}`),
);

const pages = new Map();
for (const [path, full] of files) {
  if (extname(full) !== '.html') continue;
  pages.set(path, await readFile(full, 'utf8'));
}

const pagePath = (path) => `/${path.replace(/index\.html$/, '')}`;
const idsOf = new Map(
  [...pages].map(([path, html]) => [
    pagePath(path),
    new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])),
  ]),
);

function requireAsset(path, url) {
  if (!url.startsWith('/') || url.startsWith('//')) return;
  if (!files.has(url.split(/[?#]/)[0].slice(1))) {
    throw new Error(`Missing asset referenced in ${path}: ${url}`);
  }
}

// Pixel size of an AVIF (its first 'ispe' box) or WebP (VP8, VP8L or VP8X header) file.
const sizeCache = new Map();
async function imageSize(path) {
  if (sizeCache.has(path)) return sizeCache.get(path);
  const bytes = await readFile(files.get(path));
  let size = null;
  if (path.endsWith('.avif')) {
    const at = bytes.indexOf('ispe');
    if (at > 0) size = [bytes.readUInt32BE(at + 8), bytes.readUInt32BE(at + 12)];
  } else if (bytes.toString('latin1', 8, 12) === 'WEBP') {
    const chunk = bytes.toString('latin1', 12, 16);
    if (chunk === 'VP8 ') size = [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
    if (chunk === 'VP8L') {
      const bits = bytes.readUInt32LE(21);
      size = [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
    if (chunk === 'VP8X') size = [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
  }
  if (!size) throw new Error(`Cannot read the pixel size of ${path}`);
  sizeCache.set(path, size);
  return size;
}

// Viewer-only sharp copies some page names in data-hq (each must be named somewhere).
const viewerCopiesUsed = new Set();
for (const [path, html] of pages) {
  const redirectTarget = retiredRedirects.get(path);
  if (redirectTarget && !html.includes(`url=${redirectTarget}`)) {
    throw new Error(`Retired location ${path} must redirect to ${redirectTarget}`);
  }
  if (!redirectTarget && html.includes('glebe-fourth')) {
    throw new Error(`Page still refers to a retired location URL: ${path}`);
  }
  if (
    !path.startsWith('admin/') &&
    path !== '404.html' &&
    !redirectTarget &&
    html.includes('noindex')
  ) {
    throw new Error(`Public page must be indexable: ${path}`);
  }
  for (const match of html.matchAll(/href="(\/[^"#?]*)(?:#([^"?]*))?/g)) {
    const [, href, fragment] = match;
    if (href.startsWith('/assets/') || href.startsWith('/admin/')) continue;
    if (files.has(href.slice(1))) continue;
    const normalized = href.endsWith('/') ? href : `${href}/`;
    if (!knownPaths.has(normalized)) {
      throw new Error(`Broken internal link in ${path}: ${href}`);
    }
    if (fragment && !idsOf.get(normalized)?.has(fragment)) {
      throw new Error(`Broken anchor in ${path}: ${href}#${fragment}`);
    }
  }
  // Same-page anchors, such as the skip link and the schedule's location links.
  for (const match of html.matchAll(/href="#([^"]+)"/g)) {
    if (!idsOf.get(pagePath(path)).has(match[1])) {
      throw new Error(`Broken anchor in ${path}: #${match[1]}`);
    }
  }
  // Every image, source set, video poster and absolute asset URL (Open Graph, JSON-LD) must
  // exist in the build.
  for (const match of html.matchAll(/\s(?:src|srcset|poster)="([^"]+)"/g)) {
    for (const candidate of match[1].split(',')) {
      const url = candidate.trim().split(/\s+/)[0];
      requireAsset(path, url);
      // The photo viewer's sharp copies (<stem>-hq) are fetched only by the viewer, never by a page.
      if (/-hq\.\w+$/.test(url))
        throw new Error(`Viewer-only copy used by the page ${path}: ${url}`);
    }
  }
  for (const match of html.matchAll(/https:\/\/sabrinathermt\.com(\/assets\/[^"'\s<)]+)/g)) {
    requireAsset(path, match[1]);
  }
  // The photo viewer's larger copy: data-full="<file stem> <W>x<H>", in the folder of the same
  // image's src, as AVIF and WebP.
  for (const img of html.matchAll(/<img\b[^>]*>/g)) {
    const full = img[0].match(/\sdata-full="([^"]*)"/);
    if (!full) continue;
    const parts = full[1].match(/^([\w.-]+) (\d+)x(\d+)$/);
    const src = img[0].match(/\ssrc="([^"]+)"/)?.[1];
    if (!parts || !src?.startsWith('/')) {
      throw new Error(`Malformed data-full in ${path}: ${full[0].trim()}`);
    }
    const folder = src.slice(0, src.lastIndexOf('/') + 1);
    for (const extension of ['avif', 'webp'])
      requireAsset(path, `${folder}${parts[1]}.${extension}`);
  }
  // Its viewer-only sharp copy: data-hq="<file stem>-hq <W>x<H>", in the same folder, both formats.
  for (const img of html.matchAll(/<img\b[^>]*>/g)) {
    const hq = img[0].match(/\sdata-hq="([^"]*)"/);
    if (!hq) continue;
    const parts = hq[1].match(/^([\w.-]+-hq) (\d+)x(\d+)$/);
    const src = img[0].match(/\ssrc="([^"]+)"/)?.[1];
    if (!parts || !src?.startsWith('/')) {
      throw new Error(`Malformed data-hq in ${path}: ${hq[0].trim()}`);
    }
    const folder = src.slice(0, src.lastIndexOf('/') + 1);
    // The viewer sizes its box from these numbers, so they must be the files' own size, and the
    // long side stays at about 2000 px.
    const [width, height] = [Number(parts[2]), Number(parts[3])];
    if (Math.max(width, height) > 2000) {
      throw new Error(`Viewer sharp copy over 2000 px on the long side in ${path}: ${hq[1]}`);
    }
    for (const extension of ['avif', 'webp']) {
      const url = `${folder}${parts[1]}.${extension}`;
      requireAsset(path, url);
      viewerCopiesUsed.add(url.slice(1));
      const [realWidth, realHeight] = await imageSize(url.slice(1));
      if (realWidth !== width || realHeight !== height) {
        throw new Error(
          `data-hq in ${path} says ${width}x${height}, but ${url} is ${realWidth}x${realHeight}`,
        );
      }
    }
  }
  // The photo viewer's styles, markup and script are loaded on first use, never in the page.
  for (const marker of ['.pv-', '<dialog', 'rel="modulepreload"']) {
    if (html.includes(marker)) throw new Error(`Photo viewer code in the page ${path}: ${marker}`);
  }
}

for (const path of files.keys()) {
  if (/-hq\.(?:avif|webp)$/.test(path) && !viewerCopiesUsed.has(path)) {
    throw new Error(`Viewer-only copy named by no page's data-hq: ${path}`);
  }
}

// The photos the viewer offers on each page: <img> with a non-empty alt inside a <picture> in
// <main>, without data-viewer="off" (the selector in components/PhotoViewer.astro). Any other
// page has none. The booking-card cat stays out of it.
const viewerPhotos = new Map([
  ['index.html', 2],
  ['fr/index.html', 2],
  ['meet-sabrina/index.html', 4],
  ['fr/rencontrez-sabrina/index.html', 4],
  ['faq/index.html', 1],
  ['fr/faq/index.html', 1],
  ['locations/centretown-gladstone/index.html', 4],
  ['fr/lieux/centre-ville-gladstone/index.html', 4],
]);
for (const [path, html] of pages) {
  if (path.startsWith('admin/') || retiredRedirects.has(path)) continue;
  const main = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? '';
  const count = [...main.matchAll(/<picture\b[\s\S]*?<\/picture>/g)]
    .flatMap((picture) => [...picture[0].matchAll(/<img\b[^>]*>/g)])
    .filter(([img]) => /\salt="[^"]+"/.test(img) && !/\sdata-viewer="off"/.test(img)).length;
  const expected = viewerPhotos.get(path) ?? 0;
  if (count !== expected) {
    throw new Error(`Photo viewer in ${path} offers ${count} photos, expected ${expected}.`);
  }
}
for (const path of ['index.html', 'fr/index.html']) {
  if (!/<img\b[^>]*cat-tabby-[^>]*\sdata-viewer="off"/.test(pages.get(path))) {
    throw new Error(`The booking-card cat in ${path} must carry data-viewer="off".`);
  }
}

// The header coin's headshot: its URLs are built in the script, so check the files directly.
for (const size of [112, 168]) {
  const path = `assets/sabrina-coin-${size}.webp`;
  if (!files.has(path)) throw new Error(`Missing header coin image: ${path}`);
}

// Home pages: the portrait loads first, and every font preload names a file the page CSS uses.
for (const path of ['index.html', 'fr/index.html']) {
  const html = pages.get(path);
  if (!/<img\b[^>]*\sfetchpriority="high"/.test(html)) {
    throw new Error(`${path} must have an image with fetchpriority="high".`);
  }
  let css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('');
  for (const [tag] of html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)) {
    const href = tag.match(/href="(\/[^"]+)"/)?.[1];
    if (!href) throw new Error(`Stylesheet must be self-hosted in ${path}: ${tag}`);
    requireAsset(path, href);
    css += await readFile(files.get(href.slice(1)), 'utf8');
  }
  const preloads = [...html.matchAll(/<link rel="preload" href="([^"]+)" as="font"/g)];
  if (preloads.length === 0) throw new Error(`${path} must preload its fonts.`);
  for (const [, href] of preloads) {
    if (!css.includes(`url(${href})`)) {
      throw new Error(`Font preload in ${path} is not used by its CSS: ${href}`);
    }
  }
}

const robots = await readFile(files.get('robots.txt'), 'utf8');
if (robots.includes('Disallow: /\n') || robots.includes('Disallow: /\r\n')) {
  throw new Error('robots.txt must not block the public site root.');
}

const { locations, routePairs } = await import('../src/data/site.ts');

// Switching languages at a section must work in both directions, including localized IDs.
const sections = new Map();
for (const path of Object.keys(routePairs)) {
  const html = pages.get(path.slice(1) + 'index.html');
  const main = html?.match(/<main\b[\s\S]*?<\/main>/)?.[0];
  if (!main) throw new Error('Missing main content at ' + path);
  const targets = new Map();
  for (const [tag, id] of main.matchAll(/<[^>]*\sid="([^"]+)"[^>]*>/g)) {
    targets.set(id, tag.match(/\sdata-alternate-id="([^"]+)"/)?.[1] ?? id);
  }
  sections.set(path, targets);
}
for (const [path, other] of Object.entries(routePairs)) {
  for (const [id, target] of sections.get(path)) {
    if (sections.get(other)?.get(target) !== id) {
      throw new Error(
        'Mismatched language anchors: ' + path + '#' + id + ' and ' + other + '#' + target,
      );
    }
  }
}

// A location's photo in src/data/site.ts must ship all its responsive copies, and its video and
// poster must exist.
for (const location of locations) {
  const { src: video, poster } = location.entranceVideo;
  for (const url of [video, poster]) {
    if (url && !files.has(url.slice(1))) throw new Error(`Missing location video file: ${url}`);
  }
  for (const photo of [location.doorImage, ...(location.insideImages ?? [])].filter(Boolean)) {
    for (const width of photo.widths) {
      for (const extension of ['avif', 'webp']) {
        const path = `${photo.base.slice(1)}-${width}.${extension}`;
        if (!files.has(path)) throw new Error(`Missing responsive location image: ${path}`);
      }
    }
    // The larger copy the photo viewer opens.
    if (photo.viewer) {
      for (const extension of ['avif', 'webp']) {
        const path = `${photo.base.slice(1)}-${photo.viewer.width}.${extension}`;
        if (!files.has(path)) throw new Error(`Missing photo viewer copy: ${path}`);
      }
    }
    if (photo.hq) {
      for (const extension of ['avif', 'webp']) {
        const path = `${photo.base.slice(1)}-hq.${extension}`;
        if (!files.has(path)) throw new Error(`Missing photo viewer sharp copy: ${path}`);
      }
    }
  }
  if (!location.image) continue;
  const base = location.image.src.replace(/\.jpg$/, '').slice(1);
  if (!files.has(`${base}.jpg`)) throw new Error(`Missing location image: ${base}.jpg`);
  for (const width of [360, 480, 640, 960]) {
    for (const extension of ['avif', 'webp']) {
      const path = `${base}-${width}.${extension}`;
      if (!files.has(path)) throw new Error(`Missing responsive location image: ${path}`);
    }
  }
}

// Size budgets, so phones stay fast. 960w images (the largest responsive copies, and the 960-wide
// location photo JPEG) up to 300 KB; every other image under assets up to 170 KB, but the header
// coin's headshot up to 4 KB and the booking-card cat up to 16 KB; the video poster up to 70 KB
// and the video up to 2.5 MB; each font file up to 70 KB. The photo viewer's sharp copies
// (<stem>-hq, about 2000 px, fetched only when a photo is opened in the viewer, never by a page)
// are their own class, up to VIEWER_HQ_AVIF_KB or VIEWER_HQ_WEBP_KB each (the
// WebP is only for browsers without AVIF). Scripts: the photo viewer's
// bootstrap (on every page) up to BOOTSTRAP_KB, any other script chunk (the viewer itself) up to
// SCRIPT_KB.
const KB = 1024;
// The bootstrap is about 0.6 KB of code plus Vite's import helper (about 1.9 KB, which Vite adds
// to every dynamic import in a browser build).
const BOOTSTRAP_KB = 3;
// The largest sharp copies (2026-12-08) are about 510 KB as AVIF and 700 KB as WebP.
const VIEWER_HQ_AVIF_KB = 600;
const VIEWER_HQ_WEBP_KB = 900;
// The viewer chunk was 9.0 KB; loading its sharp copies (2026-12-07) took it to 9,458 bytes.
const SCRIPT_KB = 9.5;
const locationJpegs = new Set(
  locations.filter((location) => location.image).map((location) => location.image.src.slice(1)),
);
const posters = new Set(
  locations.map((location) => location.entranceVideo.poster?.slice(1)).filter(Boolean),
);
function budgetFor(path) {
  if (/\.(?:woff2?|ttf|otf)$/.test(path)) return { limit: 70 * KB, label: 'font' };
  if (/^_astro\/PhotoViewer\b.*\.js$/.test(path))
    return { limit: BOOTSTRAP_KB * KB, label: 'photo viewer bootstrap' };
  if (/^_astro\/.*\.js$/.test(path)) return { limit: SCRIPT_KB * KB, label: 'script chunk' };
  if (!path.startsWith('assets/')) return null;
  if (path.endsWith('.mp4')) return { limit: 2.5 * KB * KB, label: 'video' };
  if (posters.has(path)) return { limit: 70 * KB, label: 'video poster' };
  if (!/\.(?:avif|webp|jpe?g|png|gif|svg)$/.test(path)) return null;
  if (/^assets\/.*-hq\.avif$/.test(path))
    return { limit: VIEWER_HQ_AVIF_KB * KB, label: 'photo viewer sharp copy (AVIF)' };
  if (/^assets\/.*-hq\.webp$/.test(path))
    return { limit: VIEWER_HQ_WEBP_KB * KB, label: 'photo viewer sharp copy (WebP)' };
  if (path.startsWith('assets/sabrina-coin-')) return { limit: 4 * KB, label: 'header coin' };
  if (path.startsWith('assets/cats/cat-tabby-')) return { limit: 16 * KB, label: 'booking cat' };
  if (/-960\.\w+$/.test(path) || locationJpegs.has(path))
    return { limit: 300 * KB, label: '960w image' };
  return { limit: 170 * KB, label: 'image' };
}
for (const [path, full] of files) {
  const budget = budgetFor(path);
  if (!budget) continue;
  const { size } = await stat(full);
  if (size > budget.limit) {
    throw new Error(
      `Over the ${budget.limit / KB} KB ${budget.label} budget: ${path} (${size} bytes)`,
    );
  }
}

// Per page: inline CSS up to 32 KB, every <img> has width and height (no layout shift), and at
// most two images load eagerly.
for (const [path, html] of pages) {
  if (path.startsWith('admin/')) continue;
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
    .map((match) => match[1])
    .join('');
  const cssBytes = Buffer.byteLength(css);
  if (cssBytes > 32 * KB) {
    throw new Error(`Inline CSS over 32 KB in ${path} (${cssBytes} bytes)`);
  }
  const images = [...html.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);
  for (const img of images) {
    if (!/\swidth="\d+"/.test(img) || !/\sheight="\d+"/.test(img)) {
      throw new Error(`Image without width and height in ${path}: ${img.slice(0, 120)}`);
    }
  }
  const eager = images.filter((img) => !/\sloading="lazy"/.test(img));
  if (eager.length > 2) {
    throw new Error(`More than two images load eagerly in ${path} (${eager.length})`);
  }
}

const sitemapPages = [...files.keys()].filter((path) => /^sitemap-\d+\.xml$/.test(path));
for (const sitemapPath of sitemapPages) {
  const sitemap = await readFile(files.get(sitemapPath), 'utf8');
  if (sitemap.includes('glebe-fourth')) {
    throw new Error(`Retired redirect URLs must not appear in ${sitemapPath}.`);
  }
}

console.log(`Validated ${files.size} build outputs and internal links.`);
