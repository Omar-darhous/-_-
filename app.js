import { mountInvocations } from './invocations.js';
import { startAlerts, bindAlerts, hijriSeason } from './prayer-alerts.js';
import { tasbihView, bindTasbih } from './tasbih.js';
import { syncDevotionPlayer } from './devotion-audio.js';
import { initFamilySync, familyAyahStart, familyRangeEnd, revealPlayingAyah } from './family-sync.js';
import { reciterCacheName, timingUrl } from './quran-timing.js';
import { mountDownloads, saveSurah, pendingDownloads, downloadInventory } from './quran-downloads.js';
import { devotionView, bindDevotions, syncDuaPlayer } from './devotions.js';
import {prayerLocation,bindDailyPrayer, prayerView, bindPrayer, qiblaView, bindQibla} from './prayer.js';
import {names,normalize,splitBismillahDisplay,resolveQuranDataset,QURAN_DATASET_FILE} from './data.js';
import {OFFLINE_MEDIA, OFFLINE_LABELS, formatBytesAr, getOfflineMediaState, getOfflineMediaBusyReason, subscribeOfflineMedia, refreshOfflineMediaStatus, startOfflineMediaDownload, downloadSingleMediaFile, removeSingleMediaFile} from './offline-media.js';
import {initSeasonalTheme, setSeasonPreview, isDevPreviewAllowed} from './season.js';
import {initSeasonalIcons} from './app-icons.js';
import {initNavigation} from './nav.js';
import {iconSvg} from './icons.js';
import {initAudioPlayer} from './audio-player.js';
import {PLAYBACK_MODES, loadProgressMap, saveProgressMap, loadPlaybackMode, savePlaybackMode, isResumableProgress, getMostRecentResumable, getNextContinuousReading, computeRemainingSec, formatDurationAr, shouldShowCompletedBadge} from './recitation-progress.js';
import {normalizeValidTimestamp, parseRecitationHash, buildShareUrl, buildShareMessage, buildWhatsAppUrl} from './recitation-share.js';
import {initRamadanVideoPlayer} from './ramadan-video.js';
import {RAMADAN_MEDIA_FILE, RAMADAN_DURATION_SEC, RAMADAN_SHARE_TITLE, parseRamadanHash, buildRamadanShareUrl, buildRamadanShareMessage, buildRamadanWhatsAppUrl} from './ramadan-share.js';
import {FALLBACK_HOME_VERSE, pickNextHomeVerseRef, resolveHomeVerseFromQuran} from './home-verses.js';
import {buildQuranIndexMeta, validateSavedBookmark, validatePageJumpInput, searchQuranIndex} from './quran-index.js';
import {splitAyahTail, computeReaderBounds, pickFirstVisibleAyah} from './quran-reader.js';
import {loadQuranBookmarks, hasQuranBookmark, addQuranBookmark, removeQuranBookmark, getExactAyahCopyData} from './quran-bookmarks.js';
import {QURAN_RECITERS, RECITER_FAVORITES_KEY, getReciterById, getRecordingForReciter, isSurahAvailableInRecording, buildSurahAudioUrl, loadReciterPreference, saveReciterPreference, loadFavoriteRecitersState, addFavoriteReciter, removeFavoriteReciter, addFavoriteReciterLocked, removeFavoriteReciterLocked, filterReciters} from './quran-reciters.js';
import {QURAN_PROGRESS_KEY, QURAN_PLAYBACK_MODE_KEY, makeQuranProgressKey, parseQuranAudioSource, loadQuranProgressState, loadQuranProgressMap, recordQuranProgress, recordQuranProgressLocked, isQuranResumable, getMostRecentQuranResume, loadQuranPlaybackMode, saveQuranPlaybackMode, getAdjacentAvailableSurah} from './quran-listening.js';
import {loadAyahHighlightEnabled, saveAyahHighlightEnabled, getCachedSurahTimings, fetchSurahTimings, findActiveAyahAtTime, getExpectedAyahCount, canAttemptTimingFetch, getTimingRetryDelayMs, resetTransientTimingRetries} from './quran-timing.js';
import {SEASONAL_HERO_FALLBACKS} from './hero-fallbacks.js';
const $=s=>document.querySelector(s),num=n=>Number(n).toLocaleString('ar-EG'),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}};
let quran=null,loading=null,page='home',font=Number(read('font',30))||30,playing=null;
let bookmark=read('bookmark',null);
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const label = theme === 'dark' ? 'التبديل إلى المظهر الأبيض' : 'التبديل إلى المظهر الأخضر';
  $('#theme').setAttribute('aria-label', label);
  $('#theme').title = label;
}
applyTheme(read('theme', 'dark') === 'light' ? 'light' : 'dark');
initSeasonalTheme();
initSeasonalIcons();
if (isDevPreviewAllowed()) window.__sadaqahSeasonPreview = setSeasonPreview;
const nav = initNavigation();
$('#theme').onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(t);save('theme',t);};
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),3000);}
const icons={book:'▤',azkar:'☼',dua:'♡',tasbih:'◉'};
const familyReadings = [
  {id: 'fatihah-baqarah', surah: 2, first: 1, last: 28, title: 'سورة الفاتحة ثم سورة البقرة', description: 'الفاتحة ثم سورة البقرة من الآية ١ إلى الآية ٢٨', durationSec: 533.24, file: 'grandfather-recitation.mp3'},
  {id: 'naml', surah: 27, first: 61, last: 66, title: 'سورة النمل', description: 'من الآية ٦١ إلى الآية ٦٦', durationSec: 128.24, file: 'grandfather-naml.mp3'},
  {id: 'waqiah', surah: 56, first: 83, last: 96, title: 'سورة الواقعة', description: 'من الآية ٨٣ إلى آخر السورة', durationSec: 82.30, file: 'grandfather-waqiah.m4a'},
  {id: 'saffat-kawthar', surah: 37, first: 99, last: 109, title: 'سورة الصافات ثم سورة الكوثر', description: 'الصافات من الآية ٩٩ إلى الآية ١٠٩ ثم الكوثر كاملة', durationSec: 111.00, file: 'grandfather-saffat.m4a'}
];

function getTotalRecitationsDurationSec() {
  return familyReadings.reduce((sum, r) => sum + (Number(r.durationSec) || 0), 0);
}

function familyPlayer(reading) {
  return `<p>${reading.description}</p><button class="secondary" data-recording="${reading.file}" data-title="${reading.title}">استمع بصوت جدي ▷</button>`;
}

let progressMap = loadProgressMap();
let playbackMode = loadPlaybackMode();

function readingBySource(source) {
  if (!source || !source.startsWith('./')) return null;
  const file = source.slice(2);
  return familyReadings.find(r => r.file === file) || null;
}

function handleRecitationProgress({ source, currentTime, duration, completed }) {
  const reading = readingBySource(source);
  if (!reading) return;
  const dur = Number.isFinite(duration) && duration > 0 ? duration : reading.durationSec;
  const prev = progressMap[reading.id];
  if (completed) {
    progressMap[reading.id] = { currentTime: dur, duration: dur, updatedAt: Date.now(), completed: true, everCompleted: true };
    saveProgressMap(progressMap);
    syncRecitationsProgressUI();
    return;
  }
  if (!Number.isFinite(currentTime) || currentTime < 5) return;
  const next = { currentTime, duration: dur, updatedAt: Date.now(), completed: false };
  if (prev?.completed || prev?.everCompleted) next.everCompleted = true;
  progressMap[reading.id] = next;
  saveProgressMap(progressMap);
  syncRecitationsProgressUI();
}

function handleRecitationEnded({ source }) {
  const reading = readingBySource(source);
  if (!reading) return;
  if (playbackMode === 'repeat') {
    playTrack('./' + reading.file, reading.title, 'بصوت جدي', { initialTime: 0, forceRestart: true });
    return;
  }
  if (playbackMode === 'continuous') {
    const available = navigator.onLine ? familyReadings : familyReadings.filter(r =>
      r.id === reading.id || getOfflineMediaState().filesStatus?.[r.file]);
    const next = getNextContinuousReading(reading.id, available);
    if (next) {
      if (activeFamilyPassage?.id === reading.id && $('#family-autofollow')?.getAttribute('aria-pressed') === 'true') {
        location.replace(`#recitations/${next.surah}/0`);
      } else if (activeReaderSurah && followQuranPages &&
          document.querySelector(`.qr-family-body [data-recording="${reading.file}"]`)) {
        location.replace(`#quran/${next.surah}/${next.first}`);
      }
      playTrack('./' + next.file, next.title, 'بصوت جدي', { initialTime: 0, forceRestart: true });
    }
  }
}

function playReadingWithResume(reading, { restart = false } = {}) {
  if (!reading) return;
  const saved = progressMap[reading.id];
  const initialTime = (!restart && isResumableProgress(saved, reading.durationSec)) ? saved.currentTime : 0;
  if (restart) {
    const prev = progressMap[reading.id];
    if (prev?.completed || prev?.everCompleted) {
      progressMap[reading.id] = {
        currentTime: 0,
        duration: prev?.duration > 0 ? prev.duration : reading.durationSec,
        updatedAt: Date.now(),
        completed: false,
        everCompleted: true
      };
    } else {
      delete progressMap[reading.id];
    }
    saveProgressMap(progressMap);
    syncRecitationsProgressUI();
  }
  playTrack('./' + reading.file, reading.title, 'بصوت جدي', { initialTime, forceRestart: restart });
}

function continuePanelHtml() {
  return `<section class="rec-continue" id="rec-continue-panel" aria-label="أكمل الاستماع" data-active-file="" hidden>
    <div class="rec-continue-info">
      <span class="rec-continue-eyebrow">أكمل الاستماع</span>
      <h2 class="rec-continue-title" id="rec-continue-title"></h2>
      <span class="rec-continue-meta" id="rec-continue-meta"><span id="rec-continue-cur" dir="ltr">0:00</span> من <span id="rec-continue-dur" dir="ltr">0:00</span> · متبقي <span id="rec-continue-rem" dir="ltr">0:00</span></span>
      <div class="rec-continue-progress" aria-hidden="true"><div class="rec-continue-progress-fill" id="rec-continue-fill"></div></div>
    </div>
    <div class="rec-continue-actions">
      <button type="button" class="rec-hero-cta" id="rec-continue-btn" data-continue-id="">${MEDIA_PLAY_ICON}<span>متابعة الاستماع</span></button>
      <button type="button" class="rec-btn-restart" id="rec-continue-restart" data-restart-id="">البدء من البداية</button>
    </div>
  </section>`;
}

function syncRecitationsProgressUI(snapshot = null) {
  const panel = $('#rec-continue-panel');
  if (panel) {
    const recent = getMostRecentResumable(progressMap, familyReadings);
    if (!recent) {
      panel.hidden = true;
      panel.dataset.activeFile = '';
    } else {
      const { reading, entry } = recent;
      const activeSrc = snapshot?.source || playing;
      const activeState = snapshot?.state || homePlaybackState || 'idle';
      const isActive = activeSrc === './' + reading.file && activeState !== 'idle';
      const dur = (isActive && Number.isFinite(snapshot?.duration) && snapshot.duration > 0)
        ? snapshot.duration
        : (entry.duration > 0 ? entry.duration : reading.durationSec);
      const cur = isActive && Number.isFinite(snapshot?.currentTime)
        ? snapshot.currentTime
        : entry.currentTime;
      const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;

      panel.hidden = false;
      panel.dataset.activeFile = reading.file;
      const tEl = $('#rec-continue-title');
      if (tEl && tEl.textContent !== reading.title) tEl.textContent = reading.title;
      const curEl = $('#rec-continue-cur');
      if (curEl) curEl.textContent = formatDurationAr(cur);
      const durEl = $('#rec-continue-dur');
      if (durEl) durEl.textContent = formatDurationAr(dur);
      const remEl = $('#rec-continue-rem');
      if (remEl) remEl.textContent = formatDurationAr(Math.max(0, Math.round(dur - cur)));
      const fill = $('#rec-continue-fill');
      if (fill) fill.style.width = `${pct}%`;

      const contBtn = $('#rec-continue-btn');
      if (contBtn) {
        contBtn.dataset.continueId = reading.id;
        let label = 'متابعة الاستماع';
        let icon = MEDIA_PLAY_ICON;
        if (isActive) {
          if (activeState === 'playing') { label = 'إيقاف مؤقت'; icon = MEDIA_PAUSE_ICON; }
          else if (activeState === 'loading' || activeState === 'buffering') { label = 'جارٍ التحميل'; icon = MEDIA_SPINNER_ICON; }
          else if (activeState === 'error') { label = 'إعادة المحاولة'; }
        }
        const nextHtml = `${icon}<span>${label}</span>`;
        if (contBtn.dataset.btnState !== `${label}`) {
          contBtn.dataset.btnState = label;
          contBtn.innerHTML = nextHtml;
        }
        contBtn.setAttribute('aria-label', `${label}: ${reading.title}`);
      }
      const rstBtn = $('#rec-continue-restart');
      if (rstBtn) {
        rstBtn.dataset.restartId = reading.id;
        rstBtn.setAttribute('aria-label', `البدء من البداية: ${reading.title}`);
      }
    }
  }
  document.querySelectorAll('.rec-card[data-rec-id]').forEach(card => {
    const id = card.dataset.recId;
    const reading = familyReadings.find(r => r.id === id);
    if (!reading) return;
    const entry = progressMap[id];
    const resumable = isResumableProgress(entry, reading.durationSec);
    const doneBadge = card.querySelector('[data-rec-completed]');
    const isActiveSource = (snapshot?.source || playing) === './' + reading.file;
    const activeState = snapshot?.state || homePlaybackState || 'idle';
    if (doneBadge) doneBadge.hidden = !shouldShowCompletedBadge(entry, activeState, isActiveSource);
    const remEl = card.querySelector('[data-rec-remaining]');
    if (remEl) {
      remEl.textContent = resumable
        ? `متبقي ${formatDurationAr(computeRemainingSec(entry, reading.durationSec))}`
        : '';
    }
    const rstBtn = card.querySelector('[data-rec-restart]');
    if (rstBtn) rstBtn.hidden = !resumable;
    if (playing !== './' + reading.file) {
      const bar = card.querySelector('[data-rec-progress]');
      if (bar) {
        const dur = entry?.duration > 0 ? entry.duration : reading.durationSec;
        const pct = resumable && dur > 0 ? Math.min(100, (entry.currentTime / dur) * 100) : 0;
        bar.style.width = `${pct}%`;
      }
    }
  });
}

function familyReadingsPage() {
  const totalSec = getTotalRecitationsDurationSec();
  const offlineState = getOfflineMediaState();
  const cardsHtml = familyReadings.map((reading, i) => {
    const isCached = Boolean(offlineState.filesStatus?.[reading.file]);
    const entry = progressMap[reading.id];
    const resumable = isResumableProgress(entry, reading.durationSec);
    const dur = entry?.duration > 0 ? entry.duration : reading.durationSec;
    const pct = resumable && dur > 0 ? Math.min(100, (entry.currentTime / dur) * 100) : 0;
    const seq = String(i + 1).padStart(2, '0').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
    return `<article class="rec-card" data-rec-file="${esc(reading.file)}" data-rec-id="${esc(reading.id)}" data-playback="idle" aria-labelledby="rec-title-${esc(reading.id)}">
      <div class="rec-card-top">
        <span class="rec-num" aria-hidden="true">${seq}</span>
        <div class="rec-badges">
          <span class="rec-duration" dir="ltr">${esc(formatDurationAr(reading.durationSec))}</span>
          <span class="rec-completed-badge" data-rec-completed="${esc(reading.file)}" ${entry?.completed ? '' : 'hidden'}>مكتملة</span>
          <span class="rec-offline-badge" data-rec-offline="${esc(reading.file)}" ${isCached ? '' : 'hidden'}>متاح بدون إنترنت</span>
        </div>
      </div>
      <h2 id="rec-title-${esc(reading.id)}" class="rec-card-title">${esc(reading.title)}</h2>
      <p class="rec-card-desc">${esc(reading.description)}</p>
      <div class="rec-play-row">
        <button type="button" class="rec-play-btn" data-rec-toggle="${esc(reading.file)}" data-title="${esc(reading.title)}" aria-label="${resumable ? 'متابعة الاستماع' : 'تشغيل'} ${esc(reading.title)}" aria-pressed="false">${MEDIA_PLAY_ICON}${MEDIA_PAUSE_ICON}${MEDIA_SPINNER_ICON}</button>
        <div class="rec-waveform" aria-hidden="true">${MEDIA_WAVEFORM_SVG}</div>
      </div>
      <div class="rec-status-row"><span data-rec-status="${esc(reading.file)}" role="status" aria-live="polite"></span><span class="rec-remaining" data-rec-remaining="${esc(reading.file)}">${resumable ? 'متبقي ' + esc(formatDurationAr(computeRemainingSec(entry, reading.durationSec))) : ''}</span></div>
      <div class="rec-progress" aria-hidden="true"><div class="rec-progress-fill" data-rec-progress="${esc(reading.file)}" style="width:${pct}%"></div></div>
      <div class="rec-card-foot">
        <div class="rec-foot-top">
          <a class="rec-read-link" href="#recitations/${reading.surah}">${iconSvg('mushaf')}<span>اقرأ أثناء الاستماع</span></a>
          <button type="button" class="rec-card-restart" data-rec-restart="${esc(reading.id)}" ${resumable ? '' : 'hidden'}>البدء من البداية</button>
        </div>
        <div class="rec-card-actions">
          <button type="button" class="rec-action-btn rec-dl-btn" data-rec-dl="${esc(reading.file)}" data-dl-state="${isCached ? 'ready' : 'idle'}">${iconSvg(isCached ? 'checkCircle' : 'download')}<span>${isCached ? 'إزالة التحميل' : 'تحميل للاستماع بدون إنترنت'}</span></button>
          <button type="button" class="rec-action-btn rec-share-btn" data-rec-share="${esc(reading.id)}" aria-label="مشاركة ${esc(reading.title)}">${iconSvg('share')}<span>مشاركة</span></button>
        </div>
        <p class="rec-dl-feedback" data-rec-dl-err="${esc(reading.file)}" role="alert"></p>
      </div>
    </article>`;
  }).join('');

  return `<div class="rec-lib">
    <section class="rec-hero" aria-labelledby="rec-hero-heading">
      <div class="rec-hero-art-wrap" aria-hidden="true">
        <img class="rec-hero-art" src="./recitations-card.webp" alt="" width="1200" height="462" decoding="async" onerror="this.closest('.rec-hero')?.classList.add('rec-art-fallback')">
        <div class="rec-hero-scrim"></div>
      </div>
      <div class="rec-hero-body">
        <span class="rec-hero-eyebrow">وَاذْكُر رَّبَّكَ كَثِيرًا</span>
        <h1 id="rec-hero-heading" class="rec-hero-title">تلاوات جدي</h1>
        <p class="rec-hero-subtitle">بصوت الحاج حسن الشافعي رحمه الله</p>
        <p class="rec-hero-dua">اللهم اغفر له وارحمه، واجعل القرآن نورًا له في قبره.</p>
        <div class="rec-hero-footer">
          <button type="button" class="rec-hero-cta" id="rec-start-btn">${MEDIA_PLAY_ICON}<span>ابدأ الاستماع</span></button>
          <div class="rec-stats">
            <span class="rec-stat-pill">${num(familyReadings.length)} تلاوات</span>
            <span class="rec-stat-pill">المدة الإجمالية: <span dir="ltr">${esc(formatDurationAr(totalSec))}</span></span>
          </div>
        </div>
      </div>
    </section>
    ${continuePanelHtml()}
    <div class="rec-modes-bar">
      <h2 class="rec-modes-title">قائمة التلاوات</h2>
      <div class="rec-modes-group" role="group" aria-label="وضع التشغيل">
        ${[['normal','تشغيل عادي'],['continuous','تشغيل متتابع'],['repeat','تكرار التلاوة']].map(([m,label]) =>
          `<button type="button" class="rec-mode-btn" data-playback-mode="${m}" aria-pressed="${playbackMode === m}">${label}</button>`
        ).join('')}
      </div>
    </div>
    <div class="rec-grid" aria-label="قائمة تلاوات جدي">${cardsHtml}</div>
  </div>`;
}

function syncRecitationsLibrary(snapshot) {
  const cards = document.querySelectorAll('.rec-card[data-rec-file]');
  const activeSrc = snapshot?.source || playing;
  const activeState = snapshot?.state || homePlaybackState || 'idle';
  const activeError = snapshot?.error || homePlaybackError || '';
  const pct = snapshot && Number.isFinite(snapshot.duration) && snapshot.duration > 0
    ? Math.max(0, Math.min(100, (snapshot.currentTime / snapshot.duration) * 100))
    : 0;

  cards.forEach(card => {
    const file = card.dataset.recFile;
    const isMatch = activeSrc === './' + file;
    const st = isMatch ? (activeState === 'ended' ? 'idle' : activeState) : 'idle';
    card.dataset.playback = st;

    const btn = card.querySelector('[data-rec-toggle]');
    if (btn) {
      const title = btn.dataset.title || '';
      btn.setAttribute('aria-pressed', st === 'playing' ? 'true' : 'false');
      btn.setAttribute('aria-label',
        st === 'playing' ? `إيقاف مؤقت: ${title}` :
        st === 'paused' ? `متابعة تشغيل: ${title}` :
        st === 'loading' || st === 'buffering' ? `جارٍ تحميل: ${title}` :
        st === 'error' ? `تعذّر التشغيل، إعادة المحاولة: ${title}` :
        `تشغيل ${title}`
      );
    }

    const statusEl = card.querySelector('[data-rec-status]');
    if (statusEl) {
      statusEl.textContent =
        st === 'playing' ? 'قيد التشغيل' :
        st === 'paused' ? 'متوقف مؤقتًا' :
        st === 'loading' || st === 'buffering' ? 'جارٍ التحميل…' :
        st === 'error' ? (activeError || 'تعذّر تشغيل التسجيل') : '';
    }

    const bar = card.querySelector('[data-rec-progress]');
    if (bar) bar.style.width = isMatch && st !== 'idle' ? `${pct}%` : '0%';
  });

  const startBtn = $('#rec-start-btn');
  const firstReading = familyReadings[0];
  if (startBtn && firstReading) {
    const firstActive = activeSrc === './' + firstReading.file;
    const otherActive = Boolean(activeSrc) && !firstActive && activeState !== 'idle';
    let label = 'ابدأ الاستماع';
    let aria = `ابدأ الاستماع: ${firstReading.title}`;
    let icon = MEDIA_PLAY_ICON;
    if (firstActive) {
      if (activeState === 'playing') {
        label = 'إيقاف مؤقت';
        aria = `إيقاف مؤقت: ${firstReading.title}`;
        icon = MEDIA_PAUSE_ICON;
      } else if (activeState === 'paused') {
        label = 'متابعة الاستماع';
        aria = `متابعة الاستماع: ${firstReading.title}`;
      } else if (activeState === 'loading' || activeState === 'buffering') {
        label = 'جارٍ التحميل';
        aria = `جارٍ تحميل: ${firstReading.title}`;
        icon = MEDIA_SPINNER_ICON;
      } else if (activeState === 'ended') {
        label = 'استمع مجددًا';
        aria = `استمع مجددًا: ${firstReading.title}`;
      } else if (activeState === 'error') {
        label = 'إعادة المحاولة';
        aria = `إعادة محاولة تشغيل: ${firstReading.title}`;
      }
    } else if (otherActive) {
      label = 'تشغيل التلاوة الأولى';
      aria = `تشغيل التلاوة الأولى: ${firstReading.title}`;
    }
    startBtn.innerHTML = `${icon}<span>${label}</span>`;
    startBtn.setAttribute('aria-label', aria);
    startBtn.dataset.ctaState = firstActive ? activeState : 'idle';
  }
}

function syncRecitationsOffline(snapshot) {
  document.querySelectorAll('[data-rec-offline]').forEach(badge => {
    const file = badge.dataset.recOffline;
    badge.hidden = !Boolean(snapshot?.filesStatus?.[file]);
  });
  document.querySelectorAll('[data-rec-dl]').forEach(btn => {
    const file = btn.dataset.recDl;
    const isCached = Boolean(snapshot?.filesStatus?.[file]);
    const op = snapshot?.fileOps?.[file] || { status: 'idle', percent: 0, error: '' };
    const mediaMeta = OFFLINE_MEDIA.find(m => m.file === file);
    const sizeText = mediaMeta ? formatBytesAr(mediaMeta.bytes) : '';
    const errEl = document.querySelector(`[data-rec-dl-err="${file}"]`);

    if (op.status === 'downloading') {
      btn.dataset.dlState = 'downloading';
      btn.disabled = true;
      const pctText = Number.isFinite(op.percent) ? ` (${num(op.percent)}٪)` : '';
      btn.innerHTML = `${iconSvg('download')}<span>جارٍ التحميل${pctText}</span>`;
      btn.setAttribute('aria-label', `جارٍ تحميل التلاوة${pctText}`);
      if (errEl) errEl.textContent = '';
    } else if (op.status === 'removing') {
      btn.dataset.dlState = 'removing';
      btn.disabled = true;
      btn.innerHTML = `${iconSvg('trash')}<span>جارٍ الإزالة…</span>`;
      if (errEl) errEl.textContent = '';
    } else if (op.status === 'error' && !isCached) {
      btn.dataset.dlState = 'error';
      btn.disabled = false;
      btn.innerHTML = `${iconSvg('download')}<span>إعادة المحاولة</span>`;
      btn.setAttribute('aria-label', `إعادة محاولة تحميل التلاوة (${sizeText})`);
      if (errEl) errEl.textContent = op.error || 'تعذّر التحميل.';
    } else if (isCached) {
      btn.dataset.dlState = 'ready';
      btn.disabled = false;
      btn.innerHTML = `${iconSvg('trash')}<span>إزالة التحميل</span>`;
      btn.setAttribute('aria-label', `إزالة التحميل من الجهاز (${sizeText})`);
      if (errEl) errEl.textContent = '';
    } else {
      btn.dataset.dlState = 'idle';
      btn.disabled = false;
      btn.innerHTML = `${iconSvg('download')}<span>تحميل (${sizeText})</span>`;
      btn.setAttribute('aria-label', `تحميل للاستماع بدون إنترنت (${sizeText})`);
      if (errEl) errEl.textContent = '';
    }
  });
}

let pendingRemoveFile = null;
let shareDialogReading = null;
let shareDialogMode = 'recitation';
let shareLastTrigger = null;
let removeLastTrigger = null;
let removeDialogSource = 'recitation';

function isMediaFileActivelyPlaying(file) {
  if (!file) return false;
  if (file === RAMADAN_MEDIA_FILE) {
    const v = $('#ramadan-video');
    return Boolean(v && !v.paused && !v.ended);
  }
  const a = $('#audio');
  return Boolean(playing === './' + file && a && !a.paused && !a.ended);
}

