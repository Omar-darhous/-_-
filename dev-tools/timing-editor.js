import { FAMILY_AYAH_TIMINGS, FAMILY_RECORDING_SPECS, getExpectedAyahsForRecording, validateFamilyAyahTimings } from '../family-ayah-timings.js';

const DRAFT_PREFIX = 'family-timing-draft-v1:';
const $ = s => document.querySelector(s);

let quranData = [];
let currentId = 'fatihah-baqarah';
let currentEntry = null;
let selectedIdx = 0;
let previewStartMs = null;
let previewEndMs = null;
let previewLoop = false;
let activePreviewIvIdx = 0;
let loopInterval = false;
let zoomWindowSec = 0; // 0 = full, 30, 10, 5
let currentSpeed = 1;
let fullPeaks = null;
let decodedAudio = null;
let decodeToken = 0;
let decodeController = null;
let hoverRatio = null;

let storageBlocked = false;
let hasUnsavedEdits = false;

let previewCtx = null;
let previewSource = null;
let previewRaf = null;
let previewToken = 0;
let previewPlayheadMs = null;
let previewAccumAudioSec = 0;
let previewSegmentStartCtx = 0;
let pendingRecoveredDraft = null;

const audio = $('#te-audio');
const canvas = $('#te-waveform');
const ctx2d = canvas.getContext('2d');

function cloneEntry(entry) {
  return JSON.parse(JSON.stringify(entry));
}

function fmtMs(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '00:00.000';
  const totalSec = Math.floor(ms / 1000);
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  const rem = String(Math.floor(ms % 1000)).padStart(3, '0');
  return `${m}:${s}.${rem}`;
}

function setNotice(kind, text, { showRetry = false, showRecover = false, hasSavedDraft = false, source = '' } = {}) {
  const el = $('#te-editor-notice');
  const txtEl = $('#te-editor-notice-text');
  const retryBtn = $('#te-retry-storage-btn');
  const restoreBtn = $('#te-recover-restore-btn');
  const saveBtn = $('#te-recover-save-btn');
  const cancelBtn = $('#te-recover-cancel-btn');
  if (!el || !txtEl || !retryBtn) return;
  if (!text) {
    el.hidden = true;
    delete el.dataset.source;
    txtEl.textContent = '';
    el.className = 'te-notice';
    retryBtn.hidden = true;
    if (restoreBtn) restoreBtn.hidden = true;
    if (saveBtn) saveBtn.hidden = true;
    if (cancelBtn) cancelBtn.hidden = true;
    return;
  }
  el.hidden = false;
  if (source) el.dataset.source = source;
  else delete el.dataset.source;
  txtEl.textContent = text;
  el.className = `te-notice ${kind === 'err' ? 'is-err' : 'is-ok'}`;
  retryBtn.hidden = !showRetry;
  if (restoreBtn) restoreBtn.hidden = !(showRecover && hasSavedDraft);
  if (saveBtn) saveBtn.hidden = !showRecover;
  if (cancelBtn) cancelBtn.hidden = !showRecover;
}

function getEffectiveDurationMs() {
  if (Number.isFinite(audio.duration) && audio.duration > 0) return audio.duration * 1000;
  if (decodedAudio && Number.isFinite(decodedAudio.duration) && decodedAudio.duration > 0) return decodedAudio.duration * 1000;
  return currentEntry?.durationMs || 0;
}

function getCurrentPlayheadMs() {
  if (previewPlayheadMs !== null) return previewPlayheadMs;
  return (audio.currentTime || 0) * 1000;
}

function syncTimeAndSeekUI() {
  const curMs = getCurrentPlayheadMs();
  const durMs = getEffectiveDurationMs();
  $('#te-time-display').textContent = `${fmtMs(curMs)} / ${fmtMs(durMs)}`;
  $('#te-seek').value = durMs > 0 ? String(Math.round((curMs / durMs) * 1000)) : '0';
}

function saveDraft() {
  if (!currentEntry) return { ok: false, error: 'لا توجد بيانات' };
  if (storageBlocked) {
    hasUnsavedEdits = true;
    setNotice('err', 'الحفظ محظور لحماية المسودة السابقة بعد تعذّر القراءة/التحقق. التعديلات في الذاكرة فقط.', { showRetry: true, source: 'storage' });
    return { ok: false, blocked: true, error: 'Storage writes blocked' };
  }
  try {
    localStorage.setItem(DRAFT_PREFIX + currentId, JSON.stringify(currentEntry));
    hasUnsavedEdits = false;
    const el = $('#te-editor-notice');
    if (el && !el.hidden && el.dataset.source === 'storage') {
      setNotice('', '');
    }
    return { ok: true };
  } catch (err) {
    storageBlocked = true;
    hasUnsavedEdits = true;
    setNotice('err', `تعذّر حفظ المسودة محليًا: ${err?.message || 'خطأ في التخزين'}. التعديلات في الذاكرة فقط.`, { showRetry: true, source: 'storage' });
    return { ok: false, error: err?.message || 'Storage write failed' };
  }
}

