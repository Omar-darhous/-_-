import { dailySchedule, prayerLocation } from './prayer.js';

// Recordings: https://github.com/dalba0/hayya/tree/main/src/assets/audio
const names = ['الفجر','','الظهر','العصر','المغرب','العشاء'];
const indices = [0,2,3,4,5];
const key = 'prayer-alerts-v1';
const files = ['./adhan-fajr.mp3','./adhan-regular.mp3'];
const num = n=>n.toLocaleString('ar-EG');
let config, audio, pauseMedia, closeTimer, lastMinute, preview=false;
const seen = new Set();
const panel = ()=>document.querySelector('#pt-alerts');
const native = typeof navigator!=='undefined' && navigator.userAgent.includes('SadaqaAndroid/1');
const call=(action,data='')=>window.prompt('sadaqa:'+action,data);
function syncAndroid() {
  if(native && call('configure',JSON.stringify({...config,location:prayerLocation()}))!=='ok')
    status('تعذّر ضبط المنبّه. تحقّق من أذونات أندرويد.');
}
const supported = ()=> native || 'Notification' in window && 'serviceWorker' in navigator;
const permitted = ()=>native ? call('notifications')==='true' : supported() && Notification.permission==='granted';

function readSettings() {
  let raw;
  try { raw=JSON.parse(localStorage.getItem(key)); } catch {}
  return {
    cannon:raw?.cannon===true, sound:raw?.sound===true, notify:raw?.notify===true, enabled:raw?.enabled===true,
    lead:[0,5,10,15,30].includes(raw?.lead)?raw.lead:10,
    prayers:Array.isArray(raw?.prayers)?indices.filter(i=>raw.prayers.includes(i)):indices.slice(),
    volume:Number.isInteger(raw?.volume)&&raw.volume>=1&&raw.volume<=100?raw.volume:75
  };
}

export function hijriSeason(now,zone) {
  try {
    const fmt=new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura',{timeZone:zone,month:'numeric',day:'numeric'});
    if(!fmt.resolvedOptions().calendar.startsWith('islamic'))return '';
    const {month,day}=Object.fromEntries(fmt.formatToParts(now).map(p=>[p.type,Number(p.value)]));
    if(month===9)return 'ramadan';
    if((month===10 && day<=3)||(month===12 && day>=10 && day<=13))return 'eid';
  }catch{}
  return '';
}
export function dueAlerts(now, location, settings) {
  if(!settings.enabled) return [];
  const {zone,lat,lon}=location;
  const result=[];
  const start=Math.floor(now.getTime()/60000)*60000;
  for(const offset of [0,1]) {
    const {times}=dailySchedule(now,zone,lat,lon,offset);
    if(settings.cannon && times[4]===start+60000 && hijriSeason(new Date(times[4]),zone)==='ramadan')
      result.push({i:4,lead:1,cannon:true,id:'cannon-'+times[4]});
    for(const i of indices) {
      if(!settings.prayers.includes(i)) continue;
      const delta=(times[i]-start)/60000;
      if(delta===0 || (settings.lead>0 && delta===settings.lead))
        result.push({i,lead:delta,id:[times[i],i,delta].join('-')});
    }
  }
  return result;
}

function stop() {
  clearTimeout(closeTimer);
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  preview=false;
  document.querySelector('#pt-banner')?.remove();
}

function banner(title,detail,playing=false) {
  const el=document.createElement('div');
  el.id='pt-banner';
  el.setAttribute('role','alert');
  el.innerHTML='<div><strong></strong><span></span></div><button type="button"></button>';
  el.querySelector('strong').textContent=title;
  el.querySelector('span').textContent=detail;
  el.querySelector('button').textContent=playing?'إيقاف الصوت':'إغلاق';
  el.querySelector('button').onclick=stop;
  document.querySelector('#pt-banner')?.remove();
  document.body.append(el);
  clearTimeout(closeTimer);
  if(!playing) closeTimer=setTimeout(stop,45000);
}

function play(i,title,detail,test=false) {
  stop();
  preview=test;
  pauseMedia();
  audio.volume=config.volume/100;
  audio.src=i===-1?'./iftar.wav':files[i===0?0:1];
  banner(title,detail,true);
  audio.play().catch(e=>{
    if(e.name==='AbortError') return;
    banner(title,'تعذّر تشغيل الصوت. افتح مواقيت الصلاة واضغط على تجربة الأذان.');
  });
}

