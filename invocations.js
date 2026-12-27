// Original, unmodified devotional recordings. Public Domain Mark in each archive record.
// https://archive.org/details/20240308_20240308_0009 (001)
// https://archive.org/details/20230916_20230916_1546 (008)
// https://archive.org/details/20240309_20240309_1720 (002)
// Spoken qunut: https://archive.org/details/5-1444_20230327_1700
// https://archive.org/details/20240310_20240310_1328 (002)
// https://archive.org/details/20230916_20230916_1519 (015, 023)
export const prayersAudio=[
  ['ibtihal-tobar.mp3','نصر الدين طوبار','يا من آمنت يونس في بطن الحوت'],
  ['ibtihal-ramadan.mp3','حسن قاسم','ابتهال فجر ٢٧ رمضان من الجامع الأزهر'],
  ['ibtihal-qadr.mp3','حسن قاسم','نفحات رمضانية · ليلة القدر'],
  ['ibtihal-husseini.mp3','علي الحسيني','العجز لي والملك لك'],
  ['ibtihal-toukhi.mp3','محمد الطوخي','يا رب إن عجز الطبيب فداوني'],
  ['ibtihal-basatini.mp3','عبد التواب البساتيني','يا رب زدني مع الإيمان إيمانًا'],
  // https://archive.org/details/27-1440 and https://archive.org/details/h_538
  ['dua-sudais.mp3','عبد الرحمن السديس','دعاء القنوت · ليلة ٢٧ رمضان ١٤٤٠'],
  ['dua-huthaify.mp3','أحمد الحذيفي','دعاء القنوت'],
  ['dua-budair.mp3','صلاح البدير','دعاء القنوت · رمضان ١٤٤٤'],
];
const local = navigator.userAgent.includes('SadaqaAndroid/1');
const storage = ()=>caches.open('invocations-v1-'+new URL('./',document.baseURI).href);
let lastBlob;
export function mountInvocations(root,play,toast) {
  root.innerHTML=`<details class="listen-extra">
    <summary>الابتهالات والأدعية · ٩ تسجيلات</summary>
    <div class="inv-tabs"><button data-view="all" aria-pressed="true">الكل</button><button data-view="ramadan">رمضان</button><button data-view="saved">المحفوظ</button></div>
    <div class="listen-list"></div>
    <label class="add-invocation">＋ إضافة تسجيلات من جهازك<input type="file" accept="audio/*" multiple hidden></label>
    <small>تُحفظ ملفاتك على هذا الجهاز فقط وتُشغّل بصوتها الأصلي دون تعديل.</small>
    <div class="listen-list personal"></div>
    <button class="eid-play">استمع لتكبيرات العيد</button>
  </details>`;
  const list=root.querySelector('.listen-list');
  const personal=root.querySelector('.personal');
  function card(parent,title,subtitle,onPlay) {
    const row=document.createElement('div');
    row.className='inv-item';
    row.innerHTML='<strong></strong><small></small><div><button>استماع</button><button>تحميل</button></div>';
    row.querySelector('strong').textContent=title;
    row.querySelector('small').textContent=subtitle;
    row.querySelector('button').onclick=onPlay;
    parent.append(row);
    return row.querySelector('button:last-child');
  }
  let view='all';
  const filter=()=>{
    for(const el of list.children)el.hidden=(view==='saved' && el.dataset.saved!=='true') || (view==='ramadan' && el.dataset.ramadan!=='true');
    root.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
    root.querySelector('.inv-none').hidden=!!list.querySelector('.inv-item:not([hidden])');
  };
  list.insertAdjacentHTML('afterend','<p class="inv-none" hidden>لم تحفظ أي تسجيل بعد.</p>');
  root.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;filter();});
  async function playBlob(response,label) {
    if(!response)return toast('التسجيل غير متاح على الجهاز.');
    const previous=lastBlob;
    lastBlob=URL.createObjectURL(await response.blob());
    play(lastBlob,label,'مكتبتي');
    if(previous) URL.revokeObjectURL(previous);
  }
  for(const [file,sheikh,title] of prayersAudio) {
    const src='./'+file;
    const btn=card(list,sheikh,title,async()=>{
      if(!local) {
        const cached=await storage().then(c=>c.match(src)).catch(()=>null);
        if(cached) return playBlob(cached,sheikh+' · '+title);
        if(!navigator.onLine)return toast('حمّل التسجيل أولًا عند الاتصال.');
      }
      play(src,title,sheikh);
    });
    const row=btn.closest('.inv-item');
    row.dataset.ramadan=String(title.includes('رمضان'));
    async function refresh(){
      const ready=local || await storage().then(c=>c.match(src)).catch(()=>false);
      btn.textContent=local?'متاح بدون إنترنت':ready?'إزالة التحميل':'تحميل';
      btn.disabled=local;
      row.dataset.saved=String(!!ready);
      filter();
    }
    refresh();
    btn.onclick=async()=>{
      btn.disabled=true;
      try{
        const c=await storage();
        if(await c.match(src)){
          if(confirm('إزالة تحميل التسجيل من الجهاز؟'))await c.delete(src);
        }else{
          btn.textContent='جارٍ التحميل…';
          const res=await fetch(src);
          if(res.status!==200||!res.headers.get('content-type')?.startsWith('audio/'))throw Error();
          const size=Number(res.headers.get('content-length'));
          const blob=await res.blob();
          if(!blob.size || (size && size!==blob.size))throw Error();
          await c.put(src,new Response(blob));
          toast('تم الحفظ للاستماع بدون إنترنت');
        }
      }catch{toast('تعذّر الحفظ. راجع الاتصال والمساحة المتاحة.');}
      finally{await refresh();}
    };
  }
  async function showPersonal(){
    const c=await storage();
    personal.replaceChildren();
    for(const req of await c.keys()){
      if(!new URL(req.url).pathname.includes('/my-ibtihalat/'))continue;
      const label=decodeURIComponent(req.url.split('/').pop());
      const btn=card(personal,label,'على جهازك',async()=>playBlob(await c.match(req),label));
      btn.textContent='إزالة';
      btn.onclick=async()=>{if(confirm('إزالة التسجيل من مكتبة التطبيق فقط؟')){await c.delete(req);await showPersonal();}};
    }
  }
  showPersonal().catch(()=>{});
  root.querySelector('input').onchange=async e=>{
    try{
      const c=await storage();
      for(const file of e.target.files){
        if(!file.type.startsWith('audio/')||!file.size)continue;
        const id=Date.now()+'-'+Math.random().toString(36).slice(2);
        await c.put('./my-ibtihalat/'+id+'/'+encodeURIComponent(file.name),new Response(file));
      }
      await showPersonal();
    }catch{toast('تعذّرت إضافة التسجيل. راجع المساحة المتاحة.');}
    e.target.value='';
  };
  root.querySelector('.eid-play').onclick=()=>play('./eid-takbir.mp3','تكبيرات العيد','الحرم المكي');
}