function isRecoverableDraftStructure(id, parsed) {
  const spec = FAMILY_RECORDING_SPECS[id];
  const expected = getExpectedAyahsForRecording(id);
  if (!spec || !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  if (parsed.recordingId !== id || parsed.file !== spec.file) return false;
  if (!Number.isFinite(parsed.durationMs) || parsed.durationMs !== spec.durationMs) return false;
  if (parsed.excludedRegions !== undefined) {
    if (!Array.isArray(parsed.excludedRegions)) return false;
    for (const ex of parsed.excludedRegions) {
      if (!ex || typeof ex !== 'object' || Array.isArray(ex)) return false;
      if (typeof ex.startMs !== 'number' || !Number.isFinite(ex.startMs) || typeof ex.endMs !== 'number' || !Number.isFinite(ex.endMs)) return false;
    }
  }
  if (!Array.isArray(parsed.ayahs) || parsed.ayahs.length !== expected.length) return false;
  for (let i = 0; i < expected.length; i++) {
    const row = parsed.ayahs[i];
    const exp = expected[i];
    if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
    if (row.recordingId !== id || row.surah !== exp.surah || row.ayah !== exp.ayah) return false;
    if (!Array.isArray(row.intervals)) return false;
    for (const iv of row.intervals) {
      if (!iv || typeof iv !== 'object' || Array.isArray(iv)) return false;
      if (typeof iv.startMs !== 'number' || !Number.isFinite(iv.startMs) || typeof iv.endMs !== 'number' || !Number.isFinite(iv.endMs)) return false;
    }
  }
  return true;
}

function loadEntryFor(id) {
  const base = FAMILY_AYAH_TIMINGS[id];
  try {
    const raw = localStorage.getItem(DRAFT_PREFIX + id);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (isRecoverableDraftStructure(id, parsed)) {
        return { entry: parsed, rawFound: true, blocked: false, error: '' };
      }
      return {
        entry: cloneEntry(base),
        rawFound: true,
        blocked: true,
        error: 'المسودة المحلية غير متوافقة أو تالفة — تم حظر الحفظ لحماية بياناتك.'
      };
    }
  } catch {
    return {
      entry: cloneEntry(base),
      rawFound: true,
      blocked: true,
      error: 'تعذّر قراءة المسودة المحلية — تم حظر الحفظ لحماية التخزين.'
    };
  }
  return { entry: cloneEntry(base), rawFound: false, blocked: false, error: '' };
}

function getViewRange() {
  const dur = getEffectiveDurationMs() || 1;
  if (!zoomWindowSec || zoomWindowSec * 1000 >= dur) {
    return { startMs: 0, endMs: dur };
  }
  const winMs = zoomWindowSec * 1000;
  const curMs = getCurrentPlayheadMs();
  const startMs = Math.max(0, Math.min(dur - winMs, curMs - winMs / 2));
  return { startMs, endMs: startMs + winMs };
}

function computeWindowPeaks(viewStartMs, viewEndMs, buckets) {
  if (!decodedAudio) return null;
  const dur = getEffectiveDurationMs();
  if (viewStartMs <= 0 && viewEndMs >= dur && fullPeaks && fullPeaks.length === buckets) {
    return fullPeaks;
  }
  const ch = decodedAudio.getChannelData(0);
  const sr = decodedAudio.sampleRate;
  const s0 = Math.max(0, Math.floor((viewStartMs / 1000) * sr));
  const s1 = Math.min(ch.length, Math.ceil((viewEndMs / 1000) * sr));
  const span = Math.max(1, s1 - s0);
  const out = new Float32Array(buckets);
  for (let b = 0; b < buckets; b++) {
    const a = s0 + Math.floor((b / buckets) * span);
    const z = Math.min(s1, Math.max(a + 1, s0 + Math.floor(((b + 1) / buckets) * span)));
    let max = 0;
    for (let i = a; i < z; i++) {
      const v = Math.abs(ch[i]);
      if (v > max) max = v;
    }
    out[b] = max;
  }
  return out;
}

function suggestRefinedBoundary(approxMs, windowMs = 1500) {
  if (!decodedAudio) return Math.round(approxMs);
  const ch = decodedAudio.getChannelData(0);
  const sr = decodedAudio.sampleRate;
  const startSample = Math.max(0, Math.floor(((approxMs - windowMs) / 1000) * sr));
  const endSample = Math.min(ch.length, Math.floor(((approxMs + windowMs) / 1000) * sr));
  const step = Math.floor(sr * 0.02);
  let bestQuietMs = Math.round(approxMs);
  let minRms = Infinity;
  for (let i = startSample; i + step <= endSample; i += step) {
    let sum = 0;
    for (let j = 0; j < step; j++) sum += ch[i + j] * ch[i + j];
    const rms = Math.sqrt(sum / step);
    if (rms < minRms) {
      minRms = rms;
      bestQuietMs = Math.round(((i + step / 2) / sr) * 1000);
    }
  }
  return bestQuietMs;
}

