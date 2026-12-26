function duaCards(items) {
  return `<div class="dua-grid">${items.map(d=>`<article class="content-card"><span class="eyebrow">${d.label}</span><p class="arabic">${d.text}</p><small>${d.source}</small>${d.surah?`<a class="text-link" href="#quran/${d.surah}/${d.ayah}">قراءة الآية في المصحف</a>`:''}</article>`).join('')}</div>`;
}
import {prayerView, bindPrayer, qiblaView, bindQibla} from './prayer.js';
import {names,duas,azkar,normalize,splitBismillahDisplay,resolveQuranDataset,QURAN_DATASET_FILE} from './data.js';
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
import {SEASONAL_HERO_FALLBACKS} from './hero-fallbacks.js';
const $=s=>document.querySelector(s),num=n=>Number(n).toLocaleString('ar-EG'),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}};
let quran=null,loading=null,page='home',category='بعد الصلاة',counts={},font=Number(read('font',30))||30,playing=null;
let bookmark=read('bookmark',null),tasbih=Number(read('tasbih',0))||0;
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
    const next = getNextContinuousReading(reading.id, familyReadings);
    if (next) {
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

function home(){const season=document.documentElement.dataset.season;const cfg=heroConfigFor(season);heroVerseResolved=Boolean(quran);activeHomeVerseRef=pickNextHomeVerseRef();const initialVerse=quran?resolveHomeVerseFromQuran(quran,activeHomeVerseRef):null;homeVerseResolved=Boolean(initialVerse);const verseLabel=initialVerse?formatVerseRefLabel(initialVerse):'';return `<section class="hero-banner" id="home-hero" data-hero-mode="${cfg.mode}"><h1 class="hero-sr-title">صدقة جارية على أرواح أحبتنا</h1><div class="hero-media" aria-hidden="true"><picture class="hero-picture"><source media="(max-width: 739px)" srcset="${cfg.mobile}" type="image/webp"><img class="hero-art" src="${cfg.desktop}" alt="" width="1440" height="480" fetchpriority="high" decoding="async" onerror="this.closest('.hero-banner')?.classList.add('hero-art-fallback')"></picture><div class="hero-scrim"></div></div><div class="hero-content"><div class="hero-copy">${heroCopyHtml(season)}</div></div></section>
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
function showPassage(reading, index) {
  const pages = new Map();
  for (const chapter of quran) {
    const fullChapter = (reading.surah === 2 && chapter.number === 1) || (reading.surah === 37 && chapter.number === 108);
    if (!fullChapter && chapter.number !== reading.surah) continue;
    for (const verse of chapter.ayahs) {
      if (!fullChapter && (verse.numberInSurah < reading.first || verse.numberInSurah > reading.last)) continue;
      if (!pages.has(verse.page)) pages.set(verse.page, []);
      pages.get(verse.page).push({chapter, verse});
    }
  }
  const segments = [...pages.values()];
  const position = Math.max(0, Math.min(Number.isInteger(index) ? index : 0, segments.length - 1));
  const verses = segments[position];
  const step = (i, label) => segments[i] ? `<a class="secondary" href="#recitations/${reading.surah}/${i}">${label}</a>` : '<span></span>';
  const rendered = verses.map(({chapter, verse}) => ({
    verse,
    ...splitBismillahDisplay(verse.text, chapter.number, verse.numberInSurah)
  }));
  const bismillah = rendered.find(item => item.bismillah)?.bismillah;
  $('#main').innerHTML = `<section class="reader"><h1>${esc(verses[0].chapter.name)}</h1>${familyPlayer(reading)}
    ${bismillah ? `<p class="bismillah">${esc(bismillah)}</p>` : ''}
    <p style="font:${font}px/2.15 Amiri,serif">${rendered.map(({verse, text}) => esc(text) + ' ﴿' + num(verse.numberInSurah) + '﴾').join(' ')}</p></section>
    <div class="reader-nav">${step(position-1,'الصفحة السابقة')}${step(position+1,'الصفحة التالية')}</div>`;
}

$('#go-back').onclick = () => {
  if (history.state?.appBack) history.back();
  else route(location.hash.startsWith('#recitations/') ? 'recitations' : 'home');
};
window.addEventListener('hashchange', event => {
  if (history.state === null && new URL(event.oldURL).origin === location.origin) history.replaceState({appBack:true}, '');
});

async function render(){const parsedRec=parseRecitationHash(location.hash,familyReadings);const parts=location.hash.slice(1).split('?')[0].split('/');const nextPage=['home','quran','azkar','dua','tasbih','prayer','qibla','recitations','ramadan'].includes(parts[0]||'home')?(parts[0]||'home'):'home';if(nextPage==='ramadan'&&page==='ramadan'&&ramadanController&&$('#ramadan-video')){updateRamadanDeepLinkUI();return;}if(nextPage!=='home'&&(manualVerifyInFlight||manualVerifyTimer||manualVerifyNotice)){manualVerifyToken++;manualVerifyInFlight=false;clearManualVerifyNotice();}cleanupRamadanPage();page=nextPage;$('.back-row').hidden=page==='home';document.body.classList.toggle('ramadan-page-active',page==='ramadan');nav.syncActiveRoute(page);$('#main').innerHTML=page==='home'?home():page==='ramadan'?ramadanPage():page==='recitations'?familyReadingsPage():page==='quran'?heading('القرآن الكريم','كلام الله، نورٌ يهدي القلوب.')+'<div class="empty" role="status">جارٍ تحميل المصحف الكريم…</div>':page==='dua'?heading('الدعاء حياة','اللهم تقبّل دعاءنا، وارحم أحبتنا.')+`<section class="content-card"><h2>دعاء بصوت جدي</h2><p>من دعائه في الصلاة · ٣:٤٥</p><button class="secondary" data-recording="grandfather-dua.mp3" data-title="دعاء في الصلاة">استمع للدعاء ▷</button></section><label class="dua-filter">موضوع الدعاء <select id="dua-topic"><option value="">كل الأدعية</option>${[...new Set(duas.map(d=>d.topic))].map(t=>'<option>'+t+'</option>').join('')}</select></label><div id="dua-results">${duaCards(duas)}</div>`:page==='azkar'?azkarView():page==='prayer'?prayerView():page==='qibla'?qiblaView():tasbihView();window.scrollTo({top:0});if(page==='ramadan'){bindRamadanPage();return;}const reading = page==='recitations' && !parsedRec.trackId && familyReadings.find(r=>r.surah===Number(parts[1]));if(reading){const hash=location.hash;try{await loadQuran();if(location.hash===hash)showPassage(reading,Number(parts[2]));}catch(error){if(location.hash===hash)$('#main').innerHTML='<p role="alert">'+esc(error.message)+'</p><button class="secondary" id="retry">إعادة المحاولة</button>';if(location.hash===hash)$('#retry').onclick=render;}return;}if(page==='quran'){const currentHash=location.hash;try{await loadQuran();if(location.hash!==currentHash)return;const s=Number(parts[1]);if(s>=1&&s<=114){showSurah(s,Number(parts[2])||0);}else showIndex();}catch(e){if(location.hash===currentHash){$('#main').innerHTML=heading('القرآن الكريم','')+`<div class="empty"><p>${esc(e.message)}</p><button class="primary" id="retry">إعادة المحاولة</button></div>`;$('#retry').onclick=render;}}}if(page==='dua') $('#dua-topic').onchange = event => { const topic = event.target.value; $('#dua-results').innerHTML = duaCards(topic ? duas.filter(d => d.topic === topic) : duas); };if(page==='home'){const vTok=++homeVerseRenderToken;renderOfflineMediaCard(getOfflineMediaState());const toggleBtn=$('#home-recitation-toggle');if(toggleBtn)toggleBtn.onclick=toggleHomeRecitation;syncHomeRecitationCard();ensureHomeVerseLoaded(vTok);ensureHeroVerseLoaded(document.documentElement.dataset.season);}if(page==='recitations'){const startBtn=$('#rec-start-btn');if(startBtn&&familyReadings[0])startBtn.onclick=()=>{const r=familyReadings[0],src='./'+r.file;if(playing===src){const st=player.getState().state;if(st==='loading'||st==='buffering')return;if(st==='error'){player.retry();return;}player.togglePlayPause();}else playReadingWithResume(r);};document.querySelectorAll('[data-rec-toggle]').forEach(btn=>btn.onclick=()=>{const r=familyReadings.find(item=>item.file===btn.dataset.recToggle);if(!r)return;const src='./'+r.file;if(playing===src){const st=player.getState().state;if(st==='error')player.retry();else player.togglePlayPause();}else playReadingWithResume(r);});document.querySelectorAll('[data-rec-restart]').forEach(btn=>btn.onclick=()=>{const r=familyReadings.find(item=>item.id===btn.dataset.recRestart);if(r)playReadingWithResume(r,{restart:true});});const contBtn=$('#rec-continue-btn');if(contBtn)contBtn.onclick=()=>{const r=familyReadings.find(item=>item.id===contBtn.dataset.continueId);if(!r)return;const src='./'+r.file;if(playing===src){const st=player.getState().state;if(st==='loading'||st==='buffering')return;if(st==='error'){player.retry();return;}player.togglePlayPause();}else playReadingWithResume(r);};const contRst=$('#rec-continue-restart');if(contRst)contRst.onclick=()=>{const r=familyReadings.find(item=>item.id===contRst.dataset.restartId);if(r)playReadingWithResume(r,{restart:true});};document.querySelectorAll('[data-playback-mode]').forEach(btn=>btn.onclick=()=>{const m=btn.dataset.playbackMode;if(!PLAYBACK_MODES.includes(m))return;playbackMode=m;savePlaybackMode(m);document.querySelectorAll('[data-playback-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.playbackMode===m)));});document.querySelectorAll('[data-rec-dl]').forEach(btn=>btn.onclick=()=>{const file=btn.dataset.recDl;const snap=getOfflineMediaState();if(snap.filesStatus?.[file]){openRemoveMediaDialog(file,btn);}else{downloadSingleMediaFile(file);}});document.querySelectorAll('[data-rec-share]').forEach(btn=>btn.onclick=()=>{const r=familyReadings.find(item=>item.id===btn.dataset.recShare);if(r)openShareDialog(r,btn);});if(parsedRec.reading){const targetCard=document.querySelector(`[data-rec-id="${parsedRec.reading.id}"]`);if(targetCard){targetCard.classList.add('rec-highlight');if(parsedRec.timestampSec!==null){const dlCta=document.createElement('button');dlCta.type='button';dlCta.className='rec-deeplink-cta';dlCta.innerHTML=`${MEDIA_PLAY_ICON}<span>الاستماع من ${esc(formatDurationAr(parsedRec.timestampSec))}</span>`;dlCta.onclick=()=>playTrack('./'+parsedRec.reading.file,parsedRec.reading.title,'بصوت جدي',{initialTime:parsedRec.timestampSec,forceRestart:parsedRec.timestampSec===0});targetCard.querySelector('.rec-card-foot')?.prepend(dlCta);}setTimeout(()=>{targetCard.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});},120);setTimeout(()=>targetCard.classList.remove('rec-highlight'),3500);}}syncRecitationsProgressUI(player.getState());syncRecitationsLibrary(player.getState());syncRecitationsOffline(getOfflineMediaState());}if(page==='azkar')bindAzkar();if(page==='tasbih')bindTasbih();if(page==='prayer')bindPrayer();if(page==='qibla')bindQibla();}
function showIndex(){$('#main').innerHTML=heading('القرآن الكريم','١١٤ سورة · بالرسم العثماني')+`${bookmark?`<button class="resume" id="resume">▤ متابعة القراءة من ${esc(bookmark.name)} · الآية ${num(bookmark.ayah)}</button>`:''}<label class="search"><span>⌕</span><input id="search" type="search" placeholder="ابحث باسم السورة أو رقمها…" aria-label="ابحث باسم السورة أو رقمها"></label><div id="surahs" class="surah-grid"></div>`;if(bookmark)$('#resume').onclick=()=>route(`quran/${bookmark.surah}/${bookmark.ayah}`);const draw=()=>{const query=normalize($('#search').value.trim());const filtered=quran.filter(s=>normalize('سورة '+s.name).includes(query)||String(s.number)===query||num(s.number)===query);$('#surahs').innerHTML=filtered.length?filtered.map(s=>`<a class="surah-card" href="#quran/${s.number}"><span class="surah-number">${num(s.number)}</span><div><h3>${esc(s.name)}</h3><small>${s.revelationType==='Meccan'?'مكية':'مدنية'} · ${num(s.ayahs.length)} آية</small></div><span class="muted">جزء ${num(s.ayahs[0].juz)}</span></a>`).join(''):'<p class="empty">لا توجد سورة بهذا الاسم أو الرقم.</p>';};$('#search').oninput=draw;draw();}
function showSurah(n, target) {
  const surah = quran[n - 1];
  const current = surah.ayahs[target - 1] || surah.ayahs[0];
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
  const link = (point, label) => point ? `<a class="secondary" href="#quran/${point.join('/')}">${label}</a>` : '<span></span>';
  $('#main').innerHTML = `<div class="reader-toolbar"><button class="secondary" data-page="quran">فهرس السور</button>
    <label>حجم الخط <input id="font" type="range" min="24" max="48" value="${font}"></label>
    <button class="secondary" id="save-page">حفظ موضع القراءة</button></div>
    <section class="reader" style="--quran-size:${font}px;border:4px double var(--gold)">
    <div class="section-title"><small>الجزء ${num(current.juz)}</small><small>صفحة ${num(page)}</small></div>
    ${sections.map(({chapter, verses}) => {
      const rendered = verses.map(a => ({ a, ...splitBismillahDisplay(a.text, chapter.number, a.numberInSurah) }));
      const bismillah = rendered.find(item => item.bismillah)?.bismillah;
      return `<section><div class="surah-title"><h2>${esc(chapter.name)}</h2>
      <button class="secondary" data-listen="${chapter.number}">استماع للسورة كاملة ▷</button></div>
      ${familyReadings.filter(r => (chapter.number === 108 && r.surah === 37) || (chapter.number === 1 && r.surah === 2) || (r.surah === chapter.number && verses.some(v => v.numberInSurah >= r.first && v.numberInSurah <= r.last))).map(r => `<aside class="content-card"><strong>تلاوة جدي</strong>${familyPlayer(r)}</aside>`).join('')}
      ${bismillah ? `<p class="bismillah">${esc(bismillah)}</p>` : ''}
      <p style="font:var(--quran-size)/2.15 Amiri,'Traditional Arabic',serif;text-align:justify">
      ${rendered.map(({a, text}) => `<span id="verse-${chapter.number}-${a.numberInSurah}">${esc(text)} <span class="verse-number">﴿${num(a.numberInSurah)}﴾</span></span>`).join(' ')}
      </p></section>`;
    }).join('')}
    <div style="text-align:center">${num(page)}</div></section>
    <div class="reader-nav">${link(previous,'الصفحة السابقة')}${link(next,'الصفحة التالية')}</div>`;
  $('#font').oninput = event => {
    font = Number(event.target.value);
    $('.reader').style.setProperty('--quran-size', font + 'px');
    save('font', font);
  };
  $('#save-page').onclick = () => {
    bookmark = {surah:n, ayah:current.numberInSurah, name:surah.name};
    toast(save('bookmark', bookmark) ? 'تم حفظ موضع القراءة' : 'تعذّر حفظ الموضع');
  };
  document.querySelectorAll('[data-listen]').forEach(button => {
    button.onclick = () => play(Number(button.dataset.listen));
  });
  if (target > 1) document.getElementById('verse-'+n+'-'+target)?.scrollIntoView({block:'center'});
}
function play(number) {
  playTrack('https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/' + number + '.mp3', quran[number - 1].name, 'مشاري راشد العفاسي');
}

document.addEventListener('click', event => {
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
  },
  onProgress: handleRecitationProgress,
  onEnded: handleRecitationEnded
});

function playTrack(source, title, reciter, opts) {
  player.playTrack(source, title, reciter, opts);
}
function azkarView(){return heading('أذكارك اليومية','اذكر الله بقلبٍ حاضر، وعلى مهل.')+`<div class="tabs">${Object.keys(azkar).map(c=>`<button data-category="${c}" class="${category===c?'active':''}">${c}</button>`).join('')}</div>${['أذكار الصباح','أذكار المساء'].includes(category) ? '<p style="text-align:center"><a class="secondary" target="_blank" rel="noopener" href="https://misrquran.gov.eg/audio-details/27d24084-fe27-494d-b294-9cf3f6810088">استمع للأذكار بصوت فوزي عبد المقصود على موقع الإذاعة</a></p>' : ''}<div class="azkar-list">${azkar[category].map((z,i)=>{const count=counts[category+i]||0;return `<article class="content-card dhikr"><div><p class="arabic">${z.text}</p><small>${z.source}</small></div><button class="count ${z.target&&count>=z.target?'complete':''}" data-count="${i}" ${z.target&&count>=z.target?'disabled':''}><strong>${num(count)}</strong><span>${z.target?'من '+num(z.target):'ذكر حر'}</span></button></article>`;}).join('')}</div><button class="secondary" id="reset-azkar">بدء العد من جديد</button>`;}
function bindAzkar(){document.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{category=b.dataset.category;$('#main').innerHTML=azkarView();bindAzkar();});document.querySelectorAll('[data-count]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.count),key=category+i,z=azkar[category][i];counts[key]=(counts[key]||0)+1;b.querySelector('strong').textContent=num(counts[key]);if(z.target&&counts[key]>=z.target){b.disabled=true;b.classList.add('complete');}});$('#reset-azkar').onclick=()=>{azkar[category].forEach((_,i)=>delete counts[category+i]);$('#main').innerHTML=azkarView();bindAzkar();};}
function tasbihView(){return heading('المسبحة الإلكترونية','أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ — الرعد: ٢٨')+`<section class="tasbih"><span class="eyebrow">ذكرٌ يطمئن به القلب</span><h2>سُبْحَانَ اللَّهِ وَبِحَمْدِهِ</h2><button id="tasbih-count" aria-label="زيادة عداد التسبيح"><strong>${num(tasbih)}</strong><span>اضغط للتسبيح</span></button><p>عداد حر، يُحفظ على هذا الجهاز</p><button class="secondary" id="reset-tasbih">تصفير العداد</button></section>`;}
function bindTasbih(){$('#tasbih-count').onclick=()=>{tasbih++;$('#tasbih-count strong').textContent=num(tasbih);save('tasbih',tasbih);};$('#reset-tasbih').onclick=()=>{$('#reset-dialog').showModal();};}
const resetDialog = $('#reset-dialog');
$('#cancel-reset').onclick = () => resetDialog.close();
$('#accept-reset').onclick = () => {
  tasbih = 0;
  save('tasbih', 0);
  $('#tasbih-count strong').textContent = num(0);
  resetDialog.close();
};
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