function resetRemoveDialogContext() {
  pendingRemoveFile = null;
  removeDialogSource = '';
  const dialog = $('#remove-media-dialog');
  if (dialog) {
    delete dialog.dataset.customCopy;
    delete dialog.dataset.removeSource;
    delete dialog.dataset.removeFile;
  }
  const noteEl = $('#remove-media-note');
  if (noteEl) {
    noteEl.hidden = true;
    noteEl.textContent = '';
  }
  const confirmBtn = $('#confirm-remove-media');
  if (confirmBtn) confirmBtn.disabled = false;
}

function configureRemoveDialog({ source, file, title, desc, confirmLabel = 'إزالة التحميل', noteText = '', blocked = false, triggerEl = null }) {
  const dialog = $('#remove-media-dialog');
  const item = OFFLINE_MEDIA.find(i => i.file === file);
  if (!dialog || !file || !item) return false;
  removeDialogSource = source;
  pendingRemoveFile = file;
  removeLastTrigger = triggerEl || document.activeElement;
  delete dialog.dataset.customCopy;
  dialog.dataset.removeSource = source;
  dialog.dataset.removeFile = file;
  $('#remove-media-title').textContent = title;
  $('#remove-media-desc').textContent = desc;
  const noteEl = $('#remove-media-note');
  if (noteEl) {
    noteEl.hidden = !noteText;
    noteEl.textContent = noteText;
  }
  const confirmBtn = $('#confirm-remove-media');
  if (confirmBtn) {
    confirmBtn.textContent = confirmLabel;
    confirmBtn.disabled = Boolean(blocked);
  }
  dialog.showModal();
  return true;
}

function openHomeRemoveMediaDialog(file, triggerEl) {
  const item = OFFLINE_MEDIA.find(i => i.file === file);
  if (!item) return;
  const snap = getOfflineMediaState();
  const opStatus = snap.fileOps?.[file]?.status;
  const bulkBusy = snap.status === 'downloading';
  let noteText = '';
  let blocked = false;
  if (isMediaFileActivelyPlaying(file)) {
    noteText = 'هذا الملف قيد التشغيل الآن. أوقفه مؤقتًا قبل إزالته.';
    blocked = true;
  } else if (opStatus === 'downloading') {
    noteText = 'هذا الملف قيد التحميل الآن. انتظر حتى يكتمل التحميل.';
    blocked = true;
  } else if (bulkBusy) {
    noteText = 'التحميل الجماعي جارٍ الآن. انتظر اكتماله قبل إزالة الملف.';
    blocked = true;
  }
  configureRemoveDialog({
    source: 'home',
    file,
    title: 'إزالة الملف من الجهاز؟',
    desc: `سيتم حذف النسخة المحفوظة من «${item.title}» (${formatBytesAr(item.bytes)}) فقط، مع الاحتفاظ بسجل الاستماع والمشاهدة بالكامل.`,
    confirmLabel: 'تأكيد الإزالة',
    noteText,
    blocked,
    triggerEl
  });
}

function openRemoveMediaDialog(file, triggerEl) {
  const item = OFFLINE_MEDIA.find(i => i.file === file);
  if (!item) return;
  const isPlayingThis = isMediaFileActivelyPlaying(file);
  const snap = getOfflineMediaState();
  const bulkBusy = snap.status === 'downloading';
  const noteText = isPlayingThis
    ? 'هذه التلاوة قيد التشغيل الآن. أوقفها مؤقتًا قبل إزالتها.'
    : bulkBusy
      ? 'التحميل الجماعي جارٍ الآن. انتظر اكتماله قبل إزالة التلاوة.'
      : '';
  configureRemoveDialog({
    source: 'recitation',
    file,
    title: 'إزالة التلاوة من الجهاز؟',
    desc: `سيتم حذف النسخة المحفوظة من «${item.title}» (${formatBytesAr(item.bytes)}) فقط، وستحتاج إلى الاتصال بالإنترنت للاستماع إليها مجددًا.`,
    confirmLabel: 'إزالة التحميل',
    noteText,
    blocked: isPlayingThis || bulkBusy,
    triggerEl
  });
}

function openRemoveVideoDialog(triggerEl) {
  const item = OFFLINE_MEDIA.find(i => i.file === RAMADAN_MEDIA_FILE);
  if (!item) return;
  const isPlayingThis = isMediaFileActivelyPlaying(RAMADAN_MEDIA_FILE);
  const snap = getOfflineMediaState();
  const bulkBusy = snap.status === 'downloading';
  const noteText = isPlayingThis
    ? 'الفيديو قيد التشغيل الآن. أوقفه مؤقتًا قبل إزالته.'
    : bulkBusy
      ? 'التحميل الجماعي جارٍ الآن. انتظر اكتماله قبل إزالة الفيديو.'
      : '';
  configureRemoveDialog({
    source: 'ramadan',
    file: RAMADAN_MEDIA_FILE,
    title: 'إزالة تحميل الفيديو؟',
    desc: `سيتم حذف النسخة المحفوظة من «${item.title}» (${formatBytesAr(item.bytes)}) فقط، وسيظل تقدم المشاهدة محفوظًا.`,
    confirmLabel: 'إزالة التحميل',
    noteText,
    blocked: isPlayingThis || bulkBusy,
    triggerEl
  });
}

function updateShareDialogUrls() {
  const useTs = Boolean($('#share-with-ts')?.checked);
  const tsVal = useTs ? Number($('#share-with-ts')?.dataset.ts || 0) : null;
  if (shareDialogMode === 'ramadan') {
    const url = buildRamadanShareUrl(tsVal);
    const waLink = $('#share-whatsapp-link');
    if (waLink) waLink.href = buildRamadanWhatsAppUrl(url, tsVal);
    const urlInput = $('#share-url-input');
    if (urlInput) urlInput.value = url;
    return;
  }
  if (!shareDialogReading) return;
  const url = buildShareUrl(shareDialogReading, tsVal);
  const waLink = $('#share-whatsapp-link');
  if (waLink) waLink.href = buildWhatsAppUrl(shareDialogReading, url);
  const urlInput = $('#share-url-input');
  if (urlInput) urlInput.value = url;
}

function openRamadanShareDialog(triggerEl) {
  const dialog = $('#share-dialog');
  if (!dialog) return;
  shareDialogMode = 'ramadan';
  shareDialogReading = null;
  shareLastTrigger = triggerEl || document.activeElement;
  $('#share-dialog-title').textContent = 'مشاركة الابتهالات';
  $('#share-track-name').textContent = RAMADAN_SHARE_TITLE;
  $('#share-feedback').textContent = '';
  $('#share-manual-copy').hidden = true;

  const st = ramadanController?.getState?.();
  const saved = ramadanController?.getSavedProgress?.();
  const videoEl = $('#ramadan-video');
  const isActive = Boolean(st?.hasStarted && videoEl && Number.isFinite(videoEl.currentTime) && videoEl.currentTime >= 1);
  const curPos = isActive
    ? Math.floor(videoEl.currentTime)
    : (saved && !saved.completed && saved.currentTime >= 5 && saved.currentTime < RAMADAN_DURATION_SEC - 1 ? Math.floor(saved.currentTime) : 0);

  const tsWrap = $('#share-ts-wrap');
  const tsCheck = $('#share-with-ts');
  const tsLabel = $('#share-ts-label');
  const validTs = curPos >= 1 ? normalizeValidTimestamp(curPos, RAMADAN_DURATION_SEC) : null;
  if (validTs !== null) {
    tsWrap.hidden = false;
    tsCheck.checked = false;
    tsCheck.dataset.ts = String(validTs);
    tsLabel.textContent = isActive
      ? `المشاركة من الوقت الحالي (${formatDurationAr(validTs)})`
      : `المشاركة من آخر موضع محفوظ (${formatDurationAr(validTs)})`;
  } else {
    tsWrap.hidden = true;
    tsCheck.checked = false;
    tsCheck.dataset.ts = '';
  }

  const nativeBtn = $('#share-native-btn');
  nativeBtn.hidden = typeof navigator.share !== 'function';
  nativeBtn.innerHTML = `${iconSvg('share')}<span>مشاركة الابتهالات</span>`;
  const copyBtn = $('#share-copy-btn');
  if (copyBtn) copyBtn.innerHTML = `${iconSvg('copy')}<span>نسخ الرابط</span>`;
  const waBtn = $('#share-whatsapp-link');
  if (waBtn) waBtn.innerHTML = `${iconSvg('whatsapp')}<span>مشاركة عبر واتساب</span>`;
  updateShareDialogUrls();
  dialog.showModal();
}

function openShareDialog(reading, triggerEl) {
  const dialog = $('#share-dialog');
  if (!dialog || !reading) return;
  shareDialogMode = 'recitation';
  shareDialogReading = reading;
  shareLastTrigger = triggerEl || document.activeElement;
  $('#share-dialog-title').textContent = 'مشاركة التلاوة';
  $('#share-track-name').textContent = reading.title;
  $('#share-feedback').textContent = '';
  $('#share-manual-copy').hidden = true;

  const activeThis = playing === './' + reading.file;
  const saved = progressMap[reading.id];
  const curPos = activeThis
    ? Math.floor(Number($('#audio')?.currentTime) || 0)
    : (isResumableProgress(saved, reading.durationSec) ? Math.floor(saved.currentTime) : 0);

  const tsWrap = $('#share-ts-wrap');
  const tsCheck = $('#share-with-ts');
  const tsLabel = $('#share-ts-label');
  const validTs = curPos >= 1 ? normalizeValidTimestamp(curPos, reading.durationSec) : null;
  if (validTs !== null) {
    tsWrap.hidden = false;
    tsCheck.checked = false;
    tsCheck.dataset.ts = String(validTs);
    tsLabel.textContent = `مشاركة من الوقت الحالي (${formatDurationAr(validTs)})`;
  } else {
    tsWrap.hidden = true;
    tsCheck.checked = false;
    tsCheck.dataset.ts = '';
  }

  const nativeBtn = $('#share-native-btn');
  nativeBtn.hidden = typeof navigator.share !== 'function';
  nativeBtn.innerHTML = `${iconSvg('share')}<span>مشاركة التلاوة</span>`;
  const copyBtn = $('#share-copy-btn');
  if (copyBtn) copyBtn.innerHTML = `${iconSvg('copy')}<span>نسخ الرابط</span>`;
  const waBtn = $('#share-whatsapp-link');
  if (waBtn) waBtn.innerHTML = `${iconSvg('whatsapp')}<span>مشاركة عبر واتساب</span>`;
  updateShareDialogUrls();
  dialog.showModal();
}

$('#cancel-remove-media')?.addEventListener('click', () => {
  $('#remove-media-dialog')?.close();
  resetRemoveDialogContext();
  removeLastTrigger?.focus?.();
});
$('#confirm-remove-media')?.addEventListener('click', async () => {
  const file = pendingRemoveFile;
  const source = removeDialogSource;
  resetRemoveDialogContext();
  $('#remove-media-dialog')?.close();
  if (!file) { removeLastTrigger?.focus?.(); return; }
  const bulkBusy = getOfflineMediaState().status === 'downloading';
  if (source === 'home') {
    const errEl = document.querySelector(`[data-oc-file-err="${file}"]`);
    const opStatus = getOfflineMediaState().fileOps?.[file]?.status;
    if (isMediaFileActivelyPlaying(file)) {
      if (errEl) { errEl.hidden = false; errEl.dataset.kind = 'info'; setTextIfChanged(errEl, 'هذا الملف قيد التشغيل الآن. أوقفه مؤقتًا قبل إزالته.'); }
      removeLastTrigger?.focus?.();
      return;
    }
    if (opStatus === 'downloading' || bulkBusy) {
      if (errEl) { errEl.hidden = false; errEl.dataset.kind = 'info'; setTextIfChanged(errEl, 'التحميل جارٍ الآن. انتظر اكتماله قبل الإزالة.'); }
      removeLastTrigger?.focus?.();
      return;
    }
    const result = await removeSingleMediaFile(file);
    if (!result?.ok) {
      if (errEl) { errEl.hidden = false; errEl.dataset.kind = 'error'; setTextIfChanged(errEl, result?.error || 'تعذّرت إزالة الملف من الجهاز.'); }
      removeLastTrigger?.focus?.();
      return;
    }
    const nextBtn = document.querySelector(`[data-oc-file-action="${file}"]`);
    if (nextBtn && !nextBtn.hidden && !nextBtn.disabled) nextBtn.focus();
    else $('#download-offline-media')?.focus?.();
    return;
  }
  // Recheck active playback immediately before deletion
  if (file === RAMADAN_MEDIA_FILE) {
    const v = $('#ramadan-video');
    if (v && !v.paused && !v.ended) {
      const errEl = $('#ramadan-dl-err');
      if (errEl) errEl.textContent = 'الفيديو قيد التشغيل الآن. أوقفه مؤقتًا قبل إزالته.';
      removeLastTrigger?.focus?.();
      return;
    }
    const result = await removeSingleMediaFile(file);
    if (!result?.ok) {
      const errEl = $('#ramadan-dl-err');
      if (errEl) errEl.textContent = result?.error || 'تعذّرت إزالة الفيديو من الجهاز.';
      if (removeLastTrigger && removeLastTrigger.isConnected && !removeLastTrigger.hidden && !removeLastTrigger.disabled) {
        removeLastTrigger.focus();
      } else {
        $('#ramadan-dl-btn')?.focus?.();
      }
      return;
    }
    // After successful removal, the remove button is hidden; focus the newly visible download button
    const dlBtn = $('#ramadan-dl-btn');
    if (dlBtn && !dlBtn.hidden && !dlBtn.disabled) dlBtn.focus();
    else $('#ramadan-share-btn')?.focus?.();
    return;
  }
  if (playing === './' + file && !$('#audio')?.paused && !$('#audio')?.ended) {
    const errEl = document.querySelector(`[data-rec-dl-err="${file}"]`);
    if (errEl) errEl.textContent = 'هذه التلاوة قيد التشغيل الآن. أوقفها مؤقتًا قبل إزالتها.';
    removeLastTrigger?.focus?.();
    return;
  }
  const result = await removeSingleMediaFile(file);
  if (!result?.ok) {
    const errEl = document.querySelector(`[data-rec-dl-err="${file}"]`);
    if (errEl) errEl.textContent = result?.error || 'تعذّرت إزالة التلاوة من الجهاز.';
  }
  removeLastTrigger?.focus?.();
});
$('#remove-media-dialog')?.addEventListener('click', event => {
  if (event.target === event.currentTarget) {
    event.currentTarget.close();
    resetRemoveDialogContext();
    removeLastTrigger?.focus?.();
  }
});
$('#remove-media-dialog')?.addEventListener('cancel', () => {
  resetRemoveDialogContext();
  queueMicrotask(() => removeLastTrigger?.focus?.());
});
$('#close-share-dialog')?.addEventListener('click', () => {
  $('#share-dialog')?.close();
  shareLastTrigger?.focus?.();
});
$('#share-dialog')?.addEventListener('click', event => {
  if (event.target === event.currentTarget) { event.currentTarget.close(); shareLastTrigger?.focus?.(); }
});
$('#share-with-ts')?.addEventListener('change', updateShareDialogUrls);
$('#share-native-btn')?.addEventListener('click', async () => {
  const useTs = Boolean($('#share-with-ts')?.checked);
  const rawTs = useTs ? Number($('#share-with-ts')?.dataset.ts || 0) : null;
  if (shareDialogMode === 'ramadan') {
    const url = buildRamadanShareUrl(rawTs);
    try {
      await navigator.share({ title: RAMADAN_SHARE_TITLE, text: buildRamadanShareMessage(rawTs), url });
    } catch (err) {
      if (err?.name !== 'AbortError') $('#share-feedback').textContent = 'تعذّرت المشاركة المباشرة. يمكنك نسخ الرابط.';
    }
    return;
  }
  if (!shareDialogReading) return;
  const url = buildShareUrl(shareDialogReading, rawTs);
  try {
    await navigator.share({ title: shareDialogReading.title, text: buildShareMessage(shareDialogReading), url });
  } catch (err) {
    if (err?.name !== 'AbortError') $('#share-feedback').textContent = 'تعذّرت المشاركة المباشرة. يمكنك نسخ الرابط.';
  }
});
$('#share-copy-btn')?.addEventListener('click', async () => {
  const useTs = Boolean($('#share-with-ts')?.checked);
  const rawTs = useTs ? Number($('#share-with-ts')?.dataset.ts || 0) : null;
  const url = shareDialogMode === 'ramadan'
    ? buildRamadanShareUrl(rawTs)
    : (shareDialogReading ? buildShareUrl(shareDialogReading, rawTs) : '');
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    $('#share-feedback').textContent = 'تم نسخ الرابط';
  } catch {
    $('#share-manual-copy').hidden = false;
    const inp = $('#share-url-input');
    inp.value = url;
    inp.select();
    $('#share-feedback').textContent = 'انسخ الرابط يدويًا من المربع أعلاه';
  }
});
const RAMADAN_VIDEO_FILE = './grandfather-ramadan.mp4';
const RAMADAN_POSTER_FILE = './ramadan-video-poster.webp';
let ramadanController = null;

function ramadanPage() {
  return `<div class="ramadan-page">
    <section class="ramadan-hero" id="ramadan-hero" aria-labelledby="ramadan-title">
      <div class="ramadan-hero-art-wrap" aria-hidden="true">
        <img class="ramadan-hero-art" id="ramadan-hero-art" src="./ramadan-card.webp" alt="" decoding="async">
        <div class="ramadan-hero-scrim"></div>
      </div>
      <div class="ramadan-hero-body">
        <span class="ramadan-hero-eyebrow">${iconSvg('crescent')}<span>من ذكرياتنا الرمضانية</span></span>
        <h1 class="ramadan-hero-title" id="ramadan-title">ابتهالات رمضان</h1>
        <p class="ramadan-hero-subtitle">بصوت الحاج حسن الشافعي رحمه الله</p>
        <p class="ramadan-hero-dua">اللهم اغفر له وارحمه، واجعل قبره روضةً من رياض الجنة.</p>
        <div class="ramadan-hero-footer">
          <button type="button" class="ramadan-hero-cta" id="ramadan-start-btn" data-ramadan-state="idle">
            ${iconSvg('play')}
            <span id="ramadan-start-label">ابدأ المشاهدة</span>
          </button>
          <span class="ramadan-duration-pill" aria-label="مدة التسجيل اثنتا عشرة دقيقة وسبع ثوانٍ">المدة: <span dir="ltr">١٢:٠٧</span></span>
          <span class="ramadan-completed-badge" id="ramadan-completed-badge" hidden></span>
        </div>
      </div>
    </section>

    <section class="ramadan-resume" id="ramadan-resume-panel" aria-label="أكمل المشاهدة" hidden>
      <div class="ramadan-resume-info">
        <span class="ramadan-resume-eyebrow">أكمل المشاهدة</span>
        <h2 class="ramadan-resume-title">ابتهالات رمضان</h2>
        <div class="ramadan-resume-meta">
          <span><span id="rv-resume-cur" dir="ltr">٠:٠٠</span> من <span id="rv-resume-dur" dir="ltr">١٢:٠٧</span></span>
          <span id="rv-resume-rem">متبقي ١٢:٠٧</span>
        </div>
        <div class="ramadan-resume-progress" aria-hidden="true">
          <div class="ramadan-resume-progress-fill" id="rv-resume-fill"></div>
        </div>
      </div>
      <div class="ramadan-resume-actions">
        <button type="button" class="ramadan-resume-btn" id="rv-resume-continue">متابعة المشاهدة</button>
        <button type="button" class="ramadan-restart-btn" id="rv-resume-restart">البدء من البداية</button>
      </div>
    </section>

    <section class="ramadan-theater-section" aria-label="مشغل ابتهالات رمضان">
      <div class="ramadan-theater" id="ramadan-theater">
        <div class="ramadan-video-frame" id="ramadan-video-frame">
          <video id="ramadan-video" class="ramadan-video" controls playsinline preload="none" poster="${RAMADAN_POSTER_FILE}" src="${RAMADAN_VIDEO_FILE}" aria-label="ابتهالات رمضان بصوت الحاج حسن الشافعي رحمه الله"></video>
          <div class="ramadan-poster-overlay" id="ramadan-poster-overlay">
            <span class="ramadan-fallback-label" id="ramadan-fallback-label" hidden>ابتهالات رمضان — الحاج حسن الشافعي</span>
            <button type="button" class="ramadan-play-btn" id="ramadan-play-overlay" aria-label="تشغيل ابتهالات رمضان">
              <svg class="ramadan-play-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><polygon points="11.5,8.2 24.5,16 11.5,23.8" fill="currentColor"/></svg>
            </button>
          </div>
        </div>
      </div>
      <div class="ramadan-status-bar">
        <span class="ramadan-status-text" id="ramadan-status-text" role="status" aria-live="polite">الحاج حسن الشافعي · ابتهالات رمضان المباركة</span>
        <span class="ramadan-status-duration" dir="ltr">١٢:٠٧</span>
      </div>
    </section>

    <div class="ramadan-deeplink-bar" id="ramadan-deeplink-bar" hidden>
      <button type="button" class="ramadan-deeplink-cta" id="ramadan-deeplink-btn">
        ${iconSvg('play')}<span id="ramadan-deeplink-label">المشاهدة من ٠:٠٠</span>
      </button>
    </div>

    <section class="ramadan-actions-grid" aria-label="التحميل والمشاركة">
      <article class="ramadan-action-card" id="ramadan-dl-card">
        <div>
          <div class="ramadan-action-head">
            <h2 class="ramadan-action-title">${iconSvg('download')}<span>المشاهدة بدون إنترنت</span></h2>
            <span class="ramadan-dl-badge" id="ramadan-dl-badge" hidden>${iconSvg('checkCircle')}<span>متاح بدون إنترنت</span></span>
          </div>
          <p class="ramadan-action-desc">احتفظ بالابتهالات على جهازك وشاهدها في أي وقت.</p>
        </div>
        <div class="ramadan-dl-size" id="ramadan-dl-size">${esc(formatBytesAr(34751302))}</div>
        <div class="ramadan-dl-progress-wrap" id="ramadan-dl-progress-wrap" hidden>
          <div class="ramadan-dl-track" role="progressbar" aria-label="تقدم تحميل الفيديو" aria-valuemin="0" aria-valuemax="100" id="ramadan-dl-progressbar">
            <div class="ramadan-dl-fill" id="ramadan-dl-fill"></div>
          </div>
          <span class="ramadan-dl-meta" id="ramadan-dl-meta">جارٍ تحميل الفيديو...</span>
        </div>
        <p class="ramadan-dl-err" id="ramadan-dl-err" role="alert"></p>
        <div class="ramadan-action-btns">
          <button type="button" class="ramadan-action-primary" id="ramadan-dl-btn">${iconSvg('download')}<span>تحميل الفيديو</span></button>
          <button type="button" class="ramadan-action-remove" id="ramadan-remove-btn" hidden>${iconSvg('trash')}<span>إزالة التحميل</span></button>
        </div>
      </article>

      <article class="ramadan-action-card" id="ramadan-share-card">
        <div>
          <h2 class="ramadan-action-title">${iconSvg('share')}<span>شارك الابتهالات</span></h2>
          <p class="ramadan-action-desc">شارك هذه الابتهالات مع من تحب.</p>
        </div>
        <div class="ramadan-action-btns">
          <button type="button" class="ramadan-action-primary" id="ramadan-share-btn">${iconSvg('share')}<span>مشاركة الابتهالات</span></button>
        </div>
      </article>
    </section>

    <a class="ramadan-related" href="#recitations" aria-label="الانتقال إلى تلاوات جدي">
      <img class="ramadan-related-art" src="./recitations-card.webp" alt="" loading="lazy" decoding="async" aria-hidden="true">
      <div class="ramadan-related-body">
        <span class="ramadan-related-eyebrow">المزيد من التسجيلات</span>
        <h2 class="ramadan-related-title">تلاوات جدي</h2>
        <p class="ramadan-related-desc">استمع إلى تلاوات القرآن الكريم بصوت جدي رحمه الله.</p>
        <span class="ramadan-related-cta">${iconSvg('mic')}<span>استمع إلى التلاوات</span></span>
      </div>
    </a>
  </div>`;
}

let ramadanVideoEventsCleanup = null;

function cleanupRamadanPage() {
  if (typeof ramadanVideoEventsCleanup === 'function') {
    const fn = ramadanVideoEventsCleanup;
    ramadanVideoEventsCleanup = null;
    fn();
  }
  if (ramadanController) {
    const ctrl = ramadanController;
    ramadanController = null;
    ctrl.dispose();
  }
}

function updateRamadanDeepLinkUI() {
  const parsed = parseRamadanHash(location.hash, RAMADAN_DURATION_SEC);
  const dlBar = $('#ramadan-deeplink-bar');
  const dlCta = $('#ramadan-deeplink-btn');
  const dlLabel = $('#ramadan-deeplink-label');
  if (!dlBar || !dlCta || !dlLabel) return;
  if (parsed.timestampSec !== null) {
    dlBar.hidden = false;
    dlLabel.textContent = `المشاهدة من ${formatDurationAr(parsed.timestampSec)}`;
    dlCta.setAttribute('aria-label', `المشاهدة من ${formatDurationAr(parsed.timestampSec)}`);
    dlCta.onclick = () => ramadanController?.playAtTimestamp(parsed.timestampSec);
  } else {
    dlBar.hidden = true;
    dlCta.onclick = null;
  }
}

function syncRamadanRemoveDisabled() {
  const rmBtn = $('#ramadan-remove-btn');
  if (!rmBtn || rmBtn.hidden) return;
  const v = $('#ramadan-video');
  const opStatus = getOfflineMediaState().fileOps?.[RAMADAN_MEDIA_FILE]?.status;
  const activeMedia = Boolean(v && !v.paused && !v.ended);
  const busyOp = opStatus === 'downloading' || opStatus === 'removing';
  rmBtn.disabled = activeMedia || busyOp;
}

