import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validateQuran} from './data.js';

export const TANZIL_TEXT_URL = 'https://tanzil.net/pub/download/index.php?quranType=uthmani&outType=xml&marks=true&sajdah=true&rub=true&agree=true';
export const TANZIL_META_URL = 'https://tanzil.net/res/text/metadata/quran-data.xml';
export const OUTPUT_FILE = 'quran-uthmani-tanzil-v1.1-marks.json';

function decodeXml(s) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function buildQuranFromTanzilXml(xmlRaw, dataXmlRaw) {
  const surasMeta = [...dataXmlRaw.matchAll(/<sura\s+([^/>]+)\/>/g)].map(m => {
    const attrs = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(a => [a[1], decodeXml(a[2])]));
    return {
      index: Number(attrs.index),
      ayas: Number(attrs.ayas),
      name: attrs.name,
      type: attrs.type
    };
  });
  const pages = [...dataXmlRaw.matchAll(/<page\s+([^/>]+)\/>/g)].map(m => {
    const attrs = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(a => [a[1], a[2]]));
    return { index: Number(attrs.index), sura: Number(attrs.sura), aya: Number(attrs.aya) };
  });
  const juzs = [...dataXmlRaw.matchAll(/<juz\s+([^/>]+)\/>/g)].map(m => {
    const attrs = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(a => [a[1], a[2]]));
    return { index: Number(attrs.index), sura: Number(attrs.sura), aya: Number(attrs.aya) };
  });

  if (surasMeta.length !== 114 || pages.length !== 604 || juzs.length !== 30) {
    throw new Error(`Invalid Tanzil metadata counts: suras=${surasMeta.length}, pages=${pages.length}, juzs=${juzs.length}`);
  }

  function findBoundary(list, sura, aya) {
    let current = 1;
    for (const item of list) {
      if (sura > item.sura || (sura === item.sura && aya >= item.aya)) current = item.index;
      else break;
    }
    return current;
  }

  const xmlSuras = [];
  for (const sm of xmlRaw.matchAll(/<sura\s+index="(\d+)"\s+name="([^"]+)">([\s\S]*?)<\/sura>/g)) {
    const index = Number(sm[1]);
    const ayas = [];
    for (const am of sm[3].matchAll(/<aya\s+([^/>]+)\/>/g)) {
      const attrs = Object.fromEntries([...am[1].matchAll(/(\w+)="([^"]*)"/g)].map(a => [a[1], decodeXml(a[2])]));
      ayas.push({
        index: Number(attrs.index),
        text: attrs.text,
        bismillah: attrs.bismillah ?? null
      });
    }
    xmlSuras.push({ index, ayas });
  }

  if (xmlSuras.length !== 114) {
    throw new Error(`Invalid Tanzil text surah count: ${xmlSuras.length}`);
  }

  const dataset = xmlSuras.map((xs, i) => {
    const meta = surasMeta[i];
    if (xs.index !== meta.index || xs.ayas.length !== meta.ayas) {
      throw new Error(`Surah ${meta.index} mismatch between text and metadata`);
    }
    return {
      number: meta.index,
      name: meta.name,
      revelationType: meta.type,
      ayahs: xs.ayas.map(xa => ({
        numberInSurah: xa.index,
        text: xa.bismillah ? `${xa.bismillah} ${xa.text}` : xa.text,
        page: findBoundary(pages, meta.index, xa.index),
        juz: findBoundary(juzs, meta.index, xa.index)
      }))
    };
  });

  if (!validateQuran(dataset)) {
    throw new Error('Generated dataset failed validateQuran()');
  }
  return dataset;
}

if (process.argv[1] && import.meta.url === new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`).href) {
  const xmlPath = process.argv[2];
  const metaPath = process.argv[3];
  let xmlRaw;
  let dataXmlRaw;
  if (xmlPath && metaPath) {
    [xmlRaw, dataXmlRaw] = await Promise.all([readFile(xmlPath, 'utf8'), readFile(metaPath, 'utf8')]);
  } else {
    const [r1, r2] = await Promise.all([fetch(TANZIL_TEXT_URL), fetch(TANZIL_META_URL)]);
    if (!r1.ok || !r2.ok) throw new Error('Failed to fetch official Tanzil sources');
    [xmlRaw, dataXmlRaw] = await Promise.all([r1.text(), r2.text()]);
  }
  const dataset = buildQuranFromTanzilXml(xmlRaw, dataXmlRaw);
  const json = JSON.stringify(dataset);
  await writeFile(OUTPUT_FILE, json, 'utf8');
  const sha256 = createHash('sha256').update(json, 'utf8').digest('hex');
  console.log(`Wrote ${OUTPUT_FILE} (${Buffer.byteLength(json, 'utf8')} bytes), SHA-256: ${sha256}`);
}
