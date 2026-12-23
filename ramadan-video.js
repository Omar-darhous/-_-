import {
  MIN_RESUME_SECONDS,
  validateProgressEntry,
  isResumableProgress,
  computeRemainingSec,
  formatDurationAr,
  shouldShowCompletedBadge
} from './recitation-progress.js';
import {
  PLAYBACK_SPEEDS,
  clampTime,
  getBufferedPercent,
  readSavedVolumeValue
} from './audio-player.js';

export const VIDEO_PROGRESS_KEY = 'ramadan-video-progress-v1';
export const VIDEO_VOLUME_KEY = 'ramadan-video-volume-v1';
export const VIDEO_SPEED_KEY = 'ramadan-video-speed-v1';
export const RAMADAN_VIDEO_DURATION = 727.38585;

const SVG_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5L8 5.5Z"/></svg>';
const SVG_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>';
const SVG_REPLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
const SVG_SPINNER = '<svg class="rv-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 0 1 9 9"/></svg>';
const SVG_BACK10 = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><text x="12" y="15.2" text-anchor="middle" font-size="7.5" font-family="sans-serif" font-weight="700" fill="currentColor" stroke="none">10</text></svg>';
const SVG_FWD10 = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/><text x="12" y="15.2" text-anchor="middle" font-size="7.5" font-family="sans-serif" font-weight="700" fill="currentColor" stroke="none">10</text></svg>';
const SVG_VOL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const SVG_MUTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/></svg>';
const SVG_FS_ENTER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
const SVG_FS_EXIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/></svg>';
const SVG_PIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><rect x="11.5" y="11.5" width="7" height="5" rx="1" fill="currentColor" stroke="none"/></svg>';
const SVG_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.8-4.9"/></svg>';

function defaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readSavedVideoVolume(raw) {
  return readSavedVolumeValue(raw);
}

export function readSavedVideoSpeed(raw) {
  const num = Number(raw);
  return PLAYBACK_SPEEDS.includes(num) ? num : 1;
}

export function loadVideoProgress(storage = defaultStorage()) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(VIDEO_PROGRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validateProgressEntry(parsed);
  } catch {
    return null;
  }
}

export function saveVideoProgress(entry, storage = defaultStorage()) {
  if (!storage) return false;
  const valid = validateProgressEntry(entry);
  if (!valid) return false;
  try {
    storage.setItem(VIDEO_PROGRESS_KEY, JSON.stringify(valid));
    return true;
  } catch {
    return false;
  }
}

export function isResumableVideoProgress(entry, fallbackDuration = RAMADAN_VIDEO_DURATION) {
  return isResumableProgress(entry, fallbackDuration > 0 ? fallbackDuration : RAMADAN_VIDEO_DURATION);
}

export function buildVideoProgressEntry({
  currentTime = 0,
  duration = RAMADAN_VIDEO_DURATION,
  completed = false,
  prevEntry = null,
  now = Date.now()
} = {}) {
  const dur = Number.isFinite(duration) && duration > 0 ? duration : RAMADAN_VIDEO_DURATION;
  const cur = completed ? dur : clampTime(currentTime, dur);
  const everCompleted = Boolean(prevEntry?.everCompleted || prevEntry?.completed || completed);
  return validateProgressEntry({
    currentTime: cur,
    duration: dur,
    updatedAt: now,
    completed: Boolean(completed),
    everCompleted
  });
}

export function computeVideoResumeText(entry, fallbackDuration = RAMADAN_VIDEO_DURATION) {
  const dur = entry?.duration > 0 ? entry.duration : (fallbackDuration > 0 ? fallbackDuration : RAMADAN_VIDEO_DURATION);
  const cur = Math.max(0, Math.min(dur, Number(entry?.currentTime) || 0));
  const rem = computeRemainingSec({ currentTime: cur, duration: dur }, dur);
  const percent = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
  return {
    elapsed: formatDurationAr(cur),
    total: formatDurationAr(dur),
    remaining: formatDurationAr(rem),
    percent
  };
}

function readVol(storage) {
  try {
    return storage ? readSavedVideoVolume(storage.getItem(VIDEO_VOLUME_KEY)) : 1;
  } catch {
    return 1;
  }
}

function writeVol(storage, value) {
  try {
    if (storage) storage.setItem(VIDEO_VOLUME_KEY, String(value));
  } catch {}
}

function readSpeed(storage) {
  try {
    return storage ? readSavedVideoSpeed(storage.getItem(VIDEO_SPEED_KEY)) : 1;
  } catch {
    return 1;
  }
}

function writeSpeed(storage, value) {
  try {
    if (storage && PLAYBACK_SPEEDS.includes(value)) storage.setItem(VIDEO_SPEED_KEY, String(value));
  } catch {}
}

function formatSpeedLabel(rate) {
  return `${rate}×`;
}

