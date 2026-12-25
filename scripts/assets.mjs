import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] ? process.argv[2]+'/' : fileURLToPath(new URL('../public/',import.meta.url));
import { existsSync } from "node:fs";
if (!existsSync(root+"quran-data/v1/surahs.json") || !existsSync(root+"fonts/qpc/QCF_P001.woff2")) throw Error("Reader pack required. Run npm run assets with an authorized source and notices. See README.md.");
if (!readFileSync(root+'reader-notices.txt','utf8').trim()) throw Error('Missing reader notices');
const hash = createHash('sha256');
function read(path) {
  const data = readFileSync(root+path);
  hash.update(path).update(data);
  return data;
}
const data = path => JSON.parse(read(`quran-data/v1/${path}.json`));
const num = i => String(i).padStart(3,'0');
if(data('surahs').data.length !== 114) throw Error('Incomplete surah index');
for(let i=1;i<=114;i++) if(data('surahs/'+num(i)).data.number !== i) throw Error(`Bad surah ${i}`);
for(let i=1;i<=604;i++) {
  const page = data('pages/'+num(i));
  if(page.page_number!==i || !page.lines?.length) throw Error(`Bad page ${i}`);
  if(read(`fonts/qpc/QCF_P${num(i)}.woff2`).toString('ascii',0,4)!=='wOF2') throw Error(`Bad font ${i}`);
}
const digest = hash.digest('hex');
if(digest !== readFileSync(new URL('./assets.sha256',import.meta.url),'utf8').trim()) throw Error(`Reference pack mismatch: ${digest}`);
console.log('Verified 1,323 reference files against the pack checksum.');
