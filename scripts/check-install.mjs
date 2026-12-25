import './assets.mjs';
// Offline preflight. No database connection and no secret values printed.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const tables=new Set(), calls=new Set();
for(const path of readdirSync(join(root,'src'),{recursive:true})) {
  if(!/\.tsx?$/.test(path)) continue;
  const code=readFileSync(join(root,'src',path),'utf8');
  for(const [,method,name] of code.matchAll(/\.(from|rpc)\(\s*['"]([a-z_]+)['"]/g))
    (method==='from'?tables:calls).add(name);
}
for(const legacy of ['class_students','teacher_students']) tables.delete(legacy);
console.log('Current tables:',[...tables].sort().join(', '));
console.log('RPCs:',[...calls].sort().join(', '));
function check(label,ok){console.log(ok?'OK':'MISSING',label);if(!ok)process.exitCode=1;}
const sqlPath=join(root,'supabase/migrations/20260101000000_baseline.sql');
const sql=existsSync(sqlPath)?readFileSync(sqlPath,'utf8'):'';
for(const name of tables){check(name,new RegExp(`create\\s+table\\s+(?:if not exists\\s+)?public\\.${name}\\b`,'i').test(sql));check(`${name} RLS`,new RegExp(`alter\\s+table\\s+public\\.${name}\\s+enable row level security`,'i').test(sql));}
for(const name of calls)check(name,new RegExp(`create\\s+(?:or replace\\s+)?function\\s+public\\.${name}\\b`,'i').test(sql));
check('local reference data directory',existsSync(join(root,'public/quran-data/v1')));
check('local font directory',existsSync(join(root,'public/fonts')));
console.log('Static inventory only; test permissions and rendering separately.');
