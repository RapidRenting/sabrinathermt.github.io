// The photo viewer, loaded on first use by components/PhotoViewer.astro. A modal <dialog> shows
// the page's photos one at a time, larger: previous and next (buttons, arrow and page keys, swipe),
// zoom (buttons, + and - keys, double-tap or double-click, pinch, wheel) and, when zoomed, drag or
// the arrow keys to move around. Esc, the
// Close button or a tap beside the photo closes it, and focus returns to the photo that opened it.
// Files: the page's own copy shows at once, then the quick copy (data-full or the largest in the
// srcset), then the viewer-only sharp copy (data-hq, about 2000 px), which is never in a page.
import css from './photo-viewer.css?inline';

type Photo = { src: string; width: number; height: number };

const french = document.documentElement.lang.startsWith('fr');
const t = french
  ? {
      dialog: 'Visionneuse de photos',
      map: 'Plan',
      close: 'Fermer',
      prev: 'Photo précédente',
      next: 'Photo suivante',
      in: 'Zoom avant',
      out: 'Zoom arrière',
      count: (n: number, total: number) => `Photo ${n} sur ${total} : `,
      zoom: (p: number) => `Zoom ${p} %`,
    }
  : {
      dialog: 'Photo viewer',
      map: 'Map',
      close: 'Close',
      prev: 'Previous photo',
      next: 'Next photo',
      in: 'Zoom in',
      out: 'Zoom out',
      count: (n: number, total: number) => `Photo ${n} of ${total}: `,
      zoom: (p: number) => `Zoom ${p}%`,
    };

const icon = (d: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}"></path></svg>`;
const MAX = 4;
const STEP = 1.5;

let dialog: HTMLDialogElement;
let stage: HTMLElement;
let view: HTMLImageElement;
let counter: HTMLElement;
let live: HTMLElement;
let said = 0;
let zoomIn: HTMLButtonElement;
let zoomOut: HTMLButtonElement;
let photos: HTMLImageElement[] = [];
let index = 0;
let opener: HTMLElement | null = null;
let loadToken = 0;
// Loads the sharp copy when the reader zooms in (set only when it was held back).
let wantBig: (() => void) | undefined;
let scale = 1;
let tx = 0;
let ty = 0;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// A copy named on the photo: data-full or data-hq="<file stem> <W>x<H>", in the same folder, in the
// format the browser already chose for the photo.
function named(img: HTMLImageElement, key: 'full' | 'hq'): Photo | undefined {
  const avif = avifOf(img);
  const m = img.dataset[key]?.match(/^(\S+) (\d+)x(\d+)$/);
  return m
    ? { src: new URL(m[1] + (avif ? '.avif' : '.webp'), img.src).href, width: +m[2], height: +m[3] }
    : undefined;
}

// The viewer's quick copy: data-full (a larger copy in the same folder) or the largest copy the page
// offers.
function sourceOf(img: HTMLImageElement): Photo {
  const ratio = Number(img.getAttribute('height')) / Number(img.getAttribute('width')) || 1;
  const avif = avifOf(img);
  const full = named(img, 'full');
  if (full) return full;
  const picture = img.parentElement;
  const list =
    (avif && picture?.querySelector<HTMLSourceElement>('source[type="image/avif"]')?.srcset) ||
    picture?.querySelector<HTMLSourceElement>('source[type="image/webp"]')?.srcset ||
    img.srcset;
  let best = { url: '', w: 0 };
  for (const candidate of (list || '').split(',')) {
    const [url, descriptor] = candidate.trim().split(/\s+/);
    const w = parseInt(descriptor ?? '', 10);
    if (url && w > best.w) best = { url, w };
  }
  if (!best.url) {
    const w = img.naturalWidth || Number(img.getAttribute('width'));
    return { src: img.currentSrc || img.src, width: w, height: Math.round(w * ratio) };
  }
  return {
    src: new URL(best.url, document.baseURI).href,
    width: best.w,
    height: Math.round(best.w * ratio),
  };
}

