import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createServer } from 'vite';
const network='qurantrack-local-only';
const option='com.docker.network.bridge.host_binding_ipv4';
function run(cmd,args,quiet=false) {
  const r=spawnSync(cmd,args,{encoding:'utf8',stdio:['ignore',quiet?'pipe':'inherit','inherit']});
  if(r.status!==0) throw Error(`${cmd} ${args[0]} failed. Check Docker and the setup guide.`);
  return r.stdout;
}
const cli=(...args)=>run(process.execPath,['node_modules/supabase/dist/supabase.js',...args],true);
if (process.env.QURANTRACK_ASSETS && !existsSync('public/fonts') && !existsSync('public/quran-data')) {
  run(process.execPath,['scripts/install-assets.mjs']);
}
run(process.execPath,['scripts/check-install.mjs']);
if (!run('docker',['network','ls','--format','{{.Name}}'],true).split(/\r?\n/).includes(network))
  run('docker',['network','create','--driver','bridge','--opt',`${option}=127.0.0.1`,network]);
const [net]=JSON.parse(run('docker',['network','inspect',network],true));
if(net.Driver!=='bridge'||net.Options?.[option]!=='127.0.0.1') throw Error('Expected a loopback-only Docker network');
cli('start','--network-id',network,'-x','realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor');
const {API_URL,ANON_KEY}=JSON.parse(cli('status','-o','json'));
if(API_URL!=='http://127.0.0.1:57421'||!ANON_KEY) throw Error('Unexpected local configuration');
cli('migration','up');
process.env.VITE_SUPABASE_URL=API_URL;
process.env.VITE_SUPABASE_ANON_KEY=ANON_KEY;
process.env.VITE_QURAN_DATA_BASE='/quran-data/v1';
process.env.VITE_ENABLE_LOCAL_SIDECAR='false';
const server=await createServer({server:{host:'127.0.0.1',port:5173,strictPort:true}});
await server.listen();
server.printUrls();
