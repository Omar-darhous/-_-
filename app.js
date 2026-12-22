function duaCards(items) {
  return `<div class="dua-grid">${items.map(d=>`<article class="content-card"><span class="eyebrow">${d.label}</span><p class="arabic">${d.text}</p><small>${d.source}</small>${d.surah?`<a class="text-link" href="#quran/${d.surah}/${d.ayah}">قراءة الآية في المصحف</a>`:''}</article>`).join('')}</div>`;
}
import {prayerView, bindPrayer, qiblaView, bindQibla} from './prayer.js';
import {names,duas,azkar,normalize,splitBismillahDisplay,resolveQuranDataset,QURAN_DATASET_FILE} from './data.js';
import {OFFLINE_MEDIA, OFFLINE_LABELS, formatBytesAr, getOfflineMediaState, subscribeOfflineMedia, refreshOfflineMediaStatus, startOfflineMediaDownload} from './offline-media.js';
import {initSeasonalTheme, setSeasonPreview, isDevPreviewAllowed} from './season.js';
import {initNavigation} from './nav.js';
import {iconSvg} from './icons.js';
import {initAudioPlayer} from './audio-player.js';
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
if (isDevPreviewAllowed()) window.__sadaqahSeasonPreview = setSeasonPreview;
const nav = initNavigation();
$('#theme').onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(t);save('theme',t);};
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),3000);}
const icons={book:'▤',azkar:'☼',dua:'♡',tasbih:'◉'};
const familyReadings = [
  {surah: 2, first: 1, last: 28, title: 'سورة الفاتحة ثم سورة البقرة', description: 'الفاتحة ثم سورة البقرة من الآية ١ إلى الآية ٢٨', file: 'grandfather-recitation.mp3'},
  {surah: 27, first: 61, last: 66, title: 'سورة النمل', description: 'من الآية ٦١ إلى الآية ٦٦', file: 'grandfather-naml.mp3'},
  {surah: 56, first: 83, last: 96, title: 'سورة الواقعة', description: 'من الآية ٨٣ إلى آخر السورة · ١:٢٢', file: 'grandfather-waqiah.m4a'},
  {surah: 37, first: 99, last: 109, title: 'سورة الصافات ثم سورة الكوثر', description: 'الصافات من الآية ٩٩ إلى الآية ١٠٩ ثم الكوثر كاملة · ١:٥١', file: 'grandfather-saffat.m4a'}
];

function familyPlayer(reading) {
  return `<p>${reading.description}</p><button class="secondary" data-recording="${reading.file}" data-title="${reading.title}">استمع بصوت جدي ▷</button>`;
}

function familyReadingsPage() {
  return heading('تلاوات جدي', 'تلاوات بصوت الحاج حسن الشافعي، رحمه الله.') + familyReadings.map(reading =>
    `<section class="content-card"><h2>${reading.title}</h2>${familyPlayer(reading)}<a class="text-link" href="#recitations/${reading.surah}">اقرأ في المصحف</a></section>`
  ).join('');
}
function ramadanPage(){
  return heading('ابتهالات رمضان', '') + `<section class="content-card"><h2>الحاج حسن الشافعي</h2><video controls playsinline preload="none" aria-label="الحاج حسن الشافعي" style="width:100%;max-height:60vh" src="./grandfather-ramadan.mp4"></video></section>`;
}

function isRamadanHeroSeason(season = document.documentElement.dataset.season) {
  return season === 'ramadan' || season === 'last-ten-nights';
}

function heroAssetsFor(ramadan) {
  return ramadan
    ? { desktop: './hero-ramadan.webp', mobile: './hero-ramadan-mobile.webp' }
    : { desktop: './hero-classic.webp', mobile: './hero-classic-mobile.webp' };
}

