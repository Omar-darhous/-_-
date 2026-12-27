import { audioControls, downloadPanel, initDownloads, refreshAudio, toggleBatch, useAudio } from './devotion-audio.js';
import { chapters } from './hisn.js';
import { azkar, duas, normalize } from './data.js';
import { iconSvg } from './icons.js';

const number = n => n.toLocaleString('ar-EG');
const escape = text => String(text).replace(/[&<>"']/g, x => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[x]));
const groups = ['بعد الصلاة', ...Object.keys(azkar).filter(g => g !== 'بعد الصلاة')];
const topics = [...new Set(duas.map(d => d.topic))];
const file = 'grandfather-dua.mp3';
const all = 'all';
const heart = iconSvg('dua');
const keyOf = (group, text) => group + '/' + normalize(text);

const bookSource = 'https://github.com/asellam/HisnElMuslim/blob/872764ca013116c905f7fc9c3dc972c27cd37d4a/hisn.json';
const chapterTitles = chapters.map(([title]) => title);
const passages = {
  '1-4': {surah:3, ayah:190, lastAyah:200},
  '25-6': {surah:2, ayah:255},
  '27-2': {surah:2, ayah:255},
  '28-2': {surah:2, ayah:255},
  '29-2': {surah:2, ayah:255},
  '29-3': {surah:2, ayah:285, lastAyah:286}
};
export const entries = {
  hisn: chapters.flatMap(([group, items], index) => items.map(([text, target, reference], i) => {
    const id = (index + 1) + '-' + (i + 1);
    return { group, label:group, position:i+1, key:'hisn/' + id, text, target,
      source:'حصن المسلم · ' + group + ' · ' + reference, ...passages[id] };
  })),
  azkar: groups.flatMap(group => azkar[group].map((z, i) => ({
    ...z, group, key: keyOf(group, z.text), label: group,
    position: i + 1
  }))),
  dua: duas.map((d, i) => ({...d, group:d.topic, key:d.label, position:i+1}))
};

export function matchDevotions(kind, group, query, favorites = null) {
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  return entries[kind].filter(item => {
    if (favorites && !favorites.has(item.key)) return false;
    if (!words.length) return group === all || item.group === group;
    const haystack = normalize([item.group, item.label, item.preface, item.text, item.source].join(' '));
    return words.every(word => haystack.includes(word));
  });
}

export function countFor(item, counts) {
  const n = counts[item.key];
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, item.target ?? Number.MAX_SAFE_INTEGER) : 0;
}

export function progressFor(items, counts) {
  return items.reduce((sum, z) => {
    if (z.target) {
      sum.total += z.target;
      sum.done += countFor(z, counts);
    }
    return sum;
  }, {done:0, total:0});
}

function ornament() {
  const petals = Array.from({length:12}, (_,i) =>
    `<path transform="rotate(${i*30})" d="M0 -10 Q-21 -35 0 -67 Q21 -35 0 -10 L-18 -69 L0 -85 L18 -69 Z"/>`).join('');
  return `<svg class="dv-rose" aria-hidden="true" viewBox="-90 -90 180 180" fill="none" stroke="currentColor" stroke-width=".8">${petals}<circle r="39"/><circle r="72"/></svg>`;
}

export function devotionView(kind, origin = kind) {
  const book = kind === "hisn";
  const isDhikr = kind !== 'dua';
  const title = book ? 'حصن المسلم' : isDhikr ? 'أذكارك اليومية' : 'الأدعية';
  const categories = book ? chapterTitles : isDhikr ? groups : topics;
  return `<div class="dv" id="devotions" data-kind="${kind}">
    <div class="dv-banner">
      ${ornament()}
      <div class="dv-symbol">${iconSvg(isDhikr ? 'featureAzkar' : 'featureDua')}</div>
      <div><h1>${title}</h1><span>${book ? 'سعيد بن علي بن وهف القحطاني · ١٣٣ قسمًا' : isDhikr ? 'اذكر الله بقلب حاضر، وعلى مهل.' : 'اللهم تقبّل دعاءنا وارحم أحبتنا.'}</span></div>
      <div class="dv-size" role="group" aria-label="حجم النص">
        <button type="button" data-scale="-1" aria-label="تصغير النص">−</button>
        <span>حجم الخط</span>
        <button type="button" data-scale="1" aria-label="تكبير النص">+</button>
      </div>
    </div>
    <div class="dv-library">
      ${book ? '<a href="#' + (origin === 'dua' ? 'dua' : 'azkar') + '">العودة إلى ' + (origin === 'dua' ? 'الأدعية' : 'الأذكار') + '</a><a target="_blank" rel="noopener" href="https://github.com/asellam/HisnElMuslim">مصدر النسخة ↗</a>'
        : '<a href="#' + kind + '/hisn">' + iconSvg('mushaf') + ' حصن المسلم كاملًا <small>١٣٣ قسمًا · ٣٠٢ مادة</small> ←</a>'}
    </div>
    <div class="dv-layout">
      <aside aria-label="${isDhikr ? 'أقسام الأذكار' : 'موضوعات الدعاء'}">
        <h2>${isDhikr ? 'أقسام الأذكار' : 'موضوعات الدعاء'}</h2>
        ${book ? '<label class="dv-index">فهرس حصن المسلم<select>' + [all,...categories].map((g,i) => '<option value="' + escape(g) + '">' + (i ? number(i) + ' · ' + escape(g) : 'كل الأبواب') + '</option>').join('') + '</select></label>' : ''}
        <div class="dv-categories">
          ${[all,...categories].map(group => `<button type="button" data-group="${escape(group)}">
            ${group === all ? (isDhikr ? 'كل الأذكار' : 'كل الأدعية') : escape(group)}
            <small>${number(matchDevotions(kind,group,'').length)}</small></button>`).join('')}
        </div>
      </aside>
      <div class="dv-content">
        ${isDhikr ? '' : `<section class="dv-audio">
          <button type="button" id="dv-audio-play" aria-label="تشغيل دعاء جدي">${iconSvg('play')}</button>
          <div><h2>دعاء بصوت جدي</h2><span>من دعائه في الصلاة · <bdi>٣:٤٥</bdi></span></div>
          <button type="button" data-rec-dl="${file}">تحميل</button>
          <small role="alert" data-rec-dl-err="${file}"></small>
        </section>`}
        ${downloadPanel}
        <div class="dv-tools">
          <label class="dv-search">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
            <input type="search" aria-label="بحث في جميع الأقسام" placeholder="ابحث في كل ${book ? 'حصن المسلم' : isDhikr ? 'الأذكار' : 'الأدعية'}…">
          </label>
          <button type="button" id="dv-favorites" aria-pressed="false">${heart} المفضلة <span></span></button>
        </div>
        <div class="dv-summary"></div>
        <div class="dv-results"></div>
        <p role="status" class="dv-status"></p>
      </div>
    </div>
  </div>`;
}

export function syncDuaPlayer(snapshot) {
  const btn = document.getElementById('dv-audio-play');
  if (!btn) return;
  const active = snapshot.source === './' + file && ['loading','playing','buffering'].includes(snapshot.state);
  btn.setAttribute('aria-label', active ? 'إيقاف الدعاء مؤقتًا' : 'تشغيل دعاء جدي');
  btn.innerHTML = active ? '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path stroke="currentColor" stroke-width="5" d="M6 2v18M16 2v18"/></svg>' : iconSvg('play');
}

export function bindDevotions(kind, {read, save, toast, playDua, downloadDua, listen, playAudio}) {
  const root = document.getElementById('devotions');
  const get = selector => root.querySelector(selector);
  const isDhikr = kind !== 'dua';
  const sections = kind === 'hisn' ? chapterTitles : isDhikr ? groups : topics;
  const categoryKey = 'dv-category-' + kind;
  const favoritesKey = 'dv-favorites-' + kind;
  const savedGroup = read(categoryKey, null);
  let group = [all,...sections].includes(savedGroup) ? savedGroup : kind === 'hisn' ? sections[0] : isDhikr ? 'بعد الصلاة' : all;
  const stored = read(favoritesKey, []);
  const favorites = new Set(entries[kind].filter(item => Array.isArray(stored) && stored.includes(item.key)).map(item => item.key));
  const counts = {...read('dv-counts', {})};
  const goals = {...read('dv-goals', {})};
  function applyGoal(item) {
    if (!item.choices) return item;
    const target = item.choices.includes(goals[item.key]) ? goals[item.key] : item.target;
    return target === 100 ? {...item, target, hisn:93, source:'حصن المسلم: ٩٣'} : {...item, target};
  }
  let size = Number(read('dv-size', 26));
  if (!Number.isFinite(size)) size = 26;
  let favoritesOnly = false;
  const search = get('input[type=search]');
  const indexSelect = get('.dv-index select');
  const summary = get('.dv-summary');
  const results = get('.dv-results');
  const favoriteButton = get('#dv-favorites');
  const store = (key, data) => {
    if (!save(key, data)) get('.dv-status').textContent = 'تعذّر الحفظ على الجهاز. ستظل تغييراتك متاحة في هذه الصفحة فقط.';
  };
  function applySize() {
    size = Math.min(40, Math.max(20, size));
    root.style.setProperty('--dv-size', size + 'px');
    get('[data-scale="-1"]').disabled = size <= 20;
    get('[data-scale="1"]').disabled = size >= 40;
  }
  applySize();
  let visible = [];
  function updateSummary() {
    if (indexSelect) indexSelect.value = group;
    const progress = progressFor(visible, counts);
    const title = search.value.trim() ? 'نتائج البحث' : favoritesOnly ? 'المفضلة' : group === all ? (isDhikr ? 'كل الأذكار' : 'كل الأدعية') : group;
    const single = isDhikr && !favoritesOnly && !search.value.trim() && group !== all;
    summary.innerHTML = `<div class="dv-heading"><h2>${escape(title)} <small>(${number(visible.length)})</small></h2>
      ${single ? `<button type="button" data-reset ${visible.some(x => countFor(x,counts)) ? '' : 'disabled'}>${iconSvg('refresh')} بدء من جديد</button>` : ''}</div>
      ${single && progress.total ? `<div class="dv-progress"><progress value="${progress.done}" max="${progress.total}" aria-label="التكرارات المنجزة"></progress>
        <span>${progress.done === progress.total ? 'اكتمل الورد' : number(progress.done) + ' من ' + number(progress.total)}</span></div>` : ''}
      ${kind === 'azkar' && single && ['أذكار الصباح','أذكار المساء'].includes(group) ? '<a class="dv-external" target="_blank" rel="noopener" href="https://misrquran.gov.eg/audio-details/27d24084-fe27-494d-b294-9cf3f6810088">استمع بصوت فوزي عبد المقصود على موقع الإذاعة ↗</a>' : ''}`;
    favoriteButton.querySelector('span').textContent = number(favorites.size);
    favoriteButton.setAttribute('aria-pressed', String(favoritesOnly));
    root.querySelectorAll('[data-group]').forEach(b => b.setAttribute('aria-pressed', String(!favoritesOnly && !search.value.trim() && b.dataset.group === group)));
  }
  function updateCount(card, item) {
    const value = countFor(item, counts);
    const done = Boolean(item.target && value >= item.target);
    const btn = card.querySelector('[data-action="count"]');
    card.classList.toggle('dv-complete', done);
    btn.style.setProperty('--progress', item.target ? value / item.target * 100 + '%' : '0%');
    btn.setAttribute('aria-label', `الذكر ${number(item.position)}، ${number(value)} ${item.target ? 'من ' + number(item.target) : 'ذكر حر'}`);
    btn.disabled = done;
    btn.innerHTML = `<strong>${number(value)}</strong><small>${done ? 'اكتمل ✓' : item.target ? 'من ' + number(item.target) : 'ذكر حر'}</small>`;
    card.querySelector('[data-action="undo"]').disabled = !value;
  }
  function render() {
    visible = matchDevotions(kind, favoritesOnly ? all : group, search.value, favoritesOnly ? favorites : null).map(applyGoal);
    updateSummary();
    results.innerHTML = visible.map((item,i) => {
      const name = isDhikr ? item.group + ' · ' + number(item.position) : item.label;
      const ayah = item.ayah || 1;
      return `<article class="dv-card" data-index="${i}">
        <div class="dv-heading">
          <h3>${escape(name)}</h3>
          <div class="dv-actions">
            <button type="button" data-action="favorite" aria-label="تفضيل ${escape(name)}" aria-pressed="${favorites.has(item.key)}">${heart}</button>
            <button type="button" data-action="copy" aria-label="نسخ ${escape(name)}">${iconSvg('copy')}</button>
            <button type="button" data-action="share" aria-label="مشاركة ${escape(name)}">${iconSvg('share')}</button>
          </div>
        </div>
        ${item.preface ? '<div class="dv-preface">' + escape(item.preface) + '</div>' : ''}
        <p class="dv-text">${escape(item.text)}</p>
        ${audioControls(item, iconSvg('play'))}
        <div class="dv-bottom">
          <div>${item.choices ? '<label class="dv-goal">عدد التهليلات <select data-goal>' + item.choices.map(n => '<option value="' + n + '"' + (n === item.target ? ' selected' : '') + '>' + number(n) + '</option>').join('') + '</select></label>' : ''}
            <small>${item.hisn ? '<a class="dv-source" target="_blank" rel="noopener" href="https://sunnah.com/hisn/' + item.hisn + '">' + escape(item.source) + ' ↗</a>' : escape(item.source)}</small>
            ${kind === 'hisn' ? '<a class="dv-book-source" target="_blank" rel="noopener" href="' + bookSource + '">مصدر النص ↗</a>' : ''}
            ${item.surah ? `<div class="dv-links"><a href="#quran/${item.surah}/${ayah}">${iconSvg('mushaf')} المصحف</a>
              <button type="button" data-action="listen">${iconSvg('play')} ${item.lastAyah ? 'استماع للآيات' : !item.ayah ? 'استماع للسورة' : item.surah===20 && ayah===25 ? 'استماع للآيتين' : 'استماع للآية'}</button></div>` : ''}
          </div>
          ${isDhikr ? `<div class="dv-counter"><button type="button" data-action="undo" aria-label="التراجع عن آخر عدّة">−</button><button type="button" data-action="count"></button></div>` : ''}
        </div>
      </article>`;
    }).join('') || `<div class="dv-empty">${favoritesOnly && !favorites.size ? 'اضغط على القلب لحفظ ما تحب هنا.' : 'لا توجد نتائج مطابقة.'}<button type="button" data-clear>عرض الكل</button></div>`;
    refreshAudio();
    if (isDhikr) [...results.children].forEach((card,i) => { if (visible[i]) updateCount(card, visible[i]); });
  }
  search.oninput = render;
  if (indexSelect) indexSelect.onchange = () => {
    const selected = [...root.querySelectorAll('[data-group]')].find(b => b.dataset.group === indexSelect.value);
    selected?.click();
    selected?.scrollIntoView({block:'nearest'});
  };
  results.onchange = event => {
    if (!event.target.matches('[data-goal]')) return;
    const card = event.target.closest('article');
    const index = Number(card.dataset.index);
    const item = visible[index];
    const value = Number(event.target.value);
    if (!item.choices.includes(value)) return;
    goals[item.key] = value;
    store('dv-goals', goals);
    const updated = applyGoal(entries[kind].find(x => x.key === item.key));
    visible[index] = updated;
    card.querySelector('.dv-track').outerHTML = audioControls(updated, iconSvg('play'));
    refreshAudio();
    updateCount(card, updated);
    updateSummary();
    const link = card.querySelector('.dv-source');
    link.href = 'https://sunnah.com/hisn/' + updated.hisn;
    link.textContent = updated.source + ' ↗';
  };
  root.onclick = async event => {
    const btn = event.target.closest('button');
    if (!btn || btn.disabled) return;
    const {group: chosen, action, scale} = btn.dataset;
    if (scale) { size += Number(scale)*2; applySize(); store('dv-size',size); return; }
    if (chosen || btn.hasAttribute('data-clear')) {
      group = chosen || all;
      favoritesOnly = false;
      search.value = '';
      store(categoryKey,group);
      render();
      if (indexSelect && get('.dv-tools').getBoundingClientRect().top < 80) get('.dv-tools').scrollIntoView({block:'start'});
      return;
    }
    if (btn === favoriteButton) { favoritesOnly = !favoritesOnly; render(); return; }
    if (btn.hasAttribute('data-reset')) {
      if (!confirm('تصفير عدّادات «' + group + '» فقط؟')) return;
      for (const item of visible) delete counts[item.key];
      store('dv-counts',counts);
      render();
      return;
    }
    if (btn.hasAttribute('data-pack')) return toggleBatch();
    if (btn.id === 'dv-audio-play') return playDua();
    if (btn.dataset.recDl) return downloadDua(btn);
    const card = btn.closest('article');
    if (!card) return;
    const item = visible[Number(card.dataset.index)];
    if (action === 'audio' || action === 'download') return useAudio(item, action, playAudio, toast);
    if (action === 'favorite') {
      if (favorites.has(item.key)) favorites.delete(item.key); else favorites.add(item.key);
      store(favoritesKey,[...favorites]);
      if (favoritesOnly) render();
      else { btn.setAttribute('aria-pressed',String(favorites.has(item.key))); updateSummary(); }
    } else if (action === 'count' || action === 'undo') {
      counts[item.key] = Math.max(0,countFor(item,counts) + (action === 'undo' ? -1 : 1));
      store('dv-counts',counts);
      updateCount(card,item);
      updateSummary();
    } else if (action === 'listen') {
      btn.disabled = true;
      try { await listen(item, btn); } finally { btn.disabled = false; }
    } else if (action === 'copy' || action === 'share') {
      const text = (item.preface ? item.preface + '\n' : '') + item.text + '\n' + item.source;
      try {
        if (action === 'share' && navigator.share) await navigator.share({text});
        else { await navigator.clipboard.writeText(text); toast('تم نسخ النص والمصدر'); }
      } catch (error) {
        if (error.name !== 'AbortError') prompt('انسخ النص والمصدر', text);
      }
    }
  };
  render();
  initDownloads();
  if (indexSelect) {
    const aside = get('aside');
    const active = get('[data-group][aria-pressed=true]');
    if (active) aside.scrollTop = Math.max(0, active.offsetTop - aside.clientHeight / 2);
  }
  const strip = get('.dv-categories');
  const selected = strip.querySelector('[aria-pressed=true]');
  if (selected && strip.scrollWidth > strip.clientWidth) {
    const box = selected.getBoundingClientRect();
    strip.scrollLeft += box.left + box.width / 2 - strip.getBoundingClientRect().left - strip.clientWidth / 2;
  }
}