function fire(event,place) {
  const {i,lead,id}=event;
  if(seen.has(id)) return;
  try {
    const recent=JSON.parse(localStorage.getItem(key+'-recent')||'[]');
    if(recent.includes(id)) return;
    localStorage.setItem(key+'-recent',JSON.stringify([...recent.slice(-20),id]));
  } catch {}
  seen.add(id);
  if(event.cannon) return play(-1,'مدفع رمضان','باقي دقيقة على أذان المغرب');
  const title=lead?'اقترب موعد صلاة '+names[i]:'حان الآن موعد صلاة '+names[i];
  const detail=lead?'متبقي '+num(lead)+' دقيقة · '+place:place;
  if(!lead && config.sound) play(i,title,detail);
  else banner(title,detail);
  if(config.notify && permitted()) {
    navigator.serviceWorker.getRegistration().then(reg=>reg?.showNotification(title,{
      body:detail,lang:'ar',dir:'rtl',icon:'./icon-192.png',tag:'prayer-'+id,
      silent:!lead && config.sound,data:{route:'prayer'}
    })).catch(()=>status('تعذّر إرسال إشعار الجهاز. التنبيه داخل التطبيق ما زال متاحًا.'));
  }
}

function check() {
  const now=new Date();
  const minute=Math.floor(now.getTime()/60000);
  if(!config.enabled || lastMinute===minute) return;
  lastMinute=minute;
  const location=prayerLocation();
  for(const item of dueAlerts(now,location,config)) {
    const run=()=>{ if(config.enabled && (item.cannon ? config.cannon : config.prayers.includes(item.i))) fire(item,location.name); };
    if(navigator.locks) navigator.locks.request('prayer-'+item.id,run).catch(run);
    else run();
  }
}

