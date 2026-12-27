const DISMISSED_KEY = 'sadaqah-dismissed-update-v1';
const POST_UPDATE_KEY = 'sadaqah-post-update-state-v1';
const UPDATE_SUCCESS_KEY = 'sadaqah-update-success-v1';
const CHANNEL_NAME = 'sadaqah-pwa-updates';

let initialized = false;
let registrationRef = null;
let waitingWorker = null;
let waitingVersion = '';
let expectedVersion = '';
let hadController = false;
let isReloading = false;
let updateApproved = false;
let activationRequested = false;
let confirmedVersion = '';
let deferredReloadPending = false;

function isExpectedVersionConfirmed() {
  return Boolean(expectedVersion && confirmedVersion && confirmedVersion === expectedVersion);
}
let lastWaitingReason = '';
let deferredCheckTimer = null;
let successHideTimer = null;
let checkInFlight = false;
let toastEl = null;
let channel = null;

function safeSessionGet(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function safeSessionSet(key, val) {
  try { sessionStorage.setItem(key, String(val)); } catch {}
}
function safeSessionRemove(key) {
  try { sessionStorage.removeItem(key); } catch {}
}

// Returns genuine SW build version string or '' if unavailable/timeout/unknown.
// Never falls back to scriptURL so version checks cannot falsely match.
function queryWorkerVersion(worker) {
  if (!worker) return Promise.resolve('');
  return new Promise(resolve => {
    let settled = false;
    const done = val => {
      if (settled) return;
      settled = true;
      resolve(typeof val === 'string' && val.trim() ? val.trim() : '');
    };
    const timer = setTimeout(() => done(''), 1000);
    try {
      const mc = new MessageChannel();
      mc.port1.onmessage = ev => {
        clearTimeout(timer);
        done(ev.data?.version);
      };
      worker.postMessage({ type: 'GET_VERSION' }, [mc.port2]);
    } catch {
      clearTimeout(timer);
      done('');
    }
  });
}

export function isAppBusyForUpdate() {
  const audio = document.querySelector('#audio');
  if (audio && !audio.paused && !audio.ended) return 'audio';
  const video = document.querySelector('#ramadan-video');
  if (video && !video.paused && !video.ended) return 'video';
  try {
    const busy = window.__sadaqahGetOfflineBusy?.();
    if (busy === 'downloading' || busy === 'removing') return busy;
  } catch {}
  return '';
}

function busyMessage(reason) {
  if (reason === 'audio') return 'بانتظار انتهاء تشغيل الصوت لتطبيق التحديث بأمان…';
  if (reason === 'video') return 'بانتظار انتهاء تشغيل الفيديو لتطبيق التحديث بأمان…';
  if (reason === 'downloading') return 'بانتظار اكتمال التحميل لتطبيق التحديث بأمان…';
  if (reason === 'removing') return 'بانتظار اكتمال إزالة الملف لتطبيق التحديث بأمان…';
  return 'بانتظار انتهاء العملية الحالية لتطبيق التحديث بأمان…';
}

function ensureToast() {
  if (toastEl && document.body.contains(toastEl)) return toastEl;
  const el = document.createElement('aside');
  el.id = 'pwa-update-toast';
  el.className = 'update-toast';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.hidden = true;
  document.body.appendChild(el);
  toastEl = el;
  return el;
}

function syncDesktopToastPlayerClearance(el) {
  if (!el || typeof window === 'undefined') return;
  const isMobile = window.matchMedia('(max-width: 739px)').matches;
  if (isMobile) {
    el.style.bottom = '';
    return;
  }
  const player = document.querySelector('#player');
  if (player && !player.hidden) {
    const rect = player.getBoundingClientRect();
    if (rect.height > 0 && rect.top < window.innerHeight) {
      el.style.bottom = `${Math.ceil(window.innerHeight - rect.top) + 14}px`;
      return;
    }
  }
  el.style.bottom = '';
}

function placeToastForMode(el, mode) {
  const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 739px)').matches;
  if (mode === 'waiting' && isMobile) {
    const mainEl = document.querySelector('#main');
    if (mainEl && mainEl.parentNode && el.nextSibling !== mainEl) {
      mainEl.parentNode.insertBefore(el, mainEl);
    }
    el.style.bottom = '';
    return;
  }
  if (el.parentNode !== document.body) {
    document.body.appendChild(el);
  }
  syncDesktopToastPlayerClearance(el);
}

function hideToast() {
  if (!toastEl) return;
  toastEl.hidden = true;
  toastEl.dataset.mode = '';
  lastWaitingReason = '';
}

