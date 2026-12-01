const cities = [
  { name: '北京', englishName: 'Beijing', zone: 'Asia/Shanghai' },
  { name: '伦敦', englishName: 'London', zone: 'Europe/London' },
  { name: '纽约', englishName: 'New York', zone: 'America/New_York' },
  { name: '东京', englishName: 'Tokyo', zone: 'Asia/Tokyo' }
];

const clocks = cities.map(({ name, englishName, zone }, index) => {
  const clock = document.createElement('li');
  clock.className = 'clock';
  clock.innerHTML = `
    <svg class="dial" viewBox="0 0 180 180" aria-hidden="true" focusable="false">
      <circle class="rim" cx="90" cy="90" r="88"/>
      <circle class="face" cx="90" cy="90" r="82"/>
      ${Array.from({ length: 60 }, (_, tick) => `<line class="tick${tick % 5 === 0 ? ' major' : ''}" x1="90" y1="${tick % 5 === 0 ? 17 : 20}" x2="90" y2="${tick % 5 === 0 ? 26 : 24}" transform="rotate(${tick * 6} 90 90)"/>`).join('')}
      <line class="hour-hand" x1="90" y1="96" x2="90" y2="49"/>
      <line class="minute-hand" x1="90" y1="99" x2="90" y2="31"/>
      <line class="second-hand" x1="90" y1="104" x2="90" y2="26"/>
      <circle class="hub" cx="90" cy="90" r="3.5"/>
    </svg>
    <h3 id="city-${index}">${name}<span class="city-en" lang="en">${englishName}</span></h3>
    <time class="time" aria-labelledby="city-${index}">--:--:--</time>
    <p class="date"></p>
    <p class="date date-en" lang="en"></p>
    <p class="timezone"></p>`;
  document.getElementById('clocks').append(clock);
  return {
    clock,
    time: clock.querySelector('.time'),
    date: clock.querySelector('.date'),
    englishDate: clock.querySelector('.date-en'),
    timezone: clock.querySelector('.timezone'),
    hands: ['hour', 'minute', 'second'].map(hand => clock.querySelector(`.${hand}-hand`)),
    formatter: new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'shortOffset' }),
    dateFormatter: new Intl.DateTimeFormat('zh-CN', { timeZone: zone, calendar: 'gregory', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }),
    englishDateFormatter: new Intl.DateTimeFormat('en-GB', { timeZone: zone, calendar: 'gregory', year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' })
  };
});

function updateClocks(now = new Date()) {
  for (const { time, date, englishDate, timezone, hands, formatter, dateFormatter, englishDateFormatter } of clocks) {
    const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]));
    const hours = Number(parts.hour);
    const minutes = Number(parts.minute);
    const seconds = Number(parts.second);
    const angles = [(hours % 12) * 30 + minutes * .5 + seconds / 120, minutes * 6 + seconds * .1, seconds * 6];
    hands.forEach((hand, index) => hand.setAttribute('transform', `rotate(${angles[index]} 90 90)`));
    time.textContent = `${parts.hour}:${parts.minute}:${parts.second}`;
    time.dateTime = now.toISOString();
    const dateText = dateFormatter.format(now);
    if (date.textContent !== dateText) date.textContent = dateText;
    const englishDateText = englishDateFormatter.format(now);
    if (englishDate.textContent !== englishDateText) englishDate.textContent = englishDateText;
    const offsetText = parts.timeZoneName.replace('GMT', 'UTC');
    if (timezone.textContent !== offsetText) timezone.textContent = offsetText;
  }
}

let timer;
function tick() {
  clearTimeout(timer);
  updateClocks();
  if (!document.hidden) timer = setTimeout(tick, 1000 - Date.now() % 1000);
}
document.addEventListener('visibilitychange', tick);
window.addEventListener('pageshow', tick);
tick();

const viewport = document.getElementById('viewport');
const world = document.getElementById('world');
const placeholderWorks = world.querySelector('.placeholder-works');
const controls = document.getElementById('canvas-controls');
const imageViewer = document.getElementById('image-viewer');
const fullImage = imageViewer.querySelector('.image-viewer-art');
const recitation = document.getElementById('poem-recitation');
const poemAudio = recitation.querySelector('audio');
const poemAvatar = recitation.querySelector('.recitation-avatar');
const recitationButton = recitation.querySelector('.recitation-play');
const [recitationChinese, recitationEnglish] = recitationButton.querySelectorAll('span');
const recitationStatus = recitation.querySelector('.recitation-status');
const muralPeek = world.querySelector('.mural-peek');
const muralEntrance = world.querySelector('.mural-entrance');
const muralArtwork = muralPeek.closest('.mural-artwork');
let mouthCueIndex = 0;
let avatarFrame;
const view = { x: 0, y: 0, scale: 1 };
const pointers = new Map();
let atHome = true;
let didDrag = false;
let muralPointerType;