export function initRamadanVideoPlayer({
  videoSrc = './grandfather-ramadan.mp4',
  posterSrc = './ramadan-video-poster.webp',
  storage = defaultStorage()
} = {}) {
  const hero = document.querySelector('#ramadan-hero');
  const heroArt = document.querySelector('#ramadan-hero-art');
  const theater = document.querySelector('#ramadan-theater');
  const frame = document.querySelector('#ramadan-video-frame');
  const video = document.querySelector('#ramadan-video');
  const overlay = document.querySelector('#ramadan-poster-overlay');
  const overlayBtn = document.querySelector('#ramadan-play-overlay');
  const fallbackLabel = document.querySelector('#ramadan-fallback-label');
  const startBtn = document.querySelector('#ramadan-start-btn');
  const statusText = document.querySelector('#ramadan-status-text');
  const resumePanel = document.querySelector('#ramadan-resume-panel');
  const completedBadge = document.querySelector('#ramadan-completed-badge');

  if (!video || !frame || !startBtn) {
    return { dispose() {}, recoverPoster() {}, getState: () => ({ state: 'idle' }) };
  }

  let disposed = false;
  let hasStarted = false;
  let state = 'idle';
  let isScrubbing = false;
  let scrubValue = 0;
  let activeScrubPointerId = null;
  let scrubCommitted = false;
  let speedMenuOpen = false;
  let controlsVisible = true;
  let hideTimer = null;
  let lastSaveMs = 0;
  let pendingSeekTime = null;
  let seekRequestId = 0;
  let lastNonZeroVolume = 1;
  let posterRetries = 0;
  let onlineRecoveries = 0;
  let posterFailed = false;
  let lastTouchTs = 0;
  let lastFocusWasKeyboard = false;

  let savedProgress = loadVideoProgress(storage);
  let lastValidTime = isResumableVideoProgress(savedProgress, RAMADAN_VIDEO_DURATION)
    ? savedProgress.currentTime
    : 0;
  let lastErrorReqId = -1;
  let volume = readVol(storage);
  if (volume > 0) lastNonZeroVolume = volume;
  let speed = readSpeed(storage);

  const pipSupported = Boolean(
    document.pictureInPictureEnabled &&
    typeof video.requestPictureInPicture === 'function' &&
    !video.disablePictureInPicture
  );
  const fsSupported = Boolean(
    document.fullscreenEnabled ||
    document.webkitFullscreenEnabled ||
    typeof frame.requestFullscreen === 'function' ||
    typeof frame.webkitRequestFullscreen === 'function' ||
    typeof video.webkitEnterFullscreen === 'function'
  );

  // Build custom UI inside try/catch so initialization failures cleanly fall back to native controls
  let controlsRoot = null;
  let centerControls = null;
  let speedMenu = null;
  let btnPlay = null;
  let btnBack10 = null;
  let btnFwd10 = null;
  let btnCenterPlay = null;
  let btnCenterBack = null;
  let btnCenterFwd = null;
  let seekInput = null;
  let playedBar = null;
  let bufferedBar = null;
  let timeDisplay = null;
  let timeElapsedEl = null;
  let timeDurEl = null;
  let btnMute = null;
  let volInput = null;
  let btnSpeed = null;
  let btnPip = null;
  let btnFs = null;
  let speedButtons = [];

  try {
    frame.classList.add('rv-enhanced');
    video.controls = false;
    video.playsInline = true;
    video.volume = volume;
    video.muted = volume === 0;
    video.playbackRate = speed;
    if ('preservesPitch' in video) video.preservesPitch = true;

    centerControls = document.createElement('div');
    centerControls.className = 'rv-center-controls';
    centerControls.setAttribute('dir', 'ltr');
    centerControls.innerHTML = `
      <button type="button" class="rv-center-btn rv-center-skip" data-rv-back10 aria-label="تقديم للخلف ١٠ ثوانٍ">${SVG_BACK10}</button>
      <button type="button" class="rv-center-btn rv-center-play" data-rv-play aria-label="تشغيل الفيديو">${SVG_PLAY}</button>
      <button type="button" class="rv-center-btn rv-center-skip" data-rv-fwd10 aria-label="تقديم للأمام ١٠ ثوانٍ">${SVG_FWD10}</button>
    `;

    controlsRoot = document.createElement('div');
    controlsRoot.className = 'rv-controls';
    controlsRoot.id = 'rv-controls';
    controlsRoot.setAttribute('dir', 'ltr');
    controlsRoot.setAttribute('role', 'group');
    controlsRoot.setAttribute('aria-label', 'أدوات التحكم في الفيديو');
    controlsRoot.innerHTML = `
      <div class="rv-timeline-wrap">
        <div class="rv-timeline-track" aria-hidden="true">
          <div class="rv-buffered" id="rv-buffered"></div>
          <div class="rv-played" id="rv-played"></div>
        </div>
        <input id="rv-seek" class="rv-seek" type="range" min="0" max="${Math.floor(RAMADAN_VIDEO_DURATION)}" step="0.1" value="0" aria-label="شريط تقدم الفيديو">
      </div>
      <div class="rv-bar">
        <div class="rv-bar-left">
          <button type="button" class="rv-btn" data-rv-play aria-label="تشغيل الفيديو">${SVG_PLAY}</button>
          <button type="button" class="rv-btn rv-hide-xs" data-rv-back10 aria-label="الرجوع ١٠ ثوانٍ">${SVG_BACK10}</button>
          <button type="button" class="rv-btn rv-hide-xs" data-rv-fwd10 aria-label="التقديم ١٠ ثوانٍ">${SVG_FWD10}</button>
          <button type="button" class="rv-btn" id="rv-mute" aria-label="كتم الصوت">${video.muted ? SVG_MUTE : SVG_VOL}</button>
          <input id="rv-volume" class="rv-volume" type="range" min="0" max="1" step="0.05" value="${volume}" aria-label="مستوى الصوت">
          <span class="rv-time" id="rv-time" dir="ltr"><span class="rv-time-elapsed" id="rv-time-elapsed" dir="ltr">٠:٠٠</span><span class="rv-time-sep" aria-hidden="true">/</span><span class="rv-time-dur" id="rv-time-dur" dir="ltr">١٢:٠٧</span></span>
        </div>
        <div class="rv-bar-right">
          <div class="rv-speed-wrap">
            <button type="button" class="rv-btn rv-speed-btn" id="rv-speed-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="rv-speed-menu" aria-label="سرعة التشغيل">${formatSpeedLabel(speed)}</button>
            <div class="rv-speed-menu" id="rv-speed-menu" role="menu" hidden>
              ${PLAYBACK_SPEEDS.map(r => `<button type="button" role="menuitemradio" aria-checked="${r === speed}" data-rv-speed="${r}">${formatSpeedLabel(r)}</button>`).join('')}
            </div>
          </div>
          ${pipSupported ? `<button type="button" class="rv-btn" id="rv-pip" aria-label="صورة داخل صورة">${SVG_PIP}</button>` : ''}
          ${fsSupported ? `<button type="button" class="rv-btn" id="rv-fs" aria-label="ملء الشاشة">${SVG_FS_ENTER}</button>` : ''}
        </div>
      </div>
    `;

    frame.appendChild(centerControls);
    frame.appendChild(controlsRoot);

    btnPlay = controlsRoot.querySelector('[data-rv-play]');
    btnBack10 = controlsRoot.querySelector('[data-rv-back10]');
    btnFwd10 = controlsRoot.querySelector('[data-rv-fwd10]');
    btnCenterPlay = centerControls.querySelector('[data-rv-play]');
    btnCenterBack = centerControls.querySelector('[data-rv-back10]');
    btnCenterFwd = centerControls.querySelector('[data-rv-fwd10]');
    seekInput = controlsRoot.querySelector('#rv-seek');
    playedBar = controlsRoot.querySelector('#rv-played');
    bufferedBar = controlsRoot.querySelector('#rv-buffered');
    timeDisplay = controlsRoot.querySelector('#rv-time');
    timeElapsedEl = controlsRoot.querySelector('#rv-time-elapsed');
    timeDurEl = controlsRoot.querySelector('#rv-time-dur');
    btnMute = controlsRoot.querySelector('#rv-mute');
    volInput = controlsRoot.querySelector('#rv-volume');
    btnSpeed = controlsRoot.querySelector('#rv-speed-btn');
    speedMenu = controlsRoot.querySelector('#rv-speed-menu');
    btnPip = controlsRoot.querySelector('#rv-pip');
    btnFs = controlsRoot.querySelector('#rv-fs');
    speedButtons = [...controlsRoot.querySelectorAll('[data-rv-speed]')];
  } catch {
    video.controls = true;
    if (overlay) overlay.hidden = true;
    controlsRoot?.remove();
    centerControls?.remove();
    return { dispose() {}, recoverPoster() {}, getState: () => ({ state: 'fallback' }) };
  }

  const getEffectiveDuration = () => (
    Number.isFinite(video.duration) && video.duration > 0 ? video.duration : RAMADAN_VIDEO_DURATION
  );

  const isInFullscreen = () => Boolean(
    document.fullscreenElement === frame ||
    document.fullscreenElement === video ||
    document.webkitFullscreenElement === frame ||
    document.webkitFullscreenElement === video
  );

  const getActiveTime = () => {
    if (isScrubbing) return scrubValue;
    if (hasStarted) return Number.isFinite(video.currentTime) ? video.currentTime : 0;
    if (isResumableVideoProgress(savedProgress, getEffectiveDuration())) return savedProgress.currentTime;
    return 0;
  };

  const setControlsVisible = (visible) => {
    controlsVisible = Boolean(visible);
    frame.dataset.controlsVisible = controlsVisible ? 'true' : 'false';
  };

  const clearHideTimer = () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  };

  const canAutoHide = () => (
    hasStarted &&
    state === 'playing' &&
    !isScrubbing &&
    !speedMenuOpen &&
    !(lastFocusWasKeyboard && (controlsRoot.contains(document.activeElement) || centerControls.contains(document.activeElement)))
  );

  const scheduleHideControls = () => {
    clearHideTimer();
    if (!canAutoHide()) {
      setControlsVisible(true);
      return;
    }
    hideTimer = setTimeout(() => {
      if (!disposed && canAutoHide()) setControlsVisible(false);
    }, 3000);
  };

  const revealControls = () => {
    setControlsVisible(true);
    scheduleHideControls();
  };

  const closeSpeedMenu = (restoreFocus = false) => {
    if (!speedMenuOpen) return;
    speedMenuOpen = false;
    if (speedMenu) speedMenu.hidden = true;
    btnSpeed?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) btnSpeed?.focus();
    scheduleHideControls();
  };

  const syncTimelineUI = () => {
    const dur = getEffectiveDuration();
    const cur = clampTime(getActiveTime(), dur);
    const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
    const bufPct = hasStarted ? getBufferedPercent(video) : 0;

    if (seekInput) {
      if (Math.abs(Number(seekInput.max) - dur) > 0.5) seekInput.max = String(dur);
      if (!isScrubbing) seekInput.value = String(cur);
      seekInput.setAttribute('aria-valuetext', `${formatDurationAr(cur)} من ${formatDurationAr(dur)}`);
    }
    if (playedBar) playedBar.style.width = `${pct}%`;
    if (bufferedBar) bufferedBar.style.width = `${bufPct}%`;
    if (timeElapsedEl) timeElapsedEl.textContent = formatDurationAr(cur);
    if (timeDurEl) timeDurEl.textContent = formatDurationAr(dur);
    if (!timeElapsedEl && timeDisplay) timeDisplay.textContent = `${formatDurationAr(cur)} / ${formatDurationAr(dur)}`;
  };

  const syncResumePanelUI = () => {
    if (!resumePanel) return;
    const dur = getEffectiveDuration();
    const showResumable = isResumableVideoProgress(savedProgress, dur);
    const showCompleted = shouldShowCompletedBadge(savedProgress, state, hasStarted);

    if (completedBadge) {
      completedBadge.hidden = !showCompleted;
      if (showCompleted && !completedBadge.dataset.ready) {
        completedBadge.innerHTML = `${SVG_CHECK}<span>تمت المشاهدة</span>`;
        completedBadge.dataset.ready = 'true';
      }
    }

    if (!showResumable) {
      resumePanel.hidden = true;
      return;
    }

    resumePanel.hidden = false;
    const curForPanel = hasStarted ? (Number.isFinite(video.currentTime) ? video.currentTime : savedProgress.currentTime) : savedProgress.currentTime;
    const info = computeVideoResumeText({ currentTime: curForPanel, duration: dur }, dur);
    const elCur = resumePanel.querySelector('#rv-resume-cur');
    const elDur = resumePanel.querySelector('#rv-resume-dur');
    const elRem = resumePanel.querySelector('#rv-resume-rem');
    const elFill = resumePanel.querySelector('#rv-resume-fill');
    const elContinue = resumePanel.querySelector('#rv-resume-continue');

    if (elCur) elCur.textContent = info.elapsed;
    if (elDur) elDur.textContent = info.total;
    if (elRem) elRem.textContent = `متبقي ${info.remaining}`;
    if (elFill) elFill.style.width = `${info.percent}%`;
    if (elContinue) {
      if (state === 'playing') elContinue.textContent = 'إيقاف مؤقت';
      else if (state === 'loading' || state === 'buffering') elContinue.textContent = 'جارٍ التحميل';
      else if (state === 'error') elContinue.textContent = 'إعادة المحاولة';
      else elContinue.textContent = 'متابعة المشاهدة';
    }
  };

  const syncVolumeUI = () => {
    const isMuted = video.muted || video.volume === 0;
    if (btnMute) {
      btnMute.innerHTML = isMuted ? SVG_MUTE : SVG_VOL;
      btnMute.setAttribute('aria-label', isMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت');
      btnMute.setAttribute('aria-pressed', String(isMuted));
    }
    if (volInput) {
      volInput.value = String(video.muted ? 0 : video.volume);
    }
  };

  const syncSpeedUI = () => {
    const rate = PLAYBACK_SPEEDS.includes(video.playbackRate) ? video.playbackRate : speed;
    if (btnSpeed) btnSpeed.textContent = formatSpeedLabel(rate);
    for (const b of speedButtons) {
      const active = Number(b.dataset.rvSpeed) === rate;
      b.setAttribute('aria-checked', String(active));
    }
  };

  const syncFsUI = () => {
    if (!btnFs) return;
    const active = isInFullscreen();
    btnFs.innerHTML = active ? SVG_FS_EXIT : SVG_FS_ENTER;
    btnFs.setAttribute('aria-label', active ? 'الخروج من ملء الشاشة' : 'ملء الشاشة');
  };

  const syncPipUI = () => {
    if (!btnPip) return;
    const active = document.pictureInPictureElement === video;
    btnPip.setAttribute('aria-pressed', String(active));
    btnPip.setAttribute('aria-label', active ? 'إغلاق صورة داخل صورة' : 'صورة داخل صورة');
  };

  const setState = (next, message = '', isError = false) => {
    state = next;
    frame.dataset.rvState = next;
    startBtn.dataset.ramadanState = next;
    startBtn.setAttribute('aria-busy', String(next === 'loading' || next === 'buffering'));

    const hasResumable = isResumableVideoProgress(savedProgress, getEffectiveDuration());
    const bannerLabelMap = {
      idle: hasResumable ? 'متابعة المشاهدة' : (savedProgress?.completed ? 'مشاهدة مجددًا' : 'ابدأ المشاهدة'),
      loading: 'جارٍ التحميل',
      buffering: 'جارٍ التحميل',
      playing: 'إيقاف مؤقت',
      paused: 'متابعة المشاهدة',
      seeking: 'جارٍ التقديم',
      ended: 'مشاهدة مجددًا',
      error: 'إعادة المحاولة'
    };
    const bannerIconMap = {
      idle: hasResumable ? SVG_PLAY : (savedProgress?.completed ? SVG_REPLAY : SVG_PLAY),
      loading: SVG_SPINNER,
      buffering: SVG_SPINNER,
      playing: SVG_PAUSE,
      paused: SVG_PLAY,
      seeking: SVG_PLAY,
      ended: SVG_REPLAY,
      error: SVG_REPLAY
    };
    const labelText = bannerLabelMap[next] || 'ابدأ المشاهدة';
    startBtn.innerHTML = `${bannerIconMap[next] || SVG_PLAY}<span id="ramadan-start-label">${labelText}</span>`;
    if (next === 'idle' && hasResumable) {
      startBtn.setAttribute('aria-label', `متابعة المشاهدة من ${formatDurationAr(savedProgress.currentTime)}`);
    } else {
      startBtn.removeAttribute('aria-label');
    }

    const ctrlIcon = (next === 'loading' || next === 'buffering')
      ? SVG_SPINNER
      : next === 'playing'
        ? SVG_PAUSE
        : next === 'ended'
          ? SVG_REPLAY
          : SVG_PLAY;
    const ctrlLabel = next === 'playing'
      ? 'إيقاف مؤقت'
      : next === 'ended'
        ? 'مشاهدة مجددًا'
        : 'تشغيل الفيديو';
    if (btnPlay) {
      btnPlay.innerHTML = ctrlIcon;
      btnPlay.setAttribute('aria-label', ctrlLabel);
    }
    if (btnCenterPlay) {
      btnCenterPlay.innerHTML = ctrlIcon;
      btnCenterPlay.setAttribute('aria-label', ctrlLabel);
    }

    if (overlayBtn) {
      if (hasResumable && !hasStarted) {
        overlayBtn.setAttribute('aria-label', `متابعة ابتهالات رمضان من ${formatDurationAr(savedProgress.currentTime)}`);
      } else {
        overlayBtn.setAttribute('aria-label', 'تشغيل ابتهالات رمضان');
      }
    }

    if (statusText) {
      statusText.dataset.error = isError ? 'true' : 'false';
      if (message) {
        statusText.textContent = message;
      } else if (next === 'loading' || next === 'buffering') {
        statusText.textContent = 'جارٍ تحميل الفيديو…';
      } else if (next === 'playing') {
        statusText.textContent = 'جارٍ عرض ابتهالات رمضان';
      } else if (next === 'paused') {
        statusText.textContent = 'تم إيقاف المشاهدة مؤقتًا';
      } else if (next === 'ended') {
        statusText.textContent = 'انتهى التسجيل — يمكنك المشاهدة مجددًا';
      } else {
        statusText.textContent = 'الحاج حسن الشافعي · ابتهالات رمضان المباركة';
      }
    }

    syncResumePanelUI();
    if (next === 'playing') scheduleHideControls();
    else {
      clearHideTimer();
      setControlsVisible(true);
    }
  };

  const persistProgress = ({ completed = false, force = false } = {}) => {
    const now = Date.now();
    if (!force && !completed && now - lastSaveMs < 3000) return;

    const dur = getEffectiveDuration();
    if (completed) {
      const entry = buildVideoProgressEntry({
        currentTime: dur,
        duration: dur,
        completed: true,
        prevEntry: savedProgress,
        now
      });
      if (entry) {
        savedProgress = entry;
        lastSaveMs = now;
        saveVideoProgress(entry, storage);
      }
      return;
    }

    if (!hasStarted || state === 'error') return;
    const cur = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    // Never overwrite valid saved progress with < MIN_RESUME_SECONDS during early exit/init
    if (cur < MIN_RESUME_SECONDS) return;
    if (dur > 0 && cur >= dur - 1) return;

    const entry = buildVideoProgressEntry({
      currentTime: cur,
      duration: dur,
      completed: false,
      prevEntry: savedProgress,
      now
    });
    if (entry) {
      savedProgress = entry;
      lastSaveMs = now;
      saveVideoProgress(entry, storage);
    }
  };

  const applyPendingSeekIfReady = () => {
    if (pendingSeekTime === null) return;
    if (video.readyState < 1) return;
    const target = clampTime(pendingSeekTime, getEffectiveDuration());
    pendingSeekTime = null;
    try {
      video.currentTime = target;
    } catch {}
    syncTimelineUI();
  };

  const hideOverlay = () => {
    if (overlay) overlay.hidden = true;
    frame.classList.add('rv-started');
  };

  const startPlayback = ({ resume = true, restart = false, scrollIntoTheater = false } = {}) => {
    if (disposed) return;
    if (scrollIntoTheater && theater) {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
      theater.scrollIntoView({ behavior, block: 'center' });
    }

    const reqId = ++seekRequestId;
    const dur = getEffectiveDuration();

    if (restart) {
      pendingSeekTime = null;
      const resetEntry = buildVideoProgressEntry({
        currentTime: 0,
        duration: dur,
        completed: false,
        prevEntry: savedProgress,
        now: Date.now()
      });
      if (resetEntry) {
        lastValidTime = 0;
        saveVideoProgress(resetEntry, storage);
        savedProgress = resetEntry;
      }
      hasStarted = true;
      hideOverlay();
      try {
        if (video.readyState >= 1) video.currentTime = 0;
        else pendingSeekTime = 0;
      } catch {}
      syncTimelineUI();
    } else if (!hasStarted) {
      hasStarted = true;
      hideOverlay();
      if (resume && isResumableVideoProgress(savedProgress, dur)) {
        pendingSeekTime = savedProgress.currentTime;
        if (video.readyState >= 1) applyPendingSeekIfReady();
      } else {
        pendingSeekTime = null;
      }
    } else if (state === 'ended') {
      pendingSeekTime = null;
      try { video.currentTime = 0; } catch {}
    } else if (state === 'error') {
      const restoreTarget = lastValidTime >= MIN_RESUME_SECONDS
        ? lastValidTime
        : (isResumableVideoProgress(savedProgress, dur) ? savedProgress.currentTime : null);
      pendingSeekTime = restoreTarget;
      lastErrorReqId = -1;
      try {
        video.src = videoSrc;
        video.load();
      } catch {}
    }

    if (video.playbackRate !== speed) video.playbackRate = speed;
    if ('preservesPitch' in video) video.preservesPitch = true;

    setState('loading');
    const p = video.play();
    if (p && typeof p.catch === 'function') {
      p.catch(err => {
        if (disposed || reqId !== seekRequestId) return;
        if (err?.name === 'AbortError') return;
        setState('error', 'تعذّر تشغيل الفيديو. يرجى التحقق من الاتصال والمحاولة مجددًا.', true);
      });
    }
  };

  const pausePlayback = () => {
    seekRequestId++;
    video.pause();
  };

  const togglePlayPause = (opts = {}) => {
    if (state === 'playing' || state === 'loading' || state === 'buffering') {
      pausePlayback();
    } else if (state === 'ended') {
      startPlayback({ restart: true, scrollIntoTheater: Boolean(opts.scrollIntoTheater) });
    } else if (state === 'error') {
      startPlayback({ resume: true, scrollIntoTheater: Boolean(opts.scrollIntoTheater) });
    } else {
      startPlayback({ resume: true, scrollIntoTheater: Boolean(opts.scrollIntoTheater) });
    }
  };

  const seekBy = (deltaSec) => {
    if (!hasStarted) {
      startPlayback({ resume: true });
      return;
    }
    const dur = getEffectiveDuration();
    const target = clampTime((Number.isFinite(video.currentTime) ? video.currentTime : 0) + deltaSec, dur);
    pendingSeekTime = null;
    try {
      video.currentTime = target;
    } catch {}
    syncTimelineUI();
    persistProgress({ force: true });
    revealControls();
  };

  const toggleMute = () => {
    if (video.muted || video.volume === 0) {
      video.muted = false;
      const restored = lastNonZeroVolume > 0 ? lastNonZeroVolume : 1;
      video.volume = restored;
      volume = restored;
      writeVol(storage, restored);
    } else {
      if (video.volume > 0) lastNonZeroVolume = video.volume;
      video.muted = true;
      writeVol(storage, 0);
    }
    syncVolumeUI();
    revealControls();
  };

  const setSpeed = (nextRate) => {
    if (!PLAYBACK_SPEEDS.includes(nextRate)) return;
    speed = nextRate;
    video.playbackRate = nextRate;
    if ('preservesPitch' in video) video.preservesPitch = true;
    writeSpeed(storage, nextRate);
    syncSpeedUI();
    closeSpeedMenu(true);
  };

  const toggleFullscreen = async () => {
    if (isInFullscreen()) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      } catch {}
      return;
    }
    try {
      if (frame.requestFullscreen) await frame.requestFullscreen();
      else if (frame.webkitRequestFullscreen) await frame.webkitRequestFullscreen();
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
    } catch {
      try {
        if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
      } catch {}
    }
  };

  const togglePip = async () => {
    if (!pipSupported) return;
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {}
  };

  // Poster probe + bounded online recovery (no cache-busting on healthy first load)
  let posterProbe = null;
  const checkPoster = (isRecovery = false) => {
    if (disposed || hasStarted || posterRetries >= 3) return;
    posterRetries++;
    const img = new Image();
    posterProbe = img;
    img.onload = () => {
      if (disposed || posterProbe !== img) return;
      const wasFailed = posterFailed;
      posterFailed = false;
      overlay?.classList.remove('ramadan-poster-fallback');
      if (fallbackLabel) fallbackLabel.hidden = true;
      // Only refresh video poster attribute when recovering from a previous failure
      if ((isRecovery || wasFailed) && !hasStarted) {
        video.setAttribute('poster', `${posterSrc}?r=${Date.now()}`);
      }
    };
    img.onerror = () => {
      if (disposed || posterProbe !== img || hasStarted) return;
      posterFailed = true;
      overlay?.classList.add('ramadan-poster-fallback');
      if (fallbackLabel) fallbackLabel.hidden = false;
    };
    img.src = isRecovery ? `${posterSrc}?r=${Date.now()}` : posterSrc;
  };
  checkPoster(false);

  const recoverPoster = () => {
    if (posterFailed && !hasStarted && !disposed && onlineRecoveries < 2) {
      onlineRecoveries++;
      checkPoster(true);
    }
  };

  // Hero art error fallback
  const onHeroArtError = () => hero?.classList.add('ramadan-art-fallback');
  heroArt?.addEventListener('error', onHeroArtError, { once: true });

  // Event listeners
  const onStartBtn = () => togglePlayPause({ scrollIntoTheater: !hasStarted || state === 'ended' });
  const onOverlayClick = (event) => {
    if (event.target === overlay || overlayBtn?.contains(event.target)) {
      startPlayback({ resume: true });
    }
  };
  const onPlayBtn = () => togglePlayPause();
  const onBack10 = () => seekBy(-10);
  const onFwd10 = () => seekBy(10);

  const computeSeekFromClientX = (clientX) => {
    const dur = getEffectiveDuration();
    if (!seekInput || !Number.isFinite(clientX)) return clampTime(scrubValue, dur);
    const rect = seekInput.getBoundingClientRect();
    if (!rect.width) return clampTime(scrubValue, dur);
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return clampTime(ratio * dur, dur);
  };

  let scrubListenersAttached = false;
  const attachActiveScrubListeners = () => {
    if (scrubListenersAttached) return;
    scrubListenersAttached = true;
    window.addEventListener('pointermove', onSeekPointerMove);
    window.addEventListener('pointerup', onSeekPointerUp);
    window.addEventListener('blur', onSeekBlur);
  };
  const detachActiveScrubListeners = () => {
    if (!scrubListenersAttached) return;
    scrubListenersAttached = false;
    window.removeEventListener('pointermove', onSeekPointerMove);
    window.removeEventListener('pointerup', onSeekPointerUp);
    window.removeEventListener('blur', onSeekBlur);
  };

  const commitScrubSeek = (rawTarget) => {
    detachActiveScrubListeners();
    const target = clampTime(rawTarget, getEffectiveDuration());
    isScrubbing = false;
    activeScrubPointerId = null;
    scrubCommitted = true;
    scrubValue = target;
    pendingSeekTime = null;
    if (!hasStarted) {
      hasStarted = true;
      hideOverlay();
    }
    if (seekInput) seekInput.value = String(target);
    try {
      video.currentTime = target;
    } catch {}
    lastValidTime = target >= MIN_RESUME_SECONDS ? target : 0;
    syncTimelineUI();
    persistProgress({ force: true });
    scheduleHideControls();
  };

  const onSeekPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    if (isScrubbing && activeScrubPointerId !== null && e.pointerId !== activeScrubPointerId) return;
    isScrubbing = true;
    scrubCommitted = false;
    activeScrubPointerId = e.pointerId ?? null;
    try {
      if (activeScrubPointerId !== null) seekInput.setPointerCapture?.(activeScrubPointerId);
    } catch {}
    attachActiveScrubListeners();
    scrubValue = computeSeekFromClientX(e.clientX);
    if (seekInput) seekInput.value = String(scrubValue);
    syncTimelineUI();
    clearHideTimer();
    setControlsVisible(true);
  };

  const onSeekPointerMove = (e) => {
    if (!isScrubbing) return;
    if (activeScrubPointerId !== null && e.pointerId !== activeScrubPointerId) return;
    scrubValue = computeSeekFromClientX(e.clientX);
    if (seekInput) seekInput.value = String(scrubValue);
    syncTimelineUI();
  };

  const onSeekPointerUp = (e) => {
    if (!isScrubbing) return;
    if (activeScrubPointerId !== null && e.pointerId !== activeScrubPointerId) return;
    const pid = activeScrubPointerId;
    const target = Number.isFinite(e.clientX) ? computeSeekFromClientX(e.clientX) : scrubValue;
    try {
      if (pid !== null && seekInput.hasPointerCapture?.(pid)) seekInput.releasePointerCapture?.(pid);
    } catch {}
    commitScrubSeek(target);
  };

  const onSeekLostCapture = (e) => {
    if (!isScrubbing) return;
    if (activeScrubPointerId !== null && e.pointerId !== activeScrubPointerId) return;
    // Commit latest valid preview target if capture was unexpectedly lost mid-drag
    commitScrubSeek(scrubValue);
  };

  const onSeekBlur = () => {
    if (!isScrubbing) return;
    commitScrubSeek(scrubValue);
  };

  const onSeekInput = () => {
    scrubCommitted = false;
    isScrubbing = true;
    scrubValue = clampTime(Number(seekInput.value), getEffectiveDuration());
    syncTimelineUI();
    revealControls();
  };

  const onSeekChange = () => {
    if (scrubCommitted) {
      scrubCommitted = false;
      return;
    }
    commitScrubSeek(Number(seekInput.value));
  };

  const onVolInput = () => {
    const next = readSavedVideoVolume(volInput.value);
    video.volume = next;
    video.muted = next === 0;
    volume = next;
    if (next > 0) lastNonZeroVolume = next;
    writeVol(storage, next);
    syncVolumeUI();
    revealControls();
  };

  const onSpeedToggle = (e) => {
    e.stopPropagation();
    speedMenuOpen = !speedMenuOpen;
    if (speedMenu) speedMenu.hidden = !speedMenuOpen;
    btnSpeed?.setAttribute('aria-expanded', String(speedMenuOpen));
    if (speedMenuOpen) {
      setControlsVisible(true);
      clearHideTimer();
      speedButtons.find(b => Number(b.dataset.rvSpeed) === speed)?.focus();
    } else {
      scheduleHideControls();
    }
  };
  const onSpeedSelect = (e) => {
    const b = e.target.closest('[data-rv-speed]');
    if (b) setSpeed(Number(b.dataset.rvSpeed));
  };
  const onDocClick = (e) => {
    if (speedMenuOpen && !e.target.closest('.rv-speed-wrap')) closeSpeedMenu(false);
  };

  const onResumeContinue = (e) => {
    const action = e.target.closest('#rv-resume-continue');
    const restartBtn = e.target.closest('#rv-resume-restart');
    if (action) togglePlayPause();
    else if (restartBtn) startPlayback({ restart: true });
  };

  const onSeekCancel = () => {
    if (!isScrubbing) return;
    detachActiveScrubListeners();
    const pid = activeScrubPointerId;
    try {
      if (pid !== null && seekInput.hasPointerCapture?.(pid)) seekInput.releasePointerCapture?.(pid);
    } catch {}
    isScrubbing = false;
    activeScrubPointerId = null;
    scrubCommitted = false;
    syncTimelineUI();
    scheduleHideControls();
  };
  const onFramePointerDown = () => {
    lastFocusWasKeyboard = false;
    scheduleHideControls();
  };
  const onFrameFocusIn = () => {
    if (lastFocusWasKeyboard) revealControls();
  };
  const onWindowKeyDownForFocus = (e) => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Enter' || e.key === ' ') {
      lastFocusWasKeyboard = true;
      if (frame.contains(document.activeElement)) revealControls();
    }
  };
  const onFramePointerMove = () => revealControls();
  const onFrameTouchStart = () => {
    lastTouchTs = Date.now();
    lastFocusWasKeyboard = false;
  };
  const onVideoClick = () => {
    if (!hasStarted) return;
    if (Date.now() - lastTouchTs < 500) {
      // Mobile tap toggles visibility cleanly without double trigger
      if (controlsVisible && canAutoHide()) {
        clearHideTimer();
        setControlsVisible(false);
      } else {
        revealControls();
      }
      return;
    }
    togglePlayPause();
  };

  const onKeyDown = (e) => {
    if (!frame.contains(document.activeElement) && document.activeElement !== startBtn) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
    if (e.key === 'Escape') {
      if (speedMenuOpen) { e.preventDefault(); closeSpeedMenu(true); }
      else if (isInFullscreen()) { e.preventDefault(); toggleFullscreen(); }
      return;
    }
    if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === ' ' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      togglePlayPause();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      seekBy(-10);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      seekBy(10);
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      toggleMute();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFullscreen();
    }
  };

  // Video element events
  const onLoadedMetadata = () => {
    applyPendingSeekIfReady();
    syncTimelineUI();
    syncResumePanelUI();
  };
  const onCanPlay = () => {
    applyPendingSeekIfReady();
    if (!video.paused && !video.ended && state !== 'playing') setState('playing');
  };
  const onPlay = () => {
    if (pendingSeekTime !== null && video.readyState >= 1) applyPendingSeekIfReady();
    hideOverlay();
    if (video.readyState < 3) setState('loading');
  };
  const onPlaying = () => {
    hasStarted = true;
    hideOverlay();
    if (pendingSeekTime !== null && video.readyState >= 1) applyPendingSeekIfReady();
    setState('playing');
  };
  const onPause = () => {
    if (video.ended) return;
    if (hasStarted && state !== 'error') {
      setState('paused');
      persistProgress({ force: true });
    }
  };
  const onWaiting = () => {
    if (hasStarted && !video.paused && !video.ended) setState('buffering');
  };
  const onSeeking = () => {
    if (hasStarted && !isScrubbing) {
      state = 'seeking';
      frame.dataset.rvState = 'seeking';
      setControlsVisible(true);
      clearHideTimer();
    }
  };
  const onSeeked = () => {
    syncTimelineUI();
    if (hasStarted) {
      if (video.paused && !video.ended) setState('paused');
      else if (!video.paused) setState('playing');
      persistProgress({ force: true });
    }
  };
  const onTimeUpdate = () => {
    if (Number.isFinite(video.currentTime) && video.currentTime >= MIN_RESUME_SECONDS) {
      lastValidTime = video.currentTime;
    }
    if (!isScrubbing) syncTimelineUI();
    syncResumePanelUI();
    if (!video.paused && !video.ended) persistProgress({ force: false });
  };
  const onProgress = () => syncTimelineUI();
  const onRateChange = () => syncSpeedUI();
  const onVolumeChange = () => syncVolumeUI();
  const onEnded = () => {
    persistProgress({ completed: true, force: true });
    setState('ended');
    syncTimelineUI();
  };
  const onError = () => {
    // Ignore stale error events after playback has already recovered
    if (disposed || (!video.paused && video.readyState >= 3)) return;
    if (lastErrorReqId === seekRequestId) return;
    lastErrorReqId = seekRequestId;
    setState('error', 'حدث خطأ أثناء تحميل الفيديو. اضغط «إعادة المحاولة».', true);
  };
  const onFsChange = () => syncFsUI();
  const onEnterPip = () => syncPipUI();
  const onLeavePip = () => syncPipUI();

  const onPageHide = () => persistProgress({ force: true });
  const onVisibilityChange = () => {
    if (document.hidden) persistProgress({ force: true });
  };
  const onOnline = () => recoverPoster();

  // Wire listeners
  startBtn.addEventListener('click', onStartBtn);
  overlay?.addEventListener('click', onOverlayClick);
  btnPlay?.addEventListener('click', onPlayBtn);
  btnCenterPlay?.addEventListener('click', onPlayBtn);
  btnBack10?.addEventListener('click', onBack10);
  btnCenterBack?.addEventListener('click', onBack10);
  btnFwd10?.addEventListener('click', onFwd10);
  btnCenterFwd?.addEventListener('click', onFwd10);
  seekInput?.addEventListener('pointerdown', onSeekPointerDown);
  seekInput?.addEventListener('pointermove', onSeekPointerMove);
  seekInput?.addEventListener('pointerup', onSeekPointerUp);
  seekInput?.addEventListener('lostpointercapture', onSeekLostCapture);
  seekInput?.addEventListener('input', onSeekInput);
  seekInput?.addEventListener('change', onSeekChange);
  seekInput?.addEventListener('pointercancel', onSeekCancel);
  btnMute?.addEventListener('click', toggleMute);
  volInput?.addEventListener('input', onVolInput);
  btnSpeed?.addEventListener('click', onSpeedToggle);
  speedMenu?.addEventListener('click', onSpeedSelect);
  btnPip?.addEventListener('click', togglePip);
  btnFs?.addEventListener('click', toggleFullscreen);
  resumePanel?.addEventListener('click', onResumeContinue);
  frame.addEventListener('pointerdown', onFramePointerDown);
  frame.addEventListener('focusin', onFrameFocusIn);
  frame.addEventListener('pointermove', onFramePointerMove);
  frame.addEventListener('touchstart', onFrameTouchStart, { passive: true });
  video.addEventListener('click', onVideoClick);
  frame.addEventListener('keydown', onKeyDown);
  window.addEventListener('keydown', onWindowKeyDownForFocus, true);
  document.addEventListener('click', onDocClick);
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('online', onOnline);

  video.addEventListener('loadedmetadata', onLoadedMetadata);
  video.addEventListener('canplay', onCanPlay);
  video.addEventListener('play', onPlay);
  video.addEventListener('playing', onPlaying);
  video.addEventListener('pause', onPause);
  video.addEventListener('waiting', onWaiting);
  video.addEventListener('seeking', onSeeking);
  video.addEventListener('seeked', onSeeked);
  video.addEventListener('timeupdate', onTimeUpdate);
  video.addEventListener('progress', onProgress);
  video.addEventListener('ratechange', onRateChange);
  video.addEventListener('volumechange', onVolumeChange);
  video.addEventListener('ended', onEnded);
  video.addEventListener('error', onError);
  video.addEventListener('enterpictureinpicture', onEnterPip);
  video.addEventListener('leavepictureinpicture', onLeavePip);

  // Initial sync (zero eager MP4 requests)
  syncTimelineUI();
  syncVolumeUI();
  syncSpeedUI();
  syncFsUI();
  syncPipUI();
  setState('idle');
  setControlsVisible(true);

  return {
    recoverPoster,
    playAtTimestamp(sec) {
      if (disposed) return;
      const target = clampTime(Number(sec) || 0, getEffectiveDuration());
      const reqId = ++seekRequestId;
      pendingSeekTime = null;
      hasStarted = true;
      hideOverlay();
      if (video.readyState >= 1) {
        try { video.currentTime = target; } catch {}
      } else {
        pendingSeekTime = target;
      }
      lastValidTime = target >= MIN_RESUME_SECONDS ? target : 0;
      syncTimelineUI();
      if (video.playbackRate !== speed) video.playbackRate = speed;
      if ('preservesPitch' in video) video.preservesPitch = true;
      setState('loading');
      const p = video.play();
      if (p && typeof p.catch === 'function') {
        p.catch(err => {
          if (disposed || reqId !== seekRequestId) return;
          if (err?.name === 'AbortError') return;
          setState('error', 'تعذّر تشغيل الفيديو. يرجى التحقق من الاتصال والمحاولة مجددًا.', true);
        });
      }
    },
    getSavedProgress: () => (savedProgress ? { ...savedProgress } : null),
    getState: () => ({
      state,
      hasStarted,
      currentTime: video.currentTime,
      duration: getEffectiveDuration(),
      speed: video.playbackRate,
      volume: video.volume,
      muted: video.muted
    }),
    dispose() {
      if (disposed) return;
      persistProgress({ force: true });
      disposed = true;
      clearHideTimer();
      posterProbe = null;
      seekRequestId++;

      heroArt?.removeEventListener('error', onHeroArtError);
      startBtn.removeEventListener('click', onStartBtn);
      overlay?.removeEventListener('click', onOverlayClick);
      btnPlay?.removeEventListener('click', onPlayBtn);
      btnCenterPlay?.removeEventListener('click', onPlayBtn);
      btnBack10?.removeEventListener('click', onBack10);
      btnCenterBack?.removeEventListener('click', onBack10);
      btnFwd10?.removeEventListener('click', onFwd10);
      btnCenterFwd?.removeEventListener('click', onFwd10);
      detachActiveScrubListeners();
      seekInput?.removeEventListener('pointerdown', onSeekPointerDown);
      seekInput?.removeEventListener('pointermove', onSeekPointerMove);
      seekInput?.removeEventListener('pointerup', onSeekPointerUp);
      seekInput?.removeEventListener('lostpointercapture', onSeekLostCapture);
      seekInput?.removeEventListener('input', onSeekInput);
      seekInput?.removeEventListener('change', onSeekChange);
      seekInput?.removeEventListener('pointercancel', onSeekCancel);
      btnMute?.removeEventListener('click', toggleMute);
      volInput?.removeEventListener('input', onVolInput);
      btnSpeed?.removeEventListener('click', onSpeedToggle);
      speedMenu?.removeEventListener('click', onSpeedSelect);
      btnPip?.removeEventListener('click', togglePip);
      btnFs?.removeEventListener('click', toggleFullscreen);
      resumePanel?.removeEventListener('click', onResumeContinue);
      frame.removeEventListener('pointerdown', onFramePointerDown);
      frame.removeEventListener('focusin', onFrameFocusIn);
      frame.removeEventListener('pointermove', onFramePointerMove);
      frame.removeEventListener('touchstart', onFrameTouchStart);
      video.removeEventListener('click', onVideoClick);
      frame.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keydown', onWindowKeyDownForFocus, true);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('online', onOnline);

      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('seeking', onSeeking);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('progress', onProgress);
      video.removeEventListener('ratechange', onRateChange);
      video.removeEventListener('volumechange', onVolumeChange);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('error', onError);
      video.removeEventListener('enterpictureinpicture', onEnterPip);
      video.removeEventListener('leavepictureinpicture', onLeavePip);

      if (document.pictureInPictureElement === video) {
        document.exitPictureInPicture().catch(() => {});
      }
      if (isInFullscreen()) {
        (document.exitFullscreen?.() || document.webkitExitFullscreen?.())?.catch?.(() => {});
      }
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {}
    }
  };
}