function cancelDeferredUpdate({ dismissCurrent = false } = {}) {
  clearInterval(deferredCheckTimer);
  deferredCheckTimer = null;
  updateApproved = false;
  activationRequested = false;
  deferredReloadPending = false;
  expectedVersion = '';
  confirmedVersion = '';
  lastWaitingReason = '';
  if (dismissCurrent && waitingVersion) {
    safeSessionSet(DISMISSED_KEY, waitingVersion);
  }
  hideToast();
}

function showUpdateAvailable({ force = false } = {}) {
  if (!hadController || !waitingWorker || isReloading) return;
  if (!force && waitingVersion && safeSessionGet(DISMISSED_KEY) === waitingVersion) return;

  const el = ensureToast();
  clearTimeout(successHideTimer);
  lastWaitingReason = '';
  placeToastForMode(el, 'available');
  el.dataset.mode = 'available';
  el.innerHTML = `<div class="update-toast-body">
    <strong class="update-toast-title">يتوفر تحديث جديد</strong>
    <p class="update-toast-msg">إصدار جديد من صدقة جارية متاح الآن.</p>
    <p class="update-toast-note" id="update-toast-note" hidden></p>
  </div>
  <div class="update-toast-actions">
    <button type="button" class="update-btn update-btn-primary" id="update-now-btn">تحديث الآن</button>
    <button type="button" class="update-btn update-btn-secondary" id="update-later-btn">لاحقًا</button>
  </div>`;
  el.hidden = false;

  const nowBtn = el.querySelector('#update-now-btn');
  const laterBtn = el.querySelector('#update-later-btn');
  if (nowBtn) nowBtn.onclick = () => approveAndActivateUpdate();
  if (laterBtn) laterBtn.onclick = () => cancelDeferredUpdate({ dismissCurrent: true });
}

function showWaitingState(reason) {
  const el = ensureToast();
  clearTimeout(successHideTimer);
  placeToastForMode(el, 'waiting');
  if (!el.hidden && el.dataset.mode === 'waiting' && lastWaitingReason === reason) return;
  lastWaitingReason = reason;
  el.dataset.mode = 'waiting';
  el.innerHTML = `<div class="update-toast-body">
    <strong class="update-toast-title">التحديث جاهز للتطبيق</strong>
    <p class="update-toast-msg">${busyMessage(reason)}</p>
  </div>
  <div class="update-toast-actions">
    <button type="button" class="update-btn update-btn-secondary" id="update-cancel-wait-btn">لاحقًا</button>
  </div>`;
  el.hidden = false;
  const cancelBtn = el.querySelector('#update-cancel-wait-btn');
  if (cancelBtn) cancelBtn.onclick = () => cancelDeferredUpdate({ dismissCurrent: true });
}

function showInfoToast(title, message, mode = 'info', autoHideMs = 4500) {
  const el = ensureToast();
  clearTimeout(successHideTimer);
  lastWaitingReason = '';
  placeToastForMode(el, mode);
  el.dataset.mode = mode;
  el.innerHTML = `<div class="update-toast-body">
    <strong class="update-toast-title">${title}</strong>
    <p class="update-toast-msg">${message}</p>
  </div>
  <div class="update-toast-actions">
    <button type="button" class="update-btn update-btn-secondary" id="update-dismiss-info-btn">إغلاق</button>
  </div>`;
  el.hidden = false;
  const closeBtn = el.querySelector('#update-dismiss-info-btn');
  if (closeBtn) closeBtn.onclick = () => hideToast();
  if (autoHideMs > 0) {
    successHideTimer = setTimeout(() => {
      if (toastEl?.dataset.mode === mode) hideToast();
    }, autoHideMs);
  }
}

function savePreReloadState() {
  try { window.__sadaqahFlushProgress?.(); } catch {}
  safeSessionSet(POST_UPDATE_KEY, JSON.stringify({
    hash: location.hash || '#home',
    scrollY: Math.max(0, Math.round(window.scrollY || 0))
  }));
  if (expectedVersion) {
    safeSessionSet(UPDATE_SUCCESS_KEY, JSON.stringify({ version: expectedVersion }));
  } else {
    safeSessionRemove(UPDATE_SUCCESS_KEY);
  }
}

async function restorePostReloadState() {
  const rawSuccess = safeSessionGet(UPDATE_SUCCESS_KEY);
  if (!rawSuccess) return;
  // Always clear immediately so stale flags can never re-trigger success
  safeSessionRemove(UPDATE_SUCCESS_KEY);
  const rawState = safeSessionGet(POST_UPDATE_KEY);
  safeSessionRemove(POST_UPDATE_KEY);

  let targetVersion = '';
  try {
    const parsed = JSON.parse(rawSuccess);
    if (parsed && typeof parsed.version === 'string' && parsed.version.trim()) {
      targetVersion = parsed.version.trim();
    }
  } catch {
    return;
  }

  // Strictly require non-empty expectedVersion matching confirmed active controller version
  if (!targetVersion || !navigator.serviceWorker?.controller) return;
  const activeVer = await queryWorkerVersion(navigator.serviceWorker.controller);
  if (!activeVer || activeVer !== targetVersion) return;

  if (rawState) {
    try {
      const saved = JSON.parse(rawState);
      if (saved && typeof saved.hash === 'string' && saved.hash && saved.hash !== location.hash) {
        location.hash = saved.hash;
      }
      if (saved && Number.isFinite(saved.scrollY) && saved.scrollY > 0) {
        setTimeout(() => window.scrollTo({ top: saved.scrollY, behavior: 'instant' }), 180);
      }
    } catch {}
  }
  showInfoToast('تم تحديث التطبيق بنجاح.', 'أنت تستخدم الآن أحدث إصدار من صدقة جارية.', 'success', 5000);
}

