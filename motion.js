const menu = document.querySelector('.menu');
const navigation = document.getElementById('navigation');
const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
document.documentElement.classList.add('js');
menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true');
});
navigation.addEventListener('click', closeMenu);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});

// Use the credited crystal structure if the embedded 3D replay cannot render.
const replay = document.querySelector('.preview iframe');
function checkReplay() {
  const warning = replay.contentDocument?.getElementById('error');
  if (warning && !warning.hidden) {
    replay.remove();
    document.querySelector('.readout').hidden = true;
    document.getElementById('static-view').hidden = false;
  }
}
replay.addEventListener('load', checkReplay);
checkReplay();

// Aligned frames from the first Full run. Times are in microseconds.
const sampleTimes = [
  0.78000156, 1.55900312, 2.33800468, 3.11700623, 3.89700779, 4.67600935,
  5.45501091, 6.23401247, 7.01301403, 7.79301559, 8.57201714, 9.3510187
];
const fps = 24;
const movie = document.querySelector('#kras');
const controls = document.querySelector('.controls');
const toggle = document.querySelector('#play');
const position = document.querySelector('#position');
const clock = document.querySelector('#time');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const last = Number(position.max);
let animation = 0;
let pendingFrame = null;
let allowPlay = !reduced.matches && !navigator.connection?.saveData;
let inView = false;

function display(frame) {
  const segment = Math.min(Math.floor(frame / fps), sampleTimes.length - 2);
  const fraction = frame / fps - segment;
  const time = sampleTimes[segment] + fraction * (sampleTimes[segment + 1] - sampleTimes[segment]);
  position.value = frame;
  position.style.setProperty('--played', (frame / last * 100) + '%');
  position.setAttribute('aria-valuetext', time.toFixed(2) + ' microseconds');
  clock.textContent = time.toFixed(2) + ' μs';
}

function follow() {
  const offset = Math.min(2 * last, Math.floor(movie.currentTime * fps + 0.001));
  const frame = last - Math.abs(offset - last);
  if (frame !== position.valueAsNumber && pendingFrame === null) display(frame);
  if (!movie.paused) animation = requestAnimationFrame(follow);
}

function updateButton() {
  toggle.textContent = movie.paused ? 'Play' : 'Pause';
  toggle.classList.toggle('playing', !movie.paused);
  cancelAnimationFrame(animation);
  if (!movie.paused) follow();
}

function syncPlayback() {
  if (allowPlay && inView && !document.hidden) {
    movie.play().catch(() => updateButton());
  } else {
    movie.pause();
  }
}

function seek() {
  if (pendingFrame === null || !movie.readyState) return;
  movie.currentTime = pendingFrame / fps;
  pendingFrame = null;
}

movie.addEventListener('play', updateButton);
movie.addEventListener('pause', updateButton);
movie.addEventListener('loadedmetadata', seek);
toggle.addEventListener('click', () => {
  allowPlay = movie.paused;
  syncPlayback();
});
position.addEventListener('input', () => {
  allowPlay = false;
  movie.pause();
  pendingFrame = position.valueAsNumber;
  display(pendingFrame);
  if (!movie.readyState && movie.preload === 'none') {
    movie.preload = 'auto';
    movie.load();
  }
  seek();
});
document.addEventListener('visibilitychange', syncPlayback);
reduced.addEventListener('change', () => {
  if (reduced.matches) {
    allowPlay = false;
    syncPlayback();
  }
});
function fallback() {
  allowPlay = false;
  controls.hidden = true;
  movie.controls = true;
}
movie.addEventListener('error', fallback);
if (!movie.error && 'IntersectionObserver' in window) {
  movie.controls = false;
  controls.hidden = false;
  display(0);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncPlayback();
  }).observe(movie);
}
