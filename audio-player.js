import { iconSvg } from './icons.js';
import { formatDurationAr } from './recitation-progress.js';

export const PLAYBACK_SPEEDS = Object.freeze([0.75, 1, 1.25, 1.5, 1.75, 2]);

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  return `${m}:${ss}`;
}

export function clampTime(target, duration) {
  const safeTarget = Number.isFinite(target) ? target : 0;
  if (!Number.isFinite(duration) || duration <= 0) return Math.max(0, safeTarget);
  return Math.max(0, Math.min(duration, safeTarget));
}

export function getBufferedPercent(audio) {
  if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return 0;
  const ranges = audio.buffered;
  if (!ranges || !ranges.length) return 0;
  const current = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  let end = 0;
  for (let i = 0; i < ranges.length; i++) {
    const start = ranges.start(i);
    const stop = ranges.end(i);
    if (start <= current + 0.5 && stop >= end) end = stop;
    else if (end === 0 && stop > end) end = stop;
  }
  return Math.max(0, Math.min(100, (end / audio.duration) * 100));
}

export function detectTrackKind(source = '', reciter = '') {
  if (source?.startsWith('./devotion-audio/')) return 'devotion';
  if (String(reciter).includes('جدي') || /grandfather-/i.test(String(source))) return 'family';
  return 'quran';
}

const SVG_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5L8 5.5Z"/></svg>';
const SVG_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>';
const SVG_SPINNER = '<svg class="ap-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 0 1 9 9"/></svg>';
const SVG_BACK10 = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><text x="12" y="15.2" text-anchor="middle" font-size="7.5" font-family="sans-serif" font-weight="700" fill="currentColor" stroke="none">10</text></svg>';
const SVG_FWD10 = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/><text x="12" y="15.2" text-anchor="middle" font-size="7.5" font-family="sans-serif" font-weight="700" fill="currentColor" stroke="none">10</text></svg>';
const SVG_VOL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const SVG_MUTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/></svg>';
const SVG_EXPAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>';
const SVG_COLLAPSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const SVG_RETRY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';

export function readSavedVolumeValue(raw) {
  if (raw === null || raw === undefined || raw === '') return 1;
  const v = Number(raw);
  if (Number.isFinite(v) && v >= 0 && v <= 1) return v;
  return 1;
}

const SVG_WARNING = '<svg class="ap-warn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>';

function readSavedVolume() {
  try {
    return readSavedVolumeValue(localStorage.getItem('ap-volume'));
  } catch {}
  return 1;
}

function saveVolume(v) {
  try { localStorage.setItem('ap-volume', String(v)); } catch {}
}