function renderView() {
  const { x, y, scale } = view;
  world.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale})`;
  const dotSpacing = 24 * scale;
  viewport.style.backgroundSize = `${dotSpacing}px ${dotSpacing}px`;
  viewport.style.backgroundPosition = `calc(50% + ${x}px) calc(50% + ${y}px)`;
}

function resetView() {
  atHome = true;
  const worldWidth = world.offsetWidth;
  const homeWidth = viewport.clientWidth >= 1000 ? placeholderWorks.offsetLeft + placeholderWorks.offsetWidth : worldWidth;
  view.y = -24;
  view.scale = Math.min(1, (viewport.clientWidth - 32) / homeWidth, (viewport.clientHeight - 80) / world.offsetHeight);
  view.scale = Math.max(.05, view.scale);
  view.x = (worldWidth - homeWidth) * view.scale / 2;
  renderView();
}

function moveView(dx, dy) {
  atHome = false;
  view.x += dx;
  view.y += dy;
  renderView();
}

function zoomView(factor, from = { x: 0, y: 0 }, to = from) {
  const scale = Math.min(4, Math.max(Math.min(.2, view.scale), view.scale * factor));
  const ratio = scale / view.scale;
  atHome = false;
  view.x = to.x + (view.x - from.x) * ratio;
  view.y = to.y + (view.y - from.y) * ratio;
  view.scale = scale;
  renderView();
}

function pointInView(event) {
  const bounds = viewport.getBoundingClientRect();
  return {
    x: event.clientX - bounds.left - bounds.width / 2,
    y: event.clientY - bounds.top - bounds.height / 2
  };
}

function midpoint(first, second) {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

viewport.addEventListener('pointerdown', event => {
  if (event.button !== 0 || pointers.size >= 2) return;
  if (!pointers.size) didDrag = false;
  pointers.set(event.pointerId, pointInView(event));
  const captureTarget = event.target.closest('button, a') ?? viewport;
  captureTarget.setPointerCapture(event.pointerId);
  if (pointers.size === 2) {
    didDrag = true;
    viewport.setAttribute('data-dragging', '');
  }
});

viewport.addEventListener('pointermove', event => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const next = pointInView(event);
  if (!didDrag && Math.hypot(next.x - previous.x, next.y - previous.y) < 6) return;
  didDrag = true;
  viewport.setAttribute('data-dragging', '');
  pointers.set(event.pointerId, next);
  if (pointers.size === 1) {
    moveView(next.x - previous.x, next.y - previous.y);
    return;
  }
  const [, other] = [...pointers].find(([id]) => id !== event.pointerId);
  const oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
  const newDistance = Math.hypot(next.x - other.x, next.y - other.y);
  zoomView(newDistance / Math.max(1, oldDistance), midpoint(previous, other), midpoint(next, other));
});

function endPointer(event) {
  pointers.delete(event.pointerId);
  if (!pointers.size) viewport.removeAttribute('data-dragging');
}
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  viewport.addEventListener(event, endPointer);
}

function animateRecitation() {
  const position = poemAudio.currentTime * 1000;
  if (mouthCueIndex && poemMouthCues[mouthCueIndex - 1][0] > position) mouthCueIndex = 0;
  while (mouthCueIndex < poemMouthCues.length && poemMouthCues[mouthCueIndex][0] <= position) mouthCueIndex++;
  const frame = poemMouthCues[mouthCueIndex - 1]?.[1] ?? 0;
  const mouthPosition = (frame * 25) + '%';
  if (poemAvatar.style.getPropertyValue('--mouth-position') !== mouthPosition) {
    poemAvatar.style.setProperty('--mouth-position', mouthPosition);
  }
  avatarFrame = requestAnimationFrame(animateRecitation);
}

function stopRecitationAnimation() {
  cancelAnimationFrame(avatarFrame);
  poemAvatar.style.removeProperty('--mouth-position');
}

function updateRecitationButton() {
  const paused = poemAudio.paused || poemAudio.ended;
  recitationChinese.textContent = paused ? '听诗' : '暂停';
  recitationEnglish.textContent = paused ? 'Listen' : 'Pause';
}

recitationButton.addEventListener('click', async event => {
  if (didDrag && event.detail !== 0) return;
  recitationStatus.textContent = '';
  if (!poemAudio.paused) {
    poemAudio.pause();
    return;
  }
  try {
    await poemAudio.play();
  } catch (error) {
    if (error.name !== 'AbortError') recitationStatus.textContent = '音频无法播放 / Audio unavailable';
  }
});
poemAudio.addEventListener('play', updateRecitationButton);
poemAudio.addEventListener('playing', () => {
  stopRecitationAnimation();
  animateRecitation();
});
poemAudio.addEventListener('waiting', stopRecitationAnimation);
for (const event of ['pause', 'ended']) {
  poemAudio.addEventListener(event, () => {
    stopRecitationAnimation();
    updateRecitationButton();
  });
}

for (const panel of world.querySelectorAll('.artwork-image-button')) {
  panel.addEventListener('click', event => {
    if (didDrag && event.detail !== 0) return;
    const image = panel.querySelector('img');
    fullImage.src = image.src;
    fullImage.alt = image.alt;
    fullImage.lang = image.lang;
    imageViewer.showModal();
  });
}
for (const panel of world.querySelectorAll('button, a')) {
  panel.addEventListener('focus', () => {
    if (!panel.matches(':focus-visible')) return;
    const bounds = panel.getBoundingClientRect();
    const frame = viewport.getBoundingClientRect();
    if (bounds.left >= frame.left && bounds.right <= frame.right && bounds.top >= frame.top && bounds.bottom <= frame.bottom) return;
    moveView(frame.left + frame.width / 2 - bounds.left - bounds.width / 2,
      frame.top + frame.height / 2 - bounds.top - bounds.height / 2);
  });
}
function moveMuralPeek(event) {
  const bounds = muralPeek.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
  const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
  muralPeek.style.setProperty('--peek-x', (x * 100) + '%');
  muralPeek.style.setProperty('--peek-y', (y * 100) + '%');
}

muralArtwork.addEventListener('pointerdown', event => {
  muralPointerType = event.pointerType;
  muralArtwork.removeAttribute('data-keyboard-peek');
});
muralPeek.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' || event.buttons !== 0) return;
  if (muralPeek.getAttribute('aria-pressed') === 'true') {
    if (event.pointerType !== 'mouse') return;
    muralPeek.setAttribute('aria-pressed', 'false');
  }
  moveMuralPeek(event);
});
muralArtwork.addEventListener('focusin', event => {
  if (!event.target.matches(':focus-visible')) return;
  muralArtwork.setAttribute('data-keyboard-peek', '');
  if (event.target === muralPeek && muralPeek.getAttribute('aria-pressed') === 'false') {
    muralPeek.style.removeProperty('--peek-x');
    muralPeek.style.removeProperty('--peek-y');
  }
});
muralArtwork.addEventListener('focusout', event => {
  if (!muralArtwork.contains(event.relatedTarget)) muralArtwork.removeAttribute('data-keyboard-peek');
});
muralPeek.addEventListener('click', event => {
  if (event.detail !== 0 && (didDrag || muralPointerType === 'mouse')) return;
  const pinned = muralPeek.getAttribute('aria-pressed') === 'false';
  if (pinned && event.detail !== 0) moveMuralPeek(event);
  muralPeek.setAttribute('aria-pressed', String(pinned));
});
muralEntrance.addEventListener('click', event => {
  if (didDrag && event.detail !== 0) event.preventDefault();
});
imageViewer.querySelector('button').addEventListener('click', () => imageViewer.close());
imageViewer.addEventListener('click', event => {
  if (event.target === imageViewer) imageViewer.close();
});

viewport.addEventListener('wheel', event => {
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
  zoomView(Math.exp(-event.deltaY * unit * .002), pointInView(event));
}, { passive: false });

const keyboardActions = {
  ArrowLeft: () => moveView(48, 0),
  ArrowRight: () => moveView(-48, 0),
  ArrowUp: () => moveView(0, 48),
  ArrowDown: () => moveView(0, -48),
  '+': () => zoomView(1.25),
  '=': () => zoomView(1.25),
  '-': () => zoomView(.8),
  Home: resetView
};
viewport.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(keyboardActions, event.key)) return;
  event.preventDefault();
  keyboardActions[event.key]();
});

controls.querySelector('[data-zoom="in"]').addEventListener('click', () => zoomView(1.25));
controls.querySelector('[data-zoom="out"]').addEventListener('click', () => zoomView(.8));
controls.querySelector('.home').addEventListener('click', resetView);
document.body.classList.add('canvas-ready');
viewport.tabIndex = 0;
controls.hidden = false;
resetView();
const layoutObserver = new ResizeObserver(() => {
  if (atHome) resetView();
});
layoutObserver.observe(viewport);
layoutObserver.observe(world);