function syncRamadanOffline(snapshot) {
  const card = $('#ramadan-dl-card');
  if (!card || !snapshot) return;
  const saved = Boolean(snapshot.filesStatus?.[RAMADAN_MEDIA_FILE]);
  const op = snapshot.fileOps?.[RAMADAN_MEDIA_FILE] || { status: 'idle', percent: 0, receivedBytes: 0, error: '' };
  const isDownloading = op.status === 'downloading';
  const isRemoving = op.status === 'removing';
  const isError = op.status === 'error';
  const badge = $('#ramadan-dl-badge');
  const progWrap = $('#ramadan-dl-progress-wrap');
  const progBar = $('#ramadan-dl-progressbar');
  const progFill = $('#ramadan-dl-fill');
  const progMeta = $('#ramadan-dl-meta');
  const dlBtn = $('#ramadan-dl-btn');
  const rmBtn = $('#ramadan-remove-btn');
  const errEl = $('#ramadan-dl-err');

  if (badge) badge.hidden = !saved || isDownloading || isRemoving;
  if (progWrap) progWrap.hidden = !isDownloading;
  if (isDownloading) {
    const pct = Number.isFinite(op.percent) ? Math.max(0, Math.min(100, op.percent)) : null;
    if (progFill) {
      progFill.classList.toggle('indeterminate', pct === null);
      progFill.style.width = pct === null ? '' : `${pct}%`;
    }
    if (progBar) {
      progBar.setAttribute('aria-label', 'تقدم تحميل الفيديو');
      if (pct === null) progBar.removeAttribute('aria-valuenow');
      else progBar.setAttribute('aria-valuenow', String(pct));
    }
    if (progMeta) {
      const sizeTxt = op.receivedBytes > 0
        ? ` · ${formatBytesAr(op.receivedBytes)} من ${formatBytesAr(OFFLINE_MEDIA.find(m => m.file === RAMADAN_MEDIA_FILE)?.bytes || 34751302)}`
        : '';
      progMeta.textContent = pct === null ? `جارٍ تحميل الفيديو...${sizeTxt}` : `جارٍ تحميل الفيديو... (${num(pct)}٪)${sizeTxt}`;
    }
    if (dlBtn) {
      dlBtn.hidden = false;
      dlBtn.disabled = true;
      dlBtn.innerHTML = `${iconSvg('download')}<span>جارٍ التحميل...</span>`;
    }
    if (rmBtn) rmBtn.hidden = true;
    if (errEl) errEl.textContent = '';
    return;
  }

  if (dlBtn) {
    dlBtn.hidden = saved;
    dlBtn.disabled = isRemoving;
    dlBtn.innerHTML = `${iconSvg('download')}<span>${isError ? 'إعادة المحاولة' : 'تحميل الفيديو'}</span>`;
  }
  if (rmBtn) {
    rmBtn.hidden = !saved;
    if (isRemoving) {
      rmBtn.disabled = true;
      rmBtn.innerHTML = `${iconSvg('trash')}<span>جارٍ الإزالة...</span>`;
    } else {
      rmBtn.innerHTML = `${iconSvg('trash')}<span>إزالة التحميل</span>`;
      syncRamadanRemoveDisabled();
    }
  }
  if (errEl) {
    if (isError && op.error) {
      errEl.textContent = /quota|مساحة/i.test(op.error)
        ? 'لا توجد مساحة كافية على جهازك.'
        : op.error;
    } else {
      errEl.textContent = '';
    }
  }
}

function bindRamadanPage() {
  cleanupRamadanPage();
  ramadanController = initRamadanVideoPlayer({
    videoSrc: RAMADAN_VIDEO_FILE,
    posterSrc: RAMADAN_POSTER_FILE
  });

  const v = $('#ramadan-video');
  const onMediaState = () => syncRamadanRemoveDisabled();
  if (v) {
    v.addEventListener('play', onMediaState);
    v.addEventListener('playing', onMediaState);
    v.addEventListener('waiting', onMediaState);
    v.addEventListener('pause', onMediaState);
    v.addEventListener('ended', onMediaState);
    ramadanVideoEventsCleanup = () => {
      v.removeEventListener('play', onMediaState);
      v.removeEventListener('playing', onMediaState);
      v.removeEventListener('waiting', onMediaState);
      v.removeEventListener('pause', onMediaState);
      v.removeEventListener('ended', onMediaState);
    };
  }

  const dlBtn = $('#ramadan-dl-btn');
  if (dlBtn) {
    dlBtn.onclick = async () => {
      const errEl = $('#ramadan-dl-err');
      if (errEl) errEl.textContent = '';
      if (!navigator.onLine) {
        if (errEl) errEl.textContent = 'لا يوجد اتصال بالإنترنت حاليًا.';
        return;
      }
      const res = await downloadSingleMediaFile(RAMADAN_MEDIA_FILE);
      if (!res?.ok && errEl) {
        errEl.textContent = /quota|مساحة/i.test(res?.error || '')
          ? 'لا توجد مساحة كافية على جهازك.'
          : (res?.error || 'تعذّر تحميل الفيديو. حاول مرة أخرى.');
      }
    };
  }
  const rmBtn = $('#ramadan-remove-btn');
  if (rmBtn) rmBtn.onclick = () => openRemoveVideoDialog(rmBtn);
  const shareBtn = $('#ramadan-share-btn');
  if (shareBtn) shareBtn.onclick = () => openRamadanShareDialog(shareBtn);

  updateRamadanDeepLinkUI();
  syncRamadanOffline(getOfflineMediaState());
}

const HERO_SEASON_CONFIG = Object.freeze({
  classic: Object.freeze({
    mode: 'classic',
    desktop: './hero-classic.webp',
    mobile: './hero-classic-mobile.webp',
    verseRef: Object.freeze({ surah: 14, ayah: 41 }),
    seasonLabel: '',
    support: ''
  }),
  'pre-ramadan': Object.freeze({
    mode: 'classic',
    desktop: './hero-classic.webp',
    mobile: './hero-classic-mobile.webp',
    verseRef: Object.freeze({ surah: 14, ayah: 41 }),
    seasonLabel: '',
    support: ''
  }),
  ramadan: Object.freeze({
    mode: 'ramadan',
    desktop: './hero-ramadan.webp',
    mobile: './hero-ramadan-mobile.webp',
    verseRef: Object.freeze({ surah: 2, ayah: 183 }),
    seasonLabel: 'رمضان كريم',
    support: 'اللهم ارحم من كانوا ينتظرونه معنا'
  }),
  'last-ten-nights': Object.freeze({
    mode: 'last-ten-nights',
    desktop: './hero-last-ten-nights.webp',
    mobile: './hero-last-ten-nights-mobile.webp',
    verseRef: Object.freeze({ surah: 97, ayah: 3 }),
    seasonLabel: 'العشر الأواخر من رمضان',
    support: 'اللهم إنك عفو تحب العفو فاعف عنهم'
  }),
  'eid-al-fitr': Object.freeze({
    mode: 'eid-al-fitr',
    desktop: './hero-eid-al-fitr.webp',
    mobile: './hero-eid-al-fitr-mobile.webp',
    verseRef: Object.freeze({ surah: 10, ayah: 58 }),
    seasonLabel: 'عيد فطر مبارك',
    support: 'تقبّل الله طاعاتكم، ورحم من غابوا عنا'
  })
});

let heroVerseToken = 0;
let heroVerseResolved = false;

function heroFallbackFor(season = document.documentElement.dataset.season) {
  return SEASONAL_HERO_FALLBACKS[season] || SEASONAL_HERO_FALLBACKS.classic || FALLBACK_HOME_VERSE;
}

function heroConfigFor(season = document.documentElement.dataset.season) {
  return HERO_SEASON_CONFIG[season] || HERO_SEASON_CONFIG.classic;
}

function isRamadanHeroSeason(season = document.documentElement.dataset.season) {
  return season === 'ramadan' || season === 'last-ten-nights';
}

function heroAssetsFor(seasonOrBool) {
  if (typeof seasonOrBool === 'boolean') {
    return seasonOrBool ? HERO_SEASON_CONFIG.ramadan : HERO_SEASON_CONFIG.classic;
  }
  const cfg = heroConfigFor(seasonOrBool);
  return { desktop: cfg.desktop, mobile: cfg.mobile };
}

function heroCopyHtml(seasonOrBool) {
  const cfg = typeof seasonOrBool === 'boolean'
    ? (seasonOrBool ? HERO_SEASON_CONFIG.ramadan : HERO_SEASON_CONFIG.classic)
    : heroConfigFor(seasonOrBool);
  const resolved = quran ? resolveHomeVerseFromQuran(quran, cfg.verseRef) : null;
  const verseText = resolved ? esc(resolved.text) : 'جارٍ تحميل الآية الكريمة…';
  const refLabel = resolved ? formatVerseRefLabel(resolved) : '';
  const refHref = resolved ? `#quran/${resolved.surah}/${resolved.ayah}` : '#quran';
  const seasonHtml = cfg.seasonLabel
    ? `<span class="hero-season-label">${esc(cfg.seasonLabel)}</span>${cfg.support ? `<p class="hero-support">${esc(cfg.support)}</p>` : ''}`
    : '';
  return `<span class="hero-bismillah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span><blockquote class="hero-verse">${verseText}</blockquote><a class="hero-verse-ref" href="${refHref}" aria-label="${resolved ? `قراءة ${esc(refLabel)} في المصحف` : 'تصفح المصحف'}"${resolved ? '' : ' hidden'}>${esc(refLabel)}</a>${seasonHtml}<p class="hero-subtitle">صدقة جارية على أرواح أحبتنا</p><div class="hero-actions"><button type="button" class="hero-btn hero-btn-primary" data-page="quran">${iconSvg('mushaf')}<span>اقرأ القرآن</span></button><button type="button" class="hero-btn hero-btn-secondary" data-page="dua">${iconSvg('dua')}<span>ادعُ لهم</span></button></div>`;
}

function applyHeroVerseToDom(verse, { resolved = false } = {}) {
  const banner = document.querySelector('#home-hero');
  if (!banner || !verse) return;
  if (resolved) heroVerseResolved = true;
  const textEl = banner.querySelector('.hero-verse');
  const refEl = banner.querySelector('.hero-verse-ref');
  if (textEl && textEl.textContent !== verse.text) textEl.textContent = verse.text;
  if (refEl) {
    const label = formatVerseRefLabel(verse);
    if (refEl.textContent !== label) refEl.textContent = label;
    refEl.setAttribute('href', `#quran/${verse.surah}/${verse.ayah}`);
    refEl.setAttribute('aria-label', `قراءة ${label} في المصحف`);
    refEl.hidden = false;
  }
}

function ensureHeroVerseLoaded(season = document.documentElement.dataset.season) {
  const cfg = heroConfigFor(season);
  const myToken = ++heroVerseToken;
  if (quran) {
    const resolved = resolveHomeVerseFromQuran(quran, cfg.verseRef) || heroFallbackFor(season);
    applyHeroVerseToDom(resolved, { resolved: true });
    return;
  }
  loadQuran()
    .then(() => {
      if (myToken !== heroVerseToken || page !== 'home') return;
      const latestSeason = document.documentElement.dataset.season;
      const latestCfg = heroConfigFor(latestSeason);
      if (latestCfg.mode !== cfg.mode) return;
      const resolved = resolveHomeVerseFromQuran(quran, latestCfg.verseRef) || heroFallbackFor(latestSeason);
      applyHeroVerseToDom(resolved, { resolved: true });
    })
    .catch(() => {
      if (myToken !== heroVerseToken || page !== 'home') return;
      const latestSeason = document.documentElement.dataset.season;
      heroVerseResolved = false;
      applyHeroVerseToDom(heroFallbackFor(latestSeason), { resolved: false });
    });
}

function syncHeroSeason() {
  const banner = document.querySelector('#home-hero');
  if (!banner) return;
  const season = document.documentElement.dataset.season;
  const cfg = heroConfigFor(season);
  if (banner.dataset.heroMode === cfg.mode) return;
  heroVerseResolved = false;
  banner.dataset.heroMode = cfg.mode;
  const source = banner.querySelector('.hero-picture source');
  const img = banner.querySelector('.hero-art');
  const copy = banner.querySelector('.hero-copy');
  if (source) source.srcset = cfg.mobile;
  if (img) {
    banner.classList.remove('hero-art-fallback');
    img.src = cfg.desktop;
  }
  if (copy) copy.innerHTML = heroCopyHtml(season);
  ensureHeroVerseLoaded(season);
}

let heroRetryId = 0;

function recoverHeroArtwork() {
  const banner = document.querySelector('#home-hero.hero-art-fallback');
  if (!banner) return;
  const cfg = heroConfigFor(document.documentElement.dataset.season);
  const suffix = `?r=${++heroRetryId}`;
  banner.classList.remove('hero-art-fallback');
  const source = banner.querySelector('.hero-picture source');
  const img = banner.querySelector('.hero-art');
  if (source) source.srcset = cfg.mobile + suffix;
  if (img) img.src = cfg.desktop + suffix;
}

new MutationObserver(syncHeroSeason).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-season']
});

const MEMORIAL_CORNER_SVG = '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 2h28M2 2v28"/><path d="M6 6h16M6 6v16"/><path d="M2 12c4 0 8-4 8-8"/><path d="M12 2c0 4-4 8-8 8"/><circle cx="6" cy="6" r="1.4" fill="currentColor" stroke="none"/></svg>';
const MEMORIAL_DIAMOND_SVG = '<svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M6 0.8 11.2 6 6 11.2 0.8 6Z"/></svg>';

function memorialSection(){
  const items = names.map((n, i) => `<li class="memorial-name"><span>${esc(n)}</span>${i < names.length - 1 ? `<span class="memorial-sep" aria-hidden="true">${MEMORIAL_DIAMOND_SVG}</span>` : ''}</li>`).join('');
  return `<section class="memorial-panel" aria-labelledby="memorial-heading"><span class="memorial-corner memorial-corner-tr" aria-hidden="true">${MEMORIAL_CORNER_SVG}</span><span class="memorial-corner memorial-corner-tl" aria-hidden="true">${MEMORIAL_CORNER_SVG}</span><span class="memorial-corner memorial-corner-br" aria-hidden="true">${MEMORIAL_CORNER_SVG}</span><span class="memorial-corner memorial-corner-bl" aria-hidden="true">${MEMORIAL_CORNER_SVG}</span><div class="memorial-heading-row"><span class="memorial-line memorial-line-start" aria-hidden="true"></span><h2 id="memorial-heading" class="memorial-heading">اللهم ارحم أحبتنا</h2><span class="memorial-line memorial-line-end" aria-hidden="true"></span></div><ul class="memorial-names" role="list">${items}</ul><p class="memorial-dua">اللهم اغفر لهم وارحمهم، واجعل قبورهم روضةً من رياض الجنة.</p></section>`;
}

function getDefaultFamilyReading() {
  return familyReadings.find(r => r && typeof r.file === 'string' && r.file.trim().length > 0) || null;
}

const MEDIA_PLAY_ICON = '<svg class="icon-play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5L8 5.5Z"/></svg>';
const MEDIA_PAUSE_ICON = '<svg class="icon-pause" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>';
const MEDIA_SPINNER_ICON = '<svg class="icon-spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 0 1 9 9"/></svg>';
const MEDIA_WAVEFORM_SVG = '<svg viewBox="0 0 120 36" fill="currentColor" aria-hidden="true">' +
  [6,10,16,12,24,18,30,22,14,28,20,12,26,16,32,20,14,22,10,16,8,14,10,6]
    .map((h, i) => `<rect class="wave-bar" x="${i * 5}" y="${(36 - h) / 2}" width="2.4" height="${h}" rx="1.2"/>`).join('') +
  '</svg>';

function mediaShowcaseSection() {
  const defaultReading = getDefaultFamilyReading();
  const initialLabel = defaultReading
    ? `تشغيل تلاوة جدي: ${defaultReading.title}`
    : 'تلاوات جدي غير متاحة حاليًا';
  return `<section class="media-showcase" aria-label="تلاوات جدي وابتهالات رمضان">
  <article class="media-card media-card-recitations" id="home-recitations-card" data-playback="idle" aria-labelledby="media-recitations-heading">
    <div class="media-card-art-wrap" aria-hidden="true">
      <img class="media-card-art" src="./recitations-card.webp" alt="" width="1200" height="462" loading="lazy" decoding="async" onerror="this.closest('.media-card')?.classList.add('media-card-art-fallback')">
      <div class="media-card-scrim"></div>
    </div>
    <div class="media-card-body">
      <h2 id="media-recitations-heading" class="media-card-heading">تلاوات جدي</h2>
      <p class="media-card-subtitle">بصوت الحاج حسن الشافعي، رحمه الله</p>
      <div class="media-card-controls">
        <button type="button" class="media-play-btn" id="home-recitation-toggle" aria-label="${esc(initialLabel)}" aria-pressed="false" ${defaultReading ? '' : 'disabled'}>${MEDIA_PLAY_ICON}${MEDIA_PAUSE_ICON}${MEDIA_SPINNER_ICON}</button>
        <div class="media-waveform" aria-hidden="true">${MEDIA_WAVEFORM_SVG}</div>
      </div>
      <p class="media-status-text" id="home-recitation-status" role="status" aria-live="polite"></p>
      <a class="media-card-link" href="#recitations">جميع التلاوات <span aria-hidden="true">←</span></a>
    </div>
  </article>
  <article class="media-card media-card-ramadan" aria-labelledby="media-ramadan-heading">
    <div class="media-card-art-wrap" aria-hidden="true">
      <img class="media-card-art" src="./ramadan-card.webp" alt="" width="1200" height="461" loading="lazy" decoding="async" onerror="this.closest('.media-card')?.classList.add('media-card-art-fallback')">
      <div class="media-card-scrim"></div>
    </div>
    <div class="media-card-body">
      <h2 id="media-ramadan-heading" class="media-card-heading">ابتهالات رمضان</h2>
      <p class="media-card-subtitle">الحاج حسن الشافعي، رحمه الله</p>
      <a class="media-ramadan-cta" href="#ramadan">
        <span class="media-play-btn" aria-hidden="true">${MEDIA_PLAY_ICON}</span>
        <span>مشاهدة الابتهالات</span>
      </a>
    </div>
  </article>
</section>`;
}

let homePlaybackState = 'idle';
let homePlaybackError = '';

function isDefaultReadingActive() {
  const defaultReading = getDefaultFamilyReading();
  return Boolean(defaultReading && playing === './' + defaultReading.file);
}

function syncHomeRecitationCard() {
  const card = $('#home-recitations-card');
  const btn = $('#home-recitation-toggle');
  const statusEl = $('#home-recitation-status');
  const defaultReading = getDefaultFamilyReading();
  if (!card || !btn) return;
  const active = isDefaultReadingActive();
  const state = active
    ? (homePlaybackState === 'buffering' ? 'loading' : homePlaybackState)
    : 'idle';
  card.dataset.playback = state;
  btn.setAttribute('aria-pressed', state === 'playing' ? 'true' : 'false');
  let label = defaultReading ? `تشغيل تلاوة جدي: ${defaultReading.title}` : 'تلاوات جدي غير متاحة حاليًا';
  let statusText = '';
  if (state === 'playing') {
    label = `إيقاف مؤقت: ${defaultReading.title}`;
  } else if (state === 'paused') {
    label = `متابعة تشغيل: ${defaultReading.title}`;
  } else if (state === 'loading') {
    label = `جارٍ تحميل: ${defaultReading.title}`;
    statusText = 'جارٍ تحميل التلاوة…';
  } else if (state === 'error') {
    label = `تعذّر التشغيل، إعادة المحاولة: ${defaultReading.title}`;
    statusText = homePlaybackError || 'تعذّر تشغيل التلاوة. تحقّق من التحميل أو الاتصال وأعد المحاولة.';
  }
  btn.setAttribute('aria-label', label);
  if (statusEl) statusEl.textContent = statusText;
}

function toggleHomeRecitation() {
  const defaultReading = getDefaultFamilyReading();
  if (!defaultReading) return;
  const source = './' + defaultReading.file;
  if (playing === source) {
    player.togglePlayPause();
    return;
  }
  playTrack(source, defaultReading.title, 'بصوت جدي');
}

function heading(title,sub){return `<div class="page-heading"><span class="eyebrow">وَاذْكُر رَّبَّكَ كَثِيرًا</span><h1>${title}</h1><p>${sub}</p></div>`;}
let activeHomeVerseRef = null;
let homeVerseRenderToken = 0;
let homeVerseResolved = false;

function formatVerseRefLabel(verse) {
  return `${verse.surahName} · الآية ${num(verse.ayah)}`;
}

function getCurrentHomeVerse() {
  if (quran && activeHomeVerseRef) {
    const resolved = resolveHomeVerseFromQuran(quran, activeHomeVerseRef);
    if (resolved) return resolved;
  }
  return FALLBACK_HOME_VERSE;
}

function applyHomeVerseToDom(verse, { resolved = false } = {}) {
  const section = document.querySelector('.verse-section');
  if (!section || !verse) return;
  const textEl = section.querySelector('.verse-text');
  const refEl = section.querySelector('.verse-ref');
  if (textEl && textEl.textContent !== verse.text) textEl.textContent = verse.text;
  if (refEl) {
    const nextLabel = formatVerseRefLabel(verse);
    if (refEl.textContent !== nextLabel) refEl.textContent = nextLabel;
    refEl.setAttribute('href', `#quran/${verse.surah}/${verse.ayah}`);
    refEl.setAttribute('aria-label', `قراءة ${nextLabel} في المصحف`);
    refEl.hidden = false;
  }
  if (resolved) homeVerseResolved = true;
}

function ensureHomeVerseLoaded(token) {
  if (quran) {
    if (!homeVerseResolved) applyHomeVerseToDom(getCurrentHomeVerse(), { resolved: true });
    return;
  }
  loadQuran()
    .then(() => {
      if (token !== homeVerseRenderToken || page !== 'home') return;
      if (!homeVerseResolved) applyHomeVerseToDom(getCurrentHomeVerse(), { resolved: true });
    })
    .catch(() => {
      if (token !== homeVerseRenderToken || page !== 'home') return;
      // Show safe Ibrahim 14:41 fallback only after genuine dataset failure
      if (!homeVerseResolved) applyHomeVerseToDom(FALLBACK_HOME_VERSE, { resolved: false });
    });
}

function bindExtras(){
  const apk=document.querySelector('#apk-home');
  const native=navigator.userAgent.includes('SadaqaAndroid/1');
  if(!native && !read('apk-link-used',false) && !matchMedia('(display-mode: standalone)').matches) {
    apk.innerHTML='<a class="download-link" data-apk href="https://github.com/Omar-darhous/-_-/releases/latest/download/Sadaqa.apk">'+iconSvg('download')+' تحميل تطبيق أندرويد <small>APK · الإصدار ١٫١</small></a>';
  }
  const section=document.querySelector('#season-listen');
  mountInvocations(section, (src,title,reader)=>playTrack(src,title,reader,{forceRestart:true}),toast);
  function draw(){
    const season=hijriSeason(new Date(),prayerLocation().zone);
    if(section.dataset.season===season)return;
    section.dataset.season=season;
    section.querySelector('details').open=season==='ramadan'||season==='eid';
    section.querySelector('.eid-play').textContent=season==='eid'?'عيد مبارك · استمع لتكبيرات العيد':'استمع لتكبيرات العيد';
  }
  draw();
  const timer=setInterval(()=>{if(section.isConnected)draw();else clearInterval(timer);},60000);
}
function home(){const season=document.documentElement.dataset.season;const cfg=heroConfigFor(season);heroVerseResolved=Boolean(quran);activeHomeVerseRef=pickNextHomeVerseRef();const initialVerse=quran?resolveHomeVerseFromQuran(quran,activeHomeVerseRef):null;homeVerseResolved=Boolean(initialVerse);const verseLabel=initialVerse?formatVerseRefLabel(initialVerse):'';return `<section class="hero-banner" id="home-hero" data-hero-mode="${cfg.mode}"><h1 class="hero-sr-title">صدقة جارية على أرواح أحبتنا</h1><div class="hero-media" aria-hidden="true"><picture class="hero-picture"><source media="(max-width: 739px)" srcset="${cfg.mobile}" type="image/webp"><img class="hero-art" src="${cfg.desktop}" alt="" width="1440" height="480" fetchpriority="high" decoding="async" onerror="this.closest('.hero-banner')?.classList.add('hero-art-fallback')"></picture><div class="hero-scrim"></div></div><div class="hero-content"><div class="hero-copy">${heroCopyHtml(season)}</div></div></section>
<div id="daily-prayer"></div>
<div id="season-listen"></div>
<div id="apk-home"></div>
${memorialSection()}
${mediaShowcaseSection()}
<section class="oc-center" id="offline-media-section" aria-labelledby="offline-media-title"></section><section class="feature-showcase" aria-labelledby="feature-showcase-heading"><div class="feature-showcase-head"><span class="feature-showcase-eyebrow">لحظات تقرّبك إلى الله</span><h2 id="feature-showcase-heading" class="feature-showcase-title">رفيقك في رحلة الطمأنينة</h2></div><div class="feature-showcase-grid">${[['quran','featureQuran','القرآن الكريم','اقرأ سور القرآن، واستمع وتابع وردك.','تصفح المصحف'],['azkar','featureAzkar','أذكارك اليومية','أذكار مأثورة ترافق يومك وليلتك.','تصفح الأذكار'],['dua','featureDua','الدعاء حياة','أدعية من القرآن ولمن سكنوا قلوبنا.','تصفح الأدعية'],['tasbih','featureTasbih','المسبحة الإلكترونية','لحظة هدوء، وذكرٌ يطمئن به قلبك.','ابدأ التسبيح']].map(([p,i,t,d,cta])=>`<button type="button" class="feature-card" data-page="${p}"><span class="feature-card-corner" aria-hidden="true"></span><span class="feature-card-icon" aria-hidden="true">${iconSvg(i)}</span><span class="feature-card-title">${t}</span><span class="feature-card-desc">${d}</span><span class="feature-card-cta"><span>${cta}</span>${iconSvg('arrowLeft')}</span></button>`).join('')}</div></section>
<section class="verse-section" aria-label="آية كريمة"><span class="verse-corner verse-corner-tr" aria-hidden="true">${MEMORIAL_CORNER_SVG}</span><span class="verse-corner verse-corner-tl" aria-hidden="true">${MEMORIAL_CORNER_SVG}</span><span class="verse-corner verse-corner-br" aria-hidden="true">${MEMORIAL_CORNER_SVG}</span><span class="verse-corner verse-corner-bl" aria-hidden="true">${MEMORIAL_CORNER_SVG}</span><div class="verse-ornament-row" aria-hidden="true"><span class="verse-divider"></span><svg class="verse-medallion" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="6.5" y="6.5" width="11" height="11" rx="1"/><rect x="6.5" y="6.5" width="11" height="11" rx="1" transform="rotate(45 12 12)"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/></svg><span class="verse-divider"></span></div><blockquote class="verse-text">${initialVerse?esc(initialVerse.text):'جارٍ تحميل الآية الكريمة…'}</blockquote><a class="verse-ref" href="${initialVerse?`#quran/${initialVerse.surah}/${initialVerse.ayah}`:'#quran'}" aria-label="${initialVerse?`قراءة ${esc(verseLabel)} في المصحف`:'تصفح المصحف'}"${initialVerse?'':' hidden'}>${esc(verseLabel)}</a></section>`;}
const textCacheName = 'quran-uthmani-tanzil-v1.1-marks';
const textKey = new URL('./' + QURAN_DATASET_FILE, document.baseURI).href;
function offlineStatus(message) {
  document.querySelector('#quran-offline').textContent = message;
}
async function prepareQuran() {
  let cache;
  try { cache = await caches.open(textCacheName); } catch { /* Reading online remains available when device storage is restricted. */ }
  try {
    const result = await resolveQuranDataset({
      readCache: async () => {
        const stored = cache ? await cache.match(textKey) : null;
        return stored ? stored.arrayBuffer() : null;
      },
      fetchBundled: async ({ bypassCache }) => {
        const url = bypassCache ? `${textKey}?verify=${Date.now()}` : textKey;
        const response = await fetch(url, {
          cache: bypassCache ? 'no-store' : 'default',
          signal: AbortSignal.timeout(30000)
        });
        if (!response.ok) return null;
        return response.arrayBuffer();
      },
      writeCache: async bytes => {
        if (!cache) throw Error();
        await cache.put(textKey, new Response(bytes, {
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        }));
      },
      onStatus: offlineStatus
    });
    quran = result.chapters;
    initFamilySync(quran);
    if (result.persisted) reportSaved();
    else offlineStatus('المصحف مفتوح الآن، لكن تعذّر حفظه على الجهاز. تحقق من مساحة التخزين ثم أعد فتح التطبيق.');
    return quran;
  } catch (error) {
    offlineStatus(error.message);
    throw error;
  }
}
function reportSaved() {
  offlineStatus('تم حفظ نص المصحف كاملًا على هذا الجهاز.');
  if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(() => {
    offlineStatus('المصحف كاملًا جاهز للقراءة دون إنترنت.');
  });
}
async function loadQuran() {
  if (quran) return quran;
  if (!loading) loading = prepareQuran().finally(() => { loading = null; });
  return loading;
}

function route(p){location.hash=p;}
document.addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)route(b.dataset.page);});
let activeFamilyPassage = null;
let pendingExplicitTarget = null;
let targetHighlightTimer = null;

