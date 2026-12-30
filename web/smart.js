/* Local statistical category suggestions and receipt-text analysis. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SmartTools=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const tokens=text=>[...new Set(String(text||'').toLowerCase().match(/[a-z0-9]{3,}/g)||[])].filter(t=>!/^\d+$/.test(t));
 const rules=[
  ['Food & dining',/grocery|groceries|restaurant|cafe|coffee|pizza|swiggy|zomato|lunch|dinner|food|bakery/i],
  ['Transport',/uber|ola|metro|bus|train|fuel|petrol|parking|toll|taxi/i],
  ['Housing',/rent|hostel|apartment|housing/i],
  ['Utilities',/electricity|wifi|wi-fi|internet|water bill|recharge|gas bill/i],
  ['Education',/course|tuition|books|exam|college|udemy|school/i],
  ['Health',/pharmacy|medicine|clinic|doctor|hospital|medical/i],
  ['Entertainment',/netflix|spotify|cinema|movie|streaming|game/i],
  ['Shopping',/amazon|flipkart|myntra|clothes|clothing|shop|mall/i],
  ['Travel',/hotel|flight|airline|holiday/i]
 ];
 function suggest(text,records,type='expense'){
  const words=tokens(text);if(!words.length)return null;
  const examples=records.filter(t=>t.type===type&&t.description&&t.category);
  const byCategory=new Map(),vocab=new Set();
  for(const record of examples){
   const data=byCategory.get(record.category)||{docs:0,count:0,words:new Map()};
   data.docs++;
   for(const token of tokens(record.description)){vocab.add(token);data.count++;data.words.set(token,(data.words.get(token)||0)+1);}
   byCategory.set(record.category,data);
  }
  const known=words.filter(x=>vocab.has(x));
  if(known.length&&byCategory.size>=2){
   const scores=[...byCategory].map(([category,d])=>{
    let score=Math.log((d.docs+1)/(examples.length+byCategory.size));
    for(const word of known)score+=Math.log(((d.words.get(word)||0)+1)/(d.count+Math.max(1,vocab.size)));
    return {category,score,evidence:known.some(w=>d.words.has(w))};
   }).sort((a,b)=>b.score-a.score);
   const best=scores[0],sum=scores.reduce((n,s)=>n+Math.exp(s.score-best.score),0),confidence=1/sum;
   if(best.evidence&&confidence>=.48&&best.score>scores[1].score+.15)return {category:best.category,method:'learned from matching descriptions',confidence};
  }
  if(type==='income'){
   const hit=[['Salary',/salary|payroll|stipend/i],['Freelance',/freelance|client|project payment/i],['Allowance',/allowance|pocket money/i],['Gift',/gift/i]].find(([,re])=>re.test(text));
   return hit?{category:hit[0],method:'keyword match'}:null;
  }
  const hit=rules.find(([,re])=>re.test(text));return hit?{category:hit[0],method:'keyword match'}:null;
 }
 function receipt(text,records=[]){
  const lines=String(text||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,500);
  let amount='',date='',merchant='';
  // Prefer explicit payable/grand totals; exclude subtotals, tax and payment-method lines.
  const matches=[];
  lines.forEach((line,i)=>{
   if(/sub[ -]?total|tax total|gst|vat|discount|change|cash tendered|round off|you saved/i.test(line))return;
   const marker=line.match(/\b(grand\s*total|amount\s*(?:payable|due)|net\s*(?:total|amount)|total\s*(?:amount|payable|due)?|balance\s*due)\b/i);
   if(!marker)return;
   const tail=line.slice(marker.index+marker[0].length);
   const raw=(tail.match(/(?:₹|\bINR\b|\bRs\.?\s*)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?!\d)/gi)||[]).at(-1);
   if(raw){
    const val=raw.replace(/[^\d.]/g,'');
    const n=Number(val);if(n>0&&Number.isFinite(n)&&n<=100000000)matches.push({amount:n.toFixed(2),rank:/grand|payable|amount due|net amount/i.test(marker[0])?2:1,i});
   }
  });
  if(matches.length)amount=matches.sort((a,b)=>b.rank-a.rank||b.i-a.i)[0].amount;
  const source=lines.join(' ');
  let m=source.match(/\b(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/);
  if(m)date=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  else {m=source.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](20\d{2})\b/);if(m)date=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');}
  if(date){const [y,mo,d]=date.split('-').map(Number);if(mo<1||mo>12||d<1||d>new Date(y,mo,0).getDate())date='';}
  merchant=lines.slice(0,6).find(l=>/[a-zA-Z]{3}/.test(l)&&!/(invoice|receipt|tax|gstin|date\s*:|tel\s*:|address|\btotal\b)/i.test(l))||'';
  merchant=merchant.slice(0,100);
  const suggestion=suggest(merchant+' '+source,records,'expense');
  return {amount,date,merchant,category:suggestion?.category||'',method:suggestion?.method||''};
 }
 return {tokens,suggest,receipt};
});