// Whether the browser chose AVIF for the photo. For a photo the page has not loaded yet (lazy,
// further down), follow the format of any photo that has loaded.
const isAvif = (src: string) => /\.avif(?:[?#]|$)/.test(src);
const avifOf = (img: HTMLImageElement) =>
  isAvif(img.currentSrc) || (!img.currentSrc && photos.some((p) => isAvif(p.currentSrc)));

function build() {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  dialog = document.createElement('dialog');
  const button = (name: string, label: string, d: string, extra = '') =>
    `<button class="pv-btn${extra}" data-pv="${name}" type="button" aria-label="${label}"${extra && ' autofocus'}>${icon(d)}</button>`;
  dialog.innerHTML = [
    '<div class="pv-stage"><img class="pv-img" alt="" draggable="false"></div>',
    // Spoken only: which photo now shows (its alt text), or the zoom level.
    '<p class="sr" aria-live="polite"></p>',
    button('close', t.close, 'M6 6l12 12M18 6L6 18', ' pv-close'),
    '<div class="pv-bar">',
    button('prev', t.prev, 'M15 5l-7 7 7 7'),
    '<p class="pv-count" aria-hidden="true"></p>',
    button('next', t.next, 'M9 5l7 7-7 7'),
    '<span class="pv-sep" aria-hidden="true"></span>',
    button('out', t.out, 'M5 12h14'),
    button('in', t.in, 'M12 5v14M5 12h14'),
    '</div>',
  ].join('');
  document.body.append(dialog);
  stage = dialog.querySelector('.pv-stage')!;
  view = dialog.querySelector('.pv-img')!;
  counter = dialog.querySelector('.pv-count')!;
  live = dialog.querySelector('[aria-live]')!;
  zoomIn = dialog.querySelector('[data-pv="in"]')!;
  zoomOut = dialog.querySelector('[data-pv="out"]')!;

  const actions: Record<string, () => void> = {
    close: () => dialog.close(),
    prev: () => go(-1),
    next: () => go(1),
    in: () => zoomBy(STEP),
    out: () => zoomBy(1 / STEP),
  };
  for (const el of dialog.querySelectorAll<HTMLElement>('[data-pv]')) {
    el.addEventListener('click', actions[el.dataset.pv!]);
  }
  dialog.addEventListener('close', () => {
    pointers.clear();
    setTransform(1, 0, 0, false);
    clearTimeout(said);
    opener?.focus({ preventScroll: true });
  });
  // Zoomed, the arrow keys move around the photo (a step of 15% of its size); otherwise left and
  // right change photo. Page Up and Page Down always change photo. Keys that would scroll the
  // page behind (Space and Shift+Space included) do nothing.
  const pan: Record<string, number[]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  dialog.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    const move = pan[key];
    if (key === 'PageUp' || key === 'PageDown') go(key === 'PageUp' ? -1 : 1);
    else if (move && scale > 1) {
      const step = 0.15;
      setTransform(
        scale,
        tx - move[0] * step * view.offsetWidth,
        ty - move[1] * step * view.offsetHeight,
        true,
      );
    } else if (move?.[0]) go(move[0]);
    else if (key === '+' || key === '=') zoomBy(STEP);
    else if (key === '-' || key === '_') zoomBy(1 / STEP);
    else if (key === '0') setTransform(1, 0, 0, true);
    // Space on a button presses it; anywhere else (the dialog itself, after a click on the photo)
    // it would scroll the page behind, with or without Shift.
    else if (key === ' ' && event.target instanceof HTMLButtonElement) return;
    else if (!move && key !== ' ' && key !== 'Home' && key !== 'End') return;
    event.preventDefault();
  });
  // On the whole dialog, so a wheel over the controls cannot scroll the page behind either.
  dialog.addEventListener('wheel', onWheel, { passive: false });
  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', onPointerUp);
  stage.addEventListener('pointercancel', onPointerUp);
  dialog.addEventListener('click', (event) => {
    // The gutters beside the landscape map are outside the stage.
    if (event.target === dialog || closeOnClick) dialog.close();
    closeOnClick = false;
  });
}