function status(text) {
  const el=panel()?.querySelector('[role=status]');
  if(el) el.textContent=text;
}
function save() {
  try {localStorage.setItem(key,JSON.stringify(config)); status('تم حفظ الإعدادات على هذا الجهاز.');}
  catch {status('تعذّر الحفظ. الإعدادات متاحة في هذه الجلسة فقط.');}
  syncAndroid();
  update();
}
function update() {
  const el=panel();
  if(!el) return;
  for(const name of ['enabled','sound','notify','cannon']) el.querySelector('#pt-'+name).checked=config[name] && (name!=='notify'||permitted());
  el.querySelector('#pt-notify').disabled=!supported();
  el.querySelector('#pt-lead').value=config.lead;
  el.querySelector('#pt-volume').value=config.volume;
  el.querySelector('output').textContent=num(config.volume)+'٪';
  el.querySelectorAll('[data-prayer]').forEach(b=>b.setAttribute('aria-pressed',String(config.prayers.includes(+b.dataset.prayer))));
  if(native){
    const exact=call('exact')==='true';
    const notifications=permitted();
    el.querySelector('#pa-exact').hidden=exact;
    el.querySelector('#pa-permit').hidden=notifications;
    el.querySelector('#pa-test').disabled=!exact || !notifications;
    el.querySelector('#pt-permission').textContent=notifications?'مسموح':'اسمح بالإشعارات لتلقّي تحديثات التطبيق وإظهار زر إيقاف الأذان.';
    el.querySelector('#pa-info').textContent=!exact?'اسمح بالمنبّهات الدقيقة لتشغيل الأذان والشاشة مقفولة.':!config.enabled?'المنبّه جاهز. فعّل التنبيهات واختر تشغيل الأذان.':config.sound?'الأذان مفعّل بدون إنترنت. تأكد من رفع صوت المنبّه في الهاتف.':'فعّل تشغيل الأذان لسماع الصوت.';
    return;
  }
  el.querySelector('#pt-permission').textContent=!supported()?'إشعارات النظام غير مدعومة هنا.':Notification.permission==='denied'?'الإشعارات محظورة. اسمح بها من إعدادات الموقع.':permitted()?'تم السماح بالإشعارات.':'يتطلب إذن المتصفح.';
}
export function bindAlerts() {
  const el=document.createElement('section');
  el.id='pt-alerts';
  document.querySelector('.prayers').append(el);
  el.innerHTML=`<div class="pa-line"><h2>الأذان والتنبيهات</h2><label>تفعيل التنبيهات <input id="pt-enabled" type="checkbox" role="switch"></label></div>
    <p>التنبيهات بتوقيت المدينة المختارة، حتى لو كنت بتتصفح صفحة تانية في التطبيق.</p>
    <div class="pa-days">${indices.map(i=>`<button data-prayer="${i}">${names[i]}</button>`).join('')}</div>
    <div class="pa-line"><label for="pt-lead">التذكير قبل الصلاة</label><select id="pt-lead">
      <option value="0">وقت الصلاة فقط</option>${[5,10,15,30].map(n=>`<option value="${n}">${num(n)} دقيقة</option>`).join('')}</select></div>
    <div class="pa-line"><label>تشغيل الأذان <input type="checkbox" id="pt-sound" role="switch"></label>
      <label>الصوت <input id="pt-volume" type="range" min="1" max="100"><output></output></label></div>
    <div class="pa-actions"><button data-preview="0">تجربة أذان الفجر</button><button data-preview="2">تجربة الأذان</button></div>
    <div class="pa-line"><label>مدفع رمضان <input type="checkbox" id="pt-cannon" role="switch"></label><button id="pt-boom">تجربة المدفع</button></div>
    <p>صوت تنبيه قبل المغرب بدقيقة في رمضان بتوقيت مدينتك حسب تقويم أم القرى. انتظر أذان المغرب للإفطار.</p>
    <div class="pa-line"><label>إشعارات الجهاز <input type="checkbox" id="pt-notify" role="switch"></label><small id="pt-permission"></small></div>
    <p>بعد أول تحميل، الأذان يعمل بدون إنترنت ما دام التطبيق مفتوحًا. قد يؤخّر المتصفح التنبيه في الخلفية أو يمنع الصوت التلقائي. جرّب الصوت عند فتح التطبيق.</p>
    <p role="status"></p>`;
  if(native) {
    el.querySelector('p:nth-last-child(2)').outerHTML='<p id="pa-info"></p><div class="pa-actions"><button id="pa-exact">السماح بالمنبّهات الدقيقة</button><button id="pa-permit">السماح بالإشعارات</button><button id="pa-test">اختبار بعد دقيقة</button><button id="pa-stop">إلغاء الاختبار وإيقاف الأذان</button></div><p>توقيت الموقع يتبع آخر موقع اخترته على الجهاز. بعد السفر حدّث موقعك.</p>';
  }
  update();
  el.onclick=e=>{
    const b=e.target.closest('button');
    if(!b) return;
    if(b.id==='pt-boom') return play(-1,'تجربة مدفع رمضان','صوت تجريبي فقط',true);
    if(b.id==='pa-exact') return call('permit');
    if(b.id==='pa-permit') return call('notify');
    if(b.id==='pa-test') return status(call('test')==='ok'?'اقفل الشاشة الآن. هيشتغل أذان تجريبي بعد دقيقة.':'تعذّر ضبط الاختبار.');
    if(b.id==='pa-stop') {stop();call('stop');return status('تم إيقاف الأذان وإلغاء الاختبار.');}
    if(b.hasAttribute('data-preview')) return play(+b.dataset.preview,'تجربة الأذان',+b.dataset.preview===0?'الفجر':'باقي الصلوات',true);
    const i=+b.dataset.prayer;
    if(config.prayers.includes(i)) {
      if(config.prayers.length===1) return status('اختر صلاة واحدة على الأقل أو عطّل التنبيهات.');
      config.prayers=config.prayers.filter(n=>n!==i);
    } else config.prayers.push(i);
    save();
  };
  el.querySelector('#pt-volume').oninput=e=>{
    config.volume=+e.target.value;
    audio.volume=config.volume/100;
    save();
  };
  el.onchange=async e=>{
    const {id,checked,value}=e.target;
    if(id==='pt-enabled') {
      config.enabled=checked;
      if(!checked) stop();
    } else if(id==='pt-cannon') {config.cannon=checked;if(checked)config.enabled=true;}
    else if(id==='pt-lead') config.lead=+value;
    else if(id==='pt-sound') {
      config.sound=checked;
      if(checked) config.enabled=true;
      else stop();
    } else if(id==='pt-notify') {
      if(checked && !permitted()) {
        if(native) {config.notify=true;config.enabled=true;save();call('notify');return;}
        try { await Notification.requestPermission(); } catch {}
        if(!permitted()) {update();return status('لم يتم منح إذن الإشعارات.');}
      }
      config.notify=checked;
      if(checked) config.enabled=true;
    } else return;
    save();
  };
}

export function startAlerts(pause) {
  config=readSettings();
  pauseMedia=pause;
  audio=new Audio();
  audio.onended=stop;
  document.addEventListener('play',e=>{
    if(e.target instanceof HTMLMediaElement && !audio.paused) stop();
  },true);
  if(native) {
    window.addEventListener('native-resume',()=>{syncAndroid();update();});
    window.addEventListener('prayer-location',syncAndroid);
    window.addEventListener('hashchange',()=>{if(preview)stop();});
    syncAndroid();
    return;
  }
  setInterval(check,5000);
  document.addEventListener('visibilitychange',check);
  window.addEventListener('pageshow',check);
  window.addEventListener('storage',e=>{
    if(e.key===key) {config=readSettings();update();if(!config.enabled || !config.sound)stop();}
  });
  window.addEventListener('hashchange',()=>{if(preview)stop();});
  check();
}

if (typeof navigator !== 'undefined') navigator.serviceWorker?.addEventListener('message',event=>{
  if(event.data?.type==='open-prayer') location.hash='prayer';
});