function startDeferredPoller() {
  if (deferredCheckTimer) return;
  deferredCheckTimer = setInterval(() => {
    if (isReloading || (!updateApproved && !activationRequested && !deferredReloadPending)) {
      clearInterval(deferredCheckTimer);
      deferredCheckTimer = null;
      return;
    }
    const stillBusy = isAppBusyForUpdate();
    if (!stillBusy) {
      if (isExpectedVersionConfirmed() && (deferredReloadPending || activationRequested || updateApproved)) {
        performSafeReload();
      } else if (waitingWorker && updateApproved) {
        triggerSkipWaitingNow();
      } else if (!waitingWorker && !isExpectedVersionConfirmed()) {
        // Still waiting for controllerchange confirmation
        return;
      } else {
        clearInterval(deferredCheckTimer);
        deferredCheckTimer = null;
      }
    } else {
      showWaitingState(stillBusy);
    }
  }, 1200);
}

function performSafeReload() {
  if (isReloading || !isExpectedVersionConfirmed()) return;
  const reason = isAppBusyForUpdate();
  if (reason) {
    deferredReloadPending = true;
    showWaitingState(reason);
    startDeferredPoller();
    return;
  }
  clearInterval(deferredCheckTimer);
  deferredCheckTimer = null;
  deferredReloadPending = false;
  savePreReloadState();
  isReloading = true;
  location.reload();
}

function triggerSkipWaitingNow() {
  if (isReloading) return;
  const reason = isAppBusyForUpdate();
  if (reason) {
    updateApproved = true;
    showWaitingState(reason);
    startDeferredPoller();
    return;
  }
  if (!waitingWorker) {
    // Only reload if controllerchange already confirmed the exact expected version
    if (isExpectedVersionConfirmed()) performSafeReload();
    return;
  }
  clearInterval(deferredCheckTimer);
  deferredCheckTimer = null;
  expectedVersion = waitingVersion || expectedVersion;
  savePreReloadState();
  updateApproved = true;
  activationRequested = true;
  try { channel?.postMessage({ type: 'UPDATE_APPROVED', version: expectedVersion }); } catch {}
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}

export function approveAndActivateUpdate() {
  if (isReloading) return;
  if (!waitingWorker && registrationRef?.waiting && hadController) {
    waitingWorker = registrationRef.waiting;
  }
  if (!waitingWorker && !deferredReloadPending && !isExpectedVersionConfirmed()) return;
  safeSessionRemove(DISMISSED_KEY);
  expectedVersion = waitingVersion || expectedVersion;
  updateApproved = true;
  const reason = isAppBusyForUpdate();
  if (reason) {
    showWaitingState(reason);
    startDeferredPoller();
    return;
  }
  if (isExpectedVersionConfirmed()) {
    performSafeReload();
    return;
  }
  triggerSkipWaitingNow();
}

async function setWaitingWorker(worker, { force = false } = {}) {
  if (!worker || !hadController) return;
  waitingWorker = worker;
  const ver = await queryWorkerVersion(worker);
  if (waitingWorker !== worker) return;
  // Invalidate any stale confirmation belonging to a previous worker/version
  if (confirmedVersion && ver && ver !== confirmedVersion) {
    confirmedVersion = '';
    deferredReloadPending = false;
    activationRequested = false;
    updateApproved = false;
  }
  waitingVersion = ver;
  if(ver && 'Notification' in window && Notification.permission==='granted') {
    try {
      if(localStorage.getItem('sadaqa-update-notified')!==ver && registrationRef?.showNotification){
        await registrationRef.showNotification('تحديث جديد لموقع صدقة جارية',{
          body:'افتح الموقع واضغط تحديث الآن لتطبيق النسخة الجديدة.',
          lang:'ar',dir:'rtl',tag:'site-update',icon:'./icon-192.png',data:{route:'update'}
        });
        localStorage.setItem('sadaqa-update-notified',ver);
      }
    } catch {}
  }
  showUpdateAvailable({ force });
}