async function decodeWaveform(id, url, token, signal) {
  fullPeaks = null;
  decodedAudio = null;
  $('#te-wave-status').textContent = 'جارٍ تحليل الموجة الصوتية…';
  drawWaveform();
  let ac = null;
  try {
    const resp = await fetch(url, { signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const buf = await resp.arrayBuffer();
    if (token !== decodeToken || signal.aborted || id !== currentId) return;

    ac = new AudioContext();
    const decoded = await ac.decodeAudioData(buf);
    if (token !== decodeToken || signal.aborted || id !== currentId) return;

    decodedAudio = decoded;
    const ch = decodedAudio.getChannelData(0);
    const buckets = canvas.width;
    const block = Math.max(1, Math.floor(ch.length / buckets));
    const peaks = new Float32Array(buckets);
    for (let b = 0; b < buckets; b++) {
      let max = 0;
      const start = b * block;
      const end = Math.min(ch.length, start + block);
      for (let i = start; i < end; i++) {
        const v = Math.abs(ch[i]);
        if (v > max) max = v;
      }
      peaks[b] = max;
    }
    if (token !== decodeToken || signal.aborted || id !== currentId) return;
    fullPeaks = peaks;
    $('#te-wave-status').textContent = `جاهز (${Math.round(decodedAudio.duration * 1000)} ms)`;
    syncTimeAndSeekUI();
    drawWaveform();
  } catch (err) {
    if (err?.name === 'AbortError' || token !== decodeToken || id !== currentId) return;
    $('#te-wave-status').textContent = 'تعذّر فك ترميز الموجة الصوتية';
  } finally {
    if (ac) ac.close().catch(() => {});
  }
}

function drawWaveform() {
  const w = canvas.width;
  const h = canvas.height;
  ctx2d.fillStyle = '#05130e';
  ctx2d.fillRect(0, 0, w, h);

  const { startMs: viewStartMs, endMs: viewEndMs } = getViewRange();
  const spanMs = Math.max(1, viewEndMs - viewStartMs);
  $('#te-wave-window').textContent = `${fmtMs(viewStartMs)} – ${fmtMs(viewEndMs)}`;

  const toX = ms => ((ms - viewStartMs) / spanMs) * w;

  for (const ex of currentEntry?.excludedRegions || []) {
    if (Number.isFinite(ex.startMs) && Number.isFinite(ex.endMs) && ex.endMs > viewStartMs && ex.startMs < viewEndMs) {
      const x1 = Math.max(0, toX(ex.startMs));
      const x2 = Math.min(w, toX(ex.endMs));
      ctx2d.fillStyle = 'rgba(229, 115, 115, 0.24)';
      ctx2d.fillRect(x1, 0, Math.max(2, x2 - x1), h);
    }
  }

  const row = currentEntry?.ayahs?.[selectedIdx];
  for (const iv of row?.intervals || []) {
    if (Number.isFinite(iv.startMs) && Number.isFinite(iv.endMs) && iv.endMs > viewStartMs && iv.startMs < viewEndMs) {
      const x1 = Math.max(0, toX(iv.startMs));
      const x2 = Math.min(w, toX(iv.endMs));
      ctx2d.fillStyle = 'rgba(212, 175, 55, 0.26)';
      ctx2d.fillRect(x1, 0, Math.max(2, x2 - x1), h);
    }
  }

  const peaks = computeWindowPeaks(viewStartMs, viewEndMs, w);
  if (peaks) {
    ctx2d.fillStyle = '#68a68d';
    const mid = h / 2;
    for (let i = 0; i < peaks.length; i++) {
      const amp = peaks[i] * (h * 0.44);
      ctx2d.fillRect(i, mid - amp, 1, Math.max(1, amp * 2));
    }
  }

  if (hoverRatio !== null) {
    ctx2d.fillStyle = 'rgba(245, 215, 142, 0.35)';
    ctx2d.fillRect(hoverRatio * w, 0, 1, h);
  }

  const curMs = getCurrentPlayheadMs();
  if (curMs >= viewStartMs && curMs <= viewEndMs) {
    ctx2d.fillStyle = '#f5d78e';
    ctx2d.fillRect(toX(curMs), 0, 2, h);
  }
}

function renderValidation() {
  const res = validateFamilyAyahTimings(currentEntry);
  const el = $('#te-validation-banner');
  el.className = `te-validation ${res.ok ? 'is-ok' : 'is-err'}`;
  el.textContent = res.ok
    ? `صالح (${res.intervalCount} مقطع، حالة التسجيل: ${currentEntry.status})`
    : `خطأ تحقق: ${res.error}`;
}

function renderAyahList() {
  const list = $('#te-ayah-list');
  const ayahs = currentEntry.ayahs;
  $('#te-ayah-count').textContent = String(ayahs.length);
  list.innerHTML = ayahs.map((r, idx) => {
    const iv = r.intervals?.[0];
    const span = iv ? `${fmtMs(iv.startMs)}–${fmtMs(iv.endMs)}` : 'غير محدد';
    return `<button type="button" class="te-ayah-item${idx === selectedIdx ? ' is-active' : ''}" data-idx="${idx}">
      <span>${r.surah}:${r.ayah} · <span dir="ltr">${span}</span></span>
      <span class="te-badge${r.status === 'verified' ? ' is-verified' : ''}">${r.status}</span>
    </button>`;
  }).join('');
  list.querySelectorAll('[data-idx]').forEach(btn => {
    btn.onclick = () => {
      selectedIdx = Number(btn.dataset.idx);
      renderSelectedAyah();
      renderAyahList();
      drawWaveform();
    };
  });
}

function renderExclusions() {
  const wrap = $('#te-exclusions-list');
  wrap.innerHTML = (currentEntry.excludedRegions || []).map((ex, i) => `
    <div class="te-ex-item">
      <input type="text" data-ex-label="${i}" value="${ex.label || ex.kind || ''}" aria-label="وصف الاستثناء">
      <input type="number" data-ex-start="${i}" value="${ex.startMs ?? 0}" step="50" aria-label="بداية الاستثناء">
      <input type="number" data-ex-end="${i}" value="${ex.endMs ?? 0}" step="50" aria-label="نهاية الاستثناء">
      <button type="button" class="te-btn te-btn-danger" data-ex-del="${i}">حذف</button>
    </div>
  `).join('');
  wrap.querySelectorAll('[data-ex-label]').forEach(inp => {
    inp.onchange = () => {
      currentEntry.excludedRegions[Number(inp.dataset.exLabel)].label = inp.value;
      saveDraft(); renderValidation();
    };
  });
  wrap.querySelectorAll('[data-ex-start]').forEach(inp => {
    inp.onchange = () => {
      currentEntry.excludedRegions[Number(inp.dataset.exStart)].startMs = Number(inp.value);
      saveDraft(); renderValidation(); drawWaveform();
    };
  });
  wrap.querySelectorAll('[data-ex-end]').forEach(inp => {
    inp.onchange = () => {
      currentEntry.excludedRegions[Number(inp.dataset.exEnd)].endMs = Number(inp.value);
      saveDraft(); renderValidation(); drawWaveform();
    };
  });
  wrap.querySelectorAll('[data-ex-del]').forEach(btn => {
    btn.onclick = () => {
      currentEntry.excludedRegions.splice(Number(btn.dataset.exDel), 1);
      saveDraft(); renderExclusions(); renderValidation(); drawWaveform();
    };
  });
}

function downgradeEditedVerifiedRow(row) {
  if (row.status === 'verified') {
    row.status = 'needs_review';
    $('#te-row-status').value = 'needs_review';
  }
  currentEntry.status = currentEntry.ayahs.every(a => a.status === 'verified') ? 'verified' : 'needs_review';
}

function stopBufferPreview() {
  previewToken++;
  if (previewRaf !== null) {
    cancelAnimationFrame(previewRaf);
    previewRaf = null;
  }
  if (previewSource) {
    try { previewSource.stop(); } catch {}
    try { previewSource.disconnect(); } catch {}
    previewSource = null;
  }
  previewStartMs = null;
  previewEndMs = null;
  previewLoop = false;
  previewPlayheadMs = null;
}

async function startIntervalPreview(startMs, endMs, { loop = false, ivIdx = 0 } = {}) {
  stopBufferPreview();
  audio.pause();

  if (!decodedAudio) {
    setNotice('err', 'انتظر اكتمال تحليل الموجة الصوتية للمعاينة الدقيقة.');
    return;
  }
  const s = Math.max(0, startMs / 1000);
  const e = Math.min(decodedAudio.duration, endMs / 1000);
  const dur = e - s;
  if (!Number.isFinite(dur) || dur <= 0.01) return;

  const myToken = previewToken;
  if (!previewCtx || previewCtx.state === 'closed') {
    previewCtx = new AudioContext();
  }
  if (previewCtx.state === 'suspended') {
    await previewCtx.resume();
  }
  if (myToken !== previewToken) return;

  const src = previewCtx.createBufferSource();
  src.buffer = decodedAudio;
  src.playbackRate.value = currentSpeed;
  if (loop) {
    src.loop = true;
    src.loopStart = s;
    src.loopEnd = e;
  }
  src.connect(previewCtx.destination);

  previewSource = src;
  previewStartMs = s * 1000;
  previewEndMs = e * 1000;
  previewLoop = loop;
  activePreviewIvIdx = ivIdx;
  previewPlayheadMs = previewStartMs;
  previewAccumAudioSec = 0;
  previewSegmentStartCtx = previewCtx.currentTime;

  const tick = () => {
    if (myToken !== previewToken || !previewCtx) return;
    const elapsedAudio = previewAccumAudioSec + (previewCtx.currentTime - previewSegmentStartCtx) * currentSpeed;
    const posSec = loop ? s + (elapsedAudio % dur) : Math.min(e, s + elapsedAudio);
    previewPlayheadMs = posSec * 1000;
    syncTimeAndSeekUI();
    drawWaveform();
    previewRaf = requestAnimationFrame(tick);
  };

  src.onended = () => {
    if (myToken !== previewToken) return;
    if (!loop) {
      stopBufferPreview();
      syncTimeAndSeekUI();
      drawWaveform();
    }
  };

  if (loop) src.start(0, s);
  else src.start(0, s, dur);
  previewRaf = requestAnimationFrame(tick);
}

function renderSelectedAyah() {
  const row = currentEntry.ayahs[selectedIdx];
  const ch = quranData[row.surah - 1];
  const ay = ch?.ayahs?.[row.ayah - 1];
  $('#te-ayah-heading').textContent = `${ch?.name || `سورة ${row.surah}`} · الآية ${row.ayah}`;
  $('#te-ayah-text').textContent = ay?.text || '—';
  $('#te-row-status').value = row.status;
  $('#te-prev-ayah').disabled = selectedIdx <= 0;
  $('#te-next-ayah').disabled = selectedIdx >= currentEntry.ayahs.length - 1;

  const ivWrap = $('#te-intervals-list');
  const intervals = row.intervals || [];
  ivWrap.innerHTML = intervals.length ? intervals.map((iv, idx) => `
    <div class="te-iv-card">
      <div class="te-iv-row">
        <strong>المقطع ${idx + 1}</strong>
        <label>البداية (ms): <input type="number" data-iv-start="${idx}" value="${iv.startMs}" step="50"></label>
        <button type="button" class="te-btn" data-set-start="${idx}">من المؤشر</button>
        <button type="button" class="te-btn" data-adj-start="${idx}" data-delta="-100">-100</button>
        <button type="button" class="te-btn" data-adj-start="${idx}" data-delta="-50">-50</button>
        <button type="button" class="te-btn" data-adj-start="${idx}" data-delta="50">+50</button>
        <button type="button" class="te-btn" data-adj-start="${idx}" data-delta="100">+100</button>
        <button type="button" class="te-btn" data-snap-start="${idx}">اقتراح حدّ</button>
        <button type="button" class="te-btn" data-preview-start="${idx}">معاينة ±1s</button>
      </div>
      <div class="te-iv-row">
        <label>النهاية (ms): <input type="number" data-iv-end="${idx}" value="${iv.endMs}" step="50"></label>
        <button type="button" class="te-btn" data-set-end="${idx}">من المؤشر</button>
        <button type="button" class="te-btn" data-adj-end="${idx}" data-delta="-100">-100</button>
        <button type="button" class="te-btn" data-adj-end="${idx}" data-delta="-50">-50</button>
        <button type="button" class="te-btn" data-adj-end="${idx}" data-delta="50">+50</button>
        <button type="button" class="te-btn" data-adj-end="${idx}" data-delta="100">+100</button>
        <button type="button" class="te-btn" data-snap-end="${idx}">اقتراح حدّ</button>
        <button type="button" class="te-btn" data-preview-end="${idx}">معاينة ±1s</button>
      </div>
      <div class="te-iv-row">
        <button type="button" class="te-btn" data-preview-iv="${idx}">معاينة المقطع</button>
        <button type="button" class="te-btn" data-loop-iv="${idx}" aria-pressed="${String(previewLoop && activePreviewIvIdx === idx)}">تكرار المقطع</button>
        ${intervals.length > 1 ? `<button type="button" class="te-btn te-btn-danger" data-del-iv="${idx}">حذف التكرار</button>` : ''}
      </div>
    </div>
  `).join('') : '<p class="te-muted">لا توجد فترات زمنية لهذه الآية بعد — اضغط «+ إضافة تكرار».</p>';

  const syncAfterEdit = (rerender = false) => {
    downgradeEditedVerifiedRow(row);
    if (row.intervals.length > 0) {
      row.startMs = row.intervals[0].startMs;
      row.endMs = row.intervals[0].endMs;
    } else {
      row.startMs = null;
      row.endMs = null;
    }
    saveDraft();
    renderValidation();
    renderAyahList();
    drawWaveform();
    if (rerender) renderSelectedAyah();
  };

  ivWrap.querySelectorAll('[data-iv-start]').forEach(inp => {
    inp.onchange = () => { row.intervals[Number(inp.dataset.ivStart)].startMs = Math.max(0, Math.round(Number(inp.value))); syncAfterEdit(false); };
  });
  ivWrap.querySelectorAll('[data-iv-end]').forEach(inp => {
    inp.onchange = () => { row.intervals[Number(inp.dataset.ivEnd)].endMs = Math.max(0, Math.round(Number(inp.value))); syncAfterEdit(false); };
  });
  ivWrap.querySelectorAll('[data-set-start]').forEach(btn => {
    btn.onclick = () => { row.intervals[Number(btn.dataset.setStart)].startMs = Math.round(getCurrentPlayheadMs()); syncAfterEdit(true); };
  });
  ivWrap.querySelectorAll('[data-set-end]').forEach(btn => {
    btn.onclick = () => { row.intervals[Number(btn.dataset.setEnd)].endMs = Math.round(getCurrentPlayheadMs()); syncAfterEdit(true); };
  });
  ivWrap.querySelectorAll('[data-adj-start]').forEach(btn => {
    btn.onclick = () => {
      const i = Number(btn.dataset.adjStart);
      row.intervals[i].startMs = Math.max(0, row.intervals[i].startMs + Number(btn.dataset.delta));
      syncAfterEdit(true);
    };
  });
  ivWrap.querySelectorAll('[data-adj-end]').forEach(btn => {
    btn.onclick = () => {
      const i = Number(btn.dataset.adjEnd);
      row.intervals[i].endMs = Math.max(0, row.intervals[i].endMs + Number(btn.dataset.delta));
      syncAfterEdit(true);
    };
  });
  ivWrap.querySelectorAll('[data-snap-start]').forEach(btn => {
    btn.onclick = () => {
      const i = Number(btn.dataset.snapStart);
      row.intervals[i].startMs = suggestRefinedBoundary(row.intervals[i].startMs);
      syncAfterEdit(true);
    };
  });
  ivWrap.querySelectorAll('[data-snap-end]').forEach(btn => {
    btn.onclick = () => {
      const i = Number(btn.dataset.snapEnd);
      row.intervals[i].endMs = suggestRefinedBoundary(row.intervals[i].endMs);
      syncAfterEdit(true);
    };
  });
  ivWrap.querySelectorAll('[data-preview-start]').forEach(btn => {
    btn.onclick = () => {
      const iv = row.intervals[Number(btn.dataset.previewStart)];
      if (!iv) return;
      startIntervalPreview(Math.max(0, iv.startMs - 1000), Math.min(getEffectiveDurationMs(), iv.startMs + 1000));
    };
  });
  ivWrap.querySelectorAll('[data-preview-end]').forEach(btn => {
    btn.onclick = () => {
      const iv = row.intervals[Number(btn.dataset.previewEnd)];
      if (!iv) return;
      startIntervalPreview(Math.max(0, iv.endMs - 1000), Math.min(getEffectiveDurationMs(), iv.endMs + 1000));
    };
  });
  ivWrap.querySelectorAll('[data-preview-iv]').forEach(btn => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.previewIv);
      const iv = row.intervals[idx];
      if (!iv) return;
      startIntervalPreview(iv.startMs, iv.endMs, { loop: false, ivIdx: idx });
    };
  });
  ivWrap.querySelectorAll('[data-loop-iv]').forEach(btn => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.loopIv);
      const iv = row.intervals[idx];
      if (!iv) return;
      const enable = !(previewLoop && activePreviewIvIdx === idx);
      loopInterval = enable;
      $('#te-loop-btn').setAttribute('aria-pressed', String(enable));
      if (enable) startIntervalPreview(iv.startMs, iv.endMs, { loop: true, ivIdx: idx });
      else stopBufferPreview();
      renderSelectedAyah();
    };
  });
  ivWrap.querySelectorAll('[data-del-iv]').forEach(btn => {
    btn.onclick = () => {
      row.intervals.splice(Number(btn.dataset.delIv), 1);
      syncAfterEdit(true);
    };
  });
}