function clearTargetHighlight() {
  clearTimeout(targetHighlightTimer);
  targetHighlightTimer = null;
  document.querySelectorAll('.qr-ayah.is-target').forEach(el => el.classList.remove('is-target'));
}

function syncFamilyPassageControl(snapshot = player.getState()) {
  if (!activeFamilyPassage) return;
  const btn = $('#qr-family-toggle');
  if (!btn) return;
  const expectedSrc = './' + activeFamilyPassage.file;
  const isThis = snapshot.source === expectedSrc;
  const st = isThis ? snapshot.state : 'idle';
  const label = st === 'playing'
    ? 'إيقاف مؤقت'
    : st === 'loading' || st === 'buffering'
      ? 'جارٍ التحميل…'
      : st === 'error'
        ? 'إعادة المحاولة'
        : st === 'paused'
          ? 'متابعة التلاوة'
          : 'تشغيل التلاوة';
  const iconHtml = st === 'playing'
    ? '<svg class="ds-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
    : st === 'loading' || st === 'buffering'
      ? iconSvg('refresh', '', 'ap-spin')
      : st === 'error'
        ? iconSvg('refresh')
        : iconSvg('play');
  btn.setAttribute('aria-pressed', String(st === 'playing'));
  btn.innerHTML = `${iconHtml}<span>${label}</span>`;
}

function renderReaderSectionsHtml(sections, { target = 0, targetSurah = 0, explicitTarget = false, showListenMini = false, activeReciter = null, activeRec = null } = {}) {
  return sections.map(({ chapter, verses }, idx) => {
    const rendered = verses.map(a => ({ a, ...splitBismillahDisplay(a.text, chapter.number, a.numberInSurah) }));
    const bismillah = rendered.find(item => item.bismillah)?.bismillah;
    const familyMatches = showListenMini
      ? familyReadings.filter(r => (chapter.number === 108 && r.surah === 37) || (chapter.number === 1 && r.surah === 2) || (r.surah === chapter.number && verses.some(v => v.numberInSurah >= r.first && v.numberInSurah <= r.last)))
      : [];
    const headingTag = idx === 0 ? 'h1' : 'h2';
    const surahAvail = showListenMini && activeRec ? isSurahAvailableInRecording(activeRec, chapter.number) : false;
    return `<section class="qr-surah-block">
      <div class="qr-surah-header">
        <div class="qr-surah-title-wrap">
          ${QR_ORNAMENT_SVG}
          <${headingTag}>${esc(chapter.name)}</${headingTag}>
        </div>
        ${showListenMini ? `<button type="button" class="qr-btn qr-listen-mini${surahAvail ? '' : ' is-unavailable'}" data-listen="${chapter.number}" aria-label="${surahAvail ? `استماع إلى ${esc(chapter.name)} بصوت ${esc(activeReciter.shortName)}` : `${esc(chapter.name)} غير متاحة في تسجيل ${esc(activeReciter.shortName)}`}">
          ${iconSvg('play')}
          <span>${surahAvail ? 'استماع' : 'غير متاح'}</span>
        </button>` : ''}
      </div>
      ${showListenMini ? `<div class="qr-download">
        <button type="button" class="qr-btn" data-download-surah="${chapter.number}" hidden></button>
        <small role="status"></small>
      </div>` : ''}
      ${familyMatches.map(r => `<details class="qr-family-collapse">
        <summary>
          <span class="qr-family-summary-start">${iconSvg('mic')}<span>تلاوة جدي — ${esc(r.title)}</span></span>
          ${iconSvg('chevronDown', '', 'qr-family-chevron')}
        </summary>
        <div class="qr-family-body">${familyPlayer(r)}</div>
      </details>`).join('')}
      ${showListenMini ? `<div class="qr-listen-resume" data-qr-resume-surah="${chapter.number}" hidden></div>` : ''}
      ${bismillah ? `<p class="qr-bismillah">${esc(bismillah)}</p>` : ''}
      <p class="qr-ayahs">
        ${rendered.map(({ a, text }) => {
          const { head, tail } = splitAyahTail(text);
          const ayahNumHtml = `<span class="qr-ayah-num">﴿${num(a.numberInSurah)}﴾</span>`;
          const bodyHtml = head
            ? `${esc(head)} <span class="qr-ayah-tail">${esc(tail)} ${ayahNumHtml}</span>`
            : `<span class="qr-ayah-tail">${esc(tail)} ${ayahNumHtml}</span>`;
          const isTarget = explicitTarget && target >= 1 && chapter.number === targetSurah && a.numberInSurah === target;
          const isBookmarked = hasQuranBookmark(quranBookmarks, chapter.number, a.numberInSurah);
          return `<span class="qr-ayah${isTarget ? ' is-target' : ''}${isBookmarked ? ' is-bookmarked' : ''}" id="verse-${chapter.number}-${a.numberInSurah}" data-surah="${chapter.number}" data-ayah="${a.numberInSurah}" tabindex="0" role="button" aria-label="${esc(chapter.name)}، الآية ${num(a.numberInSurah)}${isBookmarked ? ' (محفوظة)' : ''}">${bodyHtml}</span>`;
        }).join(' ')}
      </p>
    </section>`;
  }).join('');
}

function showPassage(reading, index) {
  cleanupReaderObservers?.();
  cleanupReaderObservers = null;
  const bmState = loadQuranBookmarks(quran);
  quranBookmarks = bmState.items;
  quranBookmarksError = bmState.error;
  activeFamilyPassage = reading;

  const pages = new Map();
  for (const chapter of quran) {
    const fullChapter = (reading.surah === 2 && chapter.number === 1) || (reading.surah === 37 && chapter.number === 108);
    if (!fullChapter && chapter.number !== reading.surah) continue;
    for (const verse of chapter.ayahs) {
      if (!fullChapter && (verse.numberInSurah < reading.first || verse.numberInSurah > reading.last)) continue;
      if (!pages.has(verse.page)) pages.set(verse.page, []);
      pages.get(verse.page).push({ chapter, verse });
    }
  }
  const segments = [...pages.values()];
  const position = Math.max(0, Math.min(Number.isInteger(index) ? index : 0, segments.length - 1));
  const verses = segments[position];
  const pageNum = verses[0].verse.page;
  const juzNum = verses[0].verse.juz;
  const sectionMap = new Map();
  for (const item of verses) {
    if (!sectionMap.has(item.chapter.number)) sectionMap.set(item.chapter.number, { chapter: item.chapter, verses: [] });
    sectionMap.get(item.chapter.number).verses.push(item.verse);
  }
  const sections = [...sectionMap.values()];
  const step = (i, label, isPrev) => segments[i]
    ? `<a href="#recitations/${reading.surah}/${i}">${isPrev ? iconSvg('arrowLeft', '', 'qr-nav-flip') : ''}<span>${label}</span>${!isPrev ? iconSvg('arrowLeft') : ''}</a>`
    : '<span></span>';

  $('#main').innerHTML = `<div class="qr-wrap">
    <div class="qr-toolbar">
      <div class="qr-toolbar-start">
        <button type="button" class="qr-btn" data-page="recitations">${iconSvg('mic')}<span>تلاوات جدي</span></button>
        <div class="qr-meta-pills" aria-label="معلومات المقطع">
          <span class="qr-meta-pill">${esc(reading.title)}</span>
          <span class="qr-meta-pill">الجزء ${num(juzNum)}</span>
          <span class="qr-meta-pill">صفحة ${num(pageNum)}</span>
          ${segments.length > 1 ? `<span class="qr-meta-pill">${num(position + 1)} / ${num(segments.length)}</span>` : ''}
        </div>
      </div>
      <div class="qr-toolbar-end">
        <button type="button" class="qr-btn" id="qr-settings-btn" aria-expanded="false" aria-controls="qr-settings-panel">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="17" r="2" fill="currentColor"/></svg>
          <span>الخط</span>
        </button>
        <button type="button" class="qr-btn" id="save-page">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4V4Z"/></svg>
          <span id="qr-save-label">حفظ الموضع</span>
        </button>
        <span class="qr-bookmark-status" id="qr-bookmark-status" role="status" aria-live="polite"></span>
      </div>
    </div>

    <div class="qr-settings-panel" id="qr-settings-panel" hidden>
      <label class="qr-font-control" for="font">
        <span>حجم الخط</span>
        <input id="font" type="range" min="22" max="48" value="${font}">
        <span class="qr-font-value" id="qr-font-value">${num(font)} بكسل</span>
      </label>
    </div>

    <div class="qr-audio-controls" aria-label="تلاوة بصوت جدي">
      <div class="qr-audio-group">
        <button type="button" class="qr-btn qr-audio-ctrl" id="qr-family-toggle" aria-pressed="false">${iconSvg('play')}<span>تشغيل التلاوة</span></button>
        <button type="button" class="qr-btn qr-audio-ctrl" id="qr-family-restart">من البداية</button>
      </div>
      <div class="qr-audio-group">
        <span class="qr-meta-pill">تلاوة بصوت جدي · ${esc(formatDurationAr(reading.durationSec))}</span>
      </div>
    </div>

    <section class="qr-sheet reader" style="--quran-size:${font}px">
      ${renderReaderSectionsHtml(sections)}
      <div class="qr-page-footer">صفحة ${num(pageNum)} من ٦٠٤</div>
    </section>

    <nav class="qr-nav reader-nav" aria-label="تنقل المقاطع">
      ${step(position - 1, 'الصفحة السابقة', true)}
      ${step(position + 1, 'الصفحة التالية', false)}
    </nav>
  </div>`;

  $('#qr-family-toggle')?.addEventListener('click', () => {
    const src = './' + reading.file;
    if (playing === src) {
      const st = player.getState().state;
      if (st === 'loading' || st === 'buffering') return;
      if (st === 'error') { player.retry(); return; }
      player.togglePlayPause();
    } else {
      playReadingWithResume(reading);
    }
  });
  $('#qr-family-restart')?.addEventListener('click', () => {
    playReadingWithResume(reading, { restart: true });
  });
  syncFamilyPassageControl(player.getState());

  const { cleanupCommon } = bindReaderInteractions(sections[0].chapter.number, sections[0].verses[0].numberInSurah);
  cleanupReaderObservers = () => {
    activeFamilyPassage = null;
    cleanupCommon();
  };
}

$('#go-back').onclick = () => {
  if (history.state?.appBack) history.back();
  else route(location.hash.startsWith('#recitations/') ? 'recitations' : 'home');
};
window.addEventListener('hashchange', event => {
  if (history.state === null && new URL(event.oldURL).origin === location.origin) history.replaceState({appBack:true}, '');
});