export function initAudioPlayer({ onStateChange, onEnded, onProgress } = {}) {
  const playerRoot = document.querySelector('#player');
  const audio = document.querySelector('#audio');
  if (!playerRoot || !audio) {
    return {
      playTrack() {}, togglePlayPause() {}, stop() {}, retry() {},
      seekBy() {}, setSpeed() {}, setExpanded() {},
      getState: () => ({ state: 'idle', source: null })
    };
  }

  let sourceToken = 0;
  let inBasmala = false;
  let practiceRange = null;
  let practiceTimer;
  const hasBasmalaIntro = source => /^(?:\.\/)?grandfather-(?:naml\.mp3|waqiah\.m4a|saffat\.m4a)$/.test(source);
  let pendingSeekTime = 0;
  let pendingSeekToken = -1;
  let lastSavedTimeMs = 0;
  let lastTriggerEl = null;
  let pushedSheetHistory = false;
  let speedMenuOpen = false;
  let isSeeking = false;
  let lockedScrollY = 0;
  let lastNonZeroVolume = 1;

  const store = {
    state: 'idle',
    source: null,
    title: '',
    reciter: '',
    kind: 'quran',
    currentTime: 0,
    duration: NaN,
    buffered: 0,
    volume: readSavedVolume(),
    muted: false,
    speed: 1,
    error: '',
    expanded: false
  };
  if (store.volume > 0) lastNonZeroVolume = store.volume;

  // Build custom UI safely while keeping the single existing #audio element inside DOM
  try {
    playerRoot.classList.add('ap-root', 'ap-enhanced');
    playerRoot.dataset.state = 'idle';
    audio.controls = false;
    audio.volume = store.volume;
    audio.playbackRate = 1;
    if ('preservesPitch' in audio) audio.preservesPitch = true;

    const customWrap = document.createElement('div');
    customWrap.className = 'ap-bar';
    customWrap.innerHTML = `
      <div class="ap-mini-progress" aria-hidden="true"><div class="ap-mini-progress-fill" id="ap-mini-fill"></div></div>
      <div class="ap-info" id="ap-info-trigger">
        <span class="ap-kind-icon" id="ap-kind-icon" aria-hidden="true">${iconSvg('mushaf')}</span>
        <div class="ap-meta">
          <strong id="audio-title" class="ap-title"></strong>
          <small id="ap-reciter" class="ap-reciter"></small>
          <button type="button" class="ap-practice" id="ap-practice" hidden></button>
        </div>
      </div>
      <div class="ap-center">
        <div class="ap-transport">
          <button type="button" class="ap-icon-btn ap-desktop-only" id="ap-back" aria-label="إرجاع ١٠ ثوانٍ">${SVG_BACK10}</button>
          <button type="button" class="ap-play-btn" id="ap-play" aria-label="تشغيل">${SVG_PLAY}</button>
          <button type="button" class="ap-icon-btn ap-desktop-only" id="ap-fwd" aria-label="تقديم ١٠ ثوانٍ">${SVG_FWD10}</button>
        </div>
        <div class="ap-progress-row ap-desktop-only" dir="ltr">
          <span class="ap-time" id="ap-cur">0:00</span>
          <div class="ap-slider-wrap">
            <div class="ap-buffered-bar" id="ap-buffered" aria-hidden="true"></div>
            <input type="range" class="ap-range" id="ap-seek" min="0" max="100" step="0.1" value="0" aria-label="موضع التشغيل">
          </div>
          <span class="ap-time" id="ap-dur">0:00</span>
        </div>
      </div>
      <div class="ap-actions">
        <div class="ap-speed-wrap ap-desktop-only">
          <button type="button" class="ap-speed-btn" id="ap-speed-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="ap-speed-menu" aria-label="سرعة التشغيل">1x</button>
          <div class="ap-speed-menu" id="ap-speed-menu" role="menu" hidden>
            ${PLAYBACK_SPEEDS.map(s => `<button type="button" role="menuitemradio" aria-checked="${s === 1}" data-speed="${s}">${s}x</button>`).join('')}
          </div>
        </div>
        <div class="ap-vol-wrap ap-desktop-only">
          <button type="button" class="ap-icon-btn" id="ap-mute" aria-label="كتم الصوت">${SVG_VOL}</button>
          <input type="range" class="ap-vol-range" id="ap-vol" min="0" max="1" step="0.05" value="${store.volume}" aria-label="مستوى الصوت" dir="ltr">
        </div>
        <button type="button" class="ap-icon-btn ap-mobile-only" id="ap-expand" aria-label="توسيع المشغل" aria-expanded="false" aria-controls="ap-sheet">${SVG_EXPAND}</button>
        <button type="button" class="ap-icon-btn ap-close-btn" id="stop-audio" aria-label="إغلاق التلاوة">${iconSvg('close')}</button>
      </div>
      <div class="ap-error-row" id="ap-error-row" hidden>
        <div class="ap-error-msg">${SVG_WARNING}<span id="audio-error" role="status"></span></div>
        <button type="button" class="ap-retry-btn" id="ap-retry">${SVG_RETRY}<span>إعادة المحاولة</span></button>
      </div>`;

    // Replace legacy visible children cleanly while preserving #audio
    [...playerRoot.childNodes].forEach(node => {
      if (node !== audio) node.remove();
    });
    playerRoot.prepend(customWrap);
    audio.classList.add('ap-native-hidden');

    // Create mobile expanded sheet & backdrop outside player bar
    const backdrop = document.createElement('div');
    backdrop.id = 'ap-backdrop';
    backdrop.className = 'player-backdrop';
    backdrop.hidden = true;

    const sheet = document.createElement('section');
    sheet.id = 'ap-sheet';
    sheet.className = 'player-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'ap-sheet-title');
    sheet.hidden = true;
    sheet.innerHTML = `
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="ap-sheet-head">
        <span class="ap-kind-icon ap-kind-lg" id="ap-sheet-icon" aria-hidden="true">${iconSvg('mushaf')}</span>
        <button type="button" class="ap-icon-btn" id="ap-collapse" aria-label="تصغير المشغل">${SVG_COLLAPSE}</button>
      </div>
      <div class="ap-sheet-meta">
        <h2 id="ap-sheet-title" class="ap-sheet-title"></h2>
        <p id="ap-sheet-reciter" class="ap-sheet-reciter"></p>
        <button type="button" class="ap-practice" id="ap-sheet-practice" hidden></button>
      </div>
      <div class="ap-sheet-progress" dir="ltr">
        <div class="ap-slider-wrap">
          <div class="ap-buffered-bar" id="ap-sheet-buffered" aria-hidden="true"></div>
          <input type="range" class="ap-range" id="ap-sheet-seek" min="0" max="100" step="0.1" value="0" aria-label="موضع التشغيل">
        </div>
        <div class="ap-sheet-times">
          <span class="ap-time" id="ap-sheet-cur">0:00</span>
          <span class="ap-time" id="ap-sheet-dur">0:00</span>
        </div>
      </div>
      <div class="ap-sheet-controls">
        <button type="button" class="ap-icon-btn ap-ctrl-lg" id="ap-sheet-back" aria-label="إرجاع ١٠ ثوانٍ">${SVG_BACK10}</button>
        <button type="button" class="ap-play-btn ap-play-lg" id="ap-sheet-play" aria-label="تشغيل">${SVG_PLAY}</button>
        <button type="button" class="ap-icon-btn ap-ctrl-lg" id="ap-sheet-fwd" aria-label="تقديم ١٠ ثوانٍ">${SVG_FWD10}</button>
      </div>
      <div class="ap-sheet-speed" aria-label="سرعة التشغيل">
        <span class="ap-sheet-speed-label">سرعة التشغيل</span>
        <div class="ap-speed-pills" id="ap-sheet-speeds">
          ${PLAYBACK_SPEEDS.map(s => `<button type="button" class="ap-speed-pill" aria-pressed="${s === 1}" data-speed="${s}" dir="ltr">${s}x</button>`).join('')}
        </div>
      </div>
      <div class="ap-sheet-error" id="ap-sheet-error-row" hidden>
        <div class="ap-error-msg">${SVG_WARNING}<span id="ap-sheet-error" role="status"></span></div>
        <button type="button" class="ap-retry-btn" id="ap-sheet-retry">${SVG_RETRY}<span>إعادة المحاولة</span></button>
      </div>`;

    document.body.append(backdrop, sheet);
  } catch {
    // Graceful fallback: keep native controls usable if custom UI setup fails
    audio.controls = true;
    audio.classList.remove('ap-native-hidden');
  }

  const q = id => document.getElementById(id);

  function renderPractice() {
    for (const id of ['ap-practice', 'ap-sheet-practice']) {
      const button = q(id);
      if (!button) continue;
      button.hidden = !practiceRange || practiceRange.count === 1;
      if (practiceRange) {
        const { pass, count } = practiceRange;
        button.textContent = `إلغاء التكرار · ${pass}/${count}`;
      }
    }
  }
  function cancelPractice() {
    clearTimeout(practiceTimer);
    practiceRange = null;
    renderPractice();
  }
  for (const id of ['ap-practice', 'ap-sheet-practice']) {
    q(id)?.addEventListener('click', event => {
      event.stopPropagation();
      cancelPractice();
    });
  }
  function finishPass() {
    clearTimeout(practiceTimer);
    const range = practiceRange;
    if (range.pass >= range.count) {
      cancelPractice();
      audio.pause();
      // Keep the stopped playhead inside the selected verse at joined boundaries.
      if (!audio.ended && audio.currentTime >= range.end) {
        audio.currentTime = Math.max(range.start, range.end - 0.025);
      }
      store.state = audio.ended ? 'ended' : 'paused';
      renderUI();
      emit();
      return;
    }
    range.pass++;
    renderPractice();
    audio.currentTime = range.start;
    if (audio.paused) togglePlayPause();
  }
  function watchPractice() {
    clearTimeout(practiceTimer);
    if (!practiceRange || inBasmala || audio.paused || audio.seeking || audio.ended || hasPendingInitialResume()) return;
    const remaining = practiceRange.end - audio.currentTime;
    if (remaining <= 0) return finishPass();
    practiceTimer = setTimeout(watchPractice, Math.max(12, remaining * 1000 / audio.playbackRate));
  }

  function emit() {
    onStateChange?.({ ...store });
  }

  function renderIconState() {
    const html = store.state === 'loading' || store.state === 'buffering'
      ? SVG_SPINNER
      : store.state === 'playing'
        ? SVG_PAUSE
        : SVG_PLAY;
    const label = store.state === 'playing'
      ? 'إيقاف مؤقت'
      : store.state === 'loading' || store.state === 'buffering'
        ? 'جارٍ التحميل…'
        : store.state === 'ended'
          ? 'إعادة التشغيل'
          : 'تشغيل';
    for (const id of ['ap-play', 'ap-sheet-play']) {
      const btn = q(id);
      if (btn) {
        btn.innerHTML = html;
        btn.setAttribute('aria-label', label);
      }
    }
  }

  function renderTimeOnly() {
    const cur = store.currentTime;
    const dur = store.duration;
    const pct = Number.isFinite(dur) && dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
    const buf = store.buffered;

    const curText = formatTime(cur);
    const durText = Number.isFinite(dur) && dur > 0 ? formatTime(dur) : '--:--';
    const curEl = q('ap-cur');
    const durEl = q('ap-dur');
    const sCurEl = q('ap-sheet-cur');
    const sDurEl = q('ap-sheet-dur');
    if (curEl) curEl.textContent = curText;
    if (durEl) durEl.textContent = durText;
    if (sCurEl) sCurEl.textContent = curText;
    if (sDurEl) sDurEl.textContent = durText;

    const miniFill = q('ap-mini-fill');
    if (miniFill) miniFill.style.width = `${pct}%`;

    if (store.source && store.source.startsWith('./')) {
      const file = store.source.slice(2);
      const cardBar = document.querySelector(`[data-rec-progress="${file}"]`);
      if (cardBar) cardBar.style.width = `${pct}%`;
      const contPanel = document.getElementById('rec-continue-panel');
      if (contPanel && !contPanel.hidden && contPanel.dataset.activeFile === file) {
        const contBar = document.getElementById('rec-continue-fill');
        if (contBar) contBar.style.width = `${pct}%`;
        const contCur = document.getElementById('rec-continue-cur');
        if (contCur) contCur.textContent = formatDurationAr(cur);
        const contRem = document.getElementById('rec-continue-rem');
        if (contRem && Number.isFinite(dur) && dur > 0) {
          contRem.textContent = formatDurationAr(Math.max(0, dur - cur));
        }
      }
    }

    for (const id of ['ap-buffered', 'ap-sheet-buffered']) {
      const el = q(id);
      if (el) el.style.width = `${buf}%`;
    }

    if (!isSeeking) {
      const seekable = Number.isFinite(dur) && dur > 0;
      for (const id of ['ap-seek', 'ap-sheet-seek']) {
        const sl = q(id);
        if (sl) {
          sl.disabled = !seekable;
          sl.value = String(pct);
          sl.style.setProperty('--ap-progress', `${pct}%`);
        }
      }
    }
  }

  function renderUI() {
    playerRoot.dataset.state = store.state;
    const active = store.state !== 'idle' && Boolean(store.source);
    playerRoot.hidden = !active;

    const kindMarkup = iconSvg(store.kind === 'family' ? 'mic' : 'mushaf');
    const k1 = q('ap-kind-icon');
    const k2 = q('ap-sheet-icon');
    if (k1) k1.innerHTML = kindMarkup;
    if (k2) k2.innerHTML = kindMarkup;

    for (const id of ['audio-title', 'ap-sheet-title']) {
      const el = q(id);
      if (el) el.textContent = inBasmala ? 'البسملة · ' + store.title : store.title;
    }
    for (const id of ['ap-reciter', 'ap-sheet-reciter']) {
      const el = q(id);
      if (el) el.textContent = store.reciter;
    }

    const showErr = store.state === 'error' && Boolean(store.error);
    const e1 = q('ap-error-row');
    const e2 = q('ap-sheet-error-row');
    if (e1) e1.hidden = !showErr;
    if (e2) e2.hidden = !showErr;
    const et1 = q('audio-error');
    const et2 = q('ap-sheet-error');
    if (et1) et1.textContent = showErr ? store.error : '';
    if (et2) et2.textContent = showErr ? store.error : '';

    const muteBtn = q('ap-mute');
    if (muteBtn) {
      const isMuted = store.muted || store.volume === 0;
      muteBtn.innerHTML = isMuted ? SVG_MUTE : SVG_VOL;
      muteBtn.setAttribute('aria-label', isMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت');
    }
    const volSlider = q('ap-vol');
    if (volSlider) volSlider.value = String(store.muted ? 0 : store.volume);

    const speedBtn = q('ap-speed-btn');
    if (speedBtn) speedBtn.textContent = `${store.speed}x`;
    document.querySelectorAll('#ap-speed-menu [data-speed]').forEach(b => {
      b.setAttribute('aria-checked', String(Number(b.dataset.speed) === store.speed));
    });
    document.querySelectorAll('#ap-sheet-speeds [data-speed]').forEach(b => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === store.speed));
    });

    const expandBtn = q('ap-expand');
    if (expandBtn) expandBtn.setAttribute('aria-expanded', String(store.expanded));

    renderIconState();
    renderTimeOnly();
  }

  function setSpeedMenu(open, { restoreFocus = false } = {}) {
    const menu = q('ap-speed-menu');
    const btn = q('ap-speed-btn');
    if (!menu || !btn) return;
    speedMenuOpen = Boolean(open);
    menu.hidden = !speedMenuOpen;
    btn.setAttribute('aria-expanded', String(speedMenuOpen));
    if (!speedMenuOpen && restoreFocus) btn.focus();
  }

  function lockScroll() {
    if (document.body.classList.contains('sheet-scroll-lock')) return;
    lockedScrollY = window.scrollY;
    document.body.style.top = `-${lockedScrollY}px`;
    document.body.classList.add('sheet-scroll-lock');
  }

  function unlockScroll() {
    if (!document.body.classList.contains('sheet-scroll-lock')) return;
    document.body.classList.remove('sheet-scroll-lock');
    document.body.style.top = '';
    window.scrollTo(0, lockedScrollY);
  }

  function setExpanded(open, { restoreFocus = false, fromPopState = false } = {}) {
    const sheet = q('ap-sheet');
    const backdrop = q('ap-backdrop');
    if (!sheet || !backdrop) return;
    const next = Boolean(open) && store.state !== 'idle';
    if (next === store.expanded) return;

    store.expanded = next;
    sheet.hidden = !next;
    backdrop.hidden = !next;

    if (next) {
      // Ensure More navigation sheet closes so sheets never overlap
      document.dispatchEvent(new CustomEvent('sadaqah:player-sheet-open'));
      lastTriggerEl = document.activeElement instanceof HTMLElement ? document.activeElement : q('ap-expand');
      lockScroll();
      if (!fromPopState && !history.state?.playerSheet) {
        history.pushState({ ...(history.state || {}), playerSheet: true }, '');
        pushedSheetHistory = true;
      }
      requestAnimationFrame(() => q('ap-collapse')?.focus());
    } else {
      unlockScroll();
      if (pushedSheetHistory && !fromPopState && history.state?.playerSheet) {
        pushedSheetHistory = false;
        history.back();
      } else {
        pushedSheetHistory = false;
      }
      if (restoreFocus) (lastTriggerEl || q('ap-expand'))?.focus();
    }
    renderUI();
    emit();
  }

  function setSpeed(rate) {
    const next = PLAYBACK_SPEEDS.includes(Number(rate)) ? Number(rate) : 1;
    store.speed = next;
    audio.playbackRate = next;
    if ('preservesPitch' in audio) audio.preservesPitch = true;
    setSpeedMenu(false);
    renderUI();
    emit();
  }

  function seekBy(delta) {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const next = clampTime(audio.currentTime + delta, audio.duration);
    audio.currentTime = next;
    store.currentTime = next;
    renderTimeOnly();
  }

  function hasPendingInitialResume() {
    return pendingSeekToken === sourceToken && pendingSeekTime > 0;
  }

  function emitProgress(reason, { currentTime = audio.currentTime, duration = store.duration, completed = false } = {}) {
    if (inBasmala) return;
    if (!store.source) return;
    if (hasPendingInitialResume()) return;
    if (!completed && (!Number.isFinite(currentTime) || audio.ended || store.state === 'ended')) return;
    onProgress?.({ source: store.source, currentTime, duration, completed, reason });
  }

  function playTrack(source, title, reciter, { initialTime = 0, forceRestart = false, skipIntro = false, intro = '', practice = null } = {}) {
    if (!source) return;
    const isSame = store.source === source;
    const safeInitial = !forceRestart && Number.isFinite(initialTime) && initialTime > 0 ? initialTime : 0;
    cancelPractice();
    if (practice && practice.end > safeInitial && Number.isInteger(practice.count) && practice.count >= 1) {
      practiceRange = { start: safeInitial, end: practice.end, count: practice.count, pass: 1 };
      renderPractice();
    }
    const restartIntro = hasBasmalaIntro(source) && (forceRestart || store.state === 'ended');
    if (!isSame || restartIntro || intro || (inBasmala && (safeInitial > 0 || forceRestart))) {
      // Flush outgoing source progress before switching (never overwrite ended completion or pending resume seek!)
      emitProgress('switch');
      sourceToken += 1;
      pendingSeekTime = safeInitial;
      pendingSeekToken = safeInitial > 0 ? sourceToken : -1;
      store.source = source;
      store.title = title || '';
      store.reciter = reciter || '';
      store.kind = detectTrackKind(source, reciter);
      store.currentTime = safeInitial;
      store.duration = NaN;
      store.buffered = 0;
      store.error = '';
      store.state = 'loading';
      inBasmala = Boolean(intro) || (!skipIntro && safeInitial === 0 && hasBasmalaIntro(source));
      audio.src = inBasmala ? (intro || './basmala.wav') : source;
      audio.playbackRate = store.speed;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
    } else {
      store.title = title || store.title;
      store.reciter = reciter || store.reciter;
      store.error = '';
      if (forceRestart) {
        pendingSeekTime = 0;
        pendingSeekToken = -1;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = 0;
        }
        store.currentTime = 0;
      } else if (safeInitial > 0) {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = clampTime(safeInitial, audio.duration);
          store.currentTime = audio.currentTime;
        } else {
          pendingSeekTime = safeInitial;
          pendingSeekToken = sourceToken;
        }
      } else if (store.state === 'ended') {
        pendingSeekTime = 0;
        pendingSeekToken = -1;
        audio.currentTime = 0;
        store.currentTime = 0;
      }
      store.state = 'loading';
    }
    renderUI();
    emit();

    const myToken = sourceToken;
    audio.play().catch(error => {
      if (myToken !== sourceToken) return;
      if (error.name !== 'AbortError') {
        store.state = 'error';
        store.error = 'تعذّر تشغيل التسجيل. تحقّق من الاتصال وأعد المحاولة.';
        renderUI();
        emit();
      }
    });
  }

  function togglePlayPause() {
    if (!store.source) return;
    if (audio.ended && !inBasmala && hasBasmalaIntro(store.source)) {
      playTrack(store.source, store.title, store.reciter, { forceRestart: true });
      return;
    }
    if (!audio.paused && !audio.ended) {
      audio.pause();
      return;
    }
    const myToken = sourceToken;
    store.error = '';
    store.state = 'loading';
    if (audio.ended) audio.currentTime = 0;
    renderUI();
    emit();
    audio.play().catch(error => {
      if (myToken !== sourceToken) return;
      if (error.name !== 'AbortError') {
        store.state = 'error';
        store.error = 'تعذّر تشغيل التسجيل. تحقّق من الاتصال وأعد المحاولة.';
        renderUI();
        emit();
      }
    });
  }

  function retry() {
    if (!store.source) return;
    const resumeAt = inBasmala ? pendingSeekTime : 0;
    inBasmala = false;
    store.currentTime = resumeAt;
    store.duration = NaN;
    const src = store.source;
    const t = store.title;
    const r = store.reciter;
    sourceToken += 1;
    pendingSeekTime = resumeAt;
    pendingSeekToken = resumeAt > 0 ? sourceToken : -1;
    store.error = '';
    store.state = 'loading';
    audio.src = src;
    audio.load();
    audio.playbackRate = store.speed;
    renderUI();
    emit();
    const myToken = sourceToken;
    audio.play().catch(error => {
      if (myToken !== sourceToken) return;
      if (error.name !== 'AbortError') {
        store.state = 'error';
        store.error = 'تعذّر تشغيل التسجيل. تحقّق من الاتصال وأعد المحاولة.';
        renderUI();
        emit();
      }
    });
  }

  function stop() {
    cancelPractice();
    emitProgress('stop');
    inBasmala = false;
    sourceToken += 1;
    pendingSeekTime = 0;
    pendingSeekToken = -1;
    setSpeedMenu(false);
    if (store.expanded) setExpanded(false);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    store.state = 'idle';
    store.source = null;
    store.title = '';
    store.reciter = '';
    store.currentTime = 0;
    store.duration = NaN;
    store.buffered = 0;
    store.error = '';
    renderUI();
    emit();
  }

  // Bind single set of media listeners guarded by active source
  const bindToken = fn => () => {
    if (!store.source) return;
    fn();
  };

  audio.addEventListener('loadedmetadata', bindToken(() => {
    store.duration = Number.isFinite(audio.duration) ? audio.duration : NaN;
    if (!inBasmala && pendingSeekToken === sourceToken && pendingSeekTime > 0 && Number.isFinite(audio.duration) && audio.duration > 0) {
      const target = clampTime(pendingSeekTime, audio.duration);
      audio.currentTime = target;
      store.currentTime = target;
      pendingSeekTime = 0;
      pendingSeekToken = -1;
    }
    store.buffered = getBufferedPercent(audio);
    renderTimeOnly();
  }));
  audio.addEventListener('durationchange', bindToken(() => {
    store.duration = Number.isFinite(audio.duration) ? audio.duration : NaN;
    renderTimeOnly();
  }));
  audio.addEventListener('timeupdate', bindToken(() => {
    watchPractice();
    store.currentTime = audio.currentTime;
    store.buffered = getBufferedPercent(audio);
    renderTimeOnly();
    const now = Date.now();
    if (!audio.paused && !audio.ended && now - lastSavedTimeMs >= 3000) {
      lastSavedTimeMs = now;
      emitProgress('tick');
    }
  }));
  audio.addEventListener('seeked', bindToken(() => {
    if (practiceRange && !inBasmala && (audio.currentTime < practiceRange.start - 0.05 || audio.currentTime > practiceRange.end + 0.05)) {
      cancelPractice();
    }
    watchPractice();
    store.currentTime = audio.currentTime;
    renderTimeOnly();
    emitProgress('seek');
  }));
  audio.addEventListener('progress', bindToken(() => {
    store.buffered = getBufferedPercent(audio);
    renderTimeOnly();
  }));
  audio.addEventListener('waiting', bindToken(() => {
    if (!audio.paused) {
      store.state = 'buffering';
      renderIconState();
      playerRoot.dataset.state = 'buffering';
      emit();
    }
  }));
  audio.addEventListener('stalled', bindToken(() => {
    if (!audio.paused && audio.readyState < 3) {
      store.state = 'buffering';
      renderIconState();
      playerRoot.dataset.state = 'buffering';
      emit();
    }
  }));
  audio.addEventListener('playing', bindToken(() => {
    watchPractice();
    store.state = 'playing';
    store.error = '';
    renderUI();
    emit();
  }));
  audio.addEventListener('pause', bindToken(() => {
    clearTimeout(practiceTimer);
    if (!audio.ended && store.state !== 'error' && store.state !== 'idle') {
      store.state = 'paused';
      renderUI();
      emit();
      emitProgress('pause');
    }
  }));
  audio.addEventListener('ended', bindToken(() => {
    // Start the original track without completing it or advancing the playlist.
    if (inBasmala) return retry();
    if (practiceRange) return finishPass();
    store.state = 'ended';
    renderUI();
    emit();
    emitProgress('ended', { currentTime: audio.duration || audio.currentTime, completed: true });
    onEnded?.({ source: store.source, title: store.title, reciter: store.reciter, kind: store.kind });
  }));
  audio.addEventListener('error', bindToken(() => {
    if (inBasmala) return retry();
    cancelPractice();
    store.state = 'error';
    store.error = 'تعذّر تحميل التلاوة. تحقّق من اتصال الإنترنت ثم أعد المحاولة.';
    renderUI();
    emit();
  }));
  audio.addEventListener('volumechange', () => {
    store.volume = audio.volume;
    store.muted = audio.muted;
    const muteBtn = q('ap-mute');
    if (muteBtn) {
      const m = store.muted || store.volume === 0;
      muteBtn.innerHTML = m ? SVG_MUTE : SVG_VOL;
      muteBtn.setAttribute('aria-label', m ? 'إلغاء كتم الصوت' : 'كتم الصوت');
    }
  });
  audio.addEventListener('ratechange', () => {
    watchPractice();
    store.speed = audio.playbackRate;
    const btn = q('ap-speed-btn');
    if (btn) btn.textContent = `${store.speed}x`;
  });

  // Wire custom controls
  q('ap-play')?.addEventListener('click', togglePlayPause);
  q('ap-sheet-play')?.addEventListener('click', togglePlayPause);
  q('ap-back')?.addEventListener('click', () => seekBy(-10));
  q('ap-sheet-back')?.addEventListener('click', () => seekBy(-10));
  q('ap-fwd')?.addEventListener('click', () => seekBy(10));
  q('ap-sheet-fwd')?.addEventListener('click', () => seekBy(10));
  q('stop-audio')?.addEventListener('click', stop);
  q('ap-retry')?.addEventListener('click', retry);
  q('ap-sheet-retry')?.addEventListener('click', retry);
  q('ap-expand')?.addEventListener('click', () => setExpanded(true));
  q('ap-collapse')?.addEventListener('click', () => setExpanded(false, { restoreFocus: true }));
  q('ap-backdrop')?.addEventListener('click', () => setExpanded(false, { restoreFocus: true }));
  q('ap-info-trigger')?.addEventListener('click', () => {
    if (window.innerWidth < 900 && store.state !== 'idle') setExpanded(true);
  });

  // Seek sliders
  for (const id of ['ap-seek', 'ap-sheet-seek']) {
    const sl = q(id);
    if (!sl) continue;
    sl.addEventListener('input', () => {
      isSeeking = true;
      const pct = Number(sl.value);
      sl.style.setProperty('--ap-progress', `${pct}%`);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const preview = (pct / 100) * audio.duration;
        const txt = formatTime(preview);
        if (q('ap-cur')) q('ap-cur').textContent = txt;
        if (q('ap-sheet-cur')) q('ap-sheet-cur').textContent = txt;
      }
    });
    sl.addEventListener('change', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const next = clampTime((Number(sl.value) / 100) * audio.duration, audio.duration);
        audio.currentTime = next;
        store.currentTime = next;
      }
      isSeeking = false;
      renderTimeOnly();
    });
  }

  // Volume & Mute (restores previous non-zero volume on unmute)
  q('ap-mute')?.addEventListener('click', () => {
    const currentlyMuted = audio.muted || audio.volume === 0;
    if (currentlyMuted) {
      audio.muted = false;
      if (audio.volume === 0) {
        audio.volume = lastNonZeroVolume > 0 ? lastNonZeroVolume : 1;
        saveVolume(audio.volume);
      }
    } else {
      if (audio.volume > 0) lastNonZeroVolume = audio.volume;
      audio.muted = true;
    }
    store.volume = audio.volume;
    store.muted = audio.muted;
    renderUI();
  });
  q('ap-vol')?.addEventListener('input', event => {
    const v = Math.max(0, Math.min(1, Number(event.target.value)));
    audio.volume = v;
    audio.muted = v === 0;
    if (v > 0) lastNonZeroVolume = v;
    store.volume = v;
    store.muted = audio.muted;
    saveVolume(v);
    const muteBtn = q('ap-mute');
    if (muteBtn) {
      const m = store.muted || store.volume === 0;
      muteBtn.innerHTML = m ? SVG_MUTE : SVG_VOL;
      muteBtn.setAttribute('aria-label', m ? 'إلغاء كتم الصوت' : 'كتم الصوت');
    }
  });

  // Speed selector (desktop dropdown + mobile pills)
  q('ap-speed-btn')?.addEventListener('click', () => setSpeedMenu(!speedMenuOpen));
  q('ap-speed-menu')?.addEventListener('click', event => {
    const btn = event.target.closest('[data-speed]');
    if (btn) setSpeed(Number(btn.dataset.speed));
  });
  q('ap-sheet-speeds')?.addEventListener('click', event => {
    const btn = event.target.closest('[data-speed]');
    if (btn) setSpeed(Number(btn.dataset.speed));
  });

  // Outside click / Escape / Back / Resize / Nav sheet coordination
  document.addEventListener('click', event => {
    if (speedMenuOpen && !event.target.closest('.ap-speed-wrap')) {
      setSpeedMenu(false);
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (speedMenuOpen) setSpeedMenu(false, { restoreFocus: true });
      if (store.expanded) setExpanded(false, { restoreFocus: true });
    }
  });
  window.addEventListener('popstate', () => {
    if (store.expanded && !history.state?.playerSheet) {
      pushedSheetHistory = false;
      setExpanded(false, { restoreFocus: true, fromPopState: true });
    }
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth >= 900 && store.expanded) setExpanded(false);
  }, { passive: true });
  document.addEventListener('sadaqah:nav-sheet-open', () => {
    if (store.expanded) setExpanded(false);
  });

  window.addEventListener('pagehide', () => {
    emitProgress('pagehide');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) emitProgress('hidden');
  });

  return {
    playTrack,
    togglePlayPause,
    seekBy,
    setSpeed,
    setExpanded,
    retry,
    stop,
    getState: () => ({ ...store, inBasmala })
  };
}
