import { iconSvg } from './icons.js';
import { normalize } from './data.js';

const phrases = ['سُبْحَانَ اللَّهِ وَبِحَمْدِهِ','سُبْحَانَ اللَّهِ','الْحَمْدُ لِلَّهِ','اللَّهُ أَكْبَرُ','لَا إِلَهَ إِلَّا اللَّهُ','أَسْتَغْفِرُ اللَّهَ','لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ','اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ'];
const key = 'tasbih-v2';
const num = n => n.toLocaleString('ar-EG');
const valid = n => Number.isSafeInteger(n) && n >= 0;
const day = date => [date.getFullYear(),date.getMonth()+1,date.getDate()].join('-');
const offset = (now,n) => new Date(now.getFullYear(),now.getMonth(),now.getDate()-n,12);
export function parseGoal(text) {
  const value = text.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
  return /^\d{1,6}$/.test(value) && Number(value)>0 ? Number(value) : null;
}
export function restoreTasbih(raw,legacy=0) {
  const custom = Array.isArray(raw?.custom) ? raw.custom.filter(x=>typeof x==='string' && x.trim() && x.length<=160) : [];
  const items = [...phrases,...custom].map((_,i)=>{
    const row = raw?.items?.[i];
    const count = valid(row?.count) ? row.count : !i && valid(legacy) ? legacy : 0;
    return {count, undo:valid(row?.undo) ? Math.min(row.undo,count) : 0, goal:valid(row?.goal) ? row.goal : count ? 0 : 33,
      last:typeof row?.last==='string' ? row.last : ''};
  });
  const days = Object.fromEntries(Object.entries(raw?.days || {}).filter(([k,v])=>/^\d{4}-\d{1,2}-\d{1,2}$/.test(k) && valid(v)));
  return {custom, items, days, selected:valid(raw?.selected) && raw.selected<items.length ? raw.selected : 0,
    daily:valid(raw?.daily) && raw.daily ? raw.daily : 100, vibrate:raw?.vibrate===true};
}

export function changeCount(state,delta,now=new Date()) {
  const row = state.items[state.selected];
  const today = day(now);
  if (delta>0) {
    if ((row.goal && row.count>=row.goal) || row.count===Number.MAX_SAFE_INTEGER) return;
    row.count++;
    row.undo = row.last===today ? row.undo+1 : 1;
    row.last = today;
    state.days[today]=(state.days[today]||0)+1;
  } else if (row.undo && row.count && row.last===today && state.days[today]) {
    row.count--;
    row.undo--;
    state.days[today]--;
  }
}
export function statistics(days, now=new Date()) {
  const values=Array.from({length:30},(_,i)=>days[day(offset(now,i))]||0);
  const total = n=>values.slice(0,n).reduce((a,b)=>a+b,0);
  return {today:values[0], week:total(7), month:total(30), values:values.slice(0,7)};
}