async function render(){const parsedRec=parseRecitationHash(location.hash,familyReadings);const parts=location.hash.slice(1).split('?')[0].split('/');const nextPage=['home','quran','azkar','dua','tasbih','prayer','qibla','recitations','ramadan'].includes(parts[0]||'home')?(parts[0]||'home'):'home';if(nextPage==='ramadan'&&page==='ramadan'&&ramadanController&&$('#ramadan-video')){updateRamadanDeepLinkUI();return;}if(nextPage!=='home'&&(manualVerifyInFlight||manualVerifyTimer||manualVerifyNotice)){manualVerifyToken++;manualVerifyInFlight=false;clearManualVerifyNotice();}cleanupRamadanPage();cleanupReaderObservers?.();cleanupReaderObservers=null;page=nextPage;$('.back-row').hidden=page==='home';document.body.classList.toggle('ramadan-page-active',page==='ramadan');nav.syncActiveRoute(page);$('#main').innerHTML=page==='home'?home():page==='ramadan'?ramadanPage():page==='recitations'?familyReadingsPage():page==='quran'?heading('القرآن الكريم','كلام الله، نورٌ يهدي القلوب.')+'<div class="empty" role="status">جارٍ تحميل المصحف الكريم…</div>':(page==='dua'||page==='azkar')?devotionView(parts[1]==='hisn'?'hisn':page, page):page==='prayer'?prayerView():page==='qibla'?qiblaView():tasbihView();window.scrollTo({top:0});if(page==='ramadan'){bindRamadanPage();return;}const reading = page==='recitations' && !parsedRec.trackId && familyReadings.find(r=>r.surah===Number(parts[1]));if(reading){const hash=location.hash;try{await loadQuran();if(location.hash===hash)showPassage(reading,Number(parts[2]));}catch(error){if(location.hash===hash)$('#main').innerHTML='<p role="alert">'+esc(error.message)+'</p><button class="secondary" id="retry">إعادة المحاولة</button>';if(location.hash===hash)$('#retry').onclick=render;}return;}if(page==='quran'){const currentHash=location.hash;try{await loadQuran();if(location.hash!==currentHash)return;const s=Number(parts[1]);if(s>=1&&s<=114){showSurah(s,Number(parts[2])||0);}else showIndex();}catch(e){if(location.hash===currentHash){$('#main').innerHTML=heading('القرآن الكريم','')+`<div class="empty"><p>${esc(e.message)}</p><button class="primary" id="retry">إعادة المحاولة</button></div>`;$('#retry').onclick=render;}}}if(page==='dua'||page==='azkar')mountDevotions(parts[1]==='hisn'?'hisn':page);if(page==='home'){bindDailyPrayer();bindExtras();const vTok=++homeVerseRenderToken;renderOfflineMediaCard(getOfflineMediaState());const toggleBtn=$('#home-recitation-toggle');if(toggleBtn)toggleBtn.onclick=toggleHomeRecitation;syncHomeRecitationCard();ensureHomeVerseLoaded(vTok);ensureHeroVerseLoaded(document.documentElement.dataset.season);}if(page==='recitations'){const startBtn=$('#rec-start-btn');if(startBtn&&familyReadings[0])startBtn.onclick=()=>{const r=familyReadings[0],src='./'+r.file;if(playing===src){const st=player.getState().state;if(st==='loading'||st==='buffering')return;if(st==='error'){player.retry();return;}player.togglePlayPause();}else playReadingWithResume(r);};document.querySelectorAll('[data-rec-toggle]').forEach(btn=>btn.onclick=()=>{const r=familyReadings.find(item=>item.file===btn.dataset.recToggle);if(!r)return;const src='./'+r.file;if(playing===src){const st=player.getState().state;if(st==='error')player.retry();else player.togglePlayPause();}else playReadingWithResume(r);});document.querySelectorAll('[data-rec-restart]').forEach(btn=>btn.onclick=()=>{const r=familyReadings.find(item=>item.id===btn.dataset.recRestart);if(r)playReadingWithResume(r,{restart:true});});const contBtn=$('#rec-continue-btn');if(contBtn)contBtn.onclick=()=>{const r=familyReadings.find(item=>item.id===contBtn.dataset.continueId);if(!r)return;const src='./'+r.file;if(playing===src){const st=player.getState().state;if(st==='loading'||st==='buffering')return;if(st==='error'){player.retry();return;}player.togglePlayPause();}else playReadingWithResume(r);};const contRst=$('#rec-continue-restart');if(contRst)contRst.onclick=()=>{const r=familyReadings.find(item=>item.id===contRst.dataset.restartId);if(r)playReadingWithResume(r,{restart:true});};document.querySelectorAll('[data-playback-mode]').forEach(btn=>btn.onclick=()=>{const m=btn.dataset.playbackMode;if(!PLAYBACK_MODES.includes(m))return;playbackMode=m;savePlaybackMode(m);document.querySelectorAll('[data-playback-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.playbackMode===m)));});document.querySelectorAll('[data-rec-dl]').forEach(btn=>btn.onclick=()=>{const file=btn.dataset.recDl;const snap=getOfflineMediaState();if(snap.filesStatus?.[file]){openRemoveMediaDialog(file,btn);}else{downloadSingleMediaFile(file);}});document.querySelectorAll('[data-rec-share]').forEach(btn=>btn.onclick=()=>{const r=familyReadings.find(item=>item.id===btn.dataset.recShare);if(r)openShareDialog(r,btn);});if(parsedRec.reading){const targetCard=document.querySelector(`[data-rec-id="${parsedRec.reading.id}"]`);if(targetCard){targetCard.classList.add('rec-highlight');if(parsedRec.timestampSec!==null){const dlCta=document.createElement('button');dlCta.type='button';dlCta.className='rec-deeplink-cta';dlCta.innerHTML=`${MEDIA_PLAY_ICON}<span>الاستماع من ${esc(formatDurationAr(parsedRec.timestampSec))}</span>`;dlCta.onclick=()=>playTrack('./'+parsedRec.reading.file,parsedRec.reading.title,'بصوت جدي',{initialTime:parsedRec.timestampSec,forceRestart:parsedRec.timestampSec===0});targetCard.querySelector('.rec-card-foot')?.prepend(dlCta);}setTimeout(()=>{targetCard.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});},120);setTimeout(()=>targetCard.classList.remove('rec-highlight'),3500);}}syncRecitationsProgressUI(player.getState());syncRecitationsLibrary(player.getState());syncRecitationsOffline(getOfflineMediaState());}if(page==='tasbih')bindTasbih({read,save});if(page==='prayer'){bindPrayer();bindAlerts();}if(page==='qibla')bindQibla();}
const QI_OCTAGON_SVG = '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><polygon points="20,2 32.7,7.3 38,20 32.7,32.7 20,38 7.3,32.7 2,20 7.3,7.3"/><polygon points="20,6.5 29.5,10.5 33.5,20 29.5,29.5 20,33.5 10.5,29.5 6.5,20 10.5,10.5" opacity="0.45"/></svg>';
let quranIndexTab = 'surahs';
let quranPageRangeStart = 1;
let quranBookmarks = [];
let quranBookmarksError = '';
let activeReciterPref = loadReciterPreference();
const initFavState = loadFavoriteRecitersState();
let favoriteReciters = initFavState.items;
let favoriteRecitersError = initFavState.error;
let reciterSheetTab = 'egyptian';
const initQuranProgressState = loadQuranProgressState();
let quranProgressMap = initQuranProgressState.map;
let quranProgressReadError = initQuranProgressState.error;
let quranProgressWriteError = '';
let quranProgressError = quranProgressReadError;
const pendingQuranProgressWrites = new Map();
let quranProgressRetryInFlight = false;
let quranPlaybackMode = loadQuranPlaybackMode();
let ayahHighlightEnabled = loadAyahHighlightEnabled();
let followQuranPages = true;
try { followQuranPages = localStorage.getItem('quran-follow-pages') !== 'false'; } catch {}
let activeHighlightedSurah = null;
let activeHighlightedAyah = null;
let ayahTimingRetryTimer = null;
let lastQuranSaveMs = 0;
let activeReaderSurah = null;

function clearAyahHighlight() {
  clearTimeout(ayahTimingRetryTimer);
  ayahTimingRetryTimer = null;
  document.querySelectorAll('.qr-ayah.is-playing-ayah').forEach(el => el.classList.remove('is-playing-ayah'));
  document.querySelector('.qr-sheet.reader')?.classList.remove('qr-has-playing-ayah');
  activeHighlightedSurah = null;
  activeHighlightedAyah = null;
}

function scheduleTimingRetry(reqSource, recordingId, surah) {
  clearTimeout(ayahTimingRetryTimer);
  ayahTimingRetryTimer = null;
  const delayMs = getTimingRetryDelayMs(recordingId, surah);
  if (delayMs === null) return;
  ayahTimingRetryTimer = setTimeout(() => {
    ayahTimingRetryTimer = null;
    if (playing === reqSource) syncAyahHighlight();
  }, delayMs + 25);
}

let followTimer;
function followCurrentAyah() {
  clearTimeout(followTimer);
  if (!followQuranPages || !activeHighlightedAyah) return;
  const el = document.getElementById(`verse-${activeHighlightedSurah}-${activeHighlightedAyah}`);
  const align = () => {
    if (followQuranPages && el?.classList.contains('is-playing-ayah')) revealPlayingAyah(el);
  };
  requestAnimationFrame(align);
  followTimer = setTimeout(align, 420);
}
window.addEventListener('resize', followCurrentAyah);

function syncAyahHighlight() {
  if (!activeReaderSurah || (!ayahHighlightEnabled && !followQuranPages)) {
    if (activeHighlightedAyah !== null || ayahTimingRetryTimer) clearAyahHighlight();
    return;
  }
  const parsed = parseQuranAudioSource(playing);
  if (!parsed) {
    if (activeHighlightedAyah !== null || ayahTimingRetryTimer) clearAyahHighlight();
    return;
  }
  const snap = player.getState();
  if (snap.inBasmala || (snap.state !== 'playing' && snap.state !== 'paused' && snap.state !== 'buffering')) {
    if (activeHighlightedAyah !== null || ayahTimingRetryTimer) clearAyahHighlight();
    return;
  }
  if (ayahHighlightEnabled) clearTargetHighlight();
  const expectedCount = getExpectedAyahCount(parsed.surah, quran);
  if (!expectedCount || !document.querySelector(`.qr-ayah[data-surah="${parsed.surah}"]`)) {
    if (activeHighlightedAyah !== null || ayahTimingRetryTimer) clearAyahHighlight();
    return;
  }
  const audioEl = $('#audio');
  const durMs = audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration * 1000 : null;
  const cached = getCachedSurahTimings(parsed.recording.id, parsed.surah, durMs);
  if (cached === undefined) {
    if (activeHighlightedAyah !== null) clearAyahHighlight();
    if (!canAttemptTimingFetch(parsed.recording.id, parsed.surah)) {
      scheduleTimingRetry(playing, parsed.recording.id, parsed.surah);
      return;
    }
    const reqSource = playing;
    fetchSurahTimings(parsed.recording.id, parsed.surah, expectedCount, { audioDurationMs: durMs }).then(timings => {
      if (playing !== reqSource) return;
      if (timings) {
        syncAyahHighlight();
      } else if (getCachedSurahTimings(parsed.recording.id, parsed.surah, durMs) === undefined) {
        scheduleTimingRetry(reqSource, parsed.recording.id, parsed.surah);
      }
    });
    return;
  }
  if (!cached) {
    if (activeHighlightedAyah !== null) clearAyahHighlight();
    return;
  }
  const timeMs = audioEl && Number.isFinite(audioEl.currentTime) ? audioEl.currentTime * 1000 : 0;
  const nextAyah = findActiveAyahAtTime(cached, timeMs);
  if (nextAyah !== null && followQuranPages && snap.state === 'playing' &&
      !document.getElementById(`verse-${parsed.surah}-${nextAyah}`) &&
      location.hash.startsWith('#quran/')) {
    const hash = `#quran/${parsed.surah}/${nextAyah}`;
    if (location.hash !== hash) location.replace(hash);
    return;
  }
  if (!ayahHighlightEnabled) {
    if (activeHighlightedAyah !== null) clearAyahHighlight();
    return;
  }
  if (activeHighlightedSurah === parsed.surah && activeHighlightedAyah === nextAyah) return;
  clearAyahHighlight();
  if (nextAyah !== null) {
    const el = document.getElementById(`verse-${parsed.surah}-${nextAyah}`);
    if (el) {
      el.classList.add('is-playing-ayah');
      document.querySelector('.qr-sheet.reader')?.classList.add('qr-has-playing-ayah');
      activeHighlightedSurah = parsed.surah;
      activeHighlightedAyah = nextAyah;
      followCurrentAyah();
    }
  }
}

function syncQuranProgressErrorState() {
  quranProgressError = quranProgressReadError || quranProgressWriteError || '';
}

function queuePendingQuranWrite(key, payload) {
  const prev = pendingQuranProgressWrites.get(key);
  if (!prev || payload.updatedAt >= prev.updatedAt) {
    pendingQuranProgressWrites.set(key, payload);
  }
}

function clearPendingQuranWriteIfCurrent(key, payload) {
  const prev = pendingQuranProgressWrites.get(key);
  if (prev && prev.updatedAt <= payload.updatedAt) {
    pendingQuranProgressWrites.delete(key);
  }
}

function getActiveQuranAudioContext(fallbackSurah) {
  const parsed = parseQuranAudioSource(playing);
  if (parsed) return parsed;
  const reciter = getReciterById(activeReciterPref.reciterId);
  const recording = getRecordingForReciter(reciter, activeReciterPref.recordingId);
  return { reciter, recording, surah: fallbackSurah };
}

async function retryQuranProgress() {
  if (quranProgressRetryInFlight) return;
  quranProgressRetryInFlight = true;
  try {
    const recovered = loadQuranProgressState();
    quranProgressMap = recovered.map;
    quranProgressReadError = recovered.error;
    if (quranProgressReadError) {
      syncQuranProgressErrorState();
      syncIndexListenResumeUI();
      syncReaderListenUI();
      return;
    }
    let nextWriteErr = '';
    for (const [key, payload] of [...pendingQuranProgressWrites.entries()]) {
      const res = await recordQuranProgressLocked(() => quranProgressMap, payload);
      if (res.blocked) {
        quranProgressReadError = res.error || 'تعذّر قراءة سجل الاستماع المحفوظ.';
        break;
      }
      if (res.ok) {
        clearPendingQuranWriteIfCurrent(key, payload);
        quranProgressMap = res.map;
      } else {
        nextWriteErr = res.error || 'تعذّر حفظ تقدم الاستماع.';
      }
    }
    quranProgressWriteError = nextWriteErr;
    syncQuranProgressErrorState();
    syncIndexListenResumeUI();
    syncReaderListenUI();
  } finally {
    quranProgressRetryInFlight = false;
  }
}

function syncIndexListenResumeUI() {
  const box = $('#qi-listen-resume');
  if (!box) return;
  const listenResume = getMostRecentQuranResume(quranProgressMap);
  if (!listenResume && !quranProgressError) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  const errHtml = quranProgressError
    ? `<div class="qi-bm-error" id="qi-listen-error" role="alert"><span>${esc(quranProgressError)}</span> <button type="button" class="secondary" id="qi-listen-retry">إعادة المحاولة</button></div>`
    : '';
  let resumeBody = '';
  if (listenResume) {
    const lrReciter = getReciterById(listenResume.reciterId);
    const lrRec = getRecordingForReciter(lrReciter, listenResume.recordingId);
    const lrSurah = quran?.[listenResume.surah - 1];
    const pct = listenResume.duration > 0 ? Math.min(100, Math.round((listenResume.currentTime / listenResume.duration) * 100)) : 0;
    resumeBody = `<div class="qi-listen-info">
        <span class="qi-resume-eyebrow">متابعة الاستماع</span>
        <strong class="qi-resume-title">${esc(lrSurah?.name || '')} · ${esc(lrReciter.name)} (${esc(lrRec.label)})</strong>
        <span class="qi-resume-meta">${esc(formatDurationAr(listenResume.currentTime))}${listenResume.duration > 0 ? ` / ${esc(formatDurationAr(listenResume.duration))}` : ''}</span>
        <div class="qi-listen-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
      </div>
      <div class="qi-listen-actions">
        <button type="button" class="qi-listen-primary" id="qi-listen-resume-btn">${iconSvg('play')}<span>متابعة الاستماع</span></button>
        <button type="button" class="qi-listen-secondary" id="qi-listen-restart-btn">من البداية</button>
      </div>`;
  }
  box.hidden = false;
  box.innerHTML = `${errHtml}${resumeBody}`;
  $('#qi-listen-retry')?.addEventListener('click', retryQuranProgress);
  $('#qi-listen-resume-btn')?.addEventListener('click', () => {
    const latest = getMostRecentQuranResume(quranProgressMap);
    if (!latest) return;
    play(latest.surah, {
      reciterId: latest.reciterId,
      recordingId: latest.recordingId,
      initialTime: latest.currentTime
    });
  });
  $('#qi-listen-restart-btn')?.addEventListener('click', () => {
    const latest = getMostRecentQuranResume(quranProgressMap);
    if (!latest) return;
    play(latest.surah, {
      reciterId: latest.reciterId,
      recordingId: latest.recordingId,
      forceRestart: true
    });
  });
}

function syncReaderListenUI() {
  if (!activeReaderSurah) return;
  const prevBtn = $('#qr-prev-surah');
  const nextBtn = $('#qr-next-surah');
  if (!prevBtn && !nextBtn) return;
  const ctx = getActiveQuranAudioContext(activeReaderSurah);
  const pS = getAdjacentAvailableSurah(ctx.recording, ctx.surah, -1);
  const nS = getAdjacentAvailableSurah(ctx.recording, ctx.surah, +1);
  if (prevBtn) prevBtn.disabled = pS === null;
  if (nextBtn) nextBtn.disabled = nS === null;
  $('#qr-mode-repeat')?.setAttribute('aria-pressed', String(quranPlaybackMode === 'repeat'));
  $('#qr-mode-continuous')?.setAttribute('aria-pressed', String(quranPlaybackMode === 'continuous'));

  const errBox = $('#qr-listen-error');
  if (errBox) {
    if (quranProgressError) {
      errBox.hidden = false;
      errBox.innerHTML = `<span>${esc(quranProgressError)}</span> <button type="button" class="secondary" id="qr-listen-retry">إعادة المحاولة</button>`;
      $('#qr-listen-retry')?.addEventListener('click', retryQuranProgress);
    } else {
      errBox.hidden = true;
      errBox.innerHTML = '';
    }
  }

  const r = getReciterById(activeReciterPref.reciterId);
  const rec = getRecordingForReciter(r, activeReciterPref.recordingId);
  document.querySelectorAll('[data-qr-resume-surah]').forEach(box => {
    const chNum = Number(box.dataset.qrResumeSurah);
    const key = makeQuranProgressKey(r.id, rec.id, chNum);
    const entry = quranProgressMap[key];
    const trackUrl = buildSurahAudioUrl(rec, chNum);
    if (!isQuranResumable(entry) || (trackUrl && playing === trackUrl)) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = `<div class="qr-listen-resume-meta">
      <strong>متابعة الاستماع · ${esc(r.shortName)} (${esc(rec.label)})</strong>
      <span>${esc(formatDurationAr(entry.currentTime))}${entry.duration > 0 ? ` / ${esc(formatDurationAr(entry.duration))}` : ''}</span>
    </div>
    <div class="qr-listen-resume-btns">
      <button type="button" class="qr-btn" data-qr-resume-go="${chNum}">${iconSvg('play')}<span>متابعة الاستماع</span></button>
      <button type="button" class="qr-btn" data-qr-restart-go="${chNum}">من البداية</button>
    </div>`;
    box.querySelector('[data-qr-resume-go]')?.addEventListener('click', () => {
      const latestR = getReciterById(activeReciterPref.reciterId);
      const latestRec = getRecordingForReciter(latestR, activeReciterPref.recordingId);
      const latestEntry = quranProgressMap[makeQuranProgressKey(latestR.id, latestRec.id, chNum)];
      play(chNum, {
        reciterId: latestR.id,
        recordingId: latestRec.id,
        initialTime: latestEntry?.currentTime || entry.currentTime
      });
      box.hidden = true;
    });
    box.querySelector('[data-qr-restart-go]')?.addEventListener('click', () => {
      const latestR = getReciterById(activeReciterPref.reciterId);
      const latestRec = getRecordingForReciter(latestR, activeReciterPref.recordingId);
      play(chNum, {
        reciterId: latestR.id,
        recordingId: latestRec.id,
        forceRestart: true
      });
      box.hidden = true;
    });
  });
}

function handleQuranProgress({ source, currentTime, duration, completed, reason }) {
  const parsed = parseQuranAudioSource(source);
  if (!parsed) return;
  if (reason === 'tick') {
    const now = Date.now();
    if (now - lastQuranSaveMs < 5000) return;
    lastQuranSaveMs = now;
  } else {
    lastQuranSaveMs = Date.now();
  }
  const key = makeQuranProgressKey(parsed.reciter.id, parsed.recording.id, parsed.surah);
  const payload = {
    reciterId: parsed.reciter.id,
    recordingId: parsed.recording.id,
    surah: parsed.surah,
    currentTime,
    duration,
    completed,
    updatedAt: Date.now()
  };
  queuePendingQuranWrite(key, payload);
  const applySaveResult = res => {
    if (res.blocked) {
      quranProgressReadError = res.error || '';
    } else if (res.ok) {
      quranProgressReadError = '';
      quranProgressWriteError = pendingQuranProgressWrites.size <= 1 ? '' : quranProgressWriteError;
      clearPendingQuranWriteIfCurrent(key, payload);
      quranProgressMap = res.map;
      if (pendingQuranProgressWrites.size === 0) quranProgressWriteError = '';
    } else {
      quranProgressWriteError = res.error || 'تعذّر حفظ تقدم الاستماع.';
    }
    syncQuranProgressErrorState();
    syncIndexListenResumeUI();
    syncReaderListenUI();
  };
  if (reason === 'pagehide') {
    applySaveResult(recordQuranProgress(quranProgressMap, payload));
    return;
  }
  recordQuranProgressLocked(() => quranProgressMap, payload).then(applySaveResult);
}

async function handleQuranEnded({ source }) {
  const parsed = parseQuranAudioSource(source);
  if (!parsed) return;
  if (quranPlaybackMode === 'repeat') {
    playTrack(
      source,
      `${quran[parsed.surah - 1].name} (${parsed.recording.label})`,
      parsed.reciter.name,
      { forceRestart: true }
    );
    return;
  }
  if (quranPlaybackMode === 'continuous') {
    let nextSurah = getAdjacentAvailableSurah(parsed.recording, parsed.surah, +1);
    if (!navigator.onLine && nextSurah !== null) {
      try {
        const cache = await caches.open(reciterCacheName);
        const entries = downloadInventory(await cache.keys(), parsed.recording.id);
        nextSurah = entries.find(row => row.saved && row.n > parsed.surah)?.n ?? null;
      } catch { nextSurah = null; }
      if (playing !== source || player.getState().state !== 'ended' || quranPlaybackMode !== 'continuous') return;
      if (nextSurah === null) toast('انتهت السور المحفوظة لهذا التسجيل.');
    }
    if (nextSurah !== null) {
      const nextUrl = buildSurahAudioUrl(parsed.recording, nextSurah);
      if (nextUrl) {
        if (followQuranPages && activeReaderSurah && location.hash.startsWith('#quran/') &&
            document.querySelector(`.qr-ayah[data-surah="${parsed.surah}"]`) &&
            !document.getElementById(`verse-${nextSurah}-1`)) {
          location.replace(`#quran/${nextSurah}/1`);
        }
        playTrack(
          nextUrl,
          `${quran[nextSurah - 1].name} (${parsed.recording.label})`,
          parsed.reciter.name,
          { forceRestart: true }
        );
      }
    }
  }
}

function showIndex() {
  const meta = buildQuranIndexMeta(quran);
  const validBm = validateSavedBookmark(bookmark, quran);
  const bmState = loadQuranBookmarks(quran);
  quranBookmarks = bmState.items;
  quranBookmarksError = bmState.error;
  const freshProgress = loadQuranProgressState();
  quranProgressMap = freshProgress.map;
  quranProgressReadError = freshProgress.error;
  syncQuranProgressErrorState();
  const { counts } = meta;

  const resumeHtml = validBm
    ? `<section class="qi-resume" aria-label="متابعة القراءة">
        <div class="qi-resume-info">
          <span class="qi-resume-eyebrow">علامتك المحفوظة</span>
          <strong class="qi-resume-title">${esc(validBm.name)} · الآية ${num(validBm.ayah)}</strong>
          <span class="qi-resume-meta">الجزء ${num(validBm.juz)} · صفحة ${num(validBm.page)}</span>
        </div>
        <a class="qi-resume-cta" id="resume" href="#quran/${validBm.surah}/${validBm.ayah}"><span>أكمل القراءة</span>${iconSvg('arrowLeft')}</a>
      </section>`
    : '';

  const listenResumeHtml = `<section class="qi-listen-resume" id="qi-listen-resume" aria-label="متابعة الاستماع" hidden></section>`;

  const tabs = [
    ['surahs', 'السور'],
    ['juz', 'الأجزاء'],
    ['pages', 'الصفحات'],
    ['bookmarks', 'العلامات']
  ];

  $('#main').innerHTML = `<div class="qi-wrap">
    <section class="qi-banner" aria-labelledby="qi-heading">
      <div class="qi-banner-main">
        <span class="qi-banner-icon" aria-hidden="true">${iconSvg('mushaf')}</span>
        <div>
          <span class="qi-eyebrow">وَاذْكُر رَّبَّكَ كَثِيرًا</span>
          <h1 id="qi-heading" class="qi-title">القرآن الكريم</h1>
        </div>
      </div>
      <div class="qi-stats" aria-label="إحصائيات المصحف">
        <span class="qi-stat-pill">${num(counts.surahs)} سورة</span>
        <span class="qi-stat-pill">${num(counts.juzs)} جزءًا</span>
        <span class="qi-stat-pill">${num(counts.pages)} صفحة</span>
      </div>
    </section>
    ${resumeHtml}
    ${listenResumeHtml}
    <details class="qi-library" id="qi-library" ${location.hash === '#quran/downloads' ? 'open' : ''}>
      <summary>${iconSvg('download')} مكتبة التلاوات بدون إنترنت</summary>
      <div class="qi-library-tools">
        <select aria-label="القارئ والتسجيل"><option value="">كل التلاوات المحمّلة</option></select>
        <input type="search" aria-label="بحث في المكتبة" placeholder="اسم السورة أو رقمها">
      </div>
      <p data-summary></p>
      <button type="button" data-bulk hidden></button>
      <button type="button" data-cancel hidden>إيقاف التحميل</button>
      <p role="status"></p>
      <ul aria-label="سور التسجيل"></ul>
    </details>
    <div class="qi-controls">
      <label class="qi-search-box">
        <span class="qi-search-icon" aria-hidden="true"><svg class="ds-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>
        <input id="search" class="qi-search-input" type="search" placeholder="ابحث عن سورة أو جزء أو صفحة…" aria-label="ابحث عن سورة أو جزء أو صفحة">
      </label>
      <div class="qi-tabs" id="qi-tablist" role="tablist" aria-label="تصفح القرآن الكريم" data-searching="false">
        ${tabs.map(([id, label]) => `<button type="button" role="tab" class="qi-tab" id="qi-tab-${id}" data-qi-tab="${id}" aria-controls="qi-panel" aria-selected="${quranIndexTab === id}" tabindex="${quranIndexTab === id ? '0' : '-1'}">${label}</button>`).join('')}
      </div>
    </div>
    <div id="qi-panel" role="tabpanel" aria-labelledby="qi-tab-${quranIndexTab}"></div>
  </div>`;

  mountDownloads($('#qi-library'), quran, activeReciterPref.recordingId, ({reader, recording, n}) => {
    play(n, { reciterId: reader.id, recordingId: recording.id, forceRestart: true });
    route(`quran/${n}/1`);
  });
  const renderSurahCard = s => `<a class="qi-card" href="#quran/${s.number}/1">
    <div class="qi-card-start">
      <span class="qi-oct-badge">${QI_OCTAGON_SVG}<span>${num(s.number)}</span></span>
      <div class="qi-card-text">
        <span class="qi-card-title">${esc(s.name)}</span>
        <span class="qi-card-meta">${s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · ${num(s.ayahCount)} آية</span>
      </div>
    </div>
    <div class="qi-card-end"><span>ص ${num(s.startPage)}</span>${iconSvg('arrowLeft')}</div>
  </a>`;

  const renderJuzCard = j => `<a class="qi-card" href="#quran/${j.startSurah}/${j.startAyah}">
    <div class="qi-card-start">
      <span class="qi-oct-badge">${QI_OCTAGON_SVG}<span>${num(j.juz)}</span></span>
      <div class="qi-card-text">
        <span class="qi-card-title">الجزء ${num(j.juz)}</span>
        <span class="qi-card-meta">${esc(j.startSurahName)} · الآية ${num(j.startAyah)}</span>
      </div>
    </div>
    <div class="qi-card-end"><span>ص ${num(j.startPage)}</span>${iconSvg('arrowLeft')}</div>
  </a>`;

  const renderPageCard = p => `<a class="qi-card" href="#quran/${p.startSurah}/${p.startAyah}">
    <div class="qi-card-start">
      <span class="qi-oct-badge">${QI_OCTAGON_SVG}<span>${num(p.page)}</span></span>
      <div class="qi-card-text">
        <span class="qi-card-title">صفحة ${num(p.page)}</span>
        <span class="qi-card-meta">${esc(p.startSurahName)} · الآية ${num(p.startAyah)} · جزء ${num(p.juz)}</span>
      </div>
    </div>
    <div class="qi-card-end">${iconSvg('arrowLeft')}</div>
  </a>`;

  const tabButtons = [...document.querySelectorAll('[data-qi-tab]')];
  const syncTabSelection = isSearching => {
    const tablist = $('#qi-tablist');
    const panel = $('#qi-panel');
    if (tablist) tablist.dataset.searching = String(isSearching);
    tabButtons.forEach(b => {
      const selected = !isSearching && b.dataset.qiTab === quranIndexTab;
      b.setAttribute('aria-selected', String(selected));
      b.tabIndex = b.dataset.qiTab === quranIndexTab ? 0 : -1;
    });
    if (panel) {
      if (isSearching) {
        panel.removeAttribute('aria-labelledby');
        panel.setAttribute('aria-label', 'نتائج البحث');
      } else {
        panel.removeAttribute('aria-label');
        panel.setAttribute('aria-labelledby', `qi-tab-${quranIndexTab}`);
      }
    }
  };

  const drawPanel = ({ restoreRangeFocus = false } = {}) => {
    const panel = $('#qi-panel');
    const searchVal = $('#search')?.value || '';
    const searched = searchQuranIndex(searchVal, meta);

    if (searched.mode !== 'all') {
      syncTabSelection(true);
      const cards = [];
      if (searched.juzMatch) cards.push(renderJuzCard(searched.juzMatch));
      if (searched.pageMatch) cards.push(renderPageCard(searched.pageMatch));
      for (const s of searched.surahs) cards.push(renderSurahCard(s));
      const statusHtml = `<div class="qi-search-status" role="status" aria-live="polite">نتائج البحث — ${num(cards.length)} نتيجة</div>`;
      panel.innerHTML = cards.length
        ? `${statusHtml}<div class="qi-grid">${cards.join('')}</div>`
        : `${statusHtml}<div class="qi-empty"><strong>${esc(searched.invalidHint || 'لا توجد نتائج')}</strong><p>جرّب اسم السورة أو رقمها، أو اكتب «جزء ٢» أو «صفحة ٤٢».</p></div>`;
      return;
    }

    syncTabSelection(false);

    if (quranIndexTab === 'surahs') {
      panel.innerHTML = `<div class="qi-grid">${meta.surahs.map(renderSurahCard).join('')}</div>`;
      return;
    }

    if (quranIndexTab === 'juz') {
      panel.innerHTML = `<div class="qi-grid">${meta.juzs.map(renderJuzCard).join('')}</div>`;
      return;
    }

    if (quranIndexTab === 'pages') {
      const rangeSize = 60;
      const ranges = [];
      for (let start = 1; start <= counts.pages; start += rangeSize) {
        ranges.push([start, Math.min(counts.pages, start + rangeSize - 1)]);
      }
      const slice = meta.pages.filter(p => p.page >= quranPageRangeStart && p.page < quranPageRangeStart + rangeSize);
      panel.innerHTML = `<div class="qi-page-bar">
          <form class="qi-jump-form" id="qi-jump-form" novalidate>
            <label for="qi-jump-input">انتقل إلى صفحة</label>
            <input id="qi-jump-input" class="qi-jump-input" type="text" inputmode="numeric" placeholder="١ – ٦٠٤" aria-label="رقم الصفحة من ١ إلى ٦٠٤">
            <button type="submit" class="qi-jump-btn">انتقال</button>
            <p class="qi-jump-err" id="qi-jump-err" role="alert" hidden></p>
          </form>
          <div class="qi-range-pills" aria-label="نطاقات الصفحات">
            ${ranges.map(([a, b]) => `<button type="button" class="qi-range-pill" data-page-range="${a}" aria-pressed="${quranPageRangeStart === a}">${num(a)}–${num(b)}</button>`).join('')}
          </div>
        </div>
        <div class="qi-grid" style="margin-top:14px">${slice.map(renderPageCard).join('')}</div>`;

      $('#qi-jump-form').onsubmit = ev => {
        ev.preventDefault();
        const check = validatePageJumpInput($('#qi-jump-input').value, counts.pages);
        const errEl = $('#qi-jump-err');
        if (!check.ok) {
          errEl.textContent = check.error;
          errEl.hidden = false;
          return;
        }
        errEl.hidden = true;
        const target = meta.pages[check.page - 1];
        if (target) route(`quran/${target.startSurah}/${target.startAyah}`);
      };

      panel.querySelectorAll('[data-page-range]').forEach(btn => {
        btn.onclick = () => {
          quranPageRangeStart = Number(btn.dataset.pageRange) || 1;
          drawPanel({ restoreRangeFocus: true });
        };
      });
      if (restoreRangeFocus) {
        panel.querySelector(`[data-page-range="${quranPageRangeStart}"]`)?.focus();
      }
      return;
    }

    // Bookmarks tab (multi-bookmarks with preview, navigation, and removal confirmation)
    const errBanner = quranBookmarksError
      ? `<div class="qi-bm-error" role="alert"><span>${esc(quranBookmarksError)}</span> <button type="button" class="secondary" id="qi-bm-retry">إعادة المحاولة</button></div>`
      : '';
    if (!quranBookmarks.length) {
      panel.innerHTML = `${errBanner}<div class="qi-empty">
        <strong>لا توجد علامات محفوظة بعد</strong>
        <p>افتح أي سورة واضغط على أي آية لإضافتها إلى علاماتك والرجوع إليها سريعًا.</p>
      </div>`;
      const retryEmpty = $('#qi-bm-retry');
      if (retryEmpty) {
        retryEmpty.onclick = () => {
          const nextBm = loadQuranBookmarks(quran);
          quranBookmarks = nextBm.items;
          quranBookmarksError = nextBm.error;
          drawPanel();
        };
      }
      return;
    }
    panel.innerHTML = `${errBanner}<div class="qi-bm-list">${quranBookmarks.map(bm => {
      const info = getExactAyahCopyData(quran, bm.surah, bm.ayah);
      if (!info) return '';
      return `<article class="qi-bm-card">
        <a class="qi-bm-link" href="#quran/${bm.surah}/${bm.ayah}">
          <span class="qi-oct-badge">${QI_OCTAGON_SVG}<span>${num(bm.surah)}</span></span>
          <div class="qi-card-text">
            <span class="qi-card-title">${esc(info.surahName)} · الآية ${num(bm.ayah)}</span>
            <span class="qi-card-meta">الجزء ${num(info.juz)} · صفحة ${num(info.page)}</span>
            <span class="qi-bm-preview">${esc(info.ayahText)}</span>
          </div>
        </a>
        <div class="qi-bm-actions">
          <button type="button" class="qi-bm-remove" data-bm-remove="${bm.surah}:${bm.ayah}" aria-label="إزالة علامة ${esc(info.surahName)} الآية ${num(bm.ayah)}">${iconSvg('trash')}</button>
        </div>
      </article>`;
    }).join('')}</div>`;

    const bmDialog = $('#qi-remove-bm-dialog');
    const bmDesc = $('#qi-remove-bm-desc');
    const bmCancel = $('#cancel-remove-bm');
    const bmConfirm = $('#confirm-remove-bm');
    let pendingBm = null;
    let lastBmTrigger = null;

    const closeBmDialog = () => {
      if (bmDialog?.open) bmDialog.close();
      if (lastBmTrigger && document.contains(lastBmTrigger)) lastBmTrigger.focus();
      pendingBm = null;
    };
    if (bmCancel) bmCancel.onclick = closeBmDialog;
    if (bmDialog) {
      bmDialog.oncancel = ev => { ev.preventDefault(); closeBmDialog(); };
    }
    if (bmConfirm) {
      bmConfirm.onclick = () => {
        if (!pendingBm) return closeBmDialog();
        const res = removeQuranBookmark(quranBookmarks, pendingBm.surah, pendingBm.ayah, quran);
        quranBookmarks = res.items;
        quranBookmarksError = res.error || '';
        if (bmDialog?.open) bmDialog.close();
        pendingBm = null;
        drawPanel();
        const firstFocus = panel.querySelector('.qi-bm-remove, .qi-bm-link') || document.querySelector('[data-qi-tab="bookmarks"]');
        firstFocus?.focus();
      };
    }

    const retryBtn = $('#qi-bm-retry');
    if (retryBtn) {
      retryBtn.onclick = () => {
        const nextBm = loadQuranBookmarks(quran);
        quranBookmarks = nextBm.items;
        quranBookmarksError = nextBm.error;
        drawPanel();
      };
    }

    panel.querySelectorAll('[data-bm-remove]').forEach(btn => {
      btn.onclick = () => {
        const [s, a] = btn.dataset.bmRemove.split(':').map(Number);
        const info = getExactAyahCopyData(quran, s, a);
        pendingBm = { surah: s, ayah: a };
        lastBmTrigger = btn;
        if (bmDesc && info) {
          bmDesc.textContent = `هل تريد إزالة ${info.surahName} — الآية ${num(a)} من قائمة العلامات المحفوظة؟`;
        }
        bmDialog?.showModal();
      };
    });
  };

  syncIndexListenResumeUI();

  $('#search').oninput = () => drawPanel();
  tabButtons.forEach((btn, idx) => {
    btn.onclick = () => {
      quranIndexTab = btn.dataset.qiTab;
      $('#qi-panel')?.setAttribute('aria-labelledby', btn.id);
      if ($('#search')?.value) $('#search').value = '';
      drawPanel();
    };
    btn.onkeydown = ev => {
      let targetIdx = null;
      if (ev.key === 'ArrowLeft') targetIdx = (idx + 1) % tabButtons.length;
      else if (ev.key === 'ArrowRight') targetIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (ev.key === 'Home') targetIdx = 0;
      else if (ev.key === 'End') targetIdx = tabButtons.length - 1;
      if (targetIdx !== null) {
        ev.preventDefault();
        const next = tabButtons[targetIdx];
        next.focus();
        next.click();
      }
    };
  });

  drawPanel();
  if (location.hash === '#quran/downloads') {
    const library = $('#qi-library');
    requestAnimationFrame(() => {
      if (library?.isConnected) library.scrollIntoView({block:'start', behavior:'instant'});
    });
  }
}
const QR_ORNAMENT_SVG = `<svg class="qr-surah-ornament" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="6" y="6" width="16" height="16" rx="1.5"/><rect x="6" y="6" width="16" height="16" rx="1.5" transform="rotate(45 14 14)"/><circle cx="14" cy="14" r="3.2" fill="currentColor" stroke="none"/></svg>`;

let cleanupReaderObservers = null;

function bindReaderInteractions(fallbackSurah, fallbackAyah = 1, { getExtraOpenModal = null, onExtraEscape = null } = {}) {
  const settingsBtn = $('#qr-settings-btn');
  const settingsPanel = $('#qr-settings-panel');
  if (settingsBtn && settingsPanel) {
    settingsBtn.onclick = () => {
      const open = settingsPanel.hidden;
      settingsPanel.hidden = !open;
      settingsBtn.setAttribute('aria-expanded', String(open));
    };
  }

  const fontInput = $('#font');
  if (fontInput) {
    fontInput.oninput = event => {
      font = Number(event.target.value);
      $('.reader')?.style.setProperty('--quran-size', font + 'px');
      const valEl = $('#qr-font-value');
      if (valEl) valEl.textContent = `${num(font)} بكسل`;
      save('font', font);
    };
  }

  const isVisibleRect = el => {
    if (!el || el.hidden) return null;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  };

  const getReaderBounds = () => computeReaderBounds({
    viewportHeight: window.innerHeight,
    headerRect: isVisibleRect($('#site-header')),
    playerRect: isVisibleRect($('#player')),
    bottomNavRect: isVisibleRect($('#mobile-bottom-nav'))
  });

  const headerSaveBtn = $('#qr-header-save');
  document.body.classList.add('qr-reader-active');

  const saveCurrentBookmark = () => {
    const { topBound, bottomBound } = getReaderBounds();
    const ayahItems = [...document.querySelectorAll('.qr-sheet .qr-ayah')].map(el => {
      const r = el.getBoundingClientRect();
      return {
        surah: Number(el.dataset.surah),
        ayah: Number(el.dataset.ayah),
        top: r.top,
        bottom: r.bottom,
        height: r.height
      };
    });
    const picked = pickFirstVisibleAyah(ayahItems, topBound, bottomBound);
    const visibleSurah = picked && quran[picked.surah - 1] ? picked.surah : fallbackSurah;
    const visibleAyah = picked && Number.isInteger(picked.ayah) ? picked.ayah : fallbackAyah;
    bookmark = { surah: visibleSurah, ayah: visibleAyah, name: quran[visibleSurah - 1].name };
    const ok = save('bookmark', bookmark);
    const statusEl = $('#qr-bookmark-status');
    const saveBtn = $('#save-page');
    const saveLabel = $('#qr-save-label');
    if (statusEl) {
      statusEl.textContent = ok ? `تم حفظ موضع القراءة: ${bookmark.name} الآية ${num(bookmark.ayah)}` : 'تعذّر حفظ الموضع';
    }
    if (saveLabel) {
      saveLabel.textContent = ok ? 'تم الحفظ ✓' : 'تعذّر الحفظ';
      clearTimeout(saveLabel._timer);
      saveLabel._timer = setTimeout(() => { saveLabel.textContent = 'حفظ الموضع'; }, 2400);
    }
    if (headerSaveBtn) {
      headerSaveBtn.setAttribute('aria-label', ok ? `تم حفظ موضع القراءة: ${bookmark.name} الآية ${num(bookmark.ayah)}` : 'تعذّر حفظ الموضع');
      clearTimeout(headerSaveBtn._labelTimer);
      headerSaveBtn._labelTimer = setTimeout(() => {
        headerSaveBtn.setAttribute('aria-label', 'حفظ موضع القراءة');
      }, 2400);
    }
    for (const btn of [saveBtn, headerSaveBtn]) {
      if (btn && ok) {
        btn.classList.add('is-saved');
        clearTimeout(btn._timer);
        btn._timer = setTimeout(() => btn.classList.remove('is-saved'), 2400);
      }
    }
  };

  const savePageBtn = $('#save-page');
  if (savePageBtn) savePageBtn.onclick = saveCurrentBookmark;
  if (headerSaveBtn) headerSaveBtn.onclick = saveCurrentBookmark;

  const toolbarEl = $('.qr-toolbar');
  const syncHeaderBookmark = () => {
    if (!headerSaveBtn || !toolbarEl) return;
    const { topBound } = getReaderBounds();
    const tbRect = toolbarEl.getBoundingClientRect();
    const scrolledPast = tbRect.bottom < topBound - 4;
    headerSaveBtn.hidden = !scrolledPast;
  };
  window.addEventListener('scroll', syncHeaderBookmark, { passive: true });
  window.addEventListener('resize', syncHeaderBookmark, { passive: true });
  let observer = null;
  if (typeof IntersectionObserver !== 'undefined' && toolbarEl) {
    observer = new IntersectionObserver(syncHeaderBookmark, { threshold: [0, 1] });
    observer.observe(toolbarEl);
  }
  syncHeaderBookmark();

  const sheetEl = $('#qr-ayah-sheet');
  const backdropEl = $('#qr-ayah-backdrop');
  const sheetCloseBtn = $('#qr-ayah-close');
  const sheetTitle = $('#qr-ayah-sheet-title');
  const sheetMeta = $('#qr-ayah-sheet-meta');
  const sheetPreview = $('#qr-ayah-sheet-preview');
  const actBookmarkBtn = $('#qr-act-bookmark');
  const actCopyBtn = $('#qr-act-copy');
  const actShareBtn = $('#qr-act-share');
  const actWaLink = $('#qr-act-whatsapp');
  const actLinkBtn = $('#qr-act-link');
  const manualWrap = $('#qr-ayah-manual');
  const manualLabel = $('#qr-ayah-manual-label');
  const manualInput = $('#qr-ayah-manual-input');
  const bmErrorEl = $('#qr-ayah-bm-error');
  const sheetFeedback = $('#qr-ayah-feedback');
  let activeAyah = null;
  let lastAyahTrigger = null;
  let ayahSheetToken = 0;

  const isSheetStillActive = (token, info) => (
    token === ayahSheetToken &&
    activeAyah === info &&
    Boolean(sheetEl) &&
    !sheetEl.hidden &&
    document.contains(sheetEl)
  );

  const showManualCopy = (label, text, feedback) => {
    if (manualWrap && manualInput) {
      if (manualLabel) manualLabel.textContent = label;
      manualInput.value = text;
      manualWrap.hidden = false;
      manualInput.focus();
      manualInput.select();
    }
    if (sheetFeedback) sheetFeedback.textContent = feedback;
  };

  const syncAllAyahBookmarkIndicators = () => {
    document.querySelectorAll('.qr-sheet .qr-ayah').forEach(el => {
      const sN = Number(el.dataset.surah);
      const aN = Number(el.dataset.ayah);
      const isBm = !quranBookmarksError && hasQuranBookmark(quranBookmarks, sN, aN);
      el.classList.toggle('is-bookmarked', isBm);
      const chName = quran[sN - 1]?.name || '';
      el.setAttribute('aria-label', `${chName}، الآية ${num(aN)}${isBm ? ' (محفوظة)' : ''}`);
    });
  };

  const hideBookmarkRetryFeedback = () => {
    if (!bmErrorEl) return;
    bmErrorEl.hidden = true;
    bmErrorEl.innerHTML = '';
  };

  const showBookmarkRetryFeedback = msg => {
    if (!bmErrorEl) return;
    bmErrorEl.hidden = false;
    bmErrorEl.innerHTML = `<span>${esc(msg)}</span> <button type="button" class="qr-sheet-retry" id="qr-act-bm-retry">إعادة المحاولة</button>`;
    const retryBtn = $('#qr-act-bm-retry');
    if (retryBtn) {
      retryBtn.onclick = () => {
        const recovered = loadQuranBookmarks(quran);
        quranBookmarks = recovered.items;
        quranBookmarksError = recovered.error;
        syncAllAyahBookmarkIndicators();
        if (activeAyah) syncBookmarkActionUI(activeAyah.surah, activeAyah.ayah);
        if (!quranBookmarksError) {
          hideBookmarkRetryFeedback();
          if (sheetFeedback) sheetFeedback.textContent = 'تمت استعادة العلامات المحفوظة.';
        } else {
          showBookmarkRetryFeedback(recovered.error);
        }
      };
    }
  };

  const syncBookmarkActionUI = (sN, aN) => {
    if (!actBookmarkBtn) return;
    const unknown = Boolean(quranBookmarksError);
    const saved = !unknown && hasQuranBookmark(quranBookmarks, sN, aN);
    actBookmarkBtn.disabled = unknown;
    actBookmarkBtn.dataset.bmIntent = saved ? 'remove' : 'add';
    actBookmarkBtn.classList.toggle('is-saved', saved);
    actBookmarkBtn.innerHTML = `${iconSvg('mushaf')}<span>${unknown ? 'العلامات غير متاحة' : (saved ? 'إزالة العلامة' : 'إضافة علامة')}</span>`;
    if (unknown) showBookmarkRetryFeedback(quranBookmarksError);
    else hideBookmarkRetryFeedback();
  };

  const closeAyahSheet = ({ restoreFocus = true } = {}) => {
    ayahSheetToken++;
    if (!sheetEl || sheetEl.hidden) return;
    sheetEl.hidden = true;
    if (backdropEl) backdropEl.hidden = true;
    document.body.classList.remove('qr-sheet-open');
    document.querySelectorAll('.qr-ayah.is-selected').forEach(el => el.classList.remove('is-selected'));
    if (manualWrap) manualWrap.hidden = true;
    hideBookmarkRetryFeedback();
    if (sheetFeedback) sheetFeedback.textContent = '';
    activeAyah = null;
    if (restoreFocus && lastAyahTrigger && document.contains(lastAyahTrigger)) {
      lastAyahTrigger.focus();
    }
    lastAyahTrigger = null;
  };

  const openAyahSheet = (sN, aN, triggerEl) => {
    const info = getExactAyahCopyData(quran, sN, aN);
    if (!info || !sheetEl) return;
    ayahSheetToken++;
    activeAyah = info;
    lastAyahTrigger = triggerEl || null;
    document.querySelectorAll('.qr-ayah.is-selected').forEach(el => el.classList.remove('is-selected'));
    triggerEl?.classList.add('is-selected');
    if (sheetTitle) sheetTitle.textContent = `${info.surahName} · الآية ${num(info.ayah)}`;
    if (sheetMeta) sheetMeta.textContent = `الجزء ${num(info.juz)} · صفحة ${num(info.page)}`;
    if (sheetPreview) sheetPreview.textContent = info.ayahText;
    const token = ayahSheetToken;
    const reciter = getReciterById(activeReciterPref.reciterId);
    const recording = getRecordingForReciter(reciter, activeReciterPref.recordingId);
    const url = buildSurahAudioUrl(recording, sN);
    const listen = $('#qr-act-play');
    const family = $('#qr-act-family');
    const point = familyAyahStart(sN, aN);
    const reading = point && familyReadings.find(r => r.file === point.file);
    const repeat = $('#qr-repeat-enabled');
    const last = $('#qr-repeat-end');
    const count = $('#qr-repeat-count');
    const message = $('#qr-repeat-error');
    const fields = $('#qr-repeat-fields');
    const max = getExpectedAyahCount(sN, quran);
    repeat.checked = false;
    fields.hidden = true;
    last.value = last.min = String(aN);
    last.max = String(max);
    count.value = '3';
    message.textContent = '';
    repeat.onchange = () => {
      fields.hidden = !repeat.checked;
      message.textContent = '';
    };
    const selection = () => {
      message.textContent = '';
      if (!repeat.checked) return { last: aN, count: 1 };
      if (!last.checkValidity() || !count.checkValidity()) {
        message.textContent = `اختر آخر آية من ${num(aN)} إلى ${num(max)} وعدد المرات من ٢ إلى ٩٩.`;
        return null;
      }
      return { last: last.valueAsNumber, count: count.valueAsNumber };
    };
    family.hidden = !reading;
    family.innerHTML = iconSvg('mic') + '<span>استمع من هنا بصوت جدي</span>';
    family.onclick = reading ? () => {
      const range = selection();
      if (!range) return;
      const end = familyRangeEnd(reading.file, sN, range.last);
      if (end === null) {
        message.textContent = 'اختر نهاية ضمن الآيات المسجلة بصوت جدي.';
        return;
      }
      closeAyahSheet();
      playTrack('./' + reading.file, reading.title, 'بصوت جدي', {
        practice: range.count > 1 ? { end, count: range.count } : null,
        initialTime: point.initialTime, forceRestart: point.initialTime === 0, skipIntro: true,
        intro: sN === 1 && aN === 1 ? '' : './basmala.wav'
      });
    } : null;
    const label = `استمع من هنا بصوت ${reciter.shortName}`;
    listen.disabled = !url;
    listen.innerHTML = iconSvg('play') + '<span>' + esc(url ? label : 'السورة غير متاحة بصوت ' + reciter.shortName) + '</span>';
    listen.onclick = async () => {
      const range = selection();
      if (!range) return;
      listen.disabled = true;
      sheetFeedback.textContent = 'جارٍ تحديد بداية الآية…';
      const rows = await fetchSurahTimings(recording.id, sN, getExpectedAyahCount(sN, quran));
      if (!isSheetStillActive(token, info)) return;
      listen.disabled = false;
      const start = rows?.find(row => row.ayah === aN)?.startTime;
      const end = rows?.find(row => row.ayah === range.last)?.endTime;
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
        sheetFeedback.textContent = navigator.onLine
          ? 'تعذّر تحديد بداية الآية لهذا التسجيل. جرّب تسجيلًا آخر.'
          : 'توقيتات هذه السورة غير محفوظة. حمّلها عند الاتصال بالإنترنت.';
        return;
      }
      closeAyahSheet();
      if (!activeReaderSurah) location.hash = `#quran/${sN}/${aN}`;
      play(sN, { initialTime: start / 1000, forceRestart: start === 0,
        practice: range.count > 1 ? { end: end / 1000, count: range.count } : null,
        reciterId: reciter.id, recordingId: recording.id,
        intro: sN === 1 && aN === 1 ? '' : `./basmalas/${recording.id}.wav` });
    };
    sheetEl.scrollTop = 0;
    syncBookmarkActionUI(sN, aN);
    if (actCopyBtn) actCopyBtn.innerHTML = `${iconSvg('copy')}<span>نسخ الآية</span>`;
    if (actShareBtn) actShareBtn.innerHTML = `${iconSvg('share')}<span>مشاركة الآية</span>`;
    if (actLinkBtn) actLinkBtn.innerHTML = `${iconSvg('link')}<span>نسخ الرابط</span>`;
    if (actWaLink) {
      actWaLink.innerHTML = `${iconSvg('whatsapp')}<span>مشاركة عبر واتساب</span>`;
      actWaLink.href = info.whatsappUrl;
    }
    if (manualWrap) manualWrap.hidden = true;
    if (sheetFeedback) sheetFeedback.textContent = '';
    if (quranBookmarksError) showBookmarkRetryFeedback(quranBookmarksError);
    document.body.classList.add('qr-sheet-open');
    if (backdropEl) backdropEl.hidden = false;
    sheetEl.hidden = false;
    sheetCloseBtn?.focus();
  };

  if (actBookmarkBtn) {
    actBookmarkBtn.onclick = () => {
      if (!activeAyah || quranBookmarksError) return;
      const intentRemove = actBookmarkBtn.dataset.bmIntent === 'remove';
      const res = intentRemove
        ? removeQuranBookmark(quranBookmarks, activeAyah.surah, activeAyah.ayah, quran)
        : addQuranBookmark(quranBookmarks, activeAyah.surah, activeAyah.ayah, quran);
      quranBookmarks = res.items;
      quranBookmarksError = res.error || '';
      syncAllAyahBookmarkIndicators();
      syncBookmarkActionUI(activeAyah.surah, activeAyah.ayah);
      if (sheetFeedback) {
        if (!res.ok) {
          showBookmarkRetryFeedback(res.error || 'تعذّر حفظ العلامة.');
        } else {
          sheetFeedback.textContent = intentRemove ? 'تمت إزالة الآية من العلامات.' : 'تمت إضافة الآية إلى العلامات.';
        }
      }
    };
  }
  if (actCopyBtn) {
    actCopyBtn.onclick = async () => {
      const info = activeAyah;
      const token = ayahSheetToken;
      if (!info) return;
      if (manualWrap) manualWrap.hidden = true;
      try {
        await navigator.clipboard.writeText(info.copyText);
        if (!isSheetStillActive(token, info)) return;
        if (sheetFeedback) sheetFeedback.textContent = 'تم نسخ الآية بنجاح.';
      } catch {
        if (!isSheetStillActive(token, info)) return;
        showManualCopy('انسخ نص الآية يدويًا', info.copyText, 'تعذّر النسخ التلقائي — يمكنك نسخ النص من المربع أدناه.');
      }
    };
  }
  if (actLinkBtn) {
    actLinkBtn.onclick = async () => {
      const info = activeAyah;
      const token = ayahSheetToken;
      if (!info) return;
      if (manualWrap) manualWrap.hidden = true;
      try {
        await navigator.clipboard.writeText(info.url);
        if (!isSheetStillActive(token, info)) return;
        if (sheetFeedback) sheetFeedback.textContent = 'تم نسخ رابط الآية.';
      } catch {
        if (!isSheetStillActive(token, info)) return;
        showManualCopy('انسخ رابط الآية يدويًا', info.url, 'تعذّر النسخ التلقائي — يمكنك نسخ الرابط من المربع أدناه.');
      }
    };
  }
  if (actShareBtn) {
    actShareBtn.onclick = async () => {
      const info = activeAyah;
      const token = ayahSheetToken;
      if (!info) return;
      if (manualWrap) manualWrap.hidden = true;
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `${info.surahName} · الآية ${num(info.ayah)}`,
            text: info.shareText,
            url: info.url
          });
          if (!isSheetStillActive(token, info)) return;
          if (sheetFeedback) sheetFeedback.textContent = 'تمت المشاركة.';
          return;
        } catch (err) {
          if (!isSheetStillActive(token, info)) return;
          if (err?.name === 'AbortError') return;
        }
      }
      if (!isSheetStillActive(token, info)) return;
      showManualCopy('انسخ نص المشاركة والرابط يدويًا', `${info.shareText}\n${info.url}`, 'المشاركة المباشرة غير متاحة — يمكنك النسخ من المربع أدناه.');
    };
  }

  if (sheetCloseBtn) sheetCloseBtn.onclick = () => closeAyahSheet({ restoreFocus: true });
  if (backdropEl) backdropEl.onclick = () => closeAyahSheet({ restoreFocus: true });

  const onReaderKeydown = ev => {
    const extraModal = getExtraOpenModal ? getExtraOpenModal() : null;
    const openModal = extraModal || (sheetEl && !sheetEl.hidden ? sheetEl : null);
    if (!openModal) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      if (extraModal && onExtraEscape) onExtraEscape();
      else closeAyahSheet({ restoreFocus: true });
      return;
    }
    if (ev.key === 'Tab') {
      const focusables = [...openModal.querySelectorAll('button:not([disabled]), a[href], input, textarea, [tabindex="0"]')].filter(
        el => !el.hidden && !el.closest('[hidden]') && el.offsetParent !== null
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey && (document.activeElement === first || !openModal.contains(document.activeElement))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && (document.activeElement === last || !openModal.contains(document.activeElement))) {
        ev.preventDefault();
        first.focus();
      }
    }
  };
  document.addEventListener('keydown', onReaderKeydown);

  document.querySelectorAll('.qr-sheet .qr-ayah').forEach(el => {
    el.onclick = () => {
      if (window.getSelection?.().toString()) return;
      openAyahSheet(Number(el.dataset.surah), Number(el.dataset.ayah), el);
    };
    el.onkeydown = ev => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        openAyahSheet(Number(el.dataset.surah), Number(el.dataset.ayah), el);
      }
    };
  });

  const cleanupCommon = () => {
    clearAyahHighlight();
    clearTargetHighlight();
    window.removeEventListener('scroll', syncHeaderBookmark);
    window.removeEventListener('resize', syncHeaderBookmark);
    document.removeEventListener('keydown', onReaderKeydown);
    observer?.disconnect();
    closeAyahSheet({ restoreFocus: false });
    document.body.classList.remove('qr-reader-active');
    if (headerSaveBtn) {
      headerSaveBtn.hidden = true;
      headerSaveBtn.classList.remove('is-saved');
      headerSaveBtn.setAttribute('aria-label', 'حفظ موضع القراءة');
      headerSaveBtn.onclick = null;
    }
  };

  return { getReaderBounds, closeAyahSheet, cleanupCommon };
}

