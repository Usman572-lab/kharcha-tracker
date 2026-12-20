import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

class Element {
  constructor(tag='div'){this.tag=tag;this.textContent='';this.value='';this.hidden=false;this.children=[];this.style={};this.dataset={};this.attributes={};this.classes=new Set();this.classList={toggle:(key,on)=>on?this.classes.add(key):this.classes.delete(key)};}
  append(...x){this.children.push(...x)}
  replaceChildren(...x){this.children=x}
  setAttribute(name,value){this.attributes[name]=value}
  reset(){}
  focus(){}
}
const ids=new Map();
const get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id)};
const sample={expenses:[{id:'existing-expense',title:'Lunch',date:'2026-12-01',cat:'Food',cents:79000}],budgets:{'2026-12':100000}};
let stored=structuredClone(sample), rev=1, fail=false, signedIn=true;
const document={getElementById:get,createElement:tag=>new Element(tag),querySelectorAll:()=>[]};
const context=vm.createContext({document,localStorage:{getItem:()=>null},structuredClone,Intl,Date,Math,crypto:globalThis.crypto,confirm:()=>true,fetch:async(url,init={})=>{
 assert.equal(url,'/api/tracker');
 if(!signedIn)return Response.json({error:'sign_in_required'},{status:401});
 if(init.method==='PUT'){if(fail)return Response.json({error:'request_failed'},{status:503});const x=JSON.parse(init.body);assert.equal(x.revision,rev);stored=x.state;return Response.json({revision:++rev,hasPrevious:true})}
 return Response.json({state:stored,revision:rev,hasPrevious:true});
}});
const app=readFileSync('app.html','utf8').match(/<script>([\s\S]+)<\/script>/)[1];
vm.runInContext(app,context);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
await settle();
const expect=(level,percent)=>{assert.equal(get('budgetAlert').dataset.level,level);assert.equal(get('budgetPercent').textContent,percent+'%')};
const month=()=>get('month');
const submit=id=>get(id).onsubmit({preventDefault(){}});
const expense=async amount=>{get('title').value='Test item';get('amount').value=String(amount);get('date').value='2026-12-02';get('category').value='Food';submit('expense');await settle()};
assert.equal(get('tracker').hidden,false);
month().value='2026-12';month().onchange();
expect('normal',79);
assert.equal(get('budgetText').textContent,'PKR 210 left of PKR 1,000');
await expense(10);expect('near',80);assert.match(get('budgetAlert').textContent,/PKR 200 remaining/);
await expense(200);expect('reached',100);assert.match(get('budgetAlert').textContent,/limit reached/);
await expense(25);expect('over',102);assert.match(get('budgetAlert').textContent,/PKR 25/);
assert.equal(get('budgetTrack').attributes['aria-valuenow'],'100');
const before=structuredClone(stored);
fail=true;await expense(100);assert.deepEqual(stored,before);expect('over',102);assert.match(get('status').textContent,/not confirmed/);fail=false;
month().value='2026-11';month().onchange();expect('none',0);assert.equal(get('budgetAlert').hidden,true);
month().value='2026-12';month().onchange();expect('over',102);
get('budget').value='2000';submit('budgetForm');await settle();expect('normal',51);assert.equal(stored.budgets['2026-12'],200000);
get('budget').value='0';submit('budgetForm');await settle();expect('none',0);assert.equal(get('budgetTrack').hidden,true);assert.equal(stored.budgets['2026-12'],undefined);assert.equal(stored.expenses.length,4);
assert.equal(vm.runInContext('budgetStatus(79999,100000).level',context),'normal');
assert.equal(vm.runInContext('budgetStatus(80000,100000).level',context),'near');
signedIn=false;await vm.runInContext('loadAccount()',context);assert.equal(get('tracker').hidden,true);assert.equal(get('signIn').hidden,false);
console.log('PASS: actual UI script renders 79/80/100/over states on expense save; month switching; budget change/removal; failed save rolls back; accessible meter caps at 100; signed-out tracker hidden.');
