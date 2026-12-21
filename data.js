import {extraAzkar} from './extra-azkar.js';
export const names=['خالد شحاتة ابراهيم','حسن الشافعي','شحاتة ابراهيم','زينات عطية','نجية محمد'];
export const duas=[
{topic:"خير الدنيا والآخرة",text:'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',source:'البقرة: ٢٠١',surah:2,ayah:201,label:'خير الدنيا والآخرة'},
{topic:"للأهل ولمن رحلوا",text:'رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ',source:'إبراهيم: ٤١',surah:14,ayah:41,label:'الدعاء للوالدين'},
{topic:"للأهل ولمن رحلوا",text:'رَبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا',source:'الإسراء: ٢٤',surah:17,ayah:24,label:'الرحمة بالوالدين'},
{topic:"الهداية والعلم",text:'رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً إِنَّكَ أَنتَ الْوَهَّابُ',source:'آل عمران: ٨',surah:3,ayah:8,label:'الثبات والهداية'},
{topic:"الفرج والصبر",text:'رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي',source:'طه: ٢٥–٢٦',surah:20,ayah:25,label:'التيسير وراحة القلب'},
{topic:"للأهل ولمن رحلوا",text:'اللهم اغفر لهم وارحمهم، ونوّر قبورهم، واجمعنا بهم في جنات النعيم.',source:'دعاء عام، وليس نصًّا منسوبًا إلى حديث',label:'لمن سبقونا'},
{"topic":"المغفرة والتوبة","label":"دعاء آدم وحواء","text":"ربنا ظلمنا أنفسنا وإن لم تغفر لنا وترحمنا لنكونن من الخاسرين","source":"الأعراف، الآية ٢٣","surah":7,"ayah":23},
{"topic":"المغفرة والتوبة","label":"طلب الرحمة","text":"رب اغفر وارحم وأنت خير الراحمين","source":"المؤمنون، الآية ١١٨","surah":23,"ayah":118},
{"topic":"المغفرة والتوبة","label":"مغفرة الذنوب","text":"ربنا آمنا فاغفر لنا وارحمنا وأنت خير الراحمين","source":"المؤمنون، الآية ١٠٩","surah":23,"ayah":109},
{"topic":"المغفرة والتوبة","label":"دعاء موسى","text":"رب إني ظلمت نفسي فاغفر لي","source":"القصص، الآية ١٦","surah":28,"ayah":16},
{"topic":"المغفرة والتوبة","label":"طلب العفو","text":"اللهم إنك عفو تحب العفو فاعف عني","source":"جامع الترمذي: ٣٥١٣"},
{"topic":"للأهل ولمن رحلوا","label":"للأسرة والذرية","text":"ربنا هب لنا من أزواجنا وذرياتنا قرة أعين واجعلنا للمتقين إماما","source":"الفرقان، الآية ٧٤","surah":25,"ayah":74},
{"topic":"للأهل ولمن رحلوا","label":"للوالدين والمؤمنين","text":"رب اغفر لي ولوالدي ولمن دخل بيتي مؤمنا وللمؤمنين والمؤمنات","source":"نوح، الآية ٢٨","surah":71,"ayah":28},
{"topic":"للأهل ولمن رحلوا","label":"لمن سبقونا بالإيمان","text":"ربنا اغفر لنا ولإخواننا الذين سبقونا بالإيمان ولا تجعل في قلوبنا غلا للذين آمنوا ربنا إنك رؤوف رحيم","source":"الحشر، الآية ١٠","surah":59,"ayah":10},
{"topic":"للأهل ولمن رحلوا","label":"لصلاح الذرية","text":"رب هب لي من لدنك ذرية طيبة إنك سميع الدعاء","source":"آل عمران، الآية ٣٨","surah":3,"ayah":38},
{"topic":"للأهل ولمن رحلوا","label":"لإقامة الصلاة","text":"رب اجعلني مقيم الصلاة ومن ذريتي ربنا وتقبل دعاء","source":"إبراهيم، الآية ٤٠","surah":14,"ayah":40},
{"topic":"الفرج والصبر","label":"دعاء يونس","text":"لا إله إلا أنت سبحانك إني كنت من الظالمين","source":"الأنبياء، الآية ٨٧","surah":21,"ayah":87},
{"topic":"الفرج والصبر","label":"دعاء أيوب عند الضر","text":"أني مسني الضر وأنت أرحم الراحمين","source":"الأنبياء، الآية ٨٣","surah":21,"ayah":83},
{"topic":"الفرج والصبر","label":"سؤال الصبر","text":"ربنا أفرغ علينا صبرا وتوفنا مسلمين","source":"الأعراف، الآية ١٢٦","surah":7,"ayah":126},
{"topic":"الفرج والصبر","label":"النجاة من الظلم","text":"رب نجني من القوم الظالمين","source":"القصص، الآية ٢١","surah":28,"ayah":21},
{"topic":"الفرج والصبر","label":"الافتقار إلى الله","text":"رب إني لما أنزلت إلي من خير فقير","source":"القصص، الآية ٢٤","surah":28,"ayah":24},
{"topic":"الهداية والعلم","label":"زيادة العلم","text":"رب زدني علما","source":"طه، الآية ١١٤","surah":20,"ayah":114},
{"topic":"الهداية والعلم","label":"الرشد في الأمر","text":"ربنا آتنا من لدنك رحمة وهيئ لنا من أمرنا رشدا","source":"الكهف، الآية ١٠","surah":18,"ayah":10},
{"topic":"الهداية والعلم","label":"الهداية والسداد","text":"اللهم اهدني وسددني","source":"صحيح مسلم: ٢٧٢٥"},
{"topic":"الهداية والعلم","label":"العفاف والتقوى","text":"اللهم إني أسألك الهدى والتقى والعفاف والغنى","source":"صحيح مسلم: ٢٧٢١"},
{"topic":"الهداية والعلم","label":"اللحاق بالصالحين","text":"رب هب لي حكما وألحقني بالصالحين","source":"الشعراء، الآية ٨٣","surah":26,"ayah":83},
{"topic":"خير الدنيا والآخرة","label":"قبول العمل","text":"ربنا تقبل منا إنك أنت السميع العليم","source":"البقرة، الآية ١٢٧","surah":2,"ayah":127},
{"topic":"خير الدنيا والآخرة","label":"شكر النعمة","text":"رب أوزعني أن أشكر نعمتك التي أنعمت علي وعلى والدي وأن أعمل صالحا ترضاه وأدخلني برحمتك في عبادك الصالحين","source":"النمل، الآية ١٩","surah":27,"ayah":19},
{"topic":"خير الدنيا والآخرة","label":"الوقاية من النار","text":"ربنا اصرف عنا عذاب جهنم إن عذابها كان غراما","source":"الفرقان، الآية ٦٥","surah":25,"ayah":65},
{"topic":"خير الدنيا والآخرة","label":"سؤال الجنة","text":"رب ابن لي عندك بيتا في الجنة","source":"التحريم، الآية ١١","surah":66,"ayah":11},
{"topic":"خير الدنيا والآخرة","label":"تمام النور","text":"ربنا أتمم لنا نورنا واغفر لنا إنك على كل شيء قدير","source":"التحريم، الآية ٨","surah":66,"ayah":8}
];
export const azkar={
...extraAzkar,
'بعد الصلاة':[{text:'أَسْتَغْفِرُ اللَّهَ',target:3,source:'صحيح مسلم: ٥٩١'},{text:'اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',target:1,source:'صحيح مسلم: ٥٩١'},{text:'سُبْحَانَ اللَّهِ',target:33,source:'صحيح مسلم: ٥٩٧'},{text:'الْحَمْدُ لِلَّهِ',target:33,source:'صحيح مسلم: ٥٩٧'},{text:'اللَّهُ أَكْبَرُ',target:33,source:'صحيح مسلم: ٥٩٧'},{text:'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',target:1,source:'صحيح مسلم: ٥٩٧ — تمام المائة'}],
'أذكار يومية':[{text:'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',target:100,source:'صحيح البخاري: ٦٤٠٥'},{text:'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ',target:null,source:'صحيح البخاري: ٧٥٦٣ — دون عدد محدد هنا'}],
'قبل النوم':[{text:'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',target:1,source:'صحيح البخاري: ٦٣٢٤'},{text:'سُبْحَانَ اللَّهِ',target:33,source:'صحيح البخاري: ٥٣٦١'},{text:'الْحَمْدُ لِلَّهِ',target:33,source:'صحيح البخاري: ٥٣٦١'},{text:'اللَّهُ أَكْبَرُ',target:34,source:'صحيح البخاري: ٥٣٦١'}]};
export const QURAN_DATASET_FILE='quran-uthmani-tanzil-v1.1-marks.json';
export const QURAN_DATASET_SHA256='4e1939ed24ab3f1cdc920031eb0854e2db21593f914445ca934f2dcd22936640';
export const SURAH_AYAH_COUNTS=[7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
export function normalize(s){return s.normalize('NFKD').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ـ/g,'');}
export function validateQuran(data){
  try{
    if(!Array.isArray(data)||data.length!==114)return false;
    let total=0,prevPage=1,prevJuz=1;
    for(let i=0;i<114;i++){
      const s=data[i];
      if(!s||typeof s!=='object'||s.number!==i+1||typeof s.name!=='string'||!s.name.trim())return false;
      if(!Array.isArray(s.ayahs)||s.ayahs.length!==SURAH_AYAH_COUNTS[i])return false;
      for(let j=0;j<s.ayahs.length;j++){
        const a=s.ayahs[j];
        if(!a||typeof a!=='object'||a.numberInSurah!==j+1||typeof a.text!=='string'||!a.text.trim())return false;
        if(!Number.isInteger(a.page)||a.page<1||a.page>604||a.page<prevPage)return false;
        if(!Number.isInteger(a.juz)||a.juz<1||a.juz>30||a.juz<prevJuz)return false;
        prevPage=a.page;prevJuz=a.juz;total++;
      }
    }
    return total===6236;
  }catch{return false;}
}
const BISMILLAH_PREFIX=/^(ب[\u0650\u0651]{1,2}سْمِ\s+[ٱا]لل[\u064E\u0651]{1,2}هِ\s+[ٱا]لر[\u064E\u0651]{1,2}حْمَٰ?نِ\s+[ٱا]لر[\u064E\u0651]{1,2}حِيمِ)\s+([\s\S]+)$/;
export function splitBismillahDisplay(text,surahNumber,ayahNumber){
  const display=typeof text==='string'?text.replace(/^\uFEFF/,''):'';
  if(!display||surahNumber===1||surahNumber===9||ayahNumber!==1)return{bismillah:null,text:display};
  const match=BISMILLAH_PREFIX.exec(display);
  if(!match||!match[2].trim())return{bismillah:null,text:display};
  return{bismillah:match[1],text:match[2]};
}
export async function sha256Hex(buffer){
  const subtle=globalThis.crypto?.subtle;
  if(!subtle)throw Object.assign(new Error('Web Crypto unavailable'),{code:'CRYPTO_UNAVAILABLE'});
  const digest=await subtle.digest('SHA-256',buffer);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
async function verifyQuranBytes(bytes,{expectedSha256=QURAN_DATASET_SHA256,verifyDigest=sha256Hex}={}){
  if(!bytes||!bytes.byteLength)return null;
  const hash=await verifyDigest(bytes);
  if(hash!==expectedSha256)return null;
  const parsed=JSON.parse(new TextDecoder().decode(bytes));
  return validateQuran(parsed)?parsed:null;
}
export async function resolveQuranDataset({readCache,fetchBundled,writeCache,verifyDigest=sha256Hex,expectedSha256=QURAN_DATASET_SHA256,onStatus}={}){
  if(!verifyDigest)throw Object.assign(new Error('Web Crypto unavailable'),{code:'CRYPTO_UNAVAILABLE'});
  let cacheHadInvalid=false;
  try{
    const cachedBytes=await readCache?.();
    if(cachedBytes&&cachedBytes.byteLength){
      const chapters=await verifyQuranBytes(cachedBytes,{expectedSha256,verifyDigest});
      if(chapters)return{chapters,source:'cache',persisted:true};
      cacheHadInvalid=true;
    }
  }catch(error){
    if(error?.code==='CRYPTO_UNAVAILABLE'){
      throw Error('تعذّر التحقق الأمني من نص المصحف في هذا المتصفح. افتح التطبيق عبر HTTPS أو localhost ثم أعد المحاولة.');
    }
    cacheHadInvalid=true;
  }
  onStatus?.('جارٍ تجهيز المصحف الموثّق للقراءة دون إنترنت…');
  for(const bypassCache of cacheHadInvalid?[true]:[false,true]){
    try{
      const bytes=await fetchBundled?.({bypassCache});
      const chapters=await verifyQuranBytes(bytes,{expectedSha256,verifyDigest});
      if(chapters){
        let persisted=false;
        try{await writeCache?.(bytes);persisted=true;}catch{}
        return{chapters,source:'bundled',persisted};
      }
    }catch(error){
      if(error?.code==='CRYPTO_UNAVAILABLE'){
        throw Error('تعذّر التحقق الأمني من نص المصحف في هذا المتصفح. افتح التطبيق عبر HTTPS أو localhost ثم أعد المحاولة.');
      }
    }
  }
  throw Error('تعذّر تحميل أو توثيق نص المصحف. تحقّق من الاتصال وأعد المحاولة.');
}