function show(i: number) {
  index = (i + photos.length) % photos.length;
  const img = photos[index];
  const photo = sourceOf(img);
  // The viewer-only sharp copy (data-hq), same framing as the quick copy, only more pixels.
  const big = named(img, 'hq');
  const box = big ?? photo;
  const token = ++loadToken;
  wantBig = undefined;
  setTransform(1, 0, 0, false);
  clearTimeout(said);
  // The box is sized once, from the largest copy, so swapping files never moves or resizes it and
  // the zoom stays where it is.
  view.width = box.width;
  view.height = box.height;
  // Never larger than the file, never larger than the room around the controls.
  view.style.width = `min(${box.width}px, calc(var(--pv-h) * ${box.width / box.height}))`;
  view.style.aspectRatio = `${box.width} / ${box.height}`;
  // The photo already on the page shows at once (unless its shape differs, as a round crop of a
  // whole photo would stretch); a better copy replaces it when decoded, never a worse one. A
  // photo the page has not loaded yet has no copy to show: an empty drawing holds its box (lilac in
  // the CSS) with no alt until it has a file, so the browser draws no broken-image frame or alt.
  const shown =
    Math.abs(img.naturalWidth / img.naturalHeight - box.width / box.height) < 0.02 &&
    img.currentSrc;
  view.alt = shown ? img.alt : '';
  view.src = shown || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>';
  let level = 0;
  const swap = (copy: Photo, rank: number) => {
    const file = new Image();
    file.src = copy.src;
    file
      .decode()
      .then(() => {
        if (token !== loadToken || rank <= level) return;
        level = rank;
        view.src = copy.src;
        view.alt = img.alt;
        preloadNext();
      })
      .catch(() => rank > 1 && quick());
  };
  // The quick copy, once, while nothing better shows.
  let asked = false;
  const quick = () => {
    if (token === loadToken && !level && !asked) swap(photo, 1);
    asked = true;
  };
  // On a fast connection the sharp copy loads at once (and the quick copy too if nothing shows
  // yet, or if the sharp one fails or has not landed after 400 ms); with Save-Data or a slower
  // connection, the quick copy, and the sharp one only once the reader zooms in.
  const fast = !slow();
  if (big && fast && shown) setTimeout(quick, 400);
  else quick();
  if (big && fast) swap(big, 2);
  else if (big) wantBig = () => swap(big, 2);
  const total = photos.length;
  counter.textContent = `${index + 1} / ${total}`;
  live.textContent = (total > 1 ? t.count(index + 1, total) : '') + img.alt;
  for (const el of dialog.querySelectorAll<HTMLElement>(
    '[data-pv="prev"], [data-pv="next"], .pv-count, .pv-sep',
  )) {
    el.hidden = total < 2;
  }
}

// Save-Data, or a connection slower than 4G.
function slow() {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  const type = connection?.effectiveType;
  return !!(connection?.saveData || (type && type !== '4g'));
}

// The next photo's quick copy only, never its sharp one; not when slow().
function preloadNext() {
  if (photos.length > 1 && !slow())
    new Image().src = sourceOf(photos[(index + 1) % photos.length]).src;
}

function go(step: number) {
  if (photos.length > 1) show(index + step);
}

// Zoom and pan. The image is translated, then scaled about its centre; the translation is clamped
// so the zoomed photo always covers the area it filled at scale 1. Sideways it also never moves
// past the screen's edges, so a zoomed photo still narrower than the screen stays centred.
function clamp(s: number, x: number, y: number) {
  const w = view.offsetWidth;
  const h = view.offsetHeight;
  const mx = Math.max(0, Math.min(w * (s - 1), w * s - stage.clientWidth)) / 2;
  const my = (h * (s - 1)) / 2;
  return [Math.max(-mx, Math.min(mx, x)), Math.max(-my, Math.min(my, y))];
}

function setTransform(s: number, x: number, y: number, animate: boolean) {
  s = Math.max(1, Math.min(MAX, s));
  if (s < 1.05) s = 1;
  if (s > 1 && wantBig) {
    wantBig();
    wantBig = undefined;
  }
  [x, y] = clamp(s, x, y);
  // Say the new zoom level once the zooming has paused.
  if (s !== scale) {
    clearTimeout(said);
    said = window.setTimeout(() => (live.textContent = t.zoom(Math.round(scale * 100))), 600);
  }
  scale = s;
  tx = x;
  ty = y;
  view.style.transition = animate && !reduced() ? 'transform .18s ease' : 'none';
  view.style.transform = s === 1 ? '' : `translate3d(${x}px, ${y}px, 0) scale(${s})`;
  stage.style.cursor = s > 1 ? 'grab' : 'zoom-in';
  zoomIn.setAttribute('aria-disabled', String(s >= MAX));
  zoomOut.setAttribute('aria-disabled', String(s <= 1));
}

