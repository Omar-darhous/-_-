const cities = {
  'القاهرة': [30.0444, 31.2357],
  'الزقازيق': [30.5877, 31.502],
  'الإسكندرية': [31.2001, 29.9187],
  'المنصورة': [31.0409, 31.3785],
  'الجيزة': [30.0131, 31.2089],
  'أسيوط': [27.1783, 31.1859],
  'الأقصر': [25.6872, 32.6396],
  'أسوان': [24.0889, 32.8998]
};
const radians = Math.PI / 180;
const degrees = 1 / radians;
const kaaba = [21.4225, 39.8262];
export function bearing(lat, lon) {
  const delta = (kaaba[1] - lon) * radians;
  const phi = lat * radians;
  return (Math.atan2(Math.sin(delta), Math.cos(phi) * Math.tan(kaaba[0] * radians)
    - Math.sin(phi) * Math.cos(delta)) * degrees + 360) % 360;
}
export function prayerTimes(date, lat, lon) {
  // Solar declination and equation of time at local mean noon (NOAA).
  const century = (date / 86400000 + 2440587.5 + 0.5 - lon / 360 - 2451545) / 36525;
  const mean = (280.46646 + century * (36000.76983 + 0.0003032 * century)) % 360 * radians;
  const anomaly = (357.52911 + century * (35999.05029 - 0.0001537 * century)) * radians;
  const eccentricity = 0.016708634 - century * (0.000042037 + 0.0000001267 * century);
  const center = Math.sin(anomaly) * (1.914602 - century * 0.004817)
    + Math.sin(2 * anomaly) * (0.019993 - century * 0.000101) + 0.000289 * Math.sin(3 * anomaly);
  const omega = (125.04 - 1934.136 * century) * radians;
  const longitude = mean + (center - 0.00569 - 0.00478 * Math.sin(omega)) * radians;
  const tilt = (23.439291 - 0.0130042 * century + 0.00256 * Math.cos(omega)) * radians;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const y = Math.tan(tilt / 2) ** 2;
  const equation = 4 * degrees * (y * Math.sin(2 * mean) - 2 * eccentricity * Math.sin(anomaly)
    + 4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * mean) - y*y/2 * Math.sin(4*mean)
    - 1.25 * eccentricity**2 * Math.sin(2*anomaly));
  const noon = 720 - 4 * lon - equation;
  const phi = lat * radians;
  const arc = altitude => 4 * degrees * Math.acos((Math.sin(altitude * radians)
    - Math.sin(phi) * Math.sin(declination)) / (Math.cos(phi) * Math.cos(declination)));
  const asrAltitude = Math.atan(1 / (1 + Math.tan(Math.abs(phi - declination)))) * degrees;
  return [noon - arc(-19.5), noon - arc(-0.833), noon, noon + arc(asrAltitude), noon + arc(-0.833), noon + arc(-17.5)];
}
let place = 'القاهرة';
try {
  const stored = localStorage.getItem('prayer-city');
  if (Object.hasOwn(cities,stored)) place=stored;
} catch {}
let devicePosition;
try {
  if(place==='القاهرة' && localStorage.getItem('prayer-city')==='device') {
    const last=JSON.parse(localStorage.getItem('prayer-position'));
    if(Array.isArray(last) && last.length===2 && last.every(Number.isFinite)) {
      devicePosition=last;
      place='device';
    }
  }
} catch {}
let request = 0;
const labels = ['الفجر','الشروق','الظهر','العصر','المغرب','العشاء'];
export function dailySchedule(now, zone, lat, lon, offset=0) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:zone,year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now).map(p=>[p.type,p.value]));
  const midnight = Date.UTC(+parts.year,+parts.month-1,+parts.day+offset);
  const instants = date => prayerTimes(date,lat,lon).map(t => date+Math.round(t)*60000);
  const times=instants(midnight);
  let next=times.findIndex((t,i)=>i!==1 && t>now.getTime());
  const tomorrow=next<0;
  if(tomorrow) next=0;
  const at=tomorrow ? instants(midnight+86400000)[0] : times[next];
  const format=(locale,options)=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',...options}).format(midnight);
  const day=format('ar-EG',{dateStyle:'full'});
  const hijri=format('ar-EG-u-ca-islamic-umalqura',{year:'numeric',month:'long',day:'numeric'});
  return {day,hijri,times,next,tomorrow,at};
}
function skyline() {
  const tower = (x,y)=>`<g transform="translate(${x} ${y})"><path d="M-6 170V45l-4-7h5V23l-2-4L0 0l7 19-2 4v15h5l-4 7v125Z"/><path stroke="#c9a354" d="M-9 38H9M0 0v-7M-6 20H6"/><path fill="#e9bd64" d="M-1 34v-7h2v7z"/></g>`;
  return `<svg class="pt-sky" aria-hidden="true" viewBox="0 0 460 184">
    <defs><radialGradient id="pt-glow"><stop stop-color="#e0b85d" stop-opacity=".51"/><stop offset="1" stop-color="#caaa51" stop-opacity="0"/></radialGradient></defs>
    <circle cx="166" cy="140" r="150" fill="url(#pt-glow)"/>
    <g fill="#fce098"><path d="M93 22a22 22 0 1 0 26 29A22 22 0 0 1 93 22Z"/>
    ${[ [25,72],[134,27],[218,48],[294,22],[347,86],[85,95],[264,70],[383,43] ].map(([x,y])=>`<path transform="translate(${x} ${y})" d="M0-5 1-1 4 0 1 1 0 5-1 1-4 0-1-1Z"/>`).join('')}</g>
    <path fill="#225443" d="M0 118l56 21 50-10 54 21 67-27 67 19 48-35 70 42 48-5v50H0Z"/>
    <g fill="#103d34">${tower(60,41)}${tower(249,57)}${tower(324,88)}
    <path d="M0 141h32q-2-17 17-23 17 7 18 23h19q0-25 28-35 28 10 28 35h48q4-23 31-29 21 9 23 29h27q2-18 17-22 19 8 19 22h25v43H0Z"/></g>
    <g fill="#082f28"><path d="M0 162h72v-18h33v-24h14c-14-38 31-47 47-65 16 18 61 27 47 65h12v24h39v18h60v22H0Z"/>
    <path d="M166 56V41m-50 79h100m-111 5h120" stroke="#d3ab57" stroke-width="1.5"/>
    <path fill="#eac677" d="M165 34a6 6 0 1 0 7 7 6 6 0 0 1-7-7"/>
    ${Array.from({length:7},(_,i)=>`<path fill="#e2bf70" opacity=".78" transform="translate(${116+i*16} 136)" d="M0 18V6Q0 2 3 0Q6 2 6 6V18Z"/>`).join('')}</g></svg>`;
}
function symbol(i) {
  const paths=[
    'M3 17h18M6 21h12M7 14a5 5 0 0 1 10 0M12 3v4M4 7l2 2m14-2-2 2',
    'M2 18h20M5 21h14M6 15a6 6 0 0 1 12 0M12 7V1m-3 3 3-3 3 3M2 9l2 2m18-2-2 2',
    'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
    'M3 19h18M2 15h20M6 12a6 6 0 0 1 12 0M12 1v2M3 5l2 2m16-2-2 2',
    'M2 18h20M6 21h12M6 15a6 6 0 0 1 12 0M12 1v6M9 4l3 3 3-3M2 9l2 2m18-2-2 2',
    'M20 15a9 9 0 0 1-11-12 9.5 9.5 0 1 0 11 12ZM17 2v6m-3-3h6'
  ];
  return `<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[i]}"/></svg>`;
}
export function prayerLocation() {
  const device=place==='device';
  const [lat,lon]=device?devicePosition:cities[place];
  const zone=device?Intl.DateTimeFormat().resolvedOptions().timeZone:'Africa/Cairo';
  return {lat,lon,zone,device,name:device?'موقعي الحالي':place};
}
function scheduleHTML(offset,home) {
  const {lat,lon,zone,name}=prayerLocation();
  const clock=new Intl.DateTimeFormat('ar-EG',{timeZone:zone,hour:'numeric',minute:'2-digit'});
  const {day,hijri,times,next,tomorrow,at}=dailySchedule(new Date(),zone,lat,lon,offset);
  const upcoming=!offset && Number.isFinite(at);
  const remaining=Math.max(0,Math.ceil((at-Date.now())/60000));
  const countdown=[Math.floor(remaining/60),remaining%60].map(x=>x.toLocaleString('ar-EG',{minimumIntegerDigits:2})).join(':');
  return `<article class="pt-card">
    <div class="pt-heading">
      ${skyline()}
      <div class="pt-info">
        <span class="pt-location">${name} · ${upcoming?'الصلاة القادمة':'مواقيت الصلاة'}</span>
        ${upcoming?`<div class="pt-next"><strong>${labels[next]}${tomorrow?' غدًا':''}</strong> ${clock.format(at)}</div><div class="pt-left">الوقت المتبقي <bdi dir="ltr">${countdown}</bdi></div>`:''}
        <div class="pt-date"><b>${hijri}</b><span>${day}</span></div>
      </div>
    </div>
    <div class="pt-grid">${times.map((time,i)=>`<div class="${upcoming && !tomorrow && next===i?'pt-active':''}">${symbol(i)}<span>${labels[i]}</span><strong>${Number.isFinite(time)?clock.format(time):'غير متاح'}</strong></div>`).join('')}</div>
    ${home?'<a href="#prayer">كل المواقيت وتغيير المدينة ←</a>':'<small>الحساب بالطريقة المصرية والعصر بظلّ المثل. قد تختلف المواقيت دقائق عن تقويم المسجد، وتاريخ أم القرى عن الرؤية المحلية.</small>'}
  </article>`;

}
function watchSchedule(el,draw) {
  draw();
  const tick=()=>{
    if(el.isConnected) draw();
    else {clearInterval(timer);document.removeEventListener('visibilitychange',tick);}
  };
  const timer=setInterval(tick,15000);
  document.addEventListener('visibilitychange',tick);
}
export function bindDailyPrayer() {
  const el=document.querySelector('#daily-prayer');
  if(el) watchSchedule(el,()=>{
    const html=scheduleHTML(0,true);
    if (el.dataset.minute!==String(Math.floor(Date.now()/60000))) {
      el.innerHTML=html;
      el.dataset.minute=String(Math.floor(Date.now()/60000));
    }
  });
}
export function prayerView() {
  return `<section class="prayers"><div class="pt-title"><h1>مواقيت الصلاة</h1>
    <div class="place-controls"><label>المدينة <select id="city">${Object.keys(cities).map(name => '<option>'+name+'</option>').join('')}<option value="device" hidden>موقعي الحالي</option></select></label>
    <button class="secondary" id="locate">تحديد موقعي</button></div></div>
    <p id="geo-status" role="status"></p>
    <div class="pt-nav"><button data-step="-1">→ السابق</button><button data-step="0">اليوم</button><button data-step="1">التالي ←</button></div>
    <div id="schedule"></div></section>`;
}
export function bindPrayer() {
  const city=document.querySelector('#city');
  const status=document.querySelector('#geo-status');
  const el=document.querySelector('#schedule');
  city.value=place;
  let offset=0;
  function draw() {
    el.innerHTML=scheduleHTML(offset,false);
    document.querySelector('.pt-nav [data-step="0"]').disabled=offset===0;
  }
  document.querySelectorAll('.pt-nav button').forEach(b=>b.onclick=()=>{
    const step=Number(b.dataset.step);
    offset=step?offset+step:0;
    draw();
  });
  watchSchedule(el,draw);
  city.onchange=()=>{
    request++;
    place=city.value;
    status.textContent='';
    try { localStorage.setItem('prayer-city',place);localStorage.removeItem('prayer-position'); } catch { status.textContent='تعذّر حفظ المدينة على هذا الجهاز.'; }
    window.dispatchEvent(new Event('prayer-location'));
    draw();
  };
  document.querySelector('#locate').onclick = () => {
    if (!navigator.geolocation) { status.textContent='تحديد الموقع غير متاح. اختر مدينتك من القائمة.'; return; }
    const id = ++request;
    status.textContent='جارٍ تحديد موقعك…';
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (!city.isConnected || id !== request) return;
      devicePosition=[coords.latitude,coords.longitude]; place='device'; city.value=place;
      try {
        if(navigator.userAgent.includes('SadaqaAndroid/1')) {
          localStorage.setItem('prayer-position',JSON.stringify(devicePosition));
          localStorage.setItem('prayer-city','device');
        }
      } catch {}
      window.dispatchEvent(new Event('prayer-location'));
      status.textContent='تُعرض المواقيت بالمنطقة الزمنية المضبوطة على جهازك.'; draw();
    }, () => { if(city.isConnected && id===request) status.textContent='تعذّر تحديد موقعك. يمكنك اختيار المدينة يدويًا.'; }, {timeout:12000,maximumAge:300000});
  };
}

