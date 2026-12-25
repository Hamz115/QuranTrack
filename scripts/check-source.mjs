// Check the staged snapshot, not the worktree (which may contain private packs).
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const git=(...args)=>execFileSync('git',args);
const icons=new Set([
  '9e3a0b739b41665cb63f2d9671a0680a4058f3c798c2f416a91ffafd74695b84',
  'd6bde38cd4f176f2a8d3f601cf63b2eb4aa1d79de7d5c8ef8897d69167072ed5',
]);
const entries=git('ls-files','--stage','-z').toString().split('\0').filter(Boolean);
if(!entries.length) throw Error('No tracked files');
for(const entry of entries){
  const [meta,path]=entry.split('\t');
  const [mode,oid,stage]=meta.split(' ');
  if(!/^100(644|755)$/.test(mode)||stage!=='0'||!path) throw Error('Unexpected index entry');
  if(/^public\//.test(path)&&!/^public\/(manifest\.webmanifest|sw\.js|icons\/qurantrack-(192|512)\.png)$/.test(path)) throw Error(`Unexpected public asset: ${path}`);
  if(path!=='.env.example' && /(^|\/)(\.reader-stage-|.env|dist\/|node_modules\/|\.temp\/|logs?\/|backups?\/)|\.(db|sqlite3?|pem|key|woff2?|ttf|svg|jpg|zip|log)$/i.test(path)) throw Error(`Private or unsupported file: ${path}`);
  const data=git('cat-file','blob',oid);
  if(icons.has(createHash('sha256').update(data).digest('hex'))&&path.startsWith('public/icons/')) continue;
  if(data.includes(0)||/-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|sb_secret_[\w-]{12,}|eyJ[\w-]{12,}\.eyJ[\w-]{12,}\.|https?:\/\/[a-z0-9]{20}\.supabase\.co|AKIA[A-Z0-9]{16}/i.test(data.toString())) throw Error(`Review contents: ${path}`);
}
console.log(`Source preflight passed: ${entries.length} index entries. Still review history and licensing separately.`);