function trackInstallingWorker(worker) {
  if (!worker) return;
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller && hadController) {
      setWaitingWorker(worker);
    }
  });
}

export async function checkForAppUpdate({ manual = false } = {}) {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    if (manual) showInfoToast('التحديثات غير مدعومة', 'هذا المتصفح لا يدعم تحديثات التطبيق التلقائية.', 'error');
    return { status: 'unsupported' };
  }
  if (!navigator.onLine) {
    if (manual) showInfoToast('أنت غير متصل بالإنترنت', 'تعذّر التحقق من التحديثات حاليًا. حاول عند عودة الاتصال.', 'error');
    return { status: 'offline' };
  }
  if (checkInFlight) return { status: 'busy' };
  if (!registrationRef) {
    if (manual) showInfoToast('التحقق غير متاح الآن', 'حاول مرة أخرى بعد قليل.', 'error');
    return { status: 'unavailable' };
  }

  checkInFlight = true;
  try {
    await registrationRef.update();
    if (registrationRef.waiting && hadController) {
      await setWaitingWorker(registrationRef.waiting, { force: manual });
      return { status: 'update-available' };
    }
    if (registrationRef.installing) {
      trackInstallingWorker(registrationRef.installing);
      if (manual) showInfoToast('جارٍ تجهيز التحديث', 'سيصلك إشعار فور جاهزية الإصدار الجديد.', 'info', 4000);
      return { status: 'installing' };
    }
    if (manual) showInfoToast('التطبيق محدّث', 'أنت تستخدم بالفعل أحدث إصدار متاح.', 'info', 3500);
    return { status: 'up-to-date' };
  } catch {
    if (manual) showInfoToast('تعذّر التحقق من التحديثات', 'حدث خطأ أثناء الاتصال. يرجى المحاولة لاحقًا.', 'error');
    return { status: 'error' };
  } finally {
    checkInFlight = false;
  }
}

export function getUpdateState() {
  return {
    hasWaiting: Boolean(waitingWorker),
    waitingVersion,
    expectedVersion,
    updateApproved,
    activationRequested,
    activationConfirmed: isExpectedVersionConfirmed(),
    confirmedVersion,
    deferredReloadPending,
    isReloading,
    busyReason: isAppBusyForUpdate()
  };
}

export function initAppUpdater() {
  if (initialized) return;
  initialized = true;

  restorePostReloadState();

  document.addEventListener('click', event => {
    const btn = event.target.closest('[data-check-update]');
    if (!btn) return;
    checkForAppUpdate({ manual: true });
  });
  window.addEventListener('resize', () => {
    if (toastEl && !toastEl.hidden) placeToastForMode(toastEl, toastEl.dataset.mode || '');
  });

  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;

  navigator.serviceWorker.addEventListener('message',event=>{
    if(event.data?.type==='show-update')checkForAppUpdate({manual:true});
  });
  hadController = Boolean(navigator.serviceWorker.controller);

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.addEventListener('message', ev => {
        if (ev.data?.type === 'UPDATE_APPROVED' && hadController) {
          if (typeof ev.data.version === 'string' && ev.data.version.trim()) {
            expectedVersion = ev.data.version.trim();
          }
          // Record activation request ONLY — never authorize reload before controllerchange!
          activationRequested = true;
          const reason = isAppBusyForUpdate();
          if (reason) {
            showWaitingState(reason);
            startDeferredPoller();
          }
        }
      });
    } catch {
      channel = null;
    }
  }

  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    const activeController = navigator.serviceWorker.controller;
    if (waitingWorker && waitingWorker === activeController) {
      waitingWorker = null;
    } else if (!registrationRef?.waiting) {
      waitingWorker = null;
    }
    const activeVer = await queryWorkerVersion(activeController);
    confirmedVersion = activeVer;
    // Always recheck isAppBusyForUpdate() immediately before any reload!
    if (isExpectedVersionConfirmed() && (updateApproved || activationRequested || deferredReloadPending)) {
      performSafeReload();
    }
  });

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then(registration => {
      registrationRef = registration;
      if (registration.waiting && hadController) {
        setWaitingWorker(registration.waiting);
      }
      if (registration.installing) {
        trackInstallingWorker(registration.installing);
      }
      registration.addEventListener('updatefound', () => {
        trackInstallingWorker(registration.installing);
      });

      const autoCheck = () => {
        if (!document.hidden && navigator.onLine) checkForAppUpdate({ manual: false });
      };
      autoCheck();
      setInterval(autoCheck,15*60*1000);
      document.addEventListener('visibilitychange', autoCheck);
      window.addEventListener('pageshow', autoCheck);
      window.addEventListener('online', autoCheck);
    })
    .catch(() => {
      const note = document.querySelector('#offline-note');
      if (note) note.textContent = 'تعذّر تجهيز القراءة دون اتصال في هذا المتصفح.';
    });
}
