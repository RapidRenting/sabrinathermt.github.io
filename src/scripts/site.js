const french = document.documentElement.matches(':lang(fr)');
const menu = document.querySelector('.menu');
const navigation = document.getElementById('navigation');
const mastActions = document.querySelector('.mast-actions');
const desktop = matchMedia(french ? '(min-width: 80em)' : '(min-width: 72em)');
const expanded = () => menu.getAttribute('aria-expanded') === 'true';
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', () => setMenu(!expanded()));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && expanded()) {
    setMenu(false);
    menu.focus();
  }
});
document.addEventListener('click', (event) => {
  if (!menu.contains(event.target) && !navigation.contains(event.target)) setMenu(false);
  // Revisiting a closed answer at the current URL does not fire hashchange.
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  const link = event.target.closest('a[href]');
  if (link?.hash && link.href === location.href) openAnswer();
});
// Keep the tab sequence in reading order when the panel becomes an inline nav.
function arrangeHeader() {
  setMenu(false);
  if (desktop.matches) navigation.after(mastActions);
  else menu.before(mastActions);
}
desktop.addEventListener('change', arrangeHeader);
if (desktop.matches) arrangeHeader();

function openAnswer() {
  if (!location.hash) return;
  const answer = document.getElementById(location.hash.slice(1));
  if (answer instanceof HTMLDetailsElement) {
    answer.open = true;
    answer.scrollIntoView();
  }
}
function syncSection() {
  const section = document.getElementById(location.hash.slice(1));
  const target = section?.closest('main') ? section.dataset.alternateId || section.id : '';
  for (const link of document.querySelectorAll('a[hreflang]')) {
    link.hash = target;
  }
  openAnswer();
}
window.addEventListener('hashchange', syncSection);
syncSection();
// Firefox can settle short of the answer while images and fonts load; aim again once they have.
if (document.readyState !== 'complete') window.addEventListener('load', openAnswer, { once: true });

// Only close answers that print preview opened, even on repeated beforeprint events.
let closedAnswers;
window.addEventListener('beforeprint', () => {
  closedAnswers ??= document.querySelectorAll('details:not([open])');
  for (const answer of closedAnswers) answer.open = true;
});
window.addEventListener('afterprint', () => {
  if (!closedAnswers) return;
  for (const answer of closedAnswers) answer.open = false;
  closedAnswers = null;
});

// Consent belongs to this history entry and is restored only on a refresh.
const mapButton = document.querySelector('.map-button');
if (mapButton) {
  const panel = document.getElementById('gladstone-map');
  const label = mapButton.querySelector('.map-action span');
  const showLabel = label.textContent;
  mapButton.dataset.mapShow = showLabel;
  mapButton.hidden = false;
  document.getElementById('map-note').hidden = false;

  function setMap(open) {
    mapButton.setAttribute('aria-expanded', String(open));
    label.textContent = open ? mapButton.dataset.mapHide : showLabel;
    panel.hidden = !open;
    if (!open) {
      panel.replaceChildren();
      return;
    }
    const frame = document.createElement('iframe');
    frame.title = mapButton.dataset.mapTitle;
    frame.referrerPolicy = 'no-referrer';
    frame.src = mapButton.dataset.mapUrl;
    panel.append(frame);
  }

  function rememberMap(open) {
    try {
      const state = history.state;
      if (state !== null && Object.getPrototypeOf(state) !== Object.prototype) return;
      const next = { ...state };
      if (open) next.gladstoneMapOpen = true;
      else delete next.gladstoneMapOpen;
      history.replaceState(Object.keys(next).length ? next : null, '');
    } catch {
      // The toggle still works when the browser restricts history changes.
    }
  }

  mapButton.addEventListener('click', () => {
    const open = panel.hidden;
    setMap(open);
    rememberMap(open);
    mapButton.focus({ preventScroll: true });
  });
  if (history.state?.gladstoneMapOpen === true) {
    if (performance.getEntriesByType('navigation')[0]?.type === 'reload') setMap(true);
    else rememberMap(false);
  }
}

// Reveal a stroke once, including when a link skips over it. Never scrub on scroll.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
if (
  !reduced.matches &&
  !navigator.connection?.saveData &&
  !(navigator.deviceMemory <= 2) &&
  !(navigator.hardwareConcurrency <= 2) &&
  'IntersectionObserver' in window
) {
  const strokes = document.querySelectorAll('.draw');
  const watcher = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        watcher.unobserve(entry.target);
        entry.target.classList.remove('waiting');
        if (entry.boundingClientRect.bottom > 0) entry.target.classList.add('drawing');
      }
    },
    { rootMargin: '100000px 0px -5% 0px' },
  );
  for (const stroke of strokes) {
    stroke.classList.add('waiting');
    watcher.observe(stroke);
  }
  reduced.addEventListener(
    'change',
    () => {
      watcher.disconnect();
      strokes.forEach((stroke) => stroke.classList.remove('waiting', 'drawing'));
    },
    { once: true },
  );
}