// The photo's centre at scale 1: the centre of the stage's content box, where the grid places it.
function centre() {
  const rect = stage.getBoundingClientRect();
  const pad = getComputedStyle(stage);
  const top = rect.top + parseFloat(pad.paddingTop);
  const bottom = rect.bottom - parseFloat(pad.paddingBottom);
  return [(rect.left + rect.right) / 2, (top + bottom) / 2];
}

// Zoom to scale s keeping the screen point (px, py) over the same spot of the photo.
function zoomAt(s: number, px: number, py: number, animate: boolean) {
  const next = Math.max(1, Math.min(MAX, s));
  const [cx, cy] = centre();
  const k = next / scale;
  setTransform(next, px - cx - k * (px - cx - tx), py - cy - k * (py - cy - ty), animate);
}

function zoomBy(factor: number) {
  const [cx, cy] = centre();
  zoomAt(scale * factor, cx, cy, true);
}

function onWheel(event: WheelEvent) {
  event.preventDefault();
  if (stage.contains(event.target as Node))
    zoomAt(scale * Math.exp(-event.deltaY * 0.002), event.clientX, event.clientY, false);
}

// Pointers: one finger or the mouse drags when zoomed and swipes when not; two fingers pinch.
const pointers = new Map<number, { x: number; y: number }>();
let gesture = { x: 0, y: 0, moved: false, multi: false, onPhoto: false };
let closeOnClick = false;
let pinch = { dist: 0, x: 0, y: 0 };
let lastTap = { time: 0, x: 0, y: 0 };

function pinchState() {
  const [a, b] = [...pointers.values()];
  return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  stage.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 1) {
    const onPhoto = event.target === view;
    closeOnClick = false;
    gesture = { x: event.clientX, y: event.clientY, moved: false, multi: false, onPhoto };
  } else if (pointers.size === 2) {
    gesture.multi = true;
    pinch = pinchState();
  }
}

function onPointerMove(event: PointerEvent) {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const point = { x: event.clientX, y: event.clientY };
  pointers.set(event.pointerId, point);
  if (Math.hypot(point.x - gesture.x, point.y - gesture.y) > 10) gesture.moved = true;
  if (pointers.size === 2) {
    const now = pinchState();
    if (pinch.dist > 0) {
      zoomAt((scale * now.dist) / pinch.dist, now.x, now.y, false);
      setTransform(scale, tx + now.x - pinch.x, ty + now.y - pinch.y, false);
    }
    pinch = now;
  } else if (pointers.size === 1 && scale > 1) {
    setTransform(scale, tx + point.x - previous.x, ty + point.y - previous.y, false);
    stage.style.cursor = 'grabbing';
  }
}

function onPointerUp(event: PointerEvent) {
  const point = pointers.get(event.pointerId);
  if (!point) return;
  pointers.delete(event.pointerId);
  if (pointers.size) {
    pinch = { dist: 0, x: 0, y: 0 };
    return;
  }
  stage.style.cursor = scale > 1 ? 'grab' : 'zoom-in';
  if (event.type === 'pointercancel' || gesture.multi) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  if (gesture.moved) {
    if (scale === 1 && Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) go(dx < 0 ? 1 : -1);
    return;
  }
  // A tap or click: beside the photo it closes (on the click that follows, so that click cannot
  // land on the page underneath); twice on the photo it zooms in or back out.
  if (!gesture.onPhoto) {
    closeOnClick = true;
    return;
  }
  const now = performance.now();
  if (
    now - lastTap.time < 300 &&
    Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 24
  ) {
    lastTap.time = 0;
    if (scale === 1) zoomAt(2.5, event.clientX, event.clientY, true);
    else setTransform(1, 0, 0, true);
  } else {
    lastTap = { time: now, x: event.clientX, y: event.clientY };
  }
}

// Return focus to the invoking link when the dialog closes.
export function open(list: HTMLImageElement[], img: HTMLImageElement, returnTo: HTMLAnchorElement) {
  if (!dialog) build();
  photos = list;
  opener = returnTo;
  const map = returnTo.hasAttribute('data-viewer-map');
  dialog.className = map ? 'pv pv-map' : 'pv';
  dialog.setAttribute('aria-label', map ? t.map : t.dialog);
  show(Math.max(0, list.indexOf(img)));
  if (!dialog.open) dialog.showModal();
}
