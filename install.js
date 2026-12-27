import { initAppUpdater } from './app-update.js';

const native = navigator.userAgent.includes('SadaqaAndroid/1');
const download='https://github.com/Omar-darhous/-_-/releases/latest/download/Sadaqa.apk';
const button = document.querySelector('#install-app');
const help = document.querySelector('#install-help');
const installed = matchMedia('(display-mode: standalone)');
let promptEvent;
const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = /Android/i.test(navigator.userAgent);
const steps = help.querySelectorAll('p');
steps[0].hidden = !appleMobile;
steps[1].hidden = appleMobile;
steps[0].textContent = 'افتح الرابط في Safari، واضغط مشاركة (مربع بسهم لأعلى). لو شريط الأدوات مختصر، افتح قائمة المزيد أولًا. اختر «إضافة إلى الشاشة الرئيسية»، ثم «إضافة».';
steps[1].textContent = android
  ? 'افتح الرابط في Chrome. من قائمة ⋮ اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، ثم أكّد التثبيت.'
  : 'افتح قائمة المتصفح واختر تثبيت الصفحة كتطبيق إن توفر الخيار.';
const buttonLabel = button.querySelector('.install-label') || button;
if (appleMobile) buttonLabel.textContent = 'طريقة الإضافة للشاشة الرئيسية';
function updateButton() {
  let clicked=false;
  try {clicked=localStorage.getItem('apk-link-used')==='true';} catch {}
  button.hidden=native||installed.matches||navigator.standalone===true||clicked;
  document.querySelectorAll('[data-install-trigger]').forEach(el=>{
    el.hidden=native||installed.matches||navigator.standalone===true;
    if(android)el.querySelector('.nav-item-label').textContent='تحميل نسخة أندرويد';
  });
  button.style.display=button.hidden?'none':'';
  if(android)buttonLabel.textContent='تحميل تطبيق أندرويد';
}
document.addEventListener('click',e=>{
  if(!e.target.closest('[data-apk]'))return;
  try{localStorage.setItem('apk-link-used','true');}catch{}
  button.hidden=true;
  requestAnimationFrame(()=>document.querySelector('#apk-home')?.remove());
});
if(native) {
  document.documentElement.classList.add('is-apk');
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-check-update]')){
      e.preventDefault();
      e.stopImmediatePropagation();
      window.prompt('sadaqa:update','');
    }
  },true);
}
updateButton();
installed.addEventListener('change', updateButton);
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  if(!android) buttonLabel.textContent = 'تثبيت التطبيق';
  if (help.open) help.close();
});
window.addEventListener('appinstalled', () => { promptEvent = null; button.hidden = true; help.close(); });
button.onclick = async () => {
  if(native)return;
  if(android){
    try{localStorage.setItem('apk-link-used','true');}catch{}
    button.hidden=true;
    document.querySelector('#apk-home')?.remove();
    location.assign(download);
    return;
  }
  if (!promptEvent) { help.showModal(); return; }
  const pending = promptEvent;
  promptEvent = null;
  try { await pending.prompt(); await pending.userChoice; }
  catch { help.showModal(); }
};
document.querySelector('#close-install').onclick = () => help.close();

if(native) {
  if('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
      const apply=()=>reg.waiting?.postMessage({type:'SKIP_WAITING'});
      apply();
      const track=worker=>worker?.addEventListener('statechange',()=>{if(worker.state==='installed')apply();});
      track(reg.installing);
      reg.addEventListener('updatefound',()=>track(reg.installing));
    }).catch(()=>{});
  }
} else initAppUpdater();