async function selectRecording(id) {
  stopBufferPreview();
  const token = ++decodeToken;
  decodeController?.abort();
  decodeController = new AbortController();

  currentId = id;
  const loaded = loadEntryFor(id);
  currentEntry = loaded.entry;
  storageBlocked = loaded.blocked;
  hasUnsavedEdits = false;
  pendingRecoveredDraft = null;
  setNotice(loaded.error ? 'err' : '', loaded.error, { showRetry: loaded.blocked, source: loaded.blocked ? 'storage' : '' });
  selectedIdx = 0;
  loopInterval = false;
  $('#te-loop-btn').setAttribute('aria-pressed', 'false');

  audio.pause();
  const spec = FAMILY_RECORDING_SPECS[id];
  audio.src = `../${spec.file}`;
  audio.load();
  audio.playbackRate = currentSpeed;
  syncTimeAndSeekUI();

  renderExclusions();
  renderSelectedAyah();
  renderAyahList();
  renderValidation();
  await decodeWaveform(id, `../${spec.file}`, token, decodeController.signal);
}

// Init
const sel = $('#te-recording-select');
for (const [id, spec] of Object.entries(FAMILY_RECORDING_SPECS)) {
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = spec.title;
  sel.appendChild(opt);
}
sel.onchange = () => {
  if (hasUnsavedEdits && !window.confirm('لديك تعديلات غير محفوظة في الذاكرة. هل تريد تبديل التسجيل وفقدانها؟')) {
    sel.value = currentId;
    return;
  }
  selectRecording(sel.value);
};