function heroCopyHtml(ramadan) {
  const headingHtml = ramadan
    ? '<h1><em>رمضان كريم</em></h1><p class="hero-support">اللهم ارحم من كانوا ينتظرونه معنا</p>'
    : '<h1>نورٌ لقلوبنا<br><em>وأجرٌ لمن نحب</em></h1>';
  return `<span class="hero-bismillah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>${headingHtml}<p class="hero-subtitle">صدقة جارية على أرواح أحبتنا</p><div class="hero-actions"><button type="button" class="hero-btn hero-btn-primary" data-page="quran">${iconSvg('mushaf')}<span>اقرأ القرآن</span></button><button type="button" class="hero-btn hero-btn-secondary" data-page="dua">${iconSvg('dua')}<span>ادعُ لهم</span></button></div>`;
}

function syncHeroSeason() {
  const banner = document.querySelector('#home-hero');
  if (!banner) return;
  const ramadan = isRamadanHeroSeason();
  const mode = ramadan ? 'ramadan' : 'classic';
  if (banner.dataset.heroMode === mode) return;
  banner.dataset.heroMode = mode;
  const assets = heroAssetsFor(ramadan);
  const source = banner.querySelector('.hero-picture source');
  const img = banner.querySelector('.hero-art');
  const copy = banner.querySelector('.hero-copy');
  if (source) source.srcset = assets.mobile;
  if (img) {
    banner.classList.remove('hero-art-fallback');
    img.src = assets.desktop;
  }
  if (copy) copy.innerHTML = heroCopyHtml(ramadan);
}

let heroRetryId = 0;

