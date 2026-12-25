import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const project = fileURLToPath(new URL('../',import.meta.url));
const dest = join(project,'public');
const [source = process.env.QURANTRACK_ASSETS, notices, fontDir] = process.argv.slice(2);
if (!source) throw Error('Usage: npm run assets -- <authorized HTTPS base or folder> [extra-credits.txt] [extracted WOFF2 folder]');
const remote = /^[a-z]+:\/\//i.test(source) ? new URL(source) : null;
if (remote) {
  if (remote.protocol !== 'https:' || remote.username || remote.password || remote.search || remote.hash) throw Error('Use a plain HTTPS directory without credentials or query parameters');
  if (!remote.pathname.endsWith('/')) remote.pathname += '/';
}
const parts = ['reader-notices.txt','fonts','quran-data'];
if (parts.some(p=>existsSync(join(dest,p)))) throw Error('Existing reader files: refusing to overwrite. Run npm run check for an existing pack.');
function local(path) {
  const s=statSync(path);
  if (!s.isFile() || s.size>1048576) throw Error('Expected a regular file up to 1 MiB');
  return readFileSync(path);
}
const bundled=join(project,'READER-NOTICES.md');
const adjacent=!remote && resolve(source,'reader-notices.txt');
const note=local(notices || (adjacent && existsSync(adjacent) ? adjacent : bundled));
if (!new TextDecoder('utf-8',{fatal:true}).decode(note).trim() || note.includes(0)) throw Error('Provide the original notices as UTF-8 text');
const sha = buf=>createHash('sha256').update(buf).digest('hex');
const fonts = new Map();
if (fontDir) {
  for (const file of readdirSync(fontDir,{recursive:true})) {
    if (!/\.woff2$/i.test(file)) continue;
    const path=join(fontDir,file);
    fonts.set(sha(local(path)),path);
  }
}
async function get(path,expected) {
  if (fontDir && path.startsWith('fonts/')) {
    if (!fonts.has(expected)) throw Error(`Missing exact font for ${path}`);
    return local(fonts.get(expected));
  }
  if (!remote) return local(resolve(source,path));
  const res=await fetch(new URL(path,remote),{redirect:'error',signal:AbortSignal.timeout(30000)});
  if (!res.ok) throw Error(`HTTP ${res.status} for ${path}`);
  const chunks=[]; let size=0;
  for await (const chunk of res.body) {
    size+=chunk.length;
    if (size>1048576) throw Error(`Oversized response for ${path}`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const stage=mkdtempSync(join(project,'.reader-stage-'));
try {
  writeFileSync(join(stage,parts[0]),note);
  const manifest=JSON.parse(readFileSync(join(project,'scripts/reader-hashes.json'),'utf8'));
  for (const [path,expected] of Object.entries(manifest)) {
    if (!/^(fonts\/qpc\/QCF_P\d{3}\.woff2|quran-data\/v1\/(surahs|(?:pages|surahs)\/\d{3})\.json)$/.test(path)) throw Error('Invalid manifest path');
    const bytes=await get(path,expected);
    if (sha(bytes)!==expected) throw Error(`Unexpected bytes: ${path}`);
    mkdirSync(dirname(join(stage,path)),{recursive:true});
    writeFileSync(join(stage,path),bytes);
  }
  execFileSync(process.execPath,[join(project,'scripts/assets.mjs'),stage],{stdio:'inherit'});
  const moved=[];
  try {
    for (const p of parts) {
      if (existsSync(join(dest,p))) throw Error('Reader destination changed');
      renameSync(join(stage,p),join(dest,p)); moved.push(p);
    }
  } catch (err) {
    for (const p of moved.reverse()) renameSync(join(dest,p),join(stage,p));
    throw err;
  }

} finally { rmSync(stage,{recursive:true,force:true}); }