function showSurah(n, target) {
  cleanupReaderObservers?.();
  cleanupReaderObservers = null;
  const surah = quran[n - 1];
  const bmState = loadQuranBookmarks(quran);
  quranBookmarks = bmState.items;
  quranBookmarksError = bmState.error;
  const activeReciter = getReciterById(activeReciterPref.reciterId);
  const activeRec = getRecordingForReciter(activeReciter, activeReciterPref.recordingId);
  const freshReaderProgress = loadQuranProgressState();
  quranProgressMap = freshReaderProgress.map;
  quranProgressReadError = freshReaderProgress.error;
  syncQuranProgressErrorState();
  activeReaderSurah = n;
  const audioCtx = getActiveQuranAudioContext(n);
  const prevSurahAvail = getAdjacentAvailableSurah(audioCtx.recording, audioCtx.surah, -1);
  const nextSurahAvail = getAdjacentAvailableSurah(audioCtx.recording, audioCtx.surah, +1);
  const current = surah.ayahs[target - 1] || surah.ayahs[0];
  const isExplicitTarget = target > 1 || (target >= 1 && pendingExplicitTarget?.surah === n && pendingExplicitTarget?.ayah === target);
  pendingExplicitTarget = null;
  const page = current.page;
  const sections = [];
  let previous, next;
  for (const chapter of quran) {
    const verses = chapter.ayahs.filter(verse => verse.page === page);
    if (verses.length) sections.push({chapter, verses});
    for (const verse of chapter.ayahs) {
      if (verse.page === page - 1 && !previous) previous = [chapter.number, verse.numberInSurah];
      if (verse.page === page + 1 && !next) next = [chapter.number, verse.numberInSurah];
    }
  }
  const link = (point, label, isPrev) => point
    ? `<a href="#quran/${point.join('/')}">${isPrev ? iconSvg('arrowLeft', '', 'qr-nav-flip') : ''}<span>${label}</span>${!isPrev ? iconSvg('arrowLeft') : ''}</a>`
    : '<span></span>';

  $('#main').innerHTML = `<div class="qr-wrap">
    <div class="qr-toolbar">
      <div class="qr-toolbar-start">
        <button type="button" class="qr-btn" data-page="quran">${iconSvg('mushaf')}<span>فهرس السور</span></button>
        <div class="qr-meta-pills" aria-label="معلومات الصفحة">
          <span class="qr-meta-pill">${esc(surah.name)}</span>
          <span class="qr-meta-pill">الجزء ${num(current.juz)}</span>
          <span class="qr-meta-pill">صفحة ${num(page)}</span>
        </div>
      </div>
      <div class="qr-toolbar-end">
        <button type="button" class="qr-btn" id="qr-reciter-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="qr-reciter-sheet">
          ${iconSvg('mic')}
          <span id="qr-reciter-btn-label">${esc(activeReciter.shortName)}</span>
        </button>
        <button type="button" class="qr-btn" id="qr-settings-btn" aria-expanded="false" aria-controls="qr-settings-panel">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="17" r="2" fill="currentColor"/></svg>
          <span>الخط</span>
        </button>
        <button type="button" class="qr-btn" id="save-page">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4V4Z"/></svg>
          <span id="qr-save-label">حفظ الموضع</span>
        </button>
        <span class="qr-bookmark-status" id="qr-bookmark-status" role="status" aria-live="polite"></span>
      </div>
    </div>

    <div class="qr-settings-panel" id="qr-settings-panel" hidden>
      <label class="qr-font-control" for="font">
        <span>حجم الخط</span>
        <input id="font" type="range" min="22" max="48" value="${font}">
        <span class="qr-font-value" id="qr-font-value">${num(font)} بكسل</span>
      </label>
    </div>

    <div class="qr-audio-controls" aria-label="التحكم في التلاوة">
      <div class="qr-audio-group">
        <button type="button" class="qr-btn qr-audio-ctrl" id="qr-prev-surah" ${prevSurahAvail === null ? 'disabled' : ''}>${iconSvg('arrowLeft', '', 'qr-nav-flip')}<span>السورة السابقة</span></button>
        <button type="button" class="qr-btn qr-audio-ctrl" id="qr-next-surah" ${nextSurahAvail === null ? 'disabled' : ''}><span>السورة التالية</span>${iconSvg('arrowLeft')}</button>
      </div>
      <div class="qr-audio-group">
        <button type="button" class="qr-btn qr-audio-ctrl" id="qr-mode-repeat" aria-pressed="${quranPlaybackMode === 'repeat'}">تكرار السورة</button>
        <button type="button" class="qr-btn qr-audio-ctrl" id="qr-mode-continuous" aria-pressed="${quranPlaybackMode === 'continuous'}">تشغيل متواصل</button>
        <button type="button" class="qr-btn qr-audio-ctrl" id="qr-mode-highlight" aria-pressed="${ayahHighlightEnabled}">تظليل الآيات</button>
        <button type="button" class="qr-btn qr-audio-ctrl" id="qr-follow-pages" aria-pressed="${followQuranPages}">تقليب الصفحات تلقائيًا</button>
      </div>
    </div>
    <div class="qi-bm-error" id="qr-listen-error" role="alert" hidden></div>

    <section class="qr-sheet reader" style="--quran-size:${font}px">
      ${renderReaderSectionsHtml(sections, { target, targetSurah: n, explicitTarget: isExplicitTarget, showListenMini: true, activeReciter, activeRec })}
      <div class="qr-page-footer">صفحة ${num(page)} من ٦٠٤</div>
    </section>

    <nav class="qr-nav reader-nav" aria-label="تنقل الصفحات">
      ${link(previous, 'الصفحة السابقة', true)}
      ${link(next, 'الصفحة التالية', false)}
    </nav>
  </div>`;

  const reciterSheet = $('#qr-reciter-sheet');
  let closeReciterSheet = () => {};
  const { getReaderBounds, closeAyahSheet, cleanupCommon } = bindReaderInteractions(n, current.numberInSurah, {
    getExtraOpenModal: () => (reciterSheet && !reciterSheet.hidden ? reciterSheet : null),
    onExtraEscape: () => closeReciterSheet({ restoreFocus: true })
  });

  const reciterBackdrop = $('#qr-reciter-backdrop');
  const reciterCloseBtn = $('#qr-reciter-close');
  const reciterSearch = $('#qr-reciter-search');
  const reciterList = $('#qr-reciter-list');
  const reciterFavError = $('#qr-reciter-fav-error');
  const reciterNotice = $('#qr-reciter-notice');
  const reciterSub = $('#qr-reciter-sheet-sub');
  const reciterBtn = $('#qr-reciter-btn');
  const reciterBtnLabel = $('#qr-reciter-btn-label');
  const reciterTabBtns = [...document.querySelectorAll('[data-reciter-tab]')];
  let lastReciterTrigger = null;

  $('#qr-prev-surah')?.addEventListener('click', () => {
    const ctx = getActiveQuranAudioContext(n);
    const targetSurah = getAdjacentAvailableSurah(ctx.recording, ctx.surah, -1);
    if (targetSurah !== null) {
      play(targetSurah, { reciterId: ctx.reciter.id, recordingId: ctx.recording.id, forceRestart: true });
      route(`quran/${targetSurah}/1`);
    }
  });
  $('#qr-next-surah')?.addEventListener('click', () => {
    const ctx = getActiveQuranAudioContext(n);
    const targetSurah = getAdjacentAvailableSurah(ctx.recording, ctx.surah, +1);
    if (targetSurah !== null) {
      play(targetSurah, { reciterId: ctx.reciter.id, recordingId: ctx.recording.id, forceRestart: true });
      route(`quran/${targetSurah}/1`);
    }
  });
  const syncModeButtons = () => {
    $('#qr-mode-repeat')?.setAttribute('aria-pressed', String(quranPlaybackMode === 'repeat'));
    $('#qr-mode-continuous')?.setAttribute('aria-pressed', String(quranPlaybackMode === 'continuous'));
  };
  $('#qr-mode-repeat')?.addEventListener('click', () => {
    quranPlaybackMode = quranPlaybackMode === 'repeat' ? 'normal' : 'repeat';
    saveQuranPlaybackMode(quranPlaybackMode);
    syncModeButtons();
  });
  $('#qr-mode-continuous')?.addEventListener('click', () => {
    quranPlaybackMode = quranPlaybackMode === 'continuous' ? 'normal' : 'continuous';
    saveQuranPlaybackMode(quranPlaybackMode);
    syncModeButtons();
  });
  $('#qr-follow-pages')?.addEventListener('click', event => {
    followQuranPages = !followQuranPages;
    try { localStorage.setItem('quran-follow-pages', String(followQuranPages)); } catch {}
    event.currentTarget.setAttribute('aria-pressed', String(followQuranPages));
    syncAyahHighlight();
    followCurrentAyah();
  });
  $('#qr-mode-highlight')?.addEventListener('click', () => {
    ayahHighlightEnabled = !ayahHighlightEnabled;
    saveAyahHighlightEnabled(ayahHighlightEnabled);
    $('#qr-mode-highlight')?.setAttribute('aria-pressed', String(ayahHighlightEnabled));
    syncAyahHighlight();
  });

  syncReaderListenUI();
  syncAyahHighlight();

  const refreshDownloads = () => {
    const reciter = getReciterById(activeReciterPref.reciterId);
    const recording = getRecordingForReciter(reciter, activeReciterPref.recordingId);
    document.querySelectorAll('[data-download-surah]').forEach(btn => {
      bindSurahDownload(btn, reciter, recording);
    });
  };
  refreshDownloads();
  const syncReaderReciterUI = () => {
    refreshDownloads();
    const r = getReciterById(activeReciterPref.reciterId);
    const rec = getRecordingForReciter(r, activeReciterPref.recordingId);
    if (reciterBtnLabel) reciterBtnLabel.textContent = r.shortName;
    if (reciterSub) reciterSub.textContent = `الحالي: ${r.name} (${rec.label})`;
    document.querySelectorAll('[data-listen]').forEach(btn => {
      const chNum = Number(btn.dataset.listen);
      const avail = isSurahAvailableInRecording(rec, chNum);
      const chName = quran[chNum - 1]?.name || '';
      btn.classList.toggle('is-unavailable', !avail);
      btn.setAttribute('aria-label', avail ? `استماع إلى ${chName} بصوت ${r.shortName}` : `${chName} غير متاحة في تسجيل ${r.shortName}`);
      const span = btn.querySelector('span');
      if (span) span.textContent = avail ? 'استماع' : 'غير متاح';
    });
    syncReaderListenUI();
  };

  const hideReciterFavRetry = () => {
    if (!reciterFavError) return;
    reciterFavError.hidden = true;
    reciterFavError.innerHTML = '';
  };

  const showReciterFavRetry = msg => {
    if (!reciterFavError) return;
    reciterFavError.innerHTML = `<span>${esc(msg)}</span> <button type="button" class="secondary" id="qr-reciter-fav-retry">إعادة المحاولة</button>`;
    reciterFavError.hidden = false;
    const retryBtn = $('#qr-reciter-fav-retry');
    if (retryBtn) {
      retryBtn.onclick = () => {
        const recovered = loadFavoriteRecitersState();
        favoriteReciters = recovered.items;
        favoriteRecitersError = recovered.error;
        drawReciterList();
        if (recovered.error) {
          showReciterFavRetry(recovered.error);
          $('#qr-reciter-fav-retry')?.focus();
        } else {
          hideReciterFavRetry();
          if (reciterNotice) reciterNotice.textContent = 'تمت استعادة قائمة القراء المفضلين.';
        }
      };
    }
  };

  const drawReciterList = () => {
    if (!reciterList) return;
    reciterTabBtns.forEach(b => b.setAttribute('aria-selected', String(b.dataset.reciterTab === reciterSheetTab)));
    const favUnknown = Boolean(favoriteRecitersError);
    if (favUnknown) showReciterFavRetry(favoriteRecitersError);
    else hideReciterFavRetry();
    const items = filterReciters(QURAN_RECITERS, {
      tab: reciterSheetTab,
      query: reciterSearch?.value || '',
      favorites: favoriteReciters
    });
    if (!items.length) {
      reciterList.innerHTML = `<p class="qr-reciter-empty">${reciterSheetTab === 'favorites' ? 'لم تضف أي قارئ إلى المفضلة بعد.' : 'لا توجد نتائج مطابقة للبحث.'}</p>`;
      return;
    }
    reciterList.innerHTML = items.map(r => {
      const isSel = r.id === activeReciterPref.reciterId;
      const isFav = !favUnknown && favoriteReciters.includes(r.id);
      return `<article class="qr-reciter-card${isSel ? ' is-selected' : ''}" data-reciter-id="${r.id}">
        <div class="qr-reciter-top">
          <div class="qr-reciter-name-wrap">
            <span class="qr-reciter-name">${esc(r.name)}</span>
            ${r.egyptian ? '<span class="qr-reciter-badge">مصري</span>' : ''}
          </div>
          <button type="button" class="qr-fav-btn" data-fav-reciter="${r.id}" ${favUnknown ? 'disabled' : ''} aria-pressed="${isFav}" aria-label="${isFav ? `إزالة ${esc(r.name)} من المفضلة` : `إضافة ${esc(r.name)} إلى المفضلة`}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-6.5-4.3-8.2-8.2A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.2 5.5c-1.7 3.9-8.2 8.2-8.2 8.2Z"/></svg>
          </button>
        </div>
        <div class="qr-rec-styles">
          ${r.recordings.map(rec => {
            const active = isSel && rec.id === activeReciterPref.recordingId;
            const avail = isSurahAvailableInRecording(rec, n);
            return `<button type="button" class="qr-style-pill${active ? ' is-active' : ''}${avail ? '' : ' is-unavailable'}" data-pick-reciter="${r.id}" data-pick-rec="${rec.id}" aria-pressed="${active}">
              ${esc(rec.label)}${avail ? '' : ' · غير متاح لهذه السورة'}
            </button>`;
          }).join('')}
        </div>
      </article>`;
    }).join('');

    reciterList.querySelectorAll('[data-fav-reciter]').forEach(btn => {
      btn.onclick = async () => {
        if (favoriteRecitersError) return;
        const rId = btn.dataset.favReciter;
        const intentRemove = btn.getAttribute('aria-pressed') === 'true';
        const res = intentRemove
          ? await removeFavoriteReciterLocked(favoriteReciters, rId)
          : await addFavoriteReciterLocked(favoriteReciters, rId);
        favoriteReciters = res.items;
        favoriteRecitersError = res.error || '';
        drawReciterList();
        if (!res.ok) {
          showReciterFavRetry(res.error || 'تعذّر تحديث المفضلة.');
        } else if (reciterNotice) {
          hideReciterFavRetry();
          reciterNotice.textContent = intentRemove ? 'تمت إزالة القارئ من المفضلة.' : 'تمت إضافة القارئ إلى المفضلة.';
        }
        const nextFocus = reciterList.querySelector(`[data-fav-reciter="${rId}"]`)
          || reciterList.querySelector('[data-fav-reciter]')
          || document.querySelector(`[data-reciter-tab="${reciterSheetTab}"]`);
        nextFocus?.focus();
      };
    });

    reciterList.querySelectorAll('[data-pick-reciter]').forEach(btn => {
      btn.onclick = () => {
        const rId = btn.dataset.pickReciter;
        const recId = btn.dataset.pickRec;
        activeReciterPref = { reciterId: rId, recordingId: recId };
        const persisted = saveReciterPreference(rId, recId);
        syncReaderReciterUI();
        drawReciterList();
        reciterList.querySelector(`[data-pick-reciter="${rId}"][data-pick-rec="${recId}"]`)?.focus();
        const rObj = getReciterById(rId);
        const recObj = getRecordingForReciter(rObj, recId);
        if (reciterNotice) {
          const baseMsg = isSurahAvailableInRecording(recObj, n)
            ? `تم اختيار ${rObj.name} (${recObj.label}).`
            : `تم اختيار ${rObj.name} (${recObj.label}) — سورة ${surah.name} غير متوفرة في هذا التسجيل.`;
          reciterNotice.textContent = persisted
            ? baseMsg
            : `${baseMsg} (تنبيه: تعذّر الحفظ في التخزين المحلي، سيستمر الاختيار خلال الجلسة فقط.)`;
        }
      };
    });
  };

  closeReciterSheet = ({ restoreFocus = true } = {}) => {
    document.body.classList.remove('qr-sheet-open');
    if (reciterSheet) reciterSheet.hidden = true;
    if (reciterBackdrop) reciterBackdrop.hidden = true;
    if (reciterBtn) reciterBtn.setAttribute('aria-expanded', 'false');
    if (reciterNotice) reciterNotice.textContent = '';
    if (restoreFocus && lastReciterTrigger && document.contains(lastReciterTrigger)) {
      lastReciterTrigger.focus();
    }
    lastReciterTrigger = null;
  };

  const openReciterSheet = (triggerEl, notice = '') => {
    if (!reciterSheet || !reciterBackdrop) return;
    closeAyahSheet({ restoreFocus: false });
    const freshFav = loadFavoriteRecitersState();
    favoriteReciters = freshFav.items;
    favoriteRecitersError = freshFav.error;
    lastReciterTrigger = triggerEl || reciterBtn;
    if (reciterNotice) reciterNotice.textContent = notice;
    syncReaderReciterUI();
    drawReciterList();
    document.body.classList.add('qr-sheet-open');
    reciterBackdrop.hidden = false;
    reciterSheet.hidden = false;
    if (reciterBtn) reciterBtn.setAttribute('aria-expanded', 'true');
    reciterCloseBtn?.focus();
  };

  window.__openReciterSheetNotice = (msg, surahNum) => {
    const trigger = document.querySelector(`[data-listen="${surahNum}"]`) || reciterBtn;
    openReciterSheet(trigger, msg);
  };

  if (reciterBtn) reciterBtn.onclick = () => openReciterSheet(reciterBtn);
  if (reciterCloseBtn) reciterCloseBtn.onclick = () => closeReciterSheet({ restoreFocus: true });
  if (reciterBackdrop) reciterBackdrop.onclick = () => closeReciterSheet({ restoreFocus: true });
  if (reciterSearch) reciterSearch.oninput = () => drawReciterList();
  reciterTabBtns.forEach(b => {
    b.onclick = () => {
      reciterSheetTab = b.dataset.reciterTab;
      drawReciterList();
    };
  });

  const onStorageSync = ev => {
    if (ev.key !== RECITER_FAVORITES_KEY && ev.key !== null) return;
    const synced = loadFavoriteRecitersState();
    favoriteReciters = synced.items;
    favoriteRecitersError = synced.error;
    if (reciterSheet && !reciterSheet.hidden) drawReciterList();
  };
  window.addEventListener('storage', onStorageSync);
  for (const event of ['online', 'offline', 'surah-download-change']) window.addEventListener(event, refreshDownloads);

  cleanupReaderObservers = () => {
    activeReaderSurah = null;
    window.removeEventListener('storage', onStorageSync);
    for (const event of ['online', 'offline', 'surah-download-change']) window.removeEventListener(event, refreshDownloads);
    closeReciterSheet({ restoreFocus: false });
    window.__openReciterSheetNotice = null;
    cleanupCommon();
  };

  document.querySelectorAll('[data-listen]').forEach(button => {
    button.onclick = () => play(Number(button.dataset.listen));
  });

  if (isExplicitTarget && target >= 1) {
    clearTimeout(targetHighlightTimer);
    targetHighlightTimer = setTimeout(clearTargetHighlight, 2000);
  }
  const scrollAyah = target >= 1 ? target : (sections.length > 1 ? 1 : 0);
  if (scrollAyah >= 1) {
    const targetEl = document.getElementById('verse-' + n + '-' + scrollAyah);
    if (targetEl) {
      const { topBound, bottomBound } = getReaderBounds();
      const available = Math.max(120, bottomBound - topBound - 16);
      const rect = targetEl.getBoundingClientRect();
      if (rect.height > available * 0.72) {
        window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - topBound), behavior: 'auto' });
      } else if (rect.top < topBound || rect.bottom > bottomBound) {
        targetEl.scrollIntoView({ block: 'center' });
      }
    }
  }
}
async function bindSurahDownload(btn, reciter, recording) {
  const surah = Number(btn.dataset.downloadSurah);
  const url = buildSurahAudioUrl(recording, surah);
  const timing = timingUrl(recording.id, surah);
  const status = btn.nextElementSibling;
  const current = () => btn.isConnected && btn.dataset.source === url;
  btn.dataset.source = url;
  btn.hidden = true;
  btn.onclick = null;
  status.textContent = '';
  if (!url || !window.caches || !navigator.serviceWorker) return;
  try {
    const cache = await caches.open(reciterCacheName);
    const saved = await cache.match(url);
    const synced = saved && await cache.match(timing);
    if (!current()) return;
    btn.hidden = false;
    const busy = pendingDownloads.has(url);
    btn.disabled = busy || (!saved && !navigator.onLine);
    btn.textContent = busy ? 'جارٍ التحميل…' : saved ? 'إزالة التحميل' : navigator.onLine ? 'تحميل السورة بدون إنترنت' : 'السورة غير محمّلة';
    status.textContent = saved ? (synced ? 'محفوظة مع توقيتات الآيات' : 'الصوت محفوظ بدون توقيتات') : reciter.shortName;
    if (busy) {
      try { await pendingDownloads.get(url); } catch {}
      if (current()) bindSurahDownload(btn, reciter, recording);
      return;
    }
    btn.onclick = async () => {
      if (!current() || pendingDownloads.has(url)) return;
      if (saved && !confirm('إزالة تحميل ' + quran[surah-1].name + ' بصوت ' + reciter.shortName + ' من الجهاز؟')) return;
      btn.disabled = true;
      btn.textContent = saved ? 'جارٍ الإزالة…' : 'جارٍ التحميل…';
      const task = async () => {
        if (saved) return Promise.all([cache.delete(url), cache.delete(timing)]);
        return saveSurah(cache, recording, surah, getExpectedAyahCount(surah, quran));
      };
      const job = task();
      let error = '';
      try { await job; } catch (e) {
        error = e.name === 'QuotaExceededError' ? 'مساحة الجهاز غير كافية' : 'تعذّر إكمال العملية. تحقق من الاتصال وحاول مجددًا.';
      } finally {
        for (const el of document.querySelectorAll('[data-download-surah]')) {
          if (el.dataset.source !== url) continue;
          await bindSurahDownload(el, reciter, recording);
          if (error && el.dataset.source === url) el.nextElementSibling.textContent = error;
        }
      }
    };
  } catch {
    if (current()) status.textContent = 'التخزين غير متاح في هذا المتصفح';
  }
}

