import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const keyFor=u=>createHash('sha256').update('kharcha-account:'+u).digest('hex');
import worker from './dist/server/index.js';

const tmp=mkdtempSync(join(tmpdir(),'kharcha-synthetic-'));
const filename=join(tmp,'test.sqlite');
let db;
const open=()=>new DatabaseSync(filename);
function env(){return {DB:{prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args)},async run(){return {meta:db.prepare(sql).run(...args)}}}}}}}}}
const origin='https://synthetic.test', route=origin+'/api/tracker';
function make(user,method='GET',data,headers={}){
 return new Request(route,{method,headers:{...(user?{'oai-authenticated-user-id':user}:{}),...(data!==undefined?{'Content-Type':'application/json',Origin:origin}:{}),...headers},...(data!==undefined?{body:JSON.stringify({accountKey:keyFor(user??'anonymous'),...data})}:{})});
}
async function call(user,method='GET',data,headers,environment=env()){
 const r=await worker.fetch(make(user,method,data,headers),environment); assert.equal(r.headers.get('cache-control'),'private, no-store'); const payload=await r.json();if(r.status===200&&method==='GET'){assert.equal(payload.accountKey,keyFor(user??'anonymous'));delete payload.accountKey}return [r.status,payload];
}
const expense={id:'synthetic-1',title:'Test food',date:'2026-12-02',cat:'Food',cents:4321};
const a={expenses:[expense],budgets:{'2026-12':80000}};
const b={expenses:[{...expense,title:'Other synthetic user',cents:2222}],budgets:{}};
try{
 db=open();
 for(const name of ['0000_tracker_accounts.sql','0001_previous_state.sql','0002_previous_revision.sql'])db.exec(readFileSync('drizzle/'+name,'utf8'));
 assert.equal((await call(null))[0],401);
 assert.equal((await call(null,'PUT',{revision:0,state:a}))[0],401);
 assert.equal((await call('synthetic-A','POST'))[0],405);
 assert.equal((await call('synthetic-A','GET',undefined,{},{}))[0],503);
 assert.equal((await call('synthetic-A','PUT',{revision:0,state:a},{Origin:'https://other.example'}))[0],403);
 assert.equal((await call('synthetic-A','PUT',{revision:0,state:a},{'Content-Type':'text/plain'}))[0],415);
 assert.deepEqual(await call('synthetic-A','PUT',{revision:0,state:a,owner_id:'synthetic-B'}),[200,{revision:1,hasPrevious:false}]);
 assert.deepEqual((await call('synthetic-B'))[1],{state:{expenses:[],budgets:{}},revision:0,hasPrevious:false});
 assert.equal((await call('synthetic-B','PUT',{revision:0,state:b}))[0],200);
 assert.deepEqual(await call('synthetic-B','PUT',{accountKey:keyFor('synthetic-A'),revision:1,state:a}),[409,{error:'account_changed'}]);
 const next={expenses:[{...expense,cents:9000}],budgets:{'2026-12':100000}};
 assert.equal((await call('synthetic-A','PUT',{revision:1,state:next}))[0],200);
 assert.equal((await call('synthetic-A','PUT',{revision:1,state:a}))[0],409);
 assert.equal((await call('synthetic-A','PUT',{revision:2,state:{expenses:[{...expense,date:'2026-02-30'}],budgets:{}}}))[0],400);
 assert.equal((await call('synthetic-A','PUT',{revision:2,state:{expenses:[expense,expense],budgets:{}}}))[0],400);
 assert.equal((await call('synthetic-A','PUT',{revision:2,state:{expenses:[expense],budgets:{'2026-13':400}}}))[0],400);
 // Simulate backend restart with separate database connection; committed data must survive.
 db.close();db=open();
 assert.deepEqual((await call('synthetic-A'))[1],{state:next,revision:2,hasPrevious:true});
 assert.deepEqual((await call('synthetic-B'))[1],{state:b,revision:1,hasPrevious:false});
 assert.equal((await call('synthetic-B','PUT',{revision:1,restorePrevious:true}))[0],409);
 assert.deepEqual(await call('synthetic-A','PUT',{revision:2,restorePrevious:true}),[200,{revision:3,hasPrevious:true}]);
 assert.deepEqual((await call('synthetic-A'))[1],{state:a,revision:3,hasPrevious:true});
 db.close();db=open();
 assert.deepEqual((await call('synthetic-A'))[1],{state:a,revision:3,hasPrevious:true});
 assert.deepEqual(await call('synthetic-A','PUT',{revision:3,restorePrevious:true}),[200,{revision:4,hasPrevious:true}]);
 assert.deepEqual((await call('synthetic-A'))[1],{state:next,revision:4,hasPrevious:true});
 assert.deepEqual((await call('synthetic-B'))[1],{state:b,revision:1,hasPrevious:false});
 const ui=await worker.fetch(new Request(origin+'/'),env());
 assert.equal(ui.status,200);let html=await ui.text();assert(html.includes('id="tracker" hidden'));assert(html.includes('/signin-with-chatgpt?return_to=%2F'));assert(html.includes('/signout-with-chatgpt?return_to=%2F'));
 console.log('PASS: deployed Worker logic with file-backed synthetic SQLite accounts survives reopen, validates origin/content/records, rejects anonymous read/write, isolates users and preserves revision restore/redo across restart. No production data accessed.');
} finally {try{db?.close()}catch{}rmSync(tmp,{recursive:true,force:true})}
