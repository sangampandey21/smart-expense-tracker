'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../core.js');
const base={date:'2026-12-02',category:'Food & dining',description:'Groceries',type:'expense'};
const tx=(amount,over={},id=C.uid())=>C.transaction({...base,amount,...over},id);

test('integer paise preserve two-decimal amounts',()=>{
 assert.equal(C.toPaise('0.01'),1);assert.equal(C.toPaise('1234.56'),123456);
 assert.equal(C.toPaise('5.5'),550);assert.equal(C.fromPaise(123456),'1234.56');
 for(const bad of ['0','-2','1.001','NaN','1e4','100000001'])assert.throws(()=>C.toPaise(bad));
});
test('validates real calendar dates including leap years',()=>{
 assert(C.validDate('2024-02-29'));assert(!C.validDate('2026-02-29'));assert(!C.validDate('2026-04-31'));
 assert.equal(C.monthShift('2026-01',-1),'2025-12');assert.equal(C.addMonths('2024-01-31',1),'2024-02-29');
});
test('monthly totals and running balance use correct type and dates',()=>{
 const items=[tx('2000',{type:'income',category:'Salary',date:'2026-11-01'}),tx('10.10'),tx('0.20'),tx('1500',{type:'income',category:'Salary'}),tx('200',{date:'2027-01-01'})];
 assert.deepEqual(C.totals(items,'2026-12'),{income:150000,expense:1030,net:148970,balance:348970,count:3});
});
test('expenses grouped by category and ordered',()=>{
 const items=[tx('10'),tx('5'),tx('30',{category:'Transport'}),tx('100',{type:'income'})];
 assert.deepEqual(C.spending(items,'2026-12'),[{category:'Transport',amount:3000},{category:'Food & dining',amount:1500}]);
});
test('monthly budget progress isolates month and tracks overage',()=>{
 const state={...C.emptyState(),transactions:[tx('120'),tx('50',{date:'2026-11-02'})],budgets:[C.newBudget({category:'Food & dining',month:'2026-12',limit:'100'})]};
 const [item]=C.budgetStatus(state,'2026-12');assert.equal(item.spent,12000);assert.equal(item.remaining,-2000);assert.equal(item.ratio,1.2);
});
test('search, date, type and sort filters combine',()=>{
 const records=[tx('12',{description:'Groceries'}),tx('100',{description:'Groceries'}),tx('50',{date:'2026-11-01',description:'Groceries'}),tx('90',{type:'income',description:'Groceries'})];
 assert.deepEqual(C.filterTransactions(records,{month:'2026-12',type:'expense',search:'groc',sort:'highest'}).map(x=>x.amount),[10000,1200]);
});
test('desktop-compatible CSV handles commas, quotes, newlines, CRLF',()=>{
 const text='amount,date,type,category,description\r\n100.25,2026-12-01,Expense,Food & dining,"Lunch, ""cafe""\nwith friends"\r\n';
 const r=C.importCSV(text);assert.equal(r.items.length,1);assert.equal(r.items[0].amount,10025);assert.equal(r.items[0].description,'Lunch, "cafe"\nwith friends');
 assert.equal(C.importCSV(text,r.items).skipped,1);
 assert.equal(C.importCSV(C.exportCSV(r.items)).items[0].description,r.items[0].description);
});
test('CSV rejects bad rows atomically and protects spreadsheet formulas',()=>{
 assert.throws(()=>C.importCSV('amount,date,type,category,description\n12,2026-02-31,expense,Other,invalid'));
 assert.throws(()=>C.parseCSV('abc,"unclosed'));
 const csv=C.exportCSV([tx('12',{description:'=HYPERLINK("evil")'})]);assert(csv.includes('"\'=HYPERLINK'));
});
test('recurring month-end dates do not drift; future entries cannot record',()=>{
 const r=C.newRecurring({name:'Bill',amount:'100',type:'expense',category:'Utilities',date:'2024-01-31',frequency:'monthly'});
 const feb=C.nextRecurringDate(r);assert.equal(feb,'2024-02-29');
 assert.equal(C.nextRecurringDate({...r,nextDate:feb}),'2024-03-31');
 const upcoming=C.newRecurring({name:'Future',amount:'100',type:'expense',category:'Utilities',date:'2199-01-01',frequency:'weekly'});
 assert.throws(()=>C.recordRecurring({...C.emptyState(),recurring:[upcoming]},upcoming.id));
});
test('record recurring creates exact transaction and advances one period',()=>{
 const r=C.newRecurring({name:'Rent',amount:'200',type:'expense',category:'Housing',date:'2020-01-31',frequency:'monthly'});
 const state={...C.emptyState(),recurring:[r]};const next=C.recordRecurring(state,r.id);
 assert.equal(next.transactions.length,1);assert.equal(next.transactions[0].date,'2020-01-31');assert.equal(next.transactions[0].amount,20000);assert.equal(next.recurring[0].nextDate,'2020-02-29');assert.equal(state.transactions.length,0);
});
test('goal target and progress use checked amounts',()=>{
 const g=C.newGoal({name:'Laptop',target:'50000',saved:'25000',targetDate:'2027-01-01'});assert.equal(g.saved/g.target,.5);
 assert.throws(()=>C.newGoal({name:'Bad',target:'0',saved:'0',targetDate:'2026-12-01'}));
});
test('backup validation rejects duplicate ids, invalid values and unexpected shape',()=>{
 const s=C.seedState();const restored=C.validateState(JSON.parse(JSON.stringify(s)));assert.deepEqual(restored,s);
 assert.throws(()=>C.validateState({version:1}));
 const t=tx('30');assert.throws(()=>C.validateState({...C.emptyState(),transactions:[t,t]}));
 assert.throws(()=>C.validateState({...C.emptyState(),transactions:[{...t,amount:-100}]}));
});