$('#te-retry-storage-btn').onclick = () => {
  const retried = loadEntryFor(currentId);
  if (retried.blocked) {
    storageBlocked = true;
    pendingRecoveredDraft = null;
    setNotice('err', retried.error, { showRetry: true, source: 'storage' });
    return;
  }
  if (hasUnsavedEdits) {
    pendingRecoveredDraft = retried;
    setNotice('err', 'تمت استعادة الوصول للتخزين ولديك تعديلات غير محفوظة. اختر الإجراء المطلوب:', {
      showRecover: true,
      hasSavedDraft: retried.rawFound,
      source: 'storage'
    });
    return;
  }
  storageBlocked = false;
  pendingRecoveredDraft = null;
  currentEntry = retried.entry;
  setNotice('ok', 'تمت استعادة الوصول للتخزين بنجاح.');
  renderExclusions(); renderSelectedAyah(); renderAyahList(); renderValidation(); drawWaveform();
};

$('#te-recover-restore-btn').onclick = () => {
  if (!pendingRecoveredDraft?.rawFound) return;
  storageBlocked = false;
  hasUnsavedEdits = false;
  currentEntry = pendingRecoveredDraft.entry;
  pendingRecoveredDraft = null;
  setNotice('ok', 'تمت استعادة المسودة المحفوظة بنجاح.');
  renderExclusions(); renderSelectedAyah(); renderAyahList(); renderValidation(); drawWaveform();
};