export function qiblaView() {
  return `<section class="page-heading"><h1>اتجاه القبلة</h1></section>
    <section class="content-card live-compass">
    <label>الموقع <select id="q-city">${Object.keys(cities).map(name => '<option>'+name+'</option>').join('')}<option value="device" hidden>موقعي الحالي</option></select></label>
    <div class="compass" aria-hidden="true"><i id="needle">↑</i></div>
    <strong id="angle"></strong><p id="guidance"></p>
    <button class="primary" id="start-compass">تشغيل البوصلة الحية</button>
    <p id="sensor-status" role="status"></p><small id="position-status" role="status"></small></section>`;
}

export function bindQibla() {
  const city = document.querySelector('#q-city');
  const needle = document.querySelector('#needle');
  const sensor = document.querySelector('#sensor-status');
  const position = document.querySelector('#position-status');
  const activate = document.querySelector('#start-compass');
  let coords = place === 'device' ? devicePosition : cities[place];
  city.value = place;
  let heading = null;
  let watch = null;
  let generation = 0;
  let timeout;
  let closed = false;

  function draw() {
    const target = bearing(...coords);
    const rotation = (window.screen.orientation?.angle ?? window.orientation ?? 0);
    const offset = heading === null ? target : target - heading - rotation;
    needle.style.transform = 'rotate(' + offset + 'deg)';
    document.querySelector('#angle').textContent = target.toLocaleString('ar-EG',{maximumFractionDigits:1}) + '° من الشمال الحقيقي';
    document.querySelector('#guidance').textContent = heading === null
      ? 'للقراءة اليدوية، وجّه أعلى الشاشة نحو الشمال الحقيقي.'
      : Math.abs(((offset % 360 + 540) % 360) - 180) <= 5
        ? 'أعلى الهاتف يشير إلى القبلة تقريبًا.'
        : 'امسك الهاتف أفقيًا ولفّه حتى يشير السهم إلى أعلى الشاشة.';
  }
  function onDirection(event) {
    const compass = event.webkitCompassHeading;
    const absolute = event.absolute || event.type === 'deviceorientationabsolute';
    const next = Number.isFinite(compass) && compass >= 0 ? compass
      : absolute && Number.isFinite(event.alpha) ? 360 - event.alpha : null;
    if (next === null || !city.isConnected) return;
    heading = next;
    clearTimeout(timeout);
    sensor.textContent = 'البوصلة تعمل · الدقة تعتمد على حساس الهاتف ومعايرته.';
    draw();
  }
  function stopLocation() {
    generation++;
    if (watch !== null) navigator.geolocation.clearWatch(watch);
    watch = null;
  }
  function followLocation() {
    stopLocation();
    if (!navigator.geolocation) return;
    const current = generation;
    position.textContent = 'جارٍ تحديد موقعك…';
    watch = navigator.geolocation.watchPosition(({coords:fix}) => {
      if (current !== generation || !city.isConnected) return;
      coords = [fix.latitude, fix.longitude];
      city.value = 'device';
      position.textContent = 'الاتجاه محسوب من موقع جهازك.';
      draw();
    }, () => {
      if (current === generation && city.isConnected) position.textContent = 'تعذّر تحديث الموقع. الاتجاه محسوب للموقع المعروض.';
    }, {enableHighAccuracy:true, maximumAge:5000, timeout:15000});
  }
  city.onchange = () => {
    stopLocation();
    coords = cities[city.value] || coords;
    position.textContent = '';
    draw();
  };
  activate.onclick = async () => {
    clearTimeout(timeout);
    const orientation = window.DeviceOrientationEvent;
    try {
      const permission = orientation?.requestPermission?.();
      followLocation();
      if (permission && await permission !== 'granted') {
        sensor.textContent = 'لم يُسمح باستخدام البوصلة. يمكنك استخدام الاتجاه بالدرجات.';
        return;
      }
      if (closed) return;
      sensor.textContent = 'في انتظار قراءة البوصلة…';
      window.addEventListener('deviceorientationabsolute', onDirection);
      window.addEventListener('deviceorientation', onDirection);
      timeout = setTimeout(() => {
        if (heading === null) sensor.textContent = 'لم تصل قراءة للبوصلة. جرّب هاتفًا يدعمها وافتح الصفحة عبر HTTPS.';
      }, 4000);
    } catch {
      sensor.textContent = 'تعذّر تشغيل حساس الاتجاه. استخدم القراءة اليدوية.';
    }
  };
  window.addEventListener('hashchange', () => {
    closed = true;
    stopLocation();
    clearTimeout(timeout);
    window.removeEventListener('deviceorientationabsolute', onDirection);
    window.removeEventListener('deviceorientation', onDirection);
  }, {once:true});
  draw();
}