function recoverHeroArtwork() {
  const banner = document.querySelector('#home-hero.hero-art-fallback');
  if (!banner) return;
  const ramadan = isRamadanHeroSeason();
  const assets = heroAssetsFor(ramadan);
  const suffix = `?r=${++heroRetryId}`;
  banner.classList.remove('hero-art-fallback');
  const source = banner.querySelector('.hero-picture source');
  const img = banner.querySelector('.hero-art');
  if (source) source.srcset = assets.mobile + suffix;
  if (img) img.src = assets.desktop + suffix;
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
function home(){const ramadan=isRamadanHeroSeason();const assets=heroAssetsFor(ramadan);return `<section class="hero-banner" id="home-hero" data-hero-mode="${ramadan?'ramadan':'classic'}"><div class="hero-media" aria-hidden="true"><picture class="hero-picture"><source media="(max-width: 739px)" srcset="${assets.mobile}" type="image/webp"><img class="hero-art" src="${assets.desktop}" alt="" width="1440" height="810" fetchpriority="high" decoding="async" onerror="this.closest('.hero-banner')?.classList.add('hero-art-fallback')"></picture><div class="hero-scrim"></div></div><div class="hero-content"><div class="hero-copy">${heroCopyHtml(ramadan)}</div></div></section>
${memorialSection()}
${mediaShowcaseSection()}
<section class="content-card offline-card" id="offline-media-section" aria-labelledby="offline-media-title"></section><section class="section"><div class="section-title"><div><span class="eyebrow">لحظات تقرّبك إلى الله</span><h2>رفيقك في رحلة الطمأنينة</h2></div><span class="muted">خيرٌ يتجدد كل يوم</span></div><div class="feature-grid">${[['quran','book','القرآن الكريم','اقرأ سور القرآن، واستمع وتابع وردك.'],['azkar','azkar','أذكارك اليومية','أذكار مأثورة ترافق يومك وليلتك.'],['dua','dua','الدعاء حياة','أدعية من القرآن ولمن سكنوا قلوبنا.'],['tasbih','tasbih','المسبحة الإلكترونية','لحظة هدوء، وذكرٌ يطمئن به قلبك.']].map(([p,i,t,d])=>`<button class="feature" data-page="${p}"><span class="feature-icon">${icons[i]}</span><h3>${t}</h3><p>${d}</p><span class="feature-link">${p==='quran'?'تصفح المصحف':'ابدأ الآن'}</span></button>`).join('')}</div></section>
<section class="quote"><span>✦</span><p>رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ</p><small>سورة إبراهيم · الآية ٤١</small></section>`;}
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

async function render(){const parts=location.hash.slice(1).split('/');page=parts[0]||'home';$('.back-row').hidden=page==='home';if(!['home','quran','azkar','dua','tasbih','prayer','qibla','recitations','ramadan'].includes(page))page='home';nav.syncActiveRoute(page);$('#main').innerHTML=page==='home'?home():page==='ramadan'?ramadanPage():page==='recitations'?familyReadingsPage():page==='quran'?heading('القرآن الكريم','كلام الله، نورٌ يهدي القلوب.')+'<div class="empty" role="status">جارٍ تحميل المصحف الكريم…</div>':page==='dua'?heading('الدعاء حياة','اللهم تقبّل دعاءنا، وارحم أحبتنا.')+`<section class="content-card"><h2>دعاء بصوت جدي</h2><p>من دعائه في الصلاة · ٣:٤٥</p><button class="secondary" data-recording="grandfather-dua.mp3" data-title="دعاء في الصلاة">استمع للدعاء ▷</button></section><label class="dua-filter">موضوع الدعاء <select id="dua-topic"><option value="">كل الأدعية</option>${[...new Set(duas.map(d=>d.topic))].map(t=>'<option>'+t+'</option>').join('')}</select></label><div id="dua-results">${duaCards(duas)}</div>`:page==='azkar'?azkarView():page==='prayer'?prayerView():page==='qibla'?qiblaView():tasbihView();window.scrollTo({top:0});const reading = page==='recitations' && familyReadings.find(r=>r.surah===Number(parts[1]));if(reading){const hash=location.hash;try{await loadQuran();if(location.hash===hash)showPassage(reading,Number(parts[2]));}catch(error){if(location.hash===hash)$('#main').innerHTML='<p role="alert">'+esc(error.message)+'</p><button class="secondary" id="retry">إعادة المحاولة</button>';if(location.hash===hash)$('#retry').onclick=render;}return;}if(page==='quran'){const currentHash=location.hash;try{await loadQuran();if(location.hash!==currentHash)return;const s=Number(parts[1]);if(s>=1&&s<=114){showSurah(s,Number(parts[2])||0);}else showIndex();}catch(e){if(location.hash===currentHash){$('#main').innerHTML=heading('القرآن الكريم','')+`<div class="empty"><p>${esc(e.message)}</p><button class="primary" id="retry">إعادة المحاولة</button></div>`;$('#retry').onclick=render;}}}if(page==='dua') $('#dua-topic').onchange = event => { const topic = event.target.value; $('#dua-results').innerHTML = duaCards(topic ? duas.filter(d => d.topic === topic) : duas); };if(page==='home'){renderOfflineMediaCard(getOfflineMediaState());const toggleBtn=$('#home-recitation-toggle');if(toggleBtn)toggleBtn.onclick=toggleHomeRecitation;syncHomeRecitationCard();}if(page==='azkar')bindAzkar();if(page==='tasbih')bindTasbih();if(page==='prayer')bindPrayer();if(page==='qibla')bindQibla();}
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
  }
});

