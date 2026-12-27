import { audioSizes, trackIds } from './devotion-tracks.js';

const daily = {
  'بعد الصلاة':[66,66,69,69,69,69], 'الاستيقاظ من النوم':[1],
  'الدعاء للميت':[156], 'أذكار المسجد':[20,21], 'دخول المنزل':[18],
  'الخروج من المنزل':[16], 'أذكار يومية':[91,256], 'قبل النوم':[105,106,106,106]
};
const spoken = ['لمن سبقونا','طلب العفو','الهداية والسداد','العفاف والتقوى'];
const combined = new Set([19,20,66,69,76,77,78,80,81,89,90,106,114,133,160,162,199]);
const files = Object.keys(audioSizes);
const url = file => './devotion-audio/' + file;
const number = n => n.toLocaleString('ar-EG');

export function trackFor(item) {
  if (item.topic && item.surah) {
    const file = [item.surah,item.ayah].map(n => String(n).padStart(3,'0')).join('') + '.mp3';
    return {file, voice:'محمد صديق المنشاوي', label:'المنشاوي', intro:'./basmalas/112.wav'};
  }
  const chapter = Number(item.key.split('/')[1]?.split('-')[0]);
  const id = item.hisn ?? (item.key.startsWith('hisn/') ? trackIds[chapter-1][item.position-1] : daily[item.group]?.[item.position-1]);
  if (!id) {
    const index = item.topic ? spoken.indexOf(item.label)+1 : 5;
    return {file:'dua-hoda-' + index + '.wav', voice:'هدى · قراءة آلية', label:'قراءة آلية'};
  }
  return {file:id + '.mp3', voice:'حصن المسلم', label:combined.has(id) ? 'تسجيل مشترك' : 'استماع'};
}

export function audioControls(item, icon) {
  const {file,label} = trackFor(item);
  return '<div class="dv-track" data-label="' + label + '" data-file="' + file + '"><button type="button" data-action="audio">' +
    icon + '<span>' + label + '</span>' + '</button><button type="button" data-action="download">تحميل</button></div>';
}

export const downloadPanel = '<section class="dv-pack"><div><strong>مكتبة الاستماع</strong>' +
  '<small>الأذكار والأدعية وحصن المسلم · ' + number(Math.ceil(Object.values(audioSizes).reduce((a,b)=>a+b,0)/1e6)) +
  ' ميجابايت</small></div><button type="button" data-pack>تحميل الكل</button>' +
  '<progress max="' + files.length + '" value="0" aria-label="التسجيلات المحفوظة"></progress><small role="status"></small></section>';

const pending = new Map();
let saved = new Set();
let batch = null;
let message = '';
const cache = () => caches.open('devotions-v1-' + new URL('./', document.baseURI).href);
const bundle = file => file === '020025.mp3' ? [file,'020026.mp3'] : [file];

let active = '';
export function syncDevotionPlayer(snapshot) {
  const current = ['playing','loading','buffering'].includes(snapshot.state) ? snapshot.source : '';
  if (current === active) return;
  active = current;
  refreshAudio();
}

export function refreshAudio() {
  const panel = document.querySelector('.dv-pack');
  if (!panel) return;
  const complete = saved.size === files.length;
  const button = panel.querySelector('button');
  button.disabled = complete;
  button.textContent = complete ? 'تم التحميل ✓' : batch ? 'إيقاف التحميل' : saved.size ? 'استكمال التحميل' : 'تحميل الكل';
  panel.querySelector('progress').value = saved.size;
  panel.querySelector('[role=status]').textContent = message || (number(saved.size) + ' من ' + number(files.length) + ' ملف متاح بدون إنترنت');
  document.querySelectorAll('.dv-track').forEach(row => {
    const list = bundle(row.dataset.file);
    const playing = list.some(f => url(f) === active);
    const play = row.querySelector('[data-action=audio]');
    play.setAttribute('aria-pressed', String(playing));
    play.querySelector('span').textContent = playing ? 'إيقاف مؤقت' : row.dataset.label;
    const ready = list.every(f => saved.has(f));
    const busy = list.some(f => pending.has(f));
    const btn = row.querySelector('[data-action=download]');
    btn.disabled = ready || busy;
    btn.textContent = ready ? 'محفوظ ✓' : busy ? 'جارٍ التحميل…' : 'تحميل';
  });
}

async function save(file) {
  if (pending.has(file)) return pending.get(file);
  const job = (async () => {
    const storage = await cache();
    if (!await storage.match(url(file))) {
      const response = await fetch(url(file));
      if (response.status !== 200 || !response.headers.get('Content-Type')?.startsWith('audio/')) throw Error();
      const blob = await response.blob();
      if (blob.size !== audioSizes[file]) throw Error();
      await storage.put(url(file), new Response(blob, {headers:{'Content-Type':blob.type}}));
    }
    saved.add(file);
  })();
  pending.set(file,job);
  try { await job; } finally { pending.delete(file); }
}

const failure = e => e.name === 'QuotaExceededError' ? 'المساحة غير كافية. حرّر مساحة ثم استكمل التحميل.' : 'تعذّر التحميل. تأكد من الاتصال ثم أعد المحاولة.';
export async function toggleBatch() {
  if (batch) { batch = null; refreshAudio(); return; }
  const job = Symbol();
  batch = job;
  message = '';
  refreshAudio();
  try {
    for (const f of files) {
      if (batch !== job) break;
      if (saved.has(f)) continue;
      await save(f);
      refreshAudio();
    }
  } catch(e) { message = failure(e); }
  finally { if (batch === job) batch = null; refreshAudio(); }
}

export async function initDownloads() {
  if(navigator.userAgent.includes('SadaqaAndroid/1')) {
    saved=new Set(files);
    refreshAudio();
    return;
  }
  try {
    const storage = await cache();
    const keys = new Set((await storage.keys()).map(r=>r.url));
    saved = new Set(files.filter(f=>keys.has(new URL(url(f),document.baseURI).href)));
    message = '';
  } catch { message = 'التخزين غير متاح في هذا المتصفح.'; }
  refreshAudio();
}

export async function useAudio(item, action, play, toast) {
  const {file,voice,intro} = trackFor(item);
  if (action === 'audio') {
    if (!navigator.onLine && !bundle(file).every(f => saved.has(f))) {
      return toast('حمّل التسجيل أولًا عند الاتصال بالإنترنت.');
    }
    const continuing = bundle(file).find(f => url(f) === active);
    play(url(continuing || file),item.label,voice,intro);
    return;
  }
  message = '';
  try {
    const jobs = bundle(file).map(save);
    refreshAudio();
    await Promise.all(jobs);
  } catch (e) { message = failure(e); toast(message); }
  finally { refreshAudio(); }
}
