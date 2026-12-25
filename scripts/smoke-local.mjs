// Creates three synthetic accounts and one session. Only for a disposable local stack.
import {execFileSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';
import assert from 'node:assert/strict';
const {API_URL,ANON_KEY}=JSON.parse(execFileSync(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json'],{encoding:'utf8'}));
assert.equal(API_URL,'http://127.0.0.1:57421');
async function ok(result){const {data,error}=await result;if(error)throw Error(error.message);return data}
async function signup(name){
 const db=createClient(API_URL,ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const email=`${crypto.randomUUID()}@example.org`;
 const {user,session}=await ok(db.auth.signUp({email,password:crypto.randomUUID()+'Aa9!',options:{data:{name}}}));
 assert(session);assert.equal((await ok(db.from('profiles').select().single())).name,name);
 return {db,email,id:user.id};
}
const a=await signup('Listener'),b=await signup('Reciter'),c=await signup('Other');
for(const u of [a,c]){
 assert.equal((await ok(u.db.rpc('lookup_profile_by_email',{p_email:b.email}))).at(0).id,b.id);
 await ok(u.db.from('listener_reciters').insert({listener_id:u.id,reciter_id:b.id}));
}
const {id}=await ok(a.db.from('classes').insert({listener_id:a.id,teacher_id:a.id,date:'2026-01-01',is_published:true}).select().single());
await ok(a.db.from('class_reciters').insert({class_id:id,reciter_id:b.id}));
await ok(a.db.from('assignments').insert({class_id:id,reciter_id:b.id,type:'hifz',start_surah:1,end_surah:1}));
const mark=await ok(a.db.from('mistakes').insert({reciter_id:b.id,surah_number:1,ayah_number:1,word_index:1,word_text:'synthetic'}).select().single());
await ok(a.db.from('mistake_occurrences').insert({class_id:id,mistake_id:mark.id}));
const row=await ok(b.db.from('classes').select('listener:profiles!listener_id(name),class_reciters!inner(reciter_id),assignments(type)').eq('id',id).single());
assert.equal(row.listener.name,'Listener');assert.equal(row.assignments[0].type,'hifz');
for(const table of ['classes','class_reciters','assignments','mistakes','mistake_occurrences']) assert.deepEqual(await ok(c.db.from(table).select()),[]);
assert((await c.db.from('mistake_occurrences').insert({class_id:id,mistake_id:mark.id})).error);
const clock=(u,end,expected=null)=>ok(u.db.rpc('set_session_clock',{p_session:id,p_end:end,p_expected_end:expected}));
assert.equal(await clock(c,true),null);const ended=await clock(a,true);assert(ended.ended_at);assert((await clock(a,false,ended.ended_at)).active_since);
console.log('PASS: three local Auth users, lookup, contacts, session joins, marks, isolation, clock');