$('#te-recover-save-btn').onclick = () => {
  if (pendingRecoveredDraft?.rawFound && !window.confirm('هل تريد استبدال المسودة المحفوظة بتعديلاتك الحالية؟')) {
    return;
  }
  storageBlocked = false;
  pendingRecoveredDraft = null;
  const saved = saveDraft();
  if (saved.ok) setNotice('ok', 'تمت استعادة التخزين وحفظ تعديلاتك الحالية.');
};

$('#te-recover-cancel-btn').onclick = () => {
  storageBlocked = true;
  pendingRecoveredDraft = null;
  setNotice('err', 'تم الإلغاء دون تعديل المسودة المحفوظة. تعديلاتك لا تزال في الذاكرة فقط.', {
    showRetry: true,
    source: 'storage'
  });
};

window.addEventListener('beforeunload', e => {
  if (hasUnsavedEdits) {
    e.preventDefault();
    e.returnValue = '';
  }
});

$('#te-prev-ayah').onclick = () => { if (selectedIdx > 0) { selectedIdx--; renderSelectedAyah(); renderAyahList(); drawWaveform(); } };
$('#te-next-ayah').onclick = () => { if (selectedIdx < currentEntry.ayahs.length - 1) { selectedIdx++; renderSelectedAyah(); renderAyahList(); drawWaveform(); } };
$('#te-row-status').onchange = e => {
  currentEntry.ayahs[selectedIdx].status = e.target.value;
  currentEntry.status = currentEntry.ayahs.every(a => a.status === 'verified') ? 'verified' : 'needs_review';
  saveDraft(); renderValidation(); renderAyahList();
};
$('#te-add-interval').onclick = () => {
  const row = currentEntry.ayahs[selectedIdx];
  const cur = Math.round(getCurrentPlayheadMs());
  const durMs = getEffectiveDurationMs();
  row.intervals.push({ startMs: cur, endMs: Math.min(durMs, cur + 3000) });
  downgradeEditedVerifiedRow(row);
  if (row.intervals.length === 1) { row.startMs = row.intervals[0].startMs; row.endMs = row.intervals[0].endMs; }
  saveDraft(); renderSelectedAyah(); renderAyahList(); renderValidation(); drawWaveform();
};
$('#te-add-exclusion').onclick = () => {
  const cur = Math.round(getCurrentPlayheadMs());
  const durMs = getEffectiveDurationMs();
  currentEntry.excludedRegions = currentEntry.excludedRegions || [];
  currentEntry.excludedRegions.push({ kind: 'excluded', label: 'استثناء', startMs: cur, endMs: Math.min(durMs, cur + 2000) });
  saveDraft(); renderExclusions(); renderValidation(); drawWaveform();
};
$('#te-play-btn').onclick = () => {
  stopBufferPreview();
  if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
};
$('#te-preview-btn').onclick = () => {
  const iv = currentEntry.ayahs[selectedIdx]?.intervals?.[0];
  if (!iv) return;
  startIntervalPreview(iv.startMs, iv.endMs, { loop: loopInterval, ivIdx: 0 });
};
$('#te-loop-btn').onclick = e => {
  loopInterval = !loopInterval;
  e.currentTarget.setAttribute('aria-pressed', String(loopInterval));
  if (!loopInterval && previewLoop) {
    stopBufferPreview();
    renderSelectedAyah();
  }
};
document.querySelectorAll('.te-zoom-btn').forEach(btn => {
  btn.onclick = () => {
    zoomWindowSec = Number(btn.dataset.zoom);
    document.querySelectorAll('.te-zoom-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    drawWaveform();
  };
});
document.querySelectorAll('.te-speed-btn').forEach(btn => {
  btn.onclick = () => {
    const nextSpeed = Number(btn.dataset.speed);
    if (previewSource && previewCtx) {
      previewAccumAudioSec += (previewCtx.currentTime - previewSegmentStartCtx) * currentSpeed;
      previewSegmentStartCtx = previewCtx.currentTime;
      previewSource.playbackRate.value = nextSpeed;
    }
    currentSpeed = nextSpeed;
    audio.playbackRate = currentSpeed;
    document.querySelectorAll('.te-speed-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  };
});
$('#te-seek').oninput = e => {
  stopBufferPreview();
  const durMs = getEffectiveDurationMs();
  if (durMs <= 0) return;
  audio.currentTime = ((Number(e.target.value) / 1000) * durMs) / 1000;
  syncTimeAndSeekUI();
  drawWaveform();
};
canvas.onmousemove = e => {
  const rect = canvas.getBoundingClientRect();
  hoverRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const { startMs, endMs } = getViewRange();
  $('#te-hover-time').textContent = fmtMs(startMs + hoverRatio * (endMs - startMs));
  drawWaveform();
};
canvas.onmouseleave = () => {
  hoverRatio = null;
  $('#te-hover-time').textContent = '';
  drawWaveform();
};
canvas.onclick = e => {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const { startMs, endMs } = getViewRange();
  stopBufferPreview();
  audio.currentTime = (startMs + ratio * (endMs - startMs)) / 1000;
  syncTimeAndSeekUI();
  drawWaveform();
};

audio.onloadedmetadata = () => { syncTimeAndSeekUI(); drawWaveform(); };
audio.ondurationchange = () => { syncTimeAndSeekUI(); drawWaveform(); };
audio.ontimeupdate = () => {
  if (previewPlayheadMs !== null) return;
  syncTimeAndSeekUI();
  drawWaveform();
};
audio.onplay = () => { $('#te-play-btn').textContent = 'إيقاف مؤقت'; };
audio.onpause = () => { $('#te-play-btn').textContent = 'تشغيل'; };

$('#te-export-btn').onclick = () => {
  const blob = new Blob([JSON.stringify(currentEntry, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${currentId}-timings.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};
$('#te-import-input').onchange = async e => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || parsed.recordingId !== currentId) {
      setNotice('err', `فشل الاستيراد: ملف JSON لا يطابق التسجيل الحالي (${currentId}).`);
      return;
    }
    const check = validateFamilyAyahTimings(parsed);
    if (!check.ok) {
      setNotice('err', `فشل الاستيراد: ${check.error}`);
      return;
    }
    const prev = currentEntry;
    currentEntry = parsed;
    const saved = saveDraft();
    if (!saved.ok) {
      currentEntry = prev;
      return;
    }
    setNotice('ok', 'تم استيراد الملف والتحقق منه وحفظه بنجاح.');
    renderExclusions(); renderSelectedAyah(); renderAyahList(); renderValidation(); drawWaveform();
  } catch {
    setNotice('err', 'فشل الاستيراد: ملف JSON غير صالح.');
  }
};
$('#te-reset-btn').onclick = () => {
  if (!window.confirm('هل تريد مسح المسودة المحلية لهذا التسجيل والعودة إلى البذور الأصلية؟')) return;
  try {
    localStorage.removeItem(DRAFT_PREFIX + currentId);
    storageBlocked = false;
    hasUnsavedEdits = false;
  } catch (err) {
    setNotice('err', `تعذّر مسح المسودة المحلية: ${err?.message || 'خطأ في التخزين'}`, { showRetry: true, source: 'storage' });
    return;
  }
  selectRecording(currentId);
};

quranData = await fetch('../quran-uthmani-tanzil-v1.1-marks.json').then(r => r.json());
await selectRecording('fatihah-baqarah');
