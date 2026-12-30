/* Private, dependency-free spending intelligence. Numerical models use integer paise.
   This is an explainable statistical assistant, not a generative language model. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'));
 else root.SpendAI=factory(root.ExpenseCore);
})(typeof globalThis!=='undefined'?globalThis:this,function(C){
 'use strict';
 const sum=rows=>rows.reduce((n,t)=>n+t.amount,0);
 const median=values=>{const s=[...values].sort((a,b)=>a-b),m=Math.floor(s.length/2);return s.length?(s.length%2?s[m]:(s[m-1]+s[m])/2):0;};
 const norm=s=>String(s??'').toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const cash=n=>C.money(Math.round(n),2);
 const expenses=(state,month,asOf='9999-12-31')=>state.transactions.filter(t=>t.type==='expense'&&C.monthOf(t.date)===month&&t.date<=asOf);
 // Only months with recorded expenses are evidence. Missing months are not treated as zero.
 function history(state,month,today=C.today()){
  const limit=C.monthOf(today);
  return Array.from({length:6},(_,i)=>C.monthShift(month,i-6)).filter(m=>m<limit)
   .map(m=>({month:m,rows:expenses(state,m,today)})).filter(x=>x.rows.length);
 }
 function weighted(values){
  return Math.round(values.reduce((s,x,i)=>s+x*(i+1),0)/(values.length*(values.length+1)/2));
 }
 function forecast(state,month,today=C.today()){
  const current=C.monthOf(today);
  // Forecast next month as of the selected month; never include incomplete or future months.
  const next=C.monthShift(month,1),end=next<current?next:current;
  const series=history(state,end,today).map(h=>({month:h.month,amount:sum(h.rows)}));
  if(month>current||series.length<3)return {available:false,next,months:series.length};
  const estimate=weighted(series.map(x=>x.amount));
  // A historical observed range, not a probabilistic confidence interval.
  const amounts=series.map(x=>x.amount);
  return {available:true,next,months:series.length,estimate,low:Math.min(...amounts),high:Math.max(...amounts),series};
 }
 function anomalies(state,month,today=C.today()){
  const prior=history(state,month,today).flatMap(h=>h.rows),rows=expenses(state,month,today),byCat=new Map();
  for(const t of prior){if(!byCat.has(t.category))byCat.set(t.category,[]);byCat.get(t.category).push(t.amount);}
  const models=new Map([...byCat].filter(([,a])=>a.length>=4).map(([cat,a])=>{const mid=median(a),mad=median(a.map(n=>Math.abs(n-mid)));return [cat,{mid,mad,count:a.length}];}));
  const seen=new Map(),out=[];
  for(const t of [...rows].sort((a,b)=>a.date.localeCompare(b.date))){
   const m=models.get(t.category);
   if(m&&t.amount>=Math.max(m.mid*2,m.mid+3*1.4826*m.mad,m.mid+10000)){
    out.push({id:t.id,kind:'high',description:t.description||t.category,amount:t.amount,date:t.date,baseline:m.mid,count:m.count,reason:cash(t.amount)+' vs '+cash(m.mid)+' typical in '+t.category+' ('+m.count+' historical records).'});
   }
   if(norm(t.description)){
    const key=JSON.stringify([t.date,t.amount,t.category,norm(t.description)]);
    if(seen.has(key))out.push({id:t.id,kind:'duplicate',description:t.description,amount:t.amount,date:t.date,reason:'Same date, amount, category and description as another recorded expense. Check whether both are legitimate.'});
    else seen.set(key,t.id);
   }
  }
  return out.sort((a,b)=>b.amount-a.amount||b.date.localeCompare(a.date));
 }
 function budgets(state,month,today=C.today()){
  const current=C.monthOf(today),day=Number(today.slice(8)),days=C.monthDays(month);
  const hist=history(state,month,today);
  return C.budgetStatus(state,month).map(b=>{
   const actual=sum(expenses(state,month,today).filter(t=>t.category===b.category));
   // Historical category totals only from months with expenses; absent categories may be unrecorded.
   const observed=hist.map(h=>sum(h.rows.filter(t=>t.category===b.category))).filter(n=>n>0);
   let projected=null;
   if(month===current&&day>=7&&day<days&&observed.length>=2){
    const run=actual*days/day,base=weighted(observed),w=day/days;
    projected=Math.max(actual,Math.round(base*(1-w)+run*w));
   }
   const status=actual>b.limit?'over':actual===b.limit?'limit':projected!==null&&projected>b.limit?'risk':actual>=b.limit*.8?'near':'on-track';
   return {...b,spent:actual,remaining:b.limit-actual,ratio:actual/b.limit,projected,status,evidenceMonths:observed.length};
  }).sort((a,b)=>{const rank={over:0,limit:1,risk:2,near:3,'on-track':4};return rank[a.status]-rank[b.status]||b.ratio-a.ratio;});
 }
 function goalPlans(state,today=C.today()){
  return state.goals.map(g=>{
   const remaining=Math.max(0,g.target-g.saved),late=g.targetDate<today;
   const months=Math.max(1,(Number(g.targetDate.slice(0,4))-Number(today.slice(0,4)))*12+Number(g.targetDate.slice(5,7))-Number(today.slice(5,7))+1);
   return {...g,remaining,late,months,monthly:late?null:Math.ceil(remaining/months)};
  });
 }
 const examples={
  spending:['how much did i spend','total expenses','monthly spending','kharcha kitna hua','money spent','expense total','spent on food'],
  income:['how much did i earn','total income','salary received','monthly earnings','income amount'],
  balance:['what is my balance','money left','net income after expenses','how much is left','monthly net','bachat kitni'],
  top:['where does my money go','highest expense category','top spending categories','biggest expense','spend most','largest expenses'],
  comparison:['compare spending with last month','spending trend','am i spending more','previous month comparison','expenses increased'],
  forecast:['predict next month expenses','how much will i spend','spending forecast','expected expenses','future spending prediction'],
  budget:['am i within budget','budget status','budget overspending','can i stay within my budget','at risk budget','remaining budget'],
  unusual:['any unusual expenses','detect duplicate transactions','suspicious spending','outliers','unusual transactions','large purchase'],
  saving:['how can i save money','where can i reduce expenses','ways to cut spending','spending reduction','save more'],
  goals:['how much to save for my goal','savings goal progress','target savings','monthly goal contribution','goal plan'],
  recurring:['when are bills due','upcoming subscriptions','recurring payments due','overdue bills','scheduled expense']
 };
 const stop=new Set(['i','my','me','the','a','an','is','are','to','of','for','in','on','and','do','did','can','will','what','how','much','this','please','month']);
 const terms=s=>norm(s).split(' ').filter(w=>w&&!stop.has(w));
 // TF-IDF nearest-example classifier trained on the small, explicit example corpus; cosine similarity.
 const docs=Object.entries(examples).flatMap(([intent,list])=>list.map(s=>({intent,tokens:terms(s)})));
 const df=new Map();for(const d of docs)for(const t of new Set(d.tokens))df.set(t,(df.get(t)||0)+1);
 const vector=words=>{const v=new Map();for(const w of words)if(df.has(w))v.set(w,(v.get(w)||0)+Math.log((docs.length+1)/(df.get(w)+1))+1);return v;};
 const cosine=(a,b)=>{let dot=0,aa=0,bb=0;for(const [k,v] of a){aa+=v*v;dot+=v*(b.get(k)||0);}for(const v of b.values())bb+=v*v;return aa&&bb?dot/Math.sqrt(aa*bb):0;};
 const training=docs.map(d=>({...d,v:vector(d.tokens)}));
 function classify(question){
  const q=norm(question);
  if(/\b(invest|investment|stocks?|crypto|loan|shares|tax|insurance|buy|sell|transfer|delete|password|credit card|bank account)\b/.test(q))return null;
  // Clear, transparent intent cues take precedence over similarity.
  if(/\b(goal|goals|target savings)\b/.test(q))return 'goals';
  if(/\b(forecast|predict|prediction|projected|next month|future spending)\b/.test(q))return 'forecast';
  if(/\b(unusual|outlier|duplicate|suspicious|anomaly|anomalies)\b/.test(q))return 'unusual';
  if(/\b(budget|budgets|overspending)\b/.test(q))return 'budget';
  if(/\b(bill|bills|recurring|subscriptions|overdue)\b/.test(q))return 'recurring';
  if(/\b(compare|comparison|trend|increased|decreased|spending more|spending less)\b/.test(q))return 'comparison';
  if(/\b(top|highest|largest|biggest|spend most|money go)\b/.test(q))return 'top';
  if(/\b(save more|save money|reduce|cut spending|cut expenses|spending reduction)\b/.test(q))return 'saving';
  if(/\b(balance|money left|monthly net|net income|left after|bachat)\b/.test(q))return 'balance';
  if(/\b(income|earn|earned|earnings|salary)\b/.test(q))return 'income';
  if(/\b(spend|spent|spending|expense|expenses|kharcha)\b/.test(q))return 'spending';
  const v=vector(terms(q)),scores=new Map();
  for(const d of training)scores.set(d.intent,Math.max(scores.get(d.intent)||0,cosine(v,d.v)));
  const s=[...scores].sort((a,b)=>b[1]-a[1]);
  return s[0]?.[1]>=.48&&s[0][1]-(s[1]?.[1]||0)>=.12?s[0][0]:null;
 }
 const aliases={'Food & dining':['food','dining','groceries','grocery','restaurant','eating'],'Transport':['transport','travel pass','fuel','petrol','rides','metro'],'Housing':['housing','rent','hostel'],'Utilities':['utilities','electricity','wifi','internet'],'Shopping':['shopping','clothes','clothing'],'Health':['health','medical','medicine','pharmacy'],'Education':['education','books','course','tuition'],'Entertainment':['entertainment','movies','streaming'],'Travel':['travel','flight','hotel'],'Other':['other']};
 function category(question,state){
  const q=' '+norm(question)+' ';
  const names=[...new Set([...C.CATEGORIES.expense,...state.transactions.filter(t=>t.type==='expense').map(t=>t.category)])];
  // Longest alias first prevents 'travel' matching 'travel pass'.
  const candidates=names.flatMap(name=>[name,...(aliases[name]||[])].map(word=>({name,word:norm(word)}))).filter(x=>x.word).sort((a,b)=>b.word.length-a.word.length);
  return candidates.find(x=>q.includes(' '+x.word+' '))?.name||null;
 }
 function answer(question,state,selectedMonth,today=C.today()){
  const q=norm(question).slice(0,500),intent=classify(q),current=C.monthOf(today);
  const month=/\b(last month|previous month)\b/.test(q)&&intent!=='comparison'?C.monthShift(current,-1):/\b(this month|current month)\b/.test(q)?current:selectedMonth;
  const title=C.fmtMonth(month),out=(text,detail='',id=intent)=>({intent:id,month,text,detail});
  const tx=state.transactions.filter(t=>t.date<=today),t=C.totals(tx,month),groups=C.spending(tx,month),cat=category(question,state);
  const noData='No recorded transactions for '+title+'. Add or import records to get useful answers.';
  if(!intent)return out('I can help with recorded expenses, income, balances, budgets, spending comparisons, savings goals, recurring bills and expense predictions. Try one of the prompts below.','I do not make payments, modify your records or provide investment advice.','unsupported');
  // Don't silently substitute the whole month for a narrower, unsupported request.
  const clarify=()=>out('I can check one category for the reporting month, this month or last month. Choose a month above or try “How much did I spend on food last month?”','For specific merchants or dates, use Transactions and its search filters.','unsupported');
  if(['spending','top','comparison','balance','income','budget'].includes(intent)&&/\b(today|yesterday|week|weekly|year|yearly|quarter|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|\d{4})\b/.test(q))return clarify();
  if(intent==='spending'&&!cat&&/\b(on|at|for|from)\s+(?!this month|last month|the month|previous month|current month)/.test(q))return clarify();
  if(intent==='spending'&&cat&&/\b(and|versus|vs)\b/.test(q.replace(/food and dining/g,'food')))return clarify();
  if(intent==='spending'){const rows=expenses(state,month,today).filter(t=>!cat||t.category===cat);return out(rows.length?'You recorded '+cash(sum(rows))+' in '+(cat||'expenses')+' during '+title+'.':(cat?'No '+cat+' expenses are recorded for '+title+'.':noData),rows.length?rows.length+' expense record'+(rows.length===1?'':'s')+'. This is based only on recorded data.':'');}
  if(intent==='income'&&/\bsalary\b/.test(q)){
   const salary=tx.filter(row=>row.type==='income'&&row.category.toLowerCase()==='salary'&&C.monthOf(row.date)===month);
   return out(salary.length?'Recorded salary for '+title+' is '+cash(sum(salary))+'.':'No salary is recorded for '+title+'.');
  }
  if(intent==='income')return out(t.count?'Recorded income for '+title+' is '+cash(t.income)+'.':noData,'This excludes unrecorded income.');
  if(intent==='balance')return out(t.count?'Your net recorded income after expenses for '+title+' is '+cash(t.net)+'. Your cumulative recorded balance through that month is '+cash(t.balance)+'.':noData,'These are tracker figures, not a verified bank balance.');
  if(intent==='top')return out(groups.length?groups.slice(0,3).map((g,i)=>(i+1)+'. '+g.category+' — '+cash(g.amount)+' ('+Math.round(g.amount/t.expense*100)+'%)').join('\n'):noData,'Top expense categories for '+title+'.');
  if(intent==='comparison'){
   const prev=C.monthShift(month,-1),scope=cat?tx.filter(row=>row.category===cat):tx,p=C.totals(scope,prev),now=C.totals(scope,month);
   if(!p.expense||!now.expense)return out('Both '+title+' and '+C.fmtMonth(prev)+' need recorded expenses for a meaningful comparison.');
   // Current month comparison only through the same day of the previous month.
   const isCurrent=month===current,prevCut=C.dateAt(prev,Number(today.slice(8)));
   const baseline=isCurrent?sum(expenses({transactions:scope},prev,prevCut)):p.expense;
   if(!baseline)return out('No comparable expenses are recorded through the same day last month.');
   const change=(now.expense-baseline)/baseline*100;
   return out('You recorded '+cash(now.expense)+(cat?' in '+cat:'')+' vs '+cash(baseline)+' in the comparison period ('+Math.abs(change).toFixed(1)+'% '+(change>0?'higher':change<0?'lower':'change')+').',isCurrent?'Compared through the same calendar day last month.':'Compared with the complete previous calendar month.');
  }
  if(intent==='forecast'){
   const f=forecast(state,month,today);
   return f.available?out('Estimated expenses for '+C.fmtMonth(f.next)+': '+cash(f.estimate)+'.','Weighted average of '+f.months+' prior recorded months; historical range '+cash(f.low)+'–'+cash(f.high)+'. Not a guaranteed outcome.'):out('I need at least three previous completed months with recorded expenses to estimate the next month.','Currently '+f.months+' usable months.');
  }
  if(intent==='budget'){
   const all=budgets(state,month,today).filter(b=>!cat||b.category===cat);
   if(!all.length)return out('No matching budgets have been set for '+title+'. Add budgets to receive personalized alerts.');
   return out(all.slice(0,5).map(b=>b.category+': '+cash(b.spent)+' of '+cash(b.limit)+(b.remaining<0?' — '+cash(-b.remaining)+' over limit':b.projected!==null&&b.projected>b.limit?' — projected '+cash(b.projected)+' (risk)': ' — '+cash(b.remaining)+' remaining')).join('\n'),'Projection uses prior category spending and current recorded pace when enough data is available.');
  }
  if(intent==='unusual'){
   const list=anomalies(state,month,today);
   return out(list.length?list.slice(0,5).map(a=>a.description+' — '+a.reason).join('\n'):'No unusual or matching duplicate expenses were flagged for '+title+'.','High-spend detection requires at least four prior transactions in the same category. Flags are review suggestions, not proof of fraud.');
  }
  if(intent==='saving'){
   const discretionary=groups.filter(g=>['Food & dining','Shopping','Entertainment','Travel','Other'].includes(g.category));
   if(!discretionary.length)return out('There is not enough discretionary spending recorded for '+title+' to suggest a reduction. Start by reviewing recurring expenses and tracking your purchases.');
   const g=discretionary[0];return out('Review your '+g.category+' spending ('+cash(g.amount)+'). If you chose to reduce this category by 10%, the illustrative saving would be '+cash(Math.round(g.amount*.1))+'.','This is a scenario, not a guarantee or a requirement. Keep essential expenses covered and choose a realistic target.');
  }
  if(intent==='goals'){
   const g=goalPlans(state,today);
   return out(g.length?g.slice(0,5).map(x=>x.name+': '+(x.remaining===0?'target reached':cash(x.remaining)+' remaining'+(x.late?' — target date passed':' · about '+cash(x.monthly)+' per calendar month through target date'))).join('\n'):'No savings goals yet. Create a goal to calculate the remaining contribution.','Goal progress is manually tracked and does not move money.');
  }
  if(intent==='recurring'){
   const due=state.recurring.filter(r=>r.type==='expense').sort((a,b)=>a.nextDate.localeCompare(b.nextDate));
   return out(due.length?due.slice(0,5).map(r=>r.name+': '+cash(r.amount)+' · '+C.fmtDate(r.nextDate)+(r.nextDate<=today?' (due)':'')).join('\n'):'No scheduled expense items have been added.','Scheduled items are not automatically paid or recorded.');
  }
  return out('Try asking about spending, budgets or goals.');
 }
 return {forecast,anomalies,budgets,goalPlans,classify,answer};
});
