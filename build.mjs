import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {QURAN_DATASET_FILE, QURAN_DATASET_SHA256, validateQuran} from './data.js';

const quranBytes = await readFile(QURAN_DATASET_FILE);
const actualHash = createHash('sha256').update(quranBytes).digest('hex');
if (actualHash !== QURAN_DATASET_SHA256) {
  throw new Error(`Pinned Quran dataset checksum mismatch: expected ${QURAN_DATASET_SHA256}, got ${actualHash}`);
}
const quranParsed = JSON.parse(quranBytes.toString('utf8'));
if (!validateQuran(quranParsed)) {
  throw new Error(`Bundled Quran dataset ${QURAN_DATASET_FILE} failed validateQuran()`);
}

await mkdir('dist',{recursive:true});
const mediaFiles = ['grandfather-waqiah.m4a','grandfather-saffat.m4a','grandfather-ramadan.mp4','grandfather-recitation.mp3','grandfather-dua.mp3','grandfather-naml.mp3'];
const shellFiles = ['index.html','design-system.css','style.css','nav.css','hero.css','memorial.css','media-cards.css','player.css','recitations.css','ramadan-video.css','offline-center.css','app.js','audio-player.js','recitation-progress.js','recitation-share.js','ramadan-video.js','ramadan-share.js','data.js','icon.svg','icons.js','prayer.js','extra-azkar.js','offline-media.js','season.js','season-overrides.js','nav.js',QURAN_DATASET_FILE,'quran-uthmani-tanzil-v1.1-marks.LICENSE.txt','install.js','sw.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','hero-classic.webp','hero-classic-mobile.webp','hero-ramadan.webp','hero-ramadan-mobile.webp','recitations-card.webp','ramadan-card.webp','ramadan-video-poster.webp'];
const files = [...mediaFiles, ...shellFiles];
const version = createHash('sha256');
for (const file of files) {
  await copyFile(file, `dist/${file}`);
  if (shellFiles.includes(file)) version.update(file).update(await readFile(file));
}
const worker = await readFile('sw.js', 'utf8');
if (!worker.includes('development-53')) throw new Error('Expected development-53 placeholder in sw.js');
await writeFile('dist/sw.js', worker.replace('development-53', version.digest('hex')));
console.log('Built dist/ successfully');