function play(number, { initialTime = 0, forceRestart = false, reciterId = null, recordingId = null, intro = '', practice = null } = {}) {
  if (reciterId && recordingId) {
    activeReciterPref = { reciterId, recordingId };
    saveReciterPreference(reciterId, recordingId);
  }
  const reciter = getReciterById(activeReciterPref.reciterId);
  const recording = getRecordingForReciter(reciter, activeReciterPref.recordingId);
  const url = buildSurahAudioUrl(recording, number);
  if (!url) {
    const notice = `سورة ${quran[number - 1].name} غير متوفرة في تسجيل ${reciter.shortName} (${recording.label}). اختر تسجيلًا آخر.`;
    if (typeof window.__openReciterSheetNotice === 'function') {
      window.__openReciterSheetNotice(notice, number);
    } else {
      toast(notice);
    }
    return;
  }
  playTrack(url, `${quran[number - 1].name} (${recording.label})`, reciter.name, { initialTime, forceRestart, intro, practice });
}

document.addEventListener('click', event => {
  const linkEl = event.target.closest('a[href^="#quran/"]');
  if (linkEl && (linkEl.id === 'resume' || linkEl.closest('.qi-bm-card') || linkEl.closest('.dv-links') || linkEl.classList.contains('text-link'))) {
    const m = /^#quran\/(\d+)\/(\d+)/.exec(linkEl.getAttribute('href') || '');
    if (m) pendingExplicitTarget = { surah: Number(m[1]), ayah: Number(m[2]) };
  }
  const button = event.target.closest('[data-recording]');
  if (button) playTrack('./' + button.dataset.recording, button.dataset.title, 'بصوت جدي');
});

const player = initAudioPlayer({
  onStateChange(snapshot) {
    playing = snapshot.source;
    homePlaybackState = snapshot.state === 'ended' ? 'idle' : snapshot.state;
    homePlaybackError = snapshot.error || '';
    syncHomeRecitationCard();
    syncRecitationsLibrary(snapshot);
    syncRecitationsProgressUI(snapshot);
    syncFamilyPassageControl(snapshot);
    syncDuaPlayer(snapshot);
    syncDevotionPlayer(snapshot);
    syncIndexListenResumeUI();
    syncReaderListenUI();
    syncAyahHighlight();
  },
  onProgress(ev) {
    handleRecitationProgress(ev);
    handleQuranProgress(ev);
  },
  onEnded(ev) {
    if (ev?.kind === 'family') handleRecitationEnded(ev);
    else if (ev.source === './devotion-audio/020025.mp3') {
      playTrack('./devotion-audio/020026.mp3', ev.title, ev.reciter);
    } else if (ev.kind === 'quran') handleQuranEnded(ev);
  }
});

function playTrack(source, title, reciter, opts) {
  player.playTrack(source, title, reciter, opts);
}

['timeupdate', 'seeked', 'loadedmetadata', 'durationchange'].forEach(evName => {
  $('#audio')?.addEventListener(evName, () => syncAyahHighlight());
});
window.addEventListener('online', () => {
  resetTransientTimingRetries();
  syncAyahHighlight();
});

window.addEventListener('storage', ev => {
  if (ev.key === QURAN_PROGRESS_KEY || ev.key === null) {
    const fresh = loadQuranProgressState();
    quranProgressMap = fresh.map;
    quranProgressReadError = fresh.error;
    syncQuranProgressErrorState();
    syncIndexListenResumeUI();
    syncReaderListenUI();
  }
  if (ev.key === QURAN_PLAYBACK_MODE_KEY || ev.key === null) {
    quranPlaybackMode = loadQuranPlaybackMode();
    syncReaderListenUI();
  }
});
function mountDevotions(kind) {
  let request = 0;
  bindDevotions(kind, {
    read, save, toast,
    playAudio(track, title, voice, intro) {
      request++;
      const snap = player.getState();
      if (snap.source === track && !['error','ended','idle'].includes(snap.state)) player.togglePlayPause();
      else playTrack(track, title, voice, {forceRestart:true, intro});
    },
    playDua() {
      request++;
      const file = './grandfather-dua.mp3';
      const snap = player.getState();
      if (snap.source !== file) playTrack(file, 'دعاء في الصلاة', 'بصوت جدي');
      else if (snap.state === 'error') player.retry();
      else player.togglePlayPause();
    },
    downloadDua(btn) {
      const file = btn.dataset.recDl;
      if (getOfflineMediaState().filesStatus?.[file]) openRemoveMediaDialog(file, btn);
      else downloadSingleMediaFile(file);
    },
    async listen(item, btn) {
      const token = ++request;
      const current = () => btn.isConnected && token === request;
      const reciter = getReciterById(activeReciterPref.reciterId);
      const recording = getRecordingForReciter(reciter, activeReciterPref.recordingId);
      const s = item.surah;
      const url = buildSurahAudioUrl(recording, s);
      if (!url) return toast('السورة غير متاحة لهذا التسجيل. اختر قارئًا آخر من المصحف.');
      try {
        if (!navigator.onLine && !await (await caches.open(reciterCacheName)).match(url)) {
          if (current()) toast('حمّل السورة بصوت ' + reciter.shortName + ' من مكتبة القرآن أولًا.');
          return;
        }
        await loadQuran();
        if (!current()) return;
        const rows = await fetchSurahTimings(recording.id, s, getExpectedAyahCount(s, quran));
        if (!current()) return;
        const start = item.ayah ? rows?.find(r => r.ayah === item.ayah)?.startTime : 0;
        const last = item.lastAyah ?? (s === 20 && item.ayah === 25 ? 26 : item.ayah);
        const end = last ? rows?.find(r => r.ayah === last)?.endTime : rows?.at(-1)?.endTime;
        if (last && (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)) {
          return toast('توقيتات الآية غير متاحة. جرّب تحميل السورة من مكتبة القرآن.');
        }
        play(s, { initialTime:start / 1000, forceRestart:start === 0,
          intro:last ? './basmalas/' + recording.id + '.wav' : '',
          practice:end ? {end:end / 1000, count:1} : null });
      } catch {
        if (current()) toast('تعذّر تشغيل التلاوة. تأكد من الاتصال أو تحميل السورة.');
      }
    }
  });
  if (kind === 'dua') {
    syncDuaPlayer(player.getState());
    syncRecitationsOffline(getOfflineMediaState());
  }
}
const resetDialog = $('#reset-dialog');
$('#cancel-reset').onclick = () => resetDialog.close();

