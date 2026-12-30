'use strict';
// A DOM-event harness exercises routing and state changes without a browser binary.
// This is deliberately not a substitute for real browser/device rendering tests.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const Core=require('../core.js');
function harness(){
 const els=new Map(),listeners={},store=new Map(),loc={hash:''};
 function makeEl(){
  const ev={},classes=new Set();
  const el={innerHTML:'',textContent:'',hidden:false,open:false,value:'',isConnected:true,dataset:{},
   classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),toggle:(c,force)=>{if(force===undefined)force=!classes.has(c);force?classes.add(c):classes.delete(c);return force;}},
   setAttribute(){},removeAttribute(){},focus(){},querySelector:()=>makeEl(),addEventListener:(n,fn)=>ev[n]=fn,emit:(n,p)=>ev[n]?.(p),
   showModal(){el.open=true;},close(){el.open=false;el.emit('close',{});},click(){},append(){},remove(){}};
  return el;
 }
 const get=s=>{if(!els.has(s))els.set(s,makeEl());return els.get(s);};
 const document={querySelector:get,querySelectorAll:()=>[],documentElement:{dataset:{}},activeElement:makeEl(),addEventListener:(n,fn)=>listeners[n]=fn};
 const window={ExpenseCore:Core,SpendAI:require('../intelligence.js'),scrollTo(){},addEventListener(){}};
 const ctx={document,window,location:loc,history:{replaceState(a,b,h){loc.hash=h;}},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},
   FormData:class{constructor(form){return Object.entries(form.values);}},confirm:()=>true,setTimeout:()=>1,clearTimeout(){},console};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),ctx);
 return {
  get,action:(name,id)=>listeners.click({target:{closest:s=>s==='[data-action]'?{dataset:{action:name,id}}:null}}),
  nav:name=>listeners.click({target:{closest:s=>s==='[data-view]'?{dataset:{view:name}}:null}}),
  submit:values=>get('#modal-form').emit('submit',{preventDefault(){},target:{values}}),
  state:()=>JSON.parse(store.get('smart-spend-web-v2')), app:window.SmartSpend
 };
}
test('dashboard and all eight views render; theme and reset update persisted state',()=>{
 const h=harness();assert.match(h.get('#view').innerHTML,/Your financial overview/);
 for(const [key,label] of Object.entries({assistant:'Smart AI',transactions:'Transactions',budgets:'Monthly budgets',goals:'Savings goals',recurring:'Recurring payments',reports:'Monthly report',settings:'Settings &amp; data'})){
  h.nav(key);assert(h.get('#view').innerHTML.includes(label),key); 
 }
 h.action('theme');assert.equal(h.state().theme,'light');
 h.action('start-fresh');assert.equal(h.state().demo,false);assert.equal(h.state().transactions.length,0);
});
test('transaction form creates, edits, filters and deletes a persisted record',()=>{
 const h=harness();h.action('start-fresh');h.nav('transactions');h.action('add-transaction');
 assert(h.get('#modal').open);h.submit({type:'expense',amount:'12.75',date:'2026-12-02',category:'Food & dining',description:'Test lunch'});
 const [t]=h.state().transactions;assert.equal(t.amount,1275);assert.match(h.get('#transaction-results').innerHTML,/Test lunch/);
 h.action('edit-transaction',t.id);h.submit({type:'expense',amount:'15',date:'2026-12-02',category:'Food & dining',description:'Updated lunch'});
 assert.equal(h.state().transactions[0].amount,1500);
 h.action('delete-transaction',t.id);assert.equal(h.state().transactions.length,0);
});
test('budget, goal contribution and due recurring forms actually update state',()=>{
 const h=harness();h.action('start-fresh');h.nav('budgets');h.action('add-budget');
 h.submit({category:'Food & dining',month:'2026-12',limit:'1000'});assert.equal(h.state().budgets[0].limit,100000);
 h.nav('goals');h.action('add-goal');h.submit({name:'Laptop',target:'50000',saved:'1000',targetDate:'2027-12-01'});
 const g=h.state().goals[0];h.action('contribute-goal',g.id);h.submit({amount:'500'});assert.equal(h.state().goals[0].saved,150000);
 h.nav('recurring');h.action('add-recurring');h.submit({name:'Old rent',amount:'5000',date:'2020-01-31',frequency:'monthly',type:'expense',category:'Housing'});
 const r=h.state().recurring[0];h.action('record-recurring',r.id);assert.equal(h.state().transactions[0].amount,500000);assert.equal(h.state().recurring[0].nextDate,'2020-02-29');
});
test('invalid transaction keeps modal open and records an accessible error',()=>{
 const h=harness();h.action('start-fresh');h.action('add-transaction');h.submit({type:'expense',amount:'0',date:'2026-12-01',category:'Other'});
 assert(h.get('#modal').open);assert.match(h.get('#form-error').textContent,/greater than zero/);assert.equal(h.state().transactions.length,0);
});

test('account adapter persists separate remote workspace without overwriting offline state',async()=>{
 const h=harness();const old=h.state();let remote=Core.emptyState();
 h.app.activateAccount({username:'test-user',save:async state=>{remote=Core.validateState(state);return {state:remote};}},{state:remote});
 h.action('add-transaction');h.submit({type:'income',amount:'33.21',date:'2026-12-02',category:'Salary',description:'Account record'});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(remote.transactions[0].amount,3321);
 assert.deepEqual(h.state(),old);
 h.app.leaveAccount();assert.deepEqual(h.state(),old);
});

test('AI prompt is grounded in current workspace, escaped, and cleared on account switch',()=>{
 const h=harness();h.nav('assistant');h.action('ai-prompt','How much did I spend?');
 assert.match(h.get('#view').innerHTML,/You recorded/);
 h.action('ai-prompt','<script>alert(1)</script>');assert.match(h.get('#view').innerHTML,/&lt;script&gt;/);
 h.app.activateAccount({username:'test-user'},{state:Core.emptyState()});assert.doesNotMatch(h.get('#view').innerHTML,/alert\(1\)/);
 h.action('ai-prompt','How much did I spend?');assert.match(h.get('#view').innerHTML,/No recorded transactions/);
 h.app.leaveAccount();assert.doesNotMatch(h.get('#view').innerHTML,/No recorded transactions/);
});