function beads() {
  return Array.from({length:33},(_,i)=>`<circle transform="rotate(${i*360/33} 160 160)" cx="160" cy="14" r="9" fill="url(#tb-bead)"/>`).join('');
}
export function tasbihView() {
  return `<div class="tb">
    <div class="tb-top"><h1>${iconSvg('featureTasbih')} المسبحة الإلكترونية</h1>
      <button id="tb-vibrate" aria-pressed="false">اهتزاز <span></span></button></div>
    <div class="tb-layout">
      <section class="tb-main">
        <div class="tb-pick"><select id="tb-phrase" aria-label="اختر الذكر"></select><button id="tb-add">＋ ذكر جديد</button></div>
        <h2 id="tb-name"></h2>
        <button id="tb-count" aria-label="زيادة عداد التسبيح">
          <svg viewBox="0 0 320 320" aria-hidden="true">
            <defs><radialGradient id="tb-bead" cx="32%" cy="24%" r="80%"><stop stop-color="#fff3bd"/><stop offset=".42" stop-color="#e4be64"/><stop offset="1" stop-color="#916128"/></radialGradient></defs>
            <circle cx="160" cy="160" r="146" stroke="#b9954d" fill="none"/>
            <g id="tb-beads">${beads()}</g>
            <circle cx="160" cy="160" r="124" fill="none" stroke="#ffffff24" stroke-width="5"/>
            <circle id="tb-ring" cx="160" cy="160" r="124" fill="none" stroke="#ffda83" stroke-linecap="round" stroke-width="5" pathLength="100" transform="rotate(-90 160 160)"/>
          </svg>
          <span id="tb-hint"></span><strong></strong><span id="tb-left"></span>
        </button>
        <div class="tb-actions"><button id="tb-undo">تراجع عن عدّة</button><button id="reset-tasbih">${iconSvg('refresh')} تصفير العداد</button></div>
        <div class="tb-goals" role="group" aria-label="هدف الذكر">
          <button data-goal="33">٣٣</button><button data-goal="100">١٠٠</button><button data-goal="0">حرّ</button><button id="tb-custom">مخصّص</button>
        </div>
      </section>
      <div class="tb-side">
        <section><div class="tb-row"><h2>ورد اليوم</h2><button id="tb-daily">تعديل الهدف</button></div>
          <div class="tb-row"><span id="tb-total"></span><b id="tb-percent"></b></div>
          <progress aria-label="تقدّم الورد اليومي"></progress>
          <p id="tb-message" role="status"></p>
        </section>
        <section><h2>نشاطك</h2>
          <div class="tb-totals">${['اليوم','آخر ٧ أيام','آخر ٣٠ يومًا'].map(t=>`<div><strong></strong><span>${t}</span></div>`).join('')}</div>
          <h3>آخر ٧ أيام</h3><div id="tb-chart"></div>
        </section>
        <p id="tb-storage" role="status">يُحفظ تقدّمك على هذا الجهاز ويعمل بدون إنترنت.</p>
      </div>
    </div>
    <dialog id="tb-dialog" aria-labelledby="tb-title"><form>
      <h2 id="tb-title"></h2><input required aria-labelledby="tb-title" autocomplete="off">
      <p role="alert"></p><div class="tb-row"><button type="button" id="tb-cancel">إلغاء</button><button class="primary">حفظ</button></div>
    </form></dialog>
  </div>`;
}