window.addEventListener('hashchange', () => { if (resetDialog.open) resetDialog.close(); });
let pageAnimation;
window.addEventListener('hashchange', () => {
  render();
  pageAnimation?.cancel();
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    pageAnimation = $('#main').animate([
      { opacity: 0.45, transform: 'translateY(7px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 230, easing: 'ease-out' });
  }
});
const OFFLINE_FILE_META = {
  'grandfather-recitation.mp3': { category: 'recitations', durationSec: 533.24 },
  'grandfather-naml.mp3': { category: 'recitations', durationSec: 128.24 },
  'grandfather-waqiah.m4a': { category: 'recitations', durationSec: 82.30 },
  'grandfather-saffat.m4a': { category: 'recitations', durationSec: 111.00 },
  'grandfather-dua.mp3': { category: 'dua', durationSec: 225.83 },
  'grandfather-ramadan.mp4': { category: 'ramadan', durationSec: RAMADAN_DURATION_SEC }
};

const OFFLINE_CATEGORIES = [
  { key: 'recitations', title: 'تلاوات جدي', icon: 'mic' },
  { key: 'dua', title: 'الدعاء', icon: 'dua' },
  { key: 'ramadan', title: 'ابتهالات رمضان', icon: 'lantern' }
];

let manualVerifyInFlight = false;
let manualVerifyToken = 0;
let manualVerifyNotice = null;
let manualVerifyTimer = null;

function clearManualVerifyNotice() {
  if (manualVerifyTimer) {
    clearTimeout(manualVerifyTimer);
    manualVerifyTimer = null;
  }
  manualVerifyNotice = null;
}

startAlerts(()=>{if(!$('#audio').paused) player.togglePlayPause();});

function shouldClearManualVerifyNotice(notice, summary) {
  if (!notice || !summary) return false;
  if (summary.status === 'downloading' || summary.status === 'verifying' || summary.status === 'removing') return true;
  if (summary.status === 'storageUnavailable') return notice.kind !== 'error';
  if (notice.kind === 'error') {
    return Boolean(summary.storageAvailable) && !summary.isChecking && summary.status !== 'error';
  }
  if (notice.kind === 'warning' && summary.allComplete) return true;
  if (notice.kind === 'success' && !summary.allComplete) return true;
  return false;
}

render();



loadQuran().catch(() => {});
window.addEventListener('online', () => {
  loadQuran().then(() => {
    if (page === 'home' && !homeVerseResolved) applyHomeVerseToDom(getCurrentHomeVerse(), { resolved: true });
    if (page === 'home' && !heroVerseResolved) ensureHeroVerseLoaded(document.documentElement.dataset.season);
  }).catch(() => {});
  refreshOfflineMediaStatus().catch(() => {});
  recoverHeroArtwork();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshOfflineMediaStatus().catch(() => {});
});
// Safe hooks for Smart PWA Update System (app-update.js)
window.__sadaqahGetOfflineBusy = () => getOfflineMediaBusyReason();
window.__sadaqahFlushProgress = () => {
  try { window.dispatchEvent(new Event('pagehide')); } catch {}
};

function setTextIfChanged(el, nextText) {
  if (!el) return;
  const val = String(nextText ?? '');
  if (el.textContent !== val) el.textContent = val;
}

function computeOfflineSummary(snapshot, mediaList = OFFLINE_MEDIA) {
  const list = Array.isArray(mediaList) ? mediaList : [];
  const filesStatus = snapshot?.filesStatus && typeof snapshot.filesStatus === 'object' ? snapshot.filesStatus : {};
  const fileOps = snapshot?.fileOps && typeof snapshot.fileOps === 'object' ? snapshot.fileOps : {};
  const storageAvailable = snapshot?.storageAvailable !== false;
  const isChecking = snapshot?.initialized === false;
  const totalFiles = list.length;
  const totalBytes = list.reduce((sum, item) => sum + (Number.isFinite(item?.bytes) && item.bytes > 0 ? item.bytes : 0), 0);

  let completedFiles = 0;
  let verifiedBytes = 0;
  let inFlightBytes = 0;
  let anyDownloading = false;
  let anyRemoving = false;
  let anyError = false;
  let anyIndeterminateActive = false;
  let anyFiniteActivePct = false;
  const activeTitles = [];
  const items = [];

  for (const item of list) {
    const fileBytes = Number.isFinite(item?.bytes) && item.bytes > 0 ? item.bytes : 0;
    const saved = Boolean(filesStatus[item.file]);
    const op = fileOps[item.file] && typeof fileOps[item.file] === 'object' ? fileOps[item.file] : null;
    const opStatus = typeof op?.status === 'string' ? op.status : 'idle';

    // 1. Active removal takes precedence over saved ready state while keeping verified bytes until deletion succeeds.
    if (opStatus === 'removing') {
      anyRemoving = true;
      if (saved) {
        completedFiles += 1;
        verifiedBytes += fileBytes;
      }
      items.push({
        file: item.file,
        title: item.title,
        bytes: fileBytes,
        saved,
        status: 'removing',
        percent: saved ? 100 : 0,
        receivedBytes: saved ? fileBytes : 0,
        indeterminate: false,
        error: ''
      });
      continue;
    }

    if (saved) {
      completedFiles += 1;
      verifiedBytes += fileBytes;
      items.push({
        file: item.file,
        title: item.title,
        bytes: fileBytes,
        saved: true,
        status: storageAvailable ? 'ready' : 'storageUnavailable',
        percent: storageAvailable ? 100 : null,
        receivedBytes: fileBytes,
        indeterminate: false,
        error: ''
      });
      continue;
    }

    if (opStatus === 'downloading') {
      anyDownloading = true;
      if (item.title) activeTitles.push(item.title);
      const rawRec = Number(op?.receivedBytes);
      const validRec = Number.isFinite(rawRec) && rawRec > 0 ? Math.min(rawRec, fileBytes) : 0;
      const rawPct = op?.percent;
      const hasFinitePct = typeof rawPct === 'number' && Number.isFinite(rawPct) && rawPct >= 0;
      const fileIndeterminate = validRec <= 0 && !hasFinitePct;
      if (validRec > 0) inFlightBytes += validRec;
      let filePct = null;
      if (fileIndeterminate) {
        anyIndeterminateActive = true;
      } else if (validRec > 0 && fileBytes > 0) {
        filePct = Math.min(99, Math.round((validRec / fileBytes) * 100));
        anyFiniteActivePct = true;
      } else if (hasFinitePct) {
        filePct = Math.max(0, Math.min(99, Math.round(rawPct)));
        if (filePct > 0) anyFiniteActivePct = true;
        else anyIndeterminateActive = true;
      }
      items.push({
        file: item.file,
        title: item.title,
        bytes: fileBytes,
        saved: false,
        status: 'downloading',
        percent: filePct,
        receivedBytes: validRec,
        indeterminate: fileIndeterminate,
        error: ''
      });
      continue;
    }

    if (opStatus === 'error') {
      anyError = true;
      items.push({
        file: item.file,
        title: item.title,
        bytes: fileBytes,
        saved: false,
        status: 'error',
        percent: 0,
        receivedBytes: 0,
        indeterminate: false,
        error: typeof op?.error === 'string' ? op.error : ''
      });
      continue;
    }

    items.push({
      file: item.file,
      title: item.title,
      bytes: fileBytes,
      saved: false,
      status: isChecking ? 'checking' : (storageAvailable ? 'pending' : 'storageUnavailable'),
      percent: isChecking ? null : 0,
      receivedBytes: 0,
      indeterminate: isChecking,
      error: ''
    });
  }

  const allFilesVerified = totalFiles > 0 && completedFiles === totalFiles;
  const effectiveBytes = Math.min(totalBytes, Math.max(0, verifiedBytes + inFlightBytes));
  const remainingFiles = Math.max(0, totalFiles - completedFiles);
  const remainingBytes = Math.max(0, totalBytes - effectiveBytes);

  const isVerifying = storageAvailable && !isChecking && !anyRemoving && !allFilesVerified &&
    (snapshot?.status === 'downloading' || anyDownloading) &&
    totalBytes > 0 && effectiveBytes >= totalBytes;

  let status = 'needsDownload';
  let allComplete = false;
  if (!storageAvailable) {
    status = 'storageUnavailable';
  } else if (isChecking) {
    status = 'checking';
  } else if (anyRemoving) {
    status = 'removing';
  } else if (isVerifying) {
    status = 'verifying';
  } else if (snapshot?.status === 'downloading' || anyDownloading) {
    status = 'downloading';
  } else if (allFilesVerified) {
    status = 'ready';
    allComplete = true;
  } else if (snapshot?.status === 'error' || anyError) {
    status = 'error';
  }

  const indeterminate =
    status === 'checking' ||
    status === 'verifying' ||
    (status === 'downloading' && (anyIndeterminateActive || (effectiveBytes === 0 && !anyFiniteActivePct)));

  let percent = 0;
  if (status === 'ready') {
    percent = 100;
  } else if (status === 'storageUnavailable' || indeterminate) {
    percent = null;
  } else if (totalBytes > 0) {
    percent = Math.min(99, Math.max(0, Math.round((effectiveBytes / totalBytes) * 100)));
  }

  return {
    status,
    allComplete,
    isChecking,
    isVerifying,
    anyRemoving,
    hasVerifiedBaseline: verifiedBytes > 0,
    completedFiles,
    totalFiles,
    remainingFiles,
    verifiedBytes,
    inFlightBytes,
    effectiveBytes,
    totalBytes,
    remainingBytes,
    percent,
    indeterminate,
    activeTitles,
    currentFileTitle: snapshot?.currentFileTitle || activeTitles[0] || '',
    storageAvailable,
    message: typeof snapshot?.message === 'string' ? snapshot.message : '',
    warning: typeof snapshot?.warning === 'string' ? snapshot.warning : '',
    items
  };
}

function mountOfflineMediaCenter(container) {
  if (!container || container.dataset.ocMounted === 'true') return;

  const groupsHtml = OFFLINE_CATEGORIES.map(cat => {
    const groupItems = OFFLINE_MEDIA.filter(item => OFFLINE_FILE_META[item.file]?.category === cat.key);
    const listHtml = groupItems.map(item => {
      const meta = OFFLINE_FILE_META[item.file];
      const durText = meta?.durationSec ? formatDurationAr(meta.durationSec) : '';
      return `<li class="oc-file-row" data-oc-file="${esc(item.file)}" data-file-state="checking">
        <div class="oc-file-main">
          <div class="oc-file-info">
            <span class="oc-file-title">${esc(item.title)}</span>
            <span class="oc-file-meta"><span>${esc(formatBytesAr(item.bytes))}</span>${durText ? `<span>·</span><span dir="ltr">${esc(durText)}</span>` : ''}</span>
          </div>
          <div class="oc-file-controls">
            <span class="oc-file-state" data-oc-file-state="${esc(item.file)}" data-state="checking">جارٍ التحقق…</span>
            <button type="button" class="oc-file-btn" data-oc-file-action="${esc(item.file)}" data-action-kind="download" hidden><span class="oc-file-btn-icon oc-icon-download" aria-hidden="true">${iconSvg('download')}</span><span class="oc-file-btn-icon oc-icon-trash" aria-hidden="true">${iconSvg('trash')}</span><span class="oc-file-btn-icon oc-icon-refresh" aria-hidden="true">${iconSvg('refresh')}</span><span data-oc-file-btn-label="${esc(item.file)}">تحميل</span></button>
          </div>
        </div>
        <div class="oc-file-progress" data-oc-file-bar="${esc(item.file)}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="تقدم تحميل ${esc(item.title)}" hidden><div class="oc-file-progress-fill" data-oc-file-fill="${esc(item.file)}"></div></div>
        <p class="oc-file-error" data-oc-file-err="${esc(item.file)}" role="alert" hidden></p>
      </li>`;
    }).join('');
    return `<div class="oc-group" data-oc-group="${esc(cat.key)}">
      <div class="oc-group-head">
        <h3 class="oc-group-title">${iconSvg(cat.icon)}<span>${esc(cat.title)}</span></h3>
        <span class="oc-group-count" data-oc-group-count="${esc(cat.key)}"></span>
      </div>
      <ul class="oc-file-list">${listHtml}</ul>
    </div>`;
  }).join('');

  container.innerHTML = `<div class="oc-summary">
    <div class="oc-intro">
      <div class="oc-icon-badge" aria-hidden="true">${iconSvg('download')}</div>
      <div class="oc-intro-text">
        <h2 class="oc-heading" id="offline-media-title">استمع وشاهد بدون إنترنت</h2>
        <p class="oc-desc">احتفظ بالتلاوات والدعاء وابتهالات رمضان على جهازك، واستمتع بها في أي وقت.</p>
      </div>
    </div>
    <div class="oc-control-col">
      <div class="oc-status-row">
        <span class="oc-status-pill" id="oc-status-pill" data-status="checking" role="status" aria-live="polite"><span class="oc-status-icon" id="oc-status-icon" aria-hidden="true" hidden>${iconSvg('checkCircle')}</span><span id="oc-status-text">جارٍ التحقق من الملفات المحفوظة…</span></span>
        <span class="oc-counts" id="oc-counts" hidden><span id="oc-counts-files"></span><span class="oc-sep" id="oc-counts-sep" aria-hidden="true">·</span><span id="oc-counts-bytes"></span></span>
      </div>
      <div class="oc-progress-wrap" id="oc-progress-wrap" hidden>
        <div class="oc-progress-track" id="oc-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="تقدم تحميل الملفات"><div class="oc-progress-fill" id="oc-progress-fill"></div></div>
        <div class="oc-progress-meta">
          <span id="oc-bytes-meta"></span>
          <span class="oc-meta-end"><span id="oc-remaining-meta" hidden></span><span id="oc-percent-meta"></span></span>
        </div>
        <small class="oc-current-file" id="oc-current-file" hidden></small>
      </div>
      <div class="oc-actions">
        <a class="oc-btn-secondary" href="#quran/downloads">${iconSvg('mushaf')} مكتبة تحميل القراء</a>
        <button id="download-offline-media" class="oc-btn-primary" type="button" disabled>${iconSvg('download')}<span id="oc-download-label">تحميل جميع الملفات</span></button>
        <button id="verify-offline-media" class="oc-btn-secondary" type="button" hidden>${iconSvg('refresh')}<span id="oc-verify-label">التحقق من الملفات</span></button>
      </div>
      <p class="oc-feedback" id="oc-feedback" role="alert" hidden></p>
    </div>
  </div>
  <details class="oc-details" id="oc-details">
    <summary class="oc-details-summary">
      <span class="oc-summary-lead"><span>إدارة الملفات</span><span class="oc-summary-count" id="oc-details-count" hidden></span></span>
      ${iconSvg('chevronDown', '', 'oc-chevron')}
    </summary>
    <div class="oc-details-body">${groupsHtml}</div>
  </details>`;

  container.dataset.ocMounted = 'true';
  const downloadBtn = container.querySelector('#download-offline-media');
  if (downloadBtn) downloadBtn.addEventListener('click', () => {
    manualVerifyToken++;
    manualVerifyInFlight = false;
    clearManualVerifyNotice();
    startOfflineMediaDownload();
  });
  const verifyBtn = container.querySelector('#verify-offline-media');
  if (verifyBtn) verifyBtn.addEventListener('click', () => handleManualOfflineVerify());
  container.querySelectorAll('[data-oc-file-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const file = btn.dataset.ocFileAction;
      if (!file) return;
      const snap = getOfflineMediaState();
      if (snap.filesStatus?.[file]) {
        openHomeRemoveMediaDialog(file, btn);
      } else {
        manualVerifyToken++;
        manualVerifyInFlight = false;
        if (manualVerifyNotice) clearManualVerifyNotice();
        downloadSingleMediaFile(file);
      }
    });
  });
}

async function handleManualOfflineVerify() {
  if (manualVerifyInFlight) return;
  manualVerifyInFlight = true;
  const myToken = ++manualVerifyToken;
  clearManualVerifyNotice();
  updateOfflineMediaCenter(getOfflineMediaState());

  const minWait = new Promise(resolve => setTimeout(resolve, 450));
  let result = null;
  let failed = false;
  try {
    const [snap] = await Promise.all([refreshOfflineMediaStatus(), minWait]);
    result = snap;
  } catch {
    failed = true;
    await minWait;
  }

  if (myToken !== manualVerifyToken) return;
  manualVerifyInFlight = false;

  if (failed || !result || result.storageAvailable === false) {
    manualVerifyNotice = {
      kind: 'error',
      text: result?.warning || 'تعذّر التحقق من مساحة التخزين على هذا الجهاز. يمكنك الاستماع والمشاهدة عبر الإنترنت.'
    };
  } else {
    const summary = computeOfflineSummary(result, OFFLINE_MEDIA);
    if (summary.allComplete) {
      manualVerifyNotice = {
        kind: 'success',
        text: `تم التحقق من ${num(summary.completedFiles)} ملفات بنجاح.`
      };
      manualVerifyTimer = setTimeout(() => {
        if (myToken !== manualVerifyToken) return;
        manualVerifyNotice = null;
        manualVerifyTimer = null;
        if ($('#offline-media-section')?.isConnected) {
          updateOfflineMediaCenter(getOfflineMediaState());
        }
      }, 4000);
    } else {
      const missing = summary.remainingFiles;
      const missingLabel = missing === 1 ? 'ملف ناقص' : missing === 2 ? 'ملفين ناقصين' : `${num(missing)} ملفات ناقصة`;
      const prefix = missing <= 2 ? `تم العثور على ${missingLabel}` : `تم العثور على ${missingLabel}`;
      manualVerifyNotice = {
        kind: 'warning',
        text: `${prefix} (${formatBytesAr(summary.remainingBytes)}). يمكنك تحميل الملفات المتبقية الآن.`
      };
    }
  }

  if ($('#offline-media-section')?.isConnected) {
    updateOfflineMediaCenter(result || getOfflineMediaState());
  }
}

function updateOfflineMediaCenter(snapshot) {
  const container = $('#offline-media-section');
  if (!container) return;
  mountOfflineMediaCenter(container);
  const summary = computeOfflineSummary(snapshot, OFFLINE_MEDIA);

  // Invalidate stale manual verification notices when state transitions meaningfully
  if (summary.status === 'downloading' || summary.status === 'verifying' || summary.status === 'removing') {
    if (manualVerifyInFlight) {
      manualVerifyToken++;
      manualVerifyInFlight = false;
    }
  }
  if (shouldClearManualVerifyNotice(manualVerifyNotice, summary)) {
    clearManualVerifyNotice();
  }

  const pill = container.querySelector('#oc-status-pill');
  const pillIcon = container.querySelector('#oc-status-icon');
  const pillText = container.querySelector('#oc-status-text');
  if (pill) pill.dataset.status = summary.status;
  if (pillIcon) pillIcon.hidden = summary.status !== 'ready';
  setTextIfChanged(pillText,
    summary.status === 'storageUnavailable'
      ? 'التخزين غير متاح'
      : summary.status === 'checking'
        ? 'جارٍ التحقق من الملفات المحفوظة…'
        : summary.status === 'removing'
          ? 'جارٍ الإزالة…'
          : summary.status === 'verifying'
            ? 'جارٍ التحقق من الملفات…'
            : summary.status === 'ready'
              ? 'جميع الملفات متاحة بدون إنترنت'
              : summary.status === 'downloading'
                ? 'جارٍ التحميل…'
                : summary.status === 'error'
                  ? 'تعذر إكمال التحميل'
                  : summary.completedFiles > 0
                    ? 'تحميل غير مكتمل'
                    : 'جاهز للتحميل'
  );

  const countsEl = container.querySelector('#oc-counts');
  const countsFiles = container.querySelector('#oc-counts-files');
  const countsBytes = container.querySelector('#oc-counts-bytes');
  const hideCounts = summary.status === 'checking' || summary.status === 'storageUnavailable';
  if (countsEl) countsEl.hidden = hideCounts;
  if (!hideCounts) {
    setTextIfChanged(countsFiles, summary.allComplete
      ? `${num(summary.totalFiles)} ملفات`
      : `${num(summary.completedFiles)} من ${num(summary.totalFiles)}`);
    setTextIfChanged(countsBytes, formatBytesAr(summary.totalBytes));
  }

  const detailsCount = container.querySelector('#oc-details-count');
  if (detailsCount) {
    detailsCount.hidden = hideCounts;
    if (!hideCounts) setTextIfChanged(detailsCount, `${num(summary.completedFiles)} من ${num(summary.totalFiles)}`);
  }

  const showProgress =
    summary.status === 'downloading' ||
    summary.status === 'verifying' ||
    summary.status === 'removing' ||
    (summary.storageAvailable && !summary.isChecking && summary.effectiveBytes > 0 && !summary.allComplete);
  const progWrap = container.querySelector('#oc-progress-wrap');
  const progTrack = container.querySelector('#oc-progress-track');
  const progFill = container.querySelector('#oc-progress-fill');
  const bytesMeta = container.querySelector('#oc-bytes-meta');
  const remMeta = container.querySelector('#oc-remaining-meta');
  const pctMeta = container.querySelector('#oc-percent-meta');
  const curFileEl = container.querySelector('#oc-current-file');

  if (progWrap) progWrap.hidden = !showProgress;
  if (progTrack && progFill) {
    if (summary.indeterminate) {
      progTrack.dataset.indeterminate = 'true';
      progTrack.removeAttribute('aria-valuenow');
      progFill.style.width = '38%';
    } else {
      delete progTrack.dataset.indeterminate;
      const pctVal = summary.percent ?? 0;
      progTrack.setAttribute('aria-valuenow', String(pctVal));
      progFill.style.width = `${pctVal}%`;
    }
  }
  if (bytesMeta) {
    if (summary.status === 'verifying') {
      setTextIfChanged(bytesMeta, 'جارٍ التحقق من الملفات…');
    } else if (summary.status === 'removing') {
      setTextIfChanged(bytesMeta, 'جارٍ تحديث الملفات المحفوظة…');
    } else if (summary.indeterminate && summary.hasVerifiedBaseline) {
      setTextIfChanged(bytesMeta, `المحفوظ سابقًا: ${formatBytesAr(summary.verifiedBytes)} · جارٍ قياس المتبقي…`);
    } else if (summary.status === 'downloading') {
      setTextIfChanged(bytesMeta, `تم نقل ${formatBytesAr(summary.effectiveBytes)} من ${formatBytesAr(summary.totalBytes)}`);
    } else {
      setTextIfChanged(bytesMeta, `تم حفظ ${formatBytesAr(summary.verifiedBytes)} من ${formatBytesAr(summary.totalBytes)}`);
    }
  }
  if (remMeta) {
    const showRem =
      summary.storageAvailable &&
      !summary.isChecking &&
      !summary.isVerifying &&
      summary.status !== 'removing' &&
      !summary.allComplete &&
      summary.remainingBytes > 0 &&
      !(summary.indeterminate && summary.hasVerifiedBaseline);
    remMeta.hidden = !showRem;
    if (showRem) setTextIfChanged(remMeta, `متبقي ${formatBytesAr(summary.remainingBytes)}`);
  }
  if (pctMeta) {
    const showPct = summary.status !== 'verifying' && summary.status !== 'removing' && !summary.isChecking;
    pctMeta.hidden = !showPct;
    if (showPct) {
      setTextIfChanged(pctMeta, summary.indeterminate
        ? (summary.hasVerifiedBaseline ? '' : 'جارٍ قياس الحجم…')
        : `${num(summary.percent ?? 0)}٪`);
    }
  }
  if (curFileEl) {
    const showCur = (summary.status === 'downloading' || summary.status === 'verifying') && Boolean(summary.currentFileTitle);
    curFileEl.hidden = !showCur;
    if (showCur) setTextIfChanged(curFileEl, `جارٍ تحميل: ${summary.currentFileTitle}`);
  }

  const downloadBtn = container.querySelector('#download-offline-media');
  const downloadLabel = container.querySelector('#oc-download-label');
  const verifyBtn = container.querySelector('#verify-offline-media');
  const verifyLabel = container.querySelector('#oc-verify-label');
  if (downloadBtn && downloadLabel) {
    if (summary.status === 'ready') {
      downloadBtn.hidden = true;
    } else {
      downloadBtn.hidden = false;
      downloadBtn.disabled =
        summary.status === 'checking' ||
        summary.status === 'downloading' ||
        summary.status === 'verifying' ||
        summary.status === 'removing' ||
        !summary.storageAvailable;
      setTextIfChanged(downloadLabel,
        summary.status === 'checking'
          ? 'جارٍ التحقق من الملفات…'
          : summary.status === 'removing'
            ? 'جارٍ الإزالة…'
            : summary.status === 'verifying'
              ? 'جارٍ التحقق من الملفات…'
              : summary.status === 'downloading'
                ? 'جارٍ التحميل…'
                : summary.status === 'storageUnavailable'
                  ? 'التحميل غير متاح حاليًا'
                  : summary.status === 'error'
                    ? 'إعادة المحاولة'
                    : summary.completedFiles > 0
                      ? 'تحميل الملفات المتبقية'
                      : 'تحميل جميع الملفات'
      );
    }
  }
  if (verifyBtn) {
    const showVerify = manualVerifyInFlight || summary.status === 'ready' || summary.status === 'storageUnavailable';
    verifyBtn.hidden = !showVerify;
    verifyBtn.disabled = manualVerifyInFlight;
    if (manualVerifyInFlight) {
      verifyBtn.setAttribute('aria-busy', 'true');
      verifyBtn.dataset.verifying = 'true';
    } else {
      verifyBtn.removeAttribute('aria-busy');
      delete verifyBtn.dataset.verifying;
    }
    setTextIfChanged(verifyLabel, manualVerifyInFlight
      ? 'جارٍ التحقق من الملفات…'
      : summary.status === 'storageUnavailable'
        ? 'إعادة فحص التخزين'
        : 'التحقق من الملفات');
  }

  const feedbackEl = container.querySelector('#oc-feedback');
  if (feedbackEl) {
    if (summary.status === 'storageUnavailable') {
      feedbackEl.hidden = false;
      feedbackEl.dataset.kind = 'error';
      if (feedbackEl.getAttribute('role') !== 'alert') feedbackEl.setAttribute('role', 'alert');
      setTextIfChanged(feedbackEl, manualVerifyNotice?.text || summary.warning || 'تعذّر الوصول إلى تخزين الجهاز للتحقق من الملفات المحفوظة. يمكنك الاستماع والمشاهدة عبر الإنترنت.');
    } else if (manualVerifyNotice) {
      feedbackEl.hidden = false;
      feedbackEl.dataset.kind = manualVerifyNotice.kind === 'success' ? 'success' : 'error';
      const role = manualVerifyNotice.kind === 'success' ? 'status' : 'alert';
      if (feedbackEl.getAttribute('role') !== role) feedbackEl.setAttribute('role', role);
      setTextIfChanged(feedbackEl, manualVerifyNotice.text);
    } else if (summary.warning) {
      feedbackEl.hidden = false;
      feedbackEl.dataset.kind = 'error';
      if (feedbackEl.getAttribute('role') !== 'alert') feedbackEl.setAttribute('role', 'alert');
      setTextIfChanged(feedbackEl, summary.warning);
    } else {
      feedbackEl.hidden = true;
      setTextIfChanged(feedbackEl, '');
    }
  }

  for (const cat of OFFLINE_CATEGORIES) {
    const catItems = summary.items.filter(i => OFFLINE_FILE_META[i.file]?.category === cat.key);
    const savedInCat = catItems.filter(i => i.saved).length;
    const gCount = container.querySelector(`[data-oc-group-count="${cat.key}"]`);
    if (gCount) {
      gCount.hidden = hideCounts;
      if (!hideCounts) setTextIfChanged(gCount, `${num(savedInCat)} من ${num(catItems.length)}`);
    }
  }

  for (const item of summary.items) {
    const row = container.querySelector(`[data-oc-file="${item.file}"]`);
    const badge = container.querySelector(`[data-oc-file-state="${item.file}"]`);
    const bar = container.querySelector(`[data-oc-file-bar="${item.file}"]`);
    const fill = container.querySelector(`[data-oc-file-fill="${item.file}"]`);
    const errEl = container.querySelector(`[data-oc-file-err="${item.file}"]`);

    if (row) row.dataset.fileState = item.status;
    if (badge) {
      badge.dataset.state = item.status;
      setTextIfChanged(badge,
        item.status === 'ready'
          ? 'متاح بدون إنترنت'
          : item.status === 'checking'
            ? 'جارٍ التحقق…'
            : item.status === 'storageUnavailable'
              ? 'تعذر التحقق'
              : item.status === 'downloading'
                ? (item.indeterminate ? 'جارٍ التحميل…' : `جارٍ التحميل ${num(item.percent ?? 0)}٪`)
                : item.status === 'error'
                  ? 'تعذر التحميل'
                  : item.status === 'removing'
                    ? 'جارٍ الإزالة…'
                    : 'يحتاج إلى تحميل'
      );
    }
    if (bar && fill) {
      const showBar = item.status === 'downloading';
      bar.hidden = !showBar;
      if (showBar) {
        if (item.indeterminate) {
          bar.dataset.indeterminate = 'true';
          bar.removeAttribute('aria-valuenow');
          fill.style.width = '40%';
        } else {
          delete bar.dataset.indeterminate;
          const pctVal = item.percent ?? 0;
          bar.setAttribute('aria-valuenow', String(pctVal));
          fill.style.width = `${pctVal}%`;
        }
      } else {
        delete bar.dataset.indeterminate;
        bar.removeAttribute('aria-valuenow');
        fill.style.width = '0%';
      }
    }
    const bulkBusy = summary.status === 'downloading' || summary.status === 'verifying';
    if (errEl) {
      const isPlayingNow = item.saved && isMediaFileActivelyPlaying(item.file);
      if (item.status === 'error' && item.error) {
        errEl.hidden = false;
        errEl.dataset.kind = 'error';
        setTextIfChanged(errEl, item.error);
      } else if (isPlayingNow) {
        errEl.hidden = false;
        errEl.dataset.kind = 'info';
        setTextIfChanged(errEl, 'قيد التشغيل الآن — أوقفه قبل الإزالة.');
      } else if (item.status === 'ready' && bulkBusy) {
        errEl.hidden = false;
        errEl.dataset.kind = 'info';
        setTextIfChanged(errEl, 'انتظر اكتمال التحميل قبل الإزالة.');
      } else {
        errEl.hidden = true;
        setTextIfChanged(errEl, '');
      }
    }
    const actionBtn = container.querySelector(`[data-oc-file-action="${item.file}"]`);
    const actionLabel = container.querySelector(`[data-oc-file-btn-label="${item.file}"]`);
    if (actionBtn && actionLabel) {
      if (item.status === 'checking' || item.status === 'storageUnavailable') {
        actionBtn.hidden = true;
      } else {
        actionBtn.hidden = false;
        let kind = 'download';
        let label = 'تحميل';
        let ariaLabel = `تحميل ${item.title}`;
        let disabled = !summary.storageAvailable;

        if (item.status === 'ready') {
          kind = 'remove';
          label = 'إزالة';
          const playingNow = isMediaFileActivelyPlaying(item.file);
          ariaLabel = playingNow
            ? `لا يمكن إزالة ${item.title} أثناء التشغيل`
            : bulkBusy
              ? `لا يمكن إزالة ${item.title} أثناء التحميل الجماعي`
              : `إزالة ${item.title}`;
          disabled = playingNow || bulkBusy;
        } else if (item.status === 'downloading') {
          kind = 'downloading';
          label = item.indeterminate ? 'جارٍ التحميل…' : `${num(item.percent ?? 0)}٪`;
          ariaLabel = `جارٍ تحميل ${item.title}`;
          disabled = true;
        } else if (item.status === 'removing') {
          kind = 'removing';
          label = 'جارٍ الإزالة…';
          ariaLabel = `جارٍ إزالة ${item.title}`;
          disabled = true;
        } else if (item.status === 'error') {
          kind = 'retry';
          label = 'إعادة المحاولة';
          ariaLabel = `إعادة محاولة تحميل ${item.title}`;
          disabled = !summary.storageAvailable;
        }

        if (actionBtn.dataset.actionKind !== kind) {
          actionBtn.dataset.actionKind = kind;
        }
        actionBtn.disabled = disabled;
        if (actionBtn.getAttribute('aria-label') !== ariaLabel) actionBtn.setAttribute('aria-label', ariaLabel);
        setTextIfChanged(actionLabel, label);
      }
    }
  }
}

function renderOfflineMediaCard(snapshot) {
  updateOfflineMediaCenter(snapshot);
}

subscribeOfflineMedia(snapshot => {
  renderOfflineMediaCard(snapshot);
  syncRecitationsOffline(snapshot);
  syncRamadanOffline(snapshot);
});
refreshOfflineMediaStatus().catch(() => {});

document.addEventListener('play', event => {
  if (event.target instanceof HTMLMediaElement) {
    document.querySelectorAll('audio, video').forEach(player => { if (player !== event.target) player.pause(); });
    if ($('#offline-media-section')?.isConnected) updateOfflineMediaCenter(getOfflineMediaState());
  }
}, true);
document.addEventListener('pause', event => {
  if (event.target instanceof HTMLMediaElement && $('#offline-media-section')?.isConnected) {
    updateOfflineMediaCenter(getOfflineMediaState());
  }
}, true);
document.addEventListener('ended', event => {
  if (event.target instanceof HTMLMediaElement && $('#offline-media-section')?.isConnected) {
    updateOfflineMediaCenter(getOfflineMediaState());
  }
}, true);
