function duaCards(items) {
  return `<div class="dua-grid">${items.map(d=>`<article class="content-card"><span class="eyebrow">${d.label}</span><p class="arabic">${d.text}</p><small>${d.source}</small>${d.surah?`<a class="text-link" href="#quran/${d.surah}/${d.ayah}">قراءة الآية في المصحف</a>`:''}</article>`).join('')}</div>`;
}
import {prayerView, bindPrayer, qiblaView, bindQibla} from './prayer.js';
import {names,duas,azkar,normalize,splitBismillahDisplay,resolveQuranDataset,QURAN_DATASET_FILE} from './data.js';
import {OFFLINE_MEDIA, OFFLINE_LABELS, formatBytesAr, getOfflineMediaState, subscribeOfflineMedia, refreshOfflineMediaStatus, startOfflineMediaDownload} from './offline-media.js';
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

function heading(title,sub){return `<div class="page-heading"><span class="eyebrow">وَاذْكُر رَّبَّكَ كَثِيرًا</span><h1>${title}</h1><p>${sub}</p></div>`;}
function home(){return `<section class="hero"><div class="hero-copy"><span class="eyebrow">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span><h1>نورٌ لقلوبنا<br><em>وأجرٌ لمن نحب</em></h1><p>مساحة للقرآن والذكر والدعاء، نهدي أجرها لأحبتنا<br>الذين رحلوا، وبقي حبهم ودعاؤنا لهم.</p><div class="hero-actions"><button class="primary" data-page="quran">ابدأ قراءة القرآن <span>▤</span></button><button class="secondary" data-page="dua">ادعُ لمن تحب</button></div><div class="hero-caption">١١٤ سورة <span>✦</span> تلاوة وذكر <span>✦</span> أثرٌ باقٍ بإذن الله</div></div><div class="arch" aria-hidden="true"><div class="arch-inner"><span class="ornament">۞</span><div class="calligraphy">القرآن<br>الكريم</div><span class="arch-line"></span><p>هُدًى وَرَحْمَةٌ لِّلْمُؤْمِنِينَ</p><small>من سورة يونس · الآية ٥٧</small></div></div></section>
<section class="dedication"><span class="dedication-symbol">♡</span><div><span class="eyebrow">اللهم ارحم من اشتاقت لهم أرواحنا</span><h2>صدقة جارية على أرواح</h2><div class="names">${names.map(n=>`<span>${n}</span>`).join('')}</div><p>اللهم اغفر لهم وارحمهم، واجعل قبورهم روضةً من رياض الجنة.</p></div></section>
<section class="content-card" style="margin-top:20px"><h2>تلاوات جدي</h2><a class="secondary" href="#recitations">استمع إلى التلاوات</a></section><section class="content-card" style="margin-top:20px"><h2>ابتهالات رمضان</h2><a class="secondary" href="#ramadan">شاهد ابتهالات الحاج حسن الشافعي</a></section><section class="content-card offline-card" id="offline-media-section" aria-labelledby="offline-media-title"></section><section class="section"><div class="section-title"><div><span class="eyebrow">لحظات تقرّبك إلى الله</span><h2>رفيقك في رحلة الطمأنينة</h2></div><span class="muted">خيرٌ يتجدد كل يوم</span></div><div class="feature-grid">${[['quran','book','القرآن الكريم','اقرأ سور القرآن، واستمع وتابع وردك.'],['azkar','azkar','أذكارك اليومية','أذكار مأثورة ترافق يومك وليلتك.'],['dua','dua','الدعاء حياة','أدعية من القرآن ولمن سكنوا قلوبنا.'],['tasbih','tasbih','المسبحة الإلكترونية','لحظة هدوء، وذكرٌ يطمئن به قلبك.']].map(([p,i,t,d])=>`<button class="feature" data-page="${p}"><span class="feature-icon">${icons[i]}</span><h3>${t}</h3><p>${d}</p><span class="feature-link">${p==='quran'?'تصفح المصحف':'ابدأ الآن'}</span></button>`).join('')}</div></section>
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

async function render(){const parts=location.hash.slice(1).split('/');page=parts[0]||'home';$('.back-row').hidden=page==='home';if(!['home','quran','azkar','dua','tasbih','prayer','qibla','recitations','ramadan'].includes(page))page='home';document.querySelectorAll('nav button').forEach(b=>{b.classList.toggle('active',b.dataset.page===page);b.setAttribute('aria-current',b.dataset.page===page?'page':'false');});$('#main').innerHTML=page==='home'?home():page==='ramadan'?ramadanPage():page==='recitations'?familyReadingsPage():page==='quran'?heading('القرآن الكريم','كلام الله، نورٌ يهدي القلوب.')+'<div class="empty" role="status">جارٍ تحميل المصحف الكريم…</div>':page==='dua'?heading('الدعاء حياة','اللهم تقبّل دعاءنا، وارحم أحبتنا.')+`<section class="content-card"><h2>دعاء بصوت جدي</h2><p>من دعائه في الصلاة · ٣:٤٥</p><button class="secondary" data-recording="grandfather-dua.mp3" data-title="دعاء في الصلاة">استمع للدعاء ▷</button></section><label class="dua-filter">موضوع الدعاء <select id="dua-topic"><option value="">كل الأدعية</option>${[...new Set(duas.map(d=>d.topic))].map(t=>'<option>'+t+'</option>').join('')}</select></label><div id="dua-results">${duaCards(duas)}</div>`:page==='azkar'?azkarView():page==='prayer'?prayerView():page==='qibla'?qiblaView():tasbihView();window.scrollTo({top:0});const reading = page==='recitations' && familyReadings.find(r=>r.surah===Number(parts[1]));if(reading){const hash=location.hash;try{await loadQuran();if(location.hash===hash)showPassage(reading,Number(parts[2]));}catch(error){if(location.hash===hash)$('#main').innerHTML='<p role="alert">'+esc(error.message)+'</p><button class="secondary" id="retry">إعادة المحاولة</button>';if(location.hash===hash)$('#retry').onclick=render;}return;}if(page==='quran'){const currentHash=location.hash;try{await loadQuran();if(location.hash!==currentHash)return;const s=Number(parts[1]);if(s>=1&&s<=114){showSurah(s,Number(parts[2])||0);}else showIndex();}catch(e){if(location.hash===currentHash){$('#main').innerHTML=heading('القرآن الكريم','')+`<div class="empty"><p>${esc(e.message)}</p><button class="primary" id="retry">إعادة المحاولة</button></div>`;$('#retry').onclick=render;}}}if(page==='dua') $('#dua-topic').onchange = event => { const topic = event.target.value; $('#dua-results').innerHTML = duaCards(topic ? duas.filter(d => d.topic === topic) : duas); };if(page==='home')renderOfflineMediaCard(getOfflineMediaState());if(page==='azkar')bindAzkar();if(page==='tasbih')bindTasbih();if(page==='prayer')bindPrayer();if(page==='qibla')bindQibla();}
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

function playTrack(source, title, reciter) {
  const audio = $('#audio');
  $('#player').hidden = false;
  $('#audio-error').textContent = '';
  $('#audio-title').textContent = title;
  $('#player small').textContent = reciter;
  if (playing !== source) {
    playing = source;
    audio.src = source;
  }
  audio.play().catch(error => {
    if (error.name !== 'AbortError' && playing === source) $('#audio-error').textContent = 'تعذّر تشغيل التسجيل. تحقّق من الاتصال وأعد المحاولة.';
  });
}

$('#audio').onerror=()=>{$('#audio-error').textContent='تعذّر تحميل التلاوة. تحقق من اتصال الإنترنت ثم أعد المحاولة.';};$('#stop-audio').onclick=()=>{$('#audio').pause();$('#audio').removeAttribute('src');$('#audio').load();$('#player').hidden=true;playing=null;};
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