let dispose;
export function bindTasbih({read,save}) {
  dispose?.();
  const root=document.querySelector('.tb');
  const $=selector=>root.querySelector(selector);
  const state=restoreTasbih(read(key,null), Number(read('tasbih',0)));
  const row=()=>state.items[state.selected];
  const select=$('#tb-phrase');
  const dialog=$('#tb-dialog');
  const input=$('#tb-dialog input');
  const counter=$('#tb-count');
  const buzz=$('#tb-vibrate');
  const reset=document.querySelector('#reset-dialog');
  const canBuzz=typeof navigator.vibrate==='function';
  buzz.hidden=!canBuzz;
  const labels=()=>[...phrases,...state.custom];
  function fillOptions() {
    select.replaceChildren(...labels().map((s,i)=>new Option(s,String(i))));
    select.value=String(state.selected);
  }
  let lastDay='';
  function render() {
    const {count,goal,last}=row();
    const now=new Date();
    lastDay=day(now);
    const stats=statistics(state.days,now);
    const done=goal>0 && count>=goal;
    const pct=goal ? Math.min(100,count/goal*100) : 0;
    $('#tb-name').textContent=labels()[state.selected];
    counter.disabled=done;
    counter.classList.toggle('tb-complete',done);
    const value=num(count);
    $('#tb-count strong').textContent=value;
    counter.style.setProperty('--digits',Math.max(3,value.length));
    counter.setAttribute('aria-label',done ? 'اكتمل الهدف' : 'زيادة العدّاد، العدد الحالي '+value);
    $('#tb-hint').textContent=done?'اكتمل الهدف ✓':goal?'من '+num(goal):'عدّ حرّ';
    $('#tb-left').textContent=done?'ابدأ جولة جديدة':count?'تابع التسبيح':'اضغط للتسبيح';
    $('#tb-ring').setAttribute('stroke-dasharray',pct+' 100');
    [...$('#tb-beads').children].forEach((el,i)=>el.style.opacity=i<(goal?Math.round(33*pct/100):count%33)?'1':'.36');
    $('#tb-undo').disabled=!row().undo || last!==lastDay || !stats.today;
    $('#reset-tasbih').disabled=!count;
    $('#reset-tasbih').lastChild.textContent=done?' جولة جديدة':' تصفير العداد';
    root.querySelectorAll('[data-goal]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.goal)===goal)));
    const custom=![0,33,100].includes(goal);
    $('#tb-custom').textContent=custom?num(goal)+' ✎':'مخصّص';
    $('#tb-custom').setAttribute('aria-pressed',String(custom));
    buzz.setAttribute('aria-pressed',String(state.vibrate));
    $('#tb-vibrate span').textContent=state.vibrate?'مفعّل':'متوقف';
    $('#tb-total').textContent=num(stats.today)+' من '+num(state.daily);
    $('#tb-percent').textContent=num(Math.min(100,Math.floor(100*stats.today/state.daily)))+'٪';
    $('progress').max=state.daily;
    $('progress').value=stats.today;
    $('#tb-message').textContent=stats.today>=state.daily?'أتممت ورد اليوم، تقبّل الله منك.':'باقي '+num(state.daily-stats.today)+' تسبيحة من مجموع الأذكار.';
    root.querySelectorAll('.tb-totals strong').forEach((el,i)=>el.textContent=num([stats.today,stats.week,stats.month][i]));
    const peak=Math.max(1,...stats.values);
    $('#tb-chart').innerHTML=stats.values.map((n,i)=>`<div><small>${num(n)}</small><i style="height:${Math.max(3,n/peak*74)}px"></i><span>${i?offset(now,i).toLocaleDateString('ar-EG',{weekday:'short'}):'اليوم'}</span></div>`).reverse().join('');
  }
  function commit() {
    if(!save(key,state)) $('#tb-storage').textContent='تعذّر الحفظ. التغييرات متاحة مؤقتًا فقط.';
    render();
  }
  function vibrate(pattern) {
    if (canBuzz && state.vibrate) {
      try { navigator.vibrate(pattern); } catch {}
    }
  }
  counter.onclick=()=>{
    changeCount(state,1);
    commit();
    vibrate(row().goal===row().count || state.days[lastDay]===state.daily ? [70,60,100] : 20);
  };
  $('#tb-undo').onclick=()=>{changeCount(state,-1);commit();};
  buzz.onclick=()=>{state.vibrate=!state.vibrate;commit();vibrate(30);};
  select.onchange=()=>{state.selected=Number(select.value);commit();};
  function setGoal(goal) {
    row().goal=goal;
    commit();
  }
  root.querySelectorAll('[data-goal]').forEach(b=>b.onclick=()=>setGoal(Number(b.dataset.goal)));
  $('#reset-tasbih').onclick=()=>reset.showModal();
  document.querySelector('#accept-reset').onclick=()=>{
    Object.assign(row(),{count:0,undo:0,last:''});
    reset.close();
    commit();
  };
  function promptFor(mode,title) {
    $('#tb-title').textContent=title;
    const add=mode==='add';
    input.inputMode=add?'text':'numeric';
    input.maxLength=add?160:6;
    input.value=add?'':String(mode==='daily'?state.daily:row().goal||'');
    $('#tb-dialog p').textContent='';
    dialog.showModal();
    input.select();
    $('#tb-dialog form').onsubmit=e=>{
      e.preventDefault();
      const value=input.value.trim().replace(/\s+/g,' ');
      const n=parseGoal(value);
      if (add) {
        if(!value) return $('#tb-dialog p').textContent='اكتب الذكر أولًا.';
        let index=labels().findIndex(t=>normalize(t)===normalize(value));
        if(index<0) {
          state.custom.push(value);
          index=state.items.push({count:0,undo:0,goal:33,last:''})-1;
        }
        state.selected=index;
        fillOptions();
      } else if (!n) return $('#tb-dialog p').textContent='أدخل عددًا من ١ إلى ٩٩٩٬٩٩٩.';
      else if(mode==='daily') state.daily=n;
      else row().goal=n;
      dialog.close();
      commit();
    };
  }
  $('#tb-add').onclick=()=>promptFor('add','إضافة ذكر جديد');
  $('#tb-custom').onclick=()=>promptFor('goal','هدف هذا الذكر');
  $('#tb-daily').onclick=()=>promptFor('daily','هدف الورد اليومي');
  $('#tb-cancel').onclick=()=>dialog.close();
  fillOptions();
  render();
  const checkDay=()=>{if(day(new Date())!==lastDay)render();};
  const timer=setInterval(checkDay,30000);
  document.addEventListener('visibilitychange',checkDay);
  dispose=()=>{
    clearInterval(timer);
    document.removeEventListener('visibilitychange',checkDay);
    window.removeEventListener('hashchange',dispose);
    document.querySelector('#accept-reset').onclick=null;
  };
  window.addEventListener('hashchange',dispose);
}
