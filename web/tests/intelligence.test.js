'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../core.js'),AI=require('../intelligence.js');
const today='2026-12-15',month='2026-12';
const tx=(amount,date,category='Food & dining',description='Groceries',type='expense')=>C.transaction({type,amount,date,category,description});
function fixture(){
 const state=C.emptyState();
 for(const m of ['2026-08','2026-09','2026-10','2026-11']){
  state.transactions.push(tx(100,m+'-01'),tx(200,m+'-10'),tx(100,m+'-20'));
 }
 state.transactions.push(tx(150,'2026-12-01'),tx(150,'2026-12-01'),tx(1000,'2026-12-10'),tx(5000,'2026-12-01','Salary','Stipend','income'),tx(9999,'2026-12-30'));
 state.budgets.push(C.newBudget({category:'Food & dining',month,limit:2000}));
 state.goals.push(C.newGoal({name:'Laptop',target:12000,saved:3000,targetDate:'2027-02-28'}));
 return state;
}
test('forecast uses completed recorded months, recency weighting and historical range',()=>{
 const s=fixture();s.transactions.push(tx(400,'2026-11-15'));
 const f=AI.forecast(s,month,today);assert.equal(f.available,true);assert.equal(f.next,'2027-01');
 assert.equal(f.months,4);assert.equal(f.estimate,56000);assert.equal(f.low,40000);assert.equal(f.high,80000);
});
test('forecast does not invent data or use future/incomplete months',()=>{
 assert.equal(AI.forecast(C.emptyState(),month,today).available,false);
 const s=fixture();assert.equal(AI.forecast(s,'2026-09',today).available,false);
 assert.equal(AI.forecast(s,'2027-01',today).available,false);
});
test('budget forecast excludes future entries; detects risk before reaching limit',()=>{
 const [b]=AI.budgets(fixture(),month,today);assert.equal(b.spent,130000);assert.equal(b.status,'on-track');
 const s=fixture();s.budgets[0].limit=145000;
 const [r]=AI.budgets(s,month,today);assert.equal(r.status,'risk');assert(r.projected>r.limit);assert.equal(r.evidenceMonths,4);
 s.budgets[0].limit=100000;assert.equal(AI.budgets(s,month,today)[0].status,'over');
});
test('outlier and duplicate detection are distinct, exclude future records and leave input unchanged',()=>{
 const s=fixture(),before=JSON.stringify(s),a=AI.anomalies(s,month,today);
 assert.equal(a.filter(x=>x.kind==='high').length,1);assert.equal(a.find(x=>x.kind==='high').amount,100000);
 assert.equal(a.filter(x=>x.kind==='duplicate').length,1);assert.equal(JSON.stringify(s),before);
 assert.equal(AI.anomalies(C.emptyState(),month,today).length,0);
});
test('natural-language spending questions use category, last month and recorded data',()=>{
 const s=fixture();
 const a=AI.answer('How much did I spend on food last month?',s,month,today);
 assert.equal(a.intent,'spending');assert.equal(a.month,'2026-11');assert.match(a.text,/₹400.00/);
 assert.match(AI.answer('How much did I spend?',s,month,today).text,/₹1,300.00/);
 assert.match(AI.answer('How much did I earn?',s,month,today).text,/₹5,000.00/);
 assert.match(AI.answer('What is my balance?',s,month,today).text,/₹3,700.00/);
});
test('current-month comparison uses same day of previous month',()=>{
 const a=AI.answer('Compare spending with last month',fixture(),month,today);
 assert.match(a.text,/₹300.00/);assert.match(a.detail,/same calendar day/);
});
test('unknown and unsupported questions are refused, instead of invented answers',()=>{
 const s=fixture();
 for(const q of ['who won the cricket match','buy stocks','transfer my bank account','delete transactions']){
  assert.equal(AI.answer(q,s,month,today).intent,'unsupported');
 }
 assert.equal(AI.answer('how much did I spend?',C.emptyState(),month,today).intent,'spending');
 assert.match(AI.answer('how much did I spend?',C.emptyState(),month,today).text,/No recorded/);
});
test('goal schedule, budget and savings suggestions are calculated and read-only',()=>{
 const s=fixture(),before=JSON.stringify(s);
 assert.equal(AI.goalPlans(s,today)[0].monthly,300000);
 assert.match(AI.answer('How much to save for my goal?',s,month,today).text,/₹3,000.00/);
 assert.match(AI.answer('Where can I save money?',s,month,today).text,/₹130.00/);
 assert.match(AI.answer('Am I within budget?',s,month,today).text,/₹2,000.00/);
 assert.equal(JSON.stringify(s),before);
});
test('assistant conversational corpus maps prompts to correct intents',()=>{
 const prompts={'Predict next month expenses':'forecast','Any unusual expenses?':'unusual','What bills are due?':'recurring','Where does my money go?':'top','kharcha kitna hua':'spending','monthly earnings':'income'};
 for(const [q,intent] of Object.entries(prompts))assert.equal(AI.classify(q),intent,q);
});

test('unsupported dates and merchant filters never produce whole-month totals',()=>{
 const s=fixture();
 for(const q of ['How much did I spend yesterday?', 'What did I spend on Zomato?', 'Expenses in October', 'How much did I spend on food and transport?']){
  assert.equal(AI.answer(q,s,month,today).intent,'unsupported',q);
 }
});
test('salary and category comparisons exclude unrelated income and expenses',()=>{
 const s=fixture();s.transactions.push(tx(60,'2026-12-03','Freelance','Client','income'),tx(80,'2026-12-02','Shopping'));
 assert.match(AI.answer('What was my salary?',s,month,today).text,/₹5,000.00/);
 assert.match(AI.answer('Compare food spending with last month',s,month,today).text,/₹1,300.00 in Food & dining vs ₹300.00/);
});