function playTrack(source, title, reciter) {
  player.playTrack(source, title, reciter);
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
render();

loadQuran().catch(() => {});
window.addEventListener('online', () => {
  loadQuran().catch(() => {});
  refreshOfflineMediaStatus().catch(() => {});
  recoverHeroArtwork();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshOfflineMediaStatus().catch(() => {});
});

function renderOfflineMediaCard(snapshot) {
  const container = $('#offline-media-section');
  if (!container) return;
  const detailsOpen = Boolean(container.querySelector('.offline-files')?.open);
  const statusText = OFFLINE_LABELS[snapshot.status] || OFFLINE_LABELS.needsDownload;
  const isDownloading = snapshot.status === 'downloading';
  const isReady = snapshot.status === 'ready';
  const isError = snapshot.status === 'error';
  const buttonLabel = isDownloading
    ? OFFLINE_LABELS.downloading
    : isReady
      ? 'تم التحميل بالكامل ✓'
      : isError && snapshot.completedFiles > 0
        ? 'إعادة محاولة تحميل الملفات الناقصة'
        : 'تحميل التلاوات والابتهالات';
  const showProgress = isDownloading || snapshot.downloadedBytes > 0;
  container.innerHTML = `<div class="offline-header"><div><span class="eyebrow">الاستماع والمشاهدة في أي وقت</span><h2 id="offline-media-title">تحميل المحتوى للاستماع بدون إنترنت</h2></div><span class="offline-badge offline-badge-${esc(snapshot.status)}" role="status">${esc(statusText)}</span></div>
    <p class="offline-desc">احفظ جميع تلاوات جدي ودعاءه وفيديو ابتهالات رمضان على جهازك لتعمل بشكل كامل حتى عند انقطاع الإنترنت.</p>
    ${showProgress ? `<div class="offline-progress-wrap"><div class="offline-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${snapshot.percent}" aria-label="تقدم تحميل الملفات"><div class="offline-progress-fill" style="width:${snapshot.percent}%"></div></div><div class="offline-meta"><span>${esc(formatBytesAr(snapshot.downloadedBytes))} من ${esc(formatBytesAr(snapshot.totalBytes))} (${num(snapshot.percent)}٪)</span><span>${num(snapshot.completedFiles)} من ${num(snapshot.totalFiles)} ملفات</span></div>${snapshot.currentFileTitle ? `<small class="offline-current">جارٍ تحميل: ${esc(snapshot.currentFileTitle)}</small>` : ''}</div>` : `<p class="offline-size-note">الحجم الإجمالي لجميع التلاوات والابتهالات: ${esc(formatBytesAr(snapshot.totalBytes))} (${num(snapshot.totalFiles)} ملفات)</p>`}
    <div class="offline-actions"><button id="download-offline-media" class="primary" type="button" ${isDownloading || isReady || !snapshot.storageAvailable ? 'disabled' : ''}>${esc(buttonLabel)}</button>${isReady ? '<button id="verify-offline-media" class="secondary" type="button">التحقق من الملفات</button>' : ''}</div>
    ${isReady && snapshot.message ? `<p class="offline-success" role="status">${esc(snapshot.message)}</p>` : ''}
    ${snapshot.warning ? `<p class="offline-warning" role="alert">${esc(snapshot.warning)}</p>` : ''}
    <details class="offline-files"${detailsOpen ? ' open' : ''}><summary>تفاصيل الملفات (${num(snapshot.completedFiles)}/${num(snapshot.totalFiles)})</summary><ul>${OFFLINE_MEDIA.map(item => {
      const saved = Boolean(snapshot.filesStatus[item.file]);
      return `<li><span class="offline-file-name">${esc(item.title)}</span><span class="offline-file-meta"><small>${esc(formatBytesAr(item.bytes))}</small><span class="offline-file-state ${saved ? 'saved' : 'pending'}">${saved ? OFFLINE_LABELS.ready : OFFLINE_LABELS.needsDownload}</span></span></li>`;
    }).join('')}</ul></details>`;
  const downloadBtn = $('#download-offline-media');
  if (downloadBtn) downloadBtn.onclick = () => startOfflineMediaDownload();
  const verifyBtn = $('#verify-offline-media');
  if (verifyBtn) verifyBtn.onclick = () => refreshOfflineMediaStatus();
}

subscribeOfflineMedia(renderOfflineMediaCard);
refreshOfflineMediaStatus().catch(() => {});

document.addEventListener('play', event => { if (event.target instanceof HTMLMediaElement) document.querySelectorAll('audio, video').forEach(player => { if (player !== event.target) player.pause(); }); }, true);
