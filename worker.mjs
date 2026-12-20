const CATS=new Set(['Food','Travel','Shopping','Bills','Health','Education','Other']);
const MONTH=/^20\d{2}-(0[1-9]|1[0-2])$/;
const ID=/^[a-z0-9.-]{1,100}$/i;
const MAX=10000000000;
const DATE=/^20\d{2}-(0[1-9]|1[0-2])-([0-2][0-9]|3[01])$/;
const off={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...off,'Content-Type':'application/json; charset=utf-8'}});
const isObject=x=>x&&typeof x==='object'&&!Array.isArray(x);
function goodDate(s){if(typeof s!=='string'||!DATE.test(s))return false;const d=new Date(s+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===s}
function safeState(x){
 if(!isObject(x)||!Array.isArray(x.expenses)||x.expenses.length>3000||!isObject(x.budgets)||Object.keys(x.budgets).length>1200)return null;
 const seen=new Set(),expenses=[];
 for(const z of x.expenses){
 if(!isObject(z)||typeof z.id!=='string'||!ID.test(z.id)||seen.has(z.id)||typeof z.title!=='string'||!z.title.trim()||z.title.length>70||!goodDate(z.date)||!CATS.has(z.cat)||!Number.isSafeInteger(z.cents)||z.cents<=0||z.cents>MAX)return null;
 seen.add(z.id);expenses.push({id:z.id,title:z.title.trim(),date:z.date,cat:z.cat,cents:z.cents});}
 const budgets={};
 for(const [m,v] of Object.entries(x.budgets)){if(!MONTH.test(m)||!Number.isSafeInteger(v)||v<=0||v>MAX)return null;budgets[m]=v;}
 return {expenses,budgets};
}
const blank=()=>({expenses:[],budgets:{}});
// An account fingerprint binds a page's saved revision to its authenticated account.
// It is NOT a credential; the gateway identity still controls every database operation.
async function fingerprint(owner){
 const data=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('kharcha-account:'+owner));
 return Array.from(new Uint8Array(data),x=>x.toString(16).padStart(2,'0')).join('');
}
async function api(req,env,url){
 // This header is set by the Sites authentication gateway. Never accept a user ID from JSON or query parameters.
 const owner=req.headers.get('oai-authenticated-user-id');
 if(!owner||owner.length>256)return json({error:'sign_in_required'},401);
 if(req.method!=='GET'&&req.method!=='PUT')return json({error:'method_not_allowed'},405);
 if(!env.DB)return json({error:'storage_unavailable'},503);
 const accountKey=await fingerprint(owner);
 if(req.method==='GET'){
 const row=await env.DB.prepare('SELECT state_json, revision, previous_revision FROM tracker_accounts WHERE owner_id = ?').bind(owner).first();
 return json(row?{state:JSON.parse(row.state_json),revision:row.revision,hasPrevious:row.previous_revision!=null,accountKey}:{state:blank(),revision:0,hasPrevious:false,accountKey});
 }
 if(req.headers.get('Origin')!==url.origin)return json({error:'invalid_origin'},403);
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))return json({error:'content_type'},415);
 if(Number(req.headers.get('Content-Length')||0)>1000000)return json({error:'too_large'},413);
 const reader=req.body?.getReader();if(!reader)return json({error:'invalid_request'},400);
 const chunks=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1000000){await reader.cancel();return json({error:'too_large'},413);}chunks.push(value)}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
 let message;try{message=JSON.parse(new TextDecoder().decode(bytes));}catch{return json({error:'invalid_request'},400);}
 // Reject pages opened under a different account, even if revisions happen to match.
 if(message?.accountKey!==accountKey)return json({error:'account_changed'},409);
 const revision=message?.revision;
 if(!Number.isSafeInteger(revision)||revision<0||revision>=Number.MAX_SAFE_INTEGER)return json({error:'invalid_state'},400);
 if(message.restorePrevious===true){
 const revert=await env.DB.prepare('UPDATE tracker_accounts SET state_json=previous_state_json, previous_state_json=state_json, previous_revision=revision, revision=revision+1 WHERE owner_id=? AND revision=? AND previous_state_json IS NOT NULL').bind(owner,revision).run();
 if(revert.meta?.changes!==1)return json({error:'revision_conflict'},409);
 return json({revision:revision+1,hasPrevious:true});
 }
 const state=safeState(message?.state);if(!state)return json({error:'invalid_state'},400);
 // One atomic write. The authenticated owner is part of both the key and the update predicate.
 const sql='INSERT INTO tracker_accounts(owner_id,state_json,revision) SELECT ?,?,1 WHERE ?=0 OR EXISTS(SELECT 1 FROM tracker_accounts WHERE owner_id=?) ON CONFLICT(owner_id) DO UPDATE SET previous_state_json=tracker_accounts.state_json, previous_revision=tracker_accounts.revision, state_json=excluded.state_json, revision=tracker_accounts.revision+1 WHERE tracker_accounts.revision=?';
 const result=await env.DB.prepare(sql).bind(owner,JSON.stringify(state),revision,owner,revision).run();
 if(result.meta?.changes!==1)return json({error:'revision_conflict'},409);
 return json({revision:revision+1,hasPrevious:revision>0});
}
export default {async fetch(req,env){const url=new URL(req.url);if(url.pathname==='/api/tracker'){try{return await api(req,env,url)}catch{return json({error:'request_failed'},503);}}
 if(url.pathname==='/'&&(req.method==='GET'||req.method==='HEAD'))return new Response(req.method==='HEAD'?null:APP_HTML,{headers:{...off,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'self'"}});
 return new Response('Not found',{status:404,headers:off});}};

