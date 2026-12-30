/* Smart Expense Tracker Web Edition — shared, dependency-free finance logic. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ExpenseCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const CATEGORIES = {
    expense: ['Food & dining','Shopping','Transport','Housing','Utilities','Health','Education','Entertainment','Travel','Other'],
    income: ['Salary','Freelance','Allowance','Business','Gift','Other']
  };
  const COLORS = ['#8365ec','#21b6a6','#f7ae6e','#619df5','#ed80ae','#a9a0ef','#47b76f','#f0c66f','#8298ad','#be94df'];
  const MAX_AMOUNT = 10000000000; // 100,000,000 rupees, represented as integer paise
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const pad = n => String(n).padStart(2,'0');
  const localDate = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const today = () => localDate(new Date());
  const monthOf = date => date.slice(0,7);
  const monthShift = (month, delta) => {
    const [y,m] = month.split('-').map(Number);
    return localDate(new Date(y,m-1+delta,1)).slice(0,7);
  };
  const monthDays = month => { const [y,m]=month.split('-').map(Number); return new Date(y,m,0).getDate(); };
  const dateAt = (month, day) => month+'-'+pad(Math.max(1,Math.min(monthDays(month),day)));
  const addMonths = (date, count=1, preferredDay=Number(date.slice(8))) => dateAt(monthShift(monthOf(date),count),preferredDay);
  function validDate(value) {
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y,m,d] = value.split('-').map(Number);
    return y>=1900&&y<=2200&&m>=1&&m<=12&&d>=1&&d<=monthDays(value.slice(0,7));
  }
  function clean(value, limit=120) { return typeof value==='string'?value.trim().slice(0,limit):''; }
  function toPaise(value) {
    const s=String(value).trim();
    if(!/^\d+(?:\.\d{1,2})?$/.test(s)) throw Error('Enter a positive amount with at most two decimal places.');
    const [rupees,paisa='']=s.split('.');
    const n=Number(rupees)*100+Number(paisa.padEnd(2,'0'));
    if(!Number.isSafeInteger(n)||n<=0||n>MAX_AMOUNT) throw Error('Amount must be greater than zero and no more than ₹10 crore.');
    return n;
  }
  function validAmount(n, allowZero=false){
    return Number.isSafeInteger(n)&&n>=Number(!allowZero)&&n<=MAX_AMOUNT;
  }
  const fromPaise = n => (n/100).toFixed(2);
  const money = (n, digits=0) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:digits,minimumFractionDigits:digits}).format(n/100);
  const fmtMonth = month => new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1,1).toLocaleDateString('en-IN',{month:'long',year:'numeric'});
  const fmtDate = date => new Date(Number(date.slice(0,4)),Number(date.slice(5,7))-1,Number(date.slice(8,10))).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
  function transaction(input, id=uid()) {
    const type=clean(input.type).toLowerCase();
    if(!CATEGORIES[type]) throw Error('Select income or expense.');
    if(!validDate(input.date)) throw Error('Select a valid date.');
    const category=clean(input.category,100);
    if(!category) throw Error('Choose or enter a category.');
    const amount=typeof input.amountPaise==='number'?input.amountPaise:toPaise(input.amount);
    if(!validAmount(amount)) throw Error('Invalid transaction amount.');
    const description=clean(input.description,500);
    return {id, type, amount, category, date:input.date, description};
  }
  const balance = tx => tx.reduce((n,t)=>n+(t.type==='income'?t.amount:-t.amount),0);
  const periodTransactions = (tx,month) => tx.filter(t=>monthOf(t.date)===month);
  function totals(tx,month) {
    const items=periodTransactions(tx,month);
    const income=items.filter(t=>t.type==='income').reduce((n,t)=>n+t.amount,0);
    const expense=items.filter(t=>t.type==='expense').reduce((n,t)=>n+t.amount,0);
    return {income,expense,net:income-expense,balance:balance(tx.filter(t=>monthOf(t.date)<=month)),count:items.length};
  }
  function spending(tx,month) {
    const groups=new Map();
    for(const t of periodTransactions(tx,month)) if(t.type==='expense') groups.set(t.category,(groups.get(t.category)||0)+t.amount);
    return Array.from(groups,([category,amount])=>({category,amount})).sort((a,b)=>b.amount-a.amount||a.category.localeCompare(b.category));
  }
  function trend(tx,month,count=6) {
    return Array.from({length:count},(_,i)=>{
      const period=monthShift(month,i-count+1);
      return {month:period,...totals(tx,period)};
    });
  }
  function budgetStatus(state,month) {
    const amounts=new Map(spending(state.transactions,month).map(x=>[x.category,x.amount]));
    return state.budgets.filter(b=>b.month===month).map(b=>{
      const spent=amounts.get(b.category)||0;
      return {...b,spent,remaining:b.limit-spent,ratio:spent/b.limit};
    }).sort((a,b)=>b.ratio-a.ratio||a.category.localeCompare(b.category));
  }
  function filterTransactions(tx,{month='',type='all',category='all',search='',sort='latest'}={}) {
    const q=search.trim().toLowerCase();
    const matches=tx.filter(t=>(!month||monthOf(t.date)===month)&&(type==='all'||t.type===type)&&(category==='all'||t.category===category)&&(!q||[t.description,t.category,t.type,t.date,fromPaise(t.amount)].some(x=>String(x).toLowerCase().includes(q))));
    return matches.sort((a,b)=>sort==='highest'?b.amount-a.amount:sort==='lowest'?a.amount-b.amount:sort==='oldest'?a.date.localeCompare(b.date):b.date.localeCompare(a.date));
  }
  function newBudget(input,id=uid()){
    const category=clean(input.category,100);
    const month=clean(input.month);
    if(!category||!validDate(month+'-01')) throw Error('Choose a category and valid month.');
    const limit=typeof input.limitPaise==='number'?input.limitPaise:toPaise(input.limit);
    if(!validAmount(limit)) throw Error('Invalid monthly budget.');
    return {id,month,category,limit};
  }
  function newGoal(input,id=uid()){
    const name=clean(input.name,100);
    if(!name||!validDate(input.targetDate)) throw Error('Enter a name and a valid target date.');
    const target=typeof input.targetPaise==='number'?input.targetPaise:toPaise(input.target);
    const saved=typeof input.savedPaise==='number'?input.savedPaise:((input.saved===''||input.saved===undefined||Number(input.saved)===0)?0:toPaise(input.saved));
    if(!validAmount(target)||!validAmount(saved,true)) throw Error('Invalid savings amount.');
    return {id,name,target,saved,targetDate:input.targetDate};
  }
  function newRecurring(input,id=uid()){
    const name=clean(input.name,100);
    const t=transaction({...input,description:name},id);
    if(!name) throw Error('Enter a recurring payment name.');
    const frequency=clean(input.frequency);
    if(!['weekly','monthly','yearly'].includes(frequency)) throw Error('Choose a frequency.');
    const preferredDay=Number(input.preferredDay)||Number(t.date.slice(8));
    return {id,name,type:t.type,category:t.category,amount:t.amount,nextDate:t.date,frequency,preferredDay:Math.max(1,Math.min(31,preferredDay))};
  }
  function nextRecurringDate(r){
    if(r.frequency==='weekly'){
      const [y,m,d]=r.nextDate.split('-').map(Number);
      return localDate(new Date(y,m-1,d+7));
    }
    return addMonths(r.nextDate,r.frequency==='yearly'?12:1,r.preferredDay);
  }
  function recordRecurring(state,id){
    const r=state.recurring.find(x=>x.id===id);
    if(!r) throw Error('Recurring item not found.');
    if(r.nextDate>today()) throw Error('This item is not due yet.');
    const item=transaction({type:r.type,amountPaise:r.amount,category:r.category,date:r.nextDate,description:r.name});
    return {...state,transactions:[item,...state.transactions],recurring:state.recurring.map(x=>x.id===id?{...x,nextDate:nextRecurringDate(x)}:x)};
  }
  function emptyState(){
    return {version:2,demo:false,transactions:[],budgets:[],goals:[],recurring:[],theme:'dark'};
  }
  function seedState(){
    const state={...emptyState(),demo:true};
    const current=monthOf(today()), dayNow=Number(today().slice(8));
    const examples=[
      [1,'income','Salary',32000,'Monthly income'],[2,'expense','Housing',7500,'Rent'],
      [3,'expense','Food & dining',560,'Grocery run'],[4,'expense','Transport',460,'Metro & rides'],
      [5,'expense','Utilities',1180,'Electricity & Wi-Fi'],[7,'expense','Shopping',1299,'Everyday essentials'],
      [9,'expense','Food & dining',920,'Dining out'],[11,'income','Freelance',4500,'Website project'],
      [12,'expense','Education',850,'Online course'],[14,'expense','Entertainment',399,'Streaming'],
      [16,'expense','Food & dining',1350,'Weekly groceries'],[18,'expense','Health',680,'Pharmacy'],
      [20,'expense','Transport',740,'Travel pass'],[22,'expense','Shopping',890,'Clothing'],
      [24,'expense','Food & dining',640,'Cafe & snacks'],[26,'expense','Other',500,'Household supplies']
    ];
    for(let i=5;i>=0;i--){
      const month=monthShift(current,-i);
      for(const [day,type,category,amount,description] of examples){
        if(i===0&&day>dayNow)continue;
        const factor=type==='expense'?(1+(i%4)*.06):(i%2===0?1:.94);
        state.transactions.push(transaction({type,category,date:dateAt(month,day),amountPaise:Math.round(amount*100*factor),description},'demo-'+i+'-'+day));
      }
    }
    for(const [i,category,limit] of [[1,'Food & dining',4500],[2,'Shopping',3000],[3,'Transport',1800],[4,'Utilities',1500]]){
      state.budgets.push(newBudget({category,month:current,limit},'budget-'+i));
    }
    state.goals=[
      newGoal({name:'New laptop',target:75000,saved:28600,targetDate:dateAt(monthShift(current,5),25)},'goal-1'),
      newGoal({name:'Emergency fund',target:60000,saved:21500,targetDate:dateAt(monthShift(current,8),15)},'goal-2')
    ];
    state.recurring=[
      newRecurring({name:'Monthly rent',type:'expense',category:'Housing',amount:7500,date:dateAt(monthShift(current,1),2),frequency:'monthly'},'rec-1'),
      newRecurring({name:'Wi-Fi plan',type:'expense',category:'Utilities',amount:799,date:dateAt(current,Math.min(dayNow,28)),frequency:'monthly'},'rec-2'),
      newRecurring({name:'Monthly income',type:'income',category:'Salary',amount:32000,date:dateAt(monthShift(current,1),1),frequency:'monthly'},'rec-3')
    ];
    return state;
  }
  function validateState(input){
    if(!input||input.version!==2||!['transactions','budgets','goals','recurring'].every(k=>Array.isArray(input[k])&&input[k].length<=10000)) throw Error('Unsupported or invalid tracker backup.');
    const state={...emptyState(),demo:input.demo===true,theme:input.theme==='light'?'light':'dark'};
    const seen=new Set();
    const idOf=x=>{
      const id=clean(x?.id,100);
      if(!id||seen.has(id)) throw Error('Backup contains invalid or duplicate identifiers.');
      seen.add(id);return id;
    };
    state.transactions=input.transactions.map(x=>transaction({...x,amountPaise:x.amount},idOf(x)));
    state.budgets=input.budgets.map(x=>newBudget({...x,limitPaise:x.limit},idOf(x)));
    if(new Set(state.budgets.map(x=>x.month+'|'+x.category)).size!==state.budgets.length)throw Error('Backup contains duplicate category budgets.');
    state.goals=input.goals.map(x=>newGoal({...x,targetPaise:x.target,savedPaise:x.saved},idOf(x)));
    state.recurring=input.recurring.map(x=>newRecurring({...x,amountPaise:x.amount,date:x.nextDate},idOf(x)));
    return state;
  }
  function parseCSV(text) {
    const s=String(text).replace(/^\uFEFF/,'');
    const rows=[];let row=[],field='',quoted=false,closed=false;
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(quoted){
        if(c==='"'&&s[i+1]==='"'){field+='"';i++;}
        else if(c==='"'){quoted=false;closed=true;}
        else field+=c;
      }else if(c===','||c==='\n'||c==='\r'){
        row.push(field);field='';closed=false;
        if(c!==','){if(c==='\r'&&s[i+1]==='\n')i++;if(row.some(x=>x!==''))rows.push(row);row=[];}
      }else if(c==='"'&&!field&&!closed)quoted=true;
      else if(closed||c==='"')throw Error('Invalid CSV quoting.');
      else field+=c;
    }
    if(quoted)throw Error('CSV contains an unclosed quote.');
    row.push(field);if(row.some(x=>x!==''))rows.push(row);
    return rows;
  }
  function importCSV(text,existing=[]){
    const rows=parseCSV(text);
    if(!rows.length)throw Error('The CSV is empty.');
    const head=rows.shift().map(x=>x.trim().toLowerCase());
    for(const key of ['amount','date','type','category','description']) if(!head.includes(key)) throw Error('CSV must include amount, date, type, category and description columns.');
    if(rows.length>10000)throw Error('Import supports up to 10,000 rows per file.');
    const fingerprint=t=>JSON.stringify([t.type,t.amount,t.date,t.category,t.description]);
    const seen=new Set(existing.map(fingerprint));
    let skipped=0;
    const items=[];
    rows.forEach((row,i)=>{
      if(row.length!==head.length)throw Error('CSV row '+(i+2)+' has an invalid number of fields.');
      const get=k=>row[head.indexOf(k)];
      let t;
      try{t=transaction({amount:get('amount'),date:get('date').trim(),type:get('type'),category:get('category'),description:get('description')});}
      catch(e){throw Error('CSV row '+(i+2)+': '+e.message);}
      const key=fingerprint(t);
      if(seen.has(key)){skipped++;return;}
      seen.add(key);items.push(t);
    });
    return {items,skipped};
  }
  const csvCell=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
  const safeCell=value=>{const s=String(value??'');return csvCell(/^[\s]*[=+\-@]/.test(s)?"'"+s:s);};
  function exportCSV(tx){return '\uFEFFamount,date,type,category,description\r\n'+tx.map(t=>[fromPaise(t.amount),t.date,t.type,safeCell(t.category),safeCell(t.description)].join(',')).join('\r\n')+'\r\n';}
  return {CATEGORIES,COLORS,uid,today,validDate,monthOf,monthShift,dateAt,monthDays,addMonths,toPaise,fromPaise,money,fmtDate,fmtMonth,transaction,totals,balance,spending,trend,budgetStatus,filterTransactions,newBudget,newGoal,newRecurring,nextRecurringDate,recordRecurring,emptyState,seedState,validateState,parseCSV,importCSV,exportCSV};
});
