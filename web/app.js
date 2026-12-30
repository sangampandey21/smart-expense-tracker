/* Local-first dashboard with optional same-computer SQLite account workspaces. */
(() => {
  'use strict';
  const C=window.ExpenseCore, AI=window.SpendAI;
  const KEY='smart-spend-web-v2';
  const $=s=>document.querySelector(s);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=(n,precise=false)=>C.money(n,precise||n%100!==0?2:0);
  const pct=n=>Math.round(n*100);
  const views={dashboard:'Overview',assistant:'Smart AI',transactions:'Transactions',budgets:'Budgets',goals:'Savings goals',recurring:'Recurring',reports:'Reports',settings:'Settings & data'};
  const symbols={'Food & dining':'◔',Shopping:'▧',Transport:'⇢',Housing:'⌂',Utilities:'ϟ',Health:'✚',Education:'▤',Entertainment:'♪',Travel:'✈',Salary:'↓',Freelance:'◇',Allowance:'↓',Business:'▣',Gift:'✦',Other:'•'};
  let storageError='';
  let state=(()=>{try{const raw=localStorage.getItem(KEY);return raw?C.validateState(JSON.parse(raw)):C.seedState();}catch(e){storageError='Saved data could not be read. Use Settings to restore a valid backup.';return C.seedState();}})();
  let stored=!storageError;
  let view='dashboard',selectedMonth=C.monthOf(C.today());
  let chat=[],chatDraft='';
  let filters={type:'all',category:'all',search:'',sort:'latest',allDates:false};
  let modalAction=null, toastTimer, oldFocus=null;
  let remoteSession=null,remoteBusy=false,localSnapshot=null;
  const monthInput=$('#month-select');
  const modal=$('#modal');
  const viewEl=$('#view');
  monthInput.value=selectedMonth;
  const isMonthly=()=>['dashboard','assistant','transactions','budgets','reports'].includes(view);
  const showToast=(message,error=false)=>{
    const t=$('#toast');t.textContent=message;t.classList.toggle('error',error);t.hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,4300);
  };
  function persist(next, announce=''){
    const clean=C.validateState(next);
    if(clean.demo!==state.demo){chat=[];chatDraft='';}
    if(remoteSession){
      if(remoteBusy){showToast('Please wait for the previous account save.',true);return;}
      remoteBusy=true;
      const session=remoteSession;
      session.save(clean).then(result=>{
        if(remoteSession!==session)return;
        state=C.validateState(result.state);storageError='';stored=true;render();
        if(announce)showToast(announce);
      }).catch(err=>{
        if(remoteSession===session)showToast(err.message||'Account save failed; previous data is unchanged.',true);
      }).finally(()=>{remoteBusy=false;});
      return;
    }
    state=clean;
    try{localStorage.setItem(KEY,JSON.stringify(clean));stored=true;storageError='';}
    catch(e){stored=false;storageError='Browser storage is unavailable. Export a backup before closing this page.';}
    applyTheme();render();
    if(!stored)showToast(storageError,true);else if(announce)showToast(announce);
  }
  function applyTheme(){
    document.documentElement.dataset.theme=state.theme;
    $('#theme-label').textContent=state.theme==='dark'?'Light appearance':'Dark appearance';
    $('#theme-icon').textContent=state.theme==='dark'?'☀':'☾';
    $('#workspace-mode').textContent=remoteSession?'SQLite account · '+remoteSession.username:state.demo?'Sample data':'Local records';
    if($('#privacy-title'))$('#privacy-title').textContent=remoteSession?'Account workspace':'Local workspace';
    if($('#privacy-copy'))$('#privacy-copy').textContent=remoteSession?'Saved to your local SQLite database.':'Your data stays in this browser.';
  }
  function closeMenu(){
    $('#sidebar').classList.remove('open');$('#menu-overlay').hidden=true;$('#menu-toggle').setAttribute('aria-expanded','false');
  }
  function setView(next,scroll=true){
    if(!views[next])next='dashboard';
    view=next;history.replaceState(null,'','#'+view);closeMenu();render();
    if(scroll){window.scrollTo({top:0,behavior:'instant'});$('#main').focus({preventScroll:true});}
  }
  const action=(name,label,kind='secondary-button',id='')=>`<button class="${kind}" data-action="${name}"${id?' data-id="'+esc(id)+'"':''}>${esc(label)}</button>`;
  const iconAction=(name,label,symbol,id)=>`<button class="icon-button small" data-action="${name}" data-id="${esc(id)}" title="${esc(label)}" aria-label="${esc(label)}">${esc(symbol)}</button>`;
  const pageHeading=(title,desc,actions='')=>`<div class="page-heading"><div><h1>${esc(title)}</h1><p>${esc(desc)}</p></div>${actions?'<div class="page-actions">'+actions+'</div>':''}</div>`;
  const panelHead=(title,desc='',extra='')=>`<div class="panel-header"><div><h2>${esc(title)}</h2>${desc?'<p>'+esc(desc)+'</p>':''}</div>${extra}</div>`;
  const empty=(title,desc,btn='')=>`<div class="empty-state"><strong>${esc(title)}</strong><p>${esc(desc)}</p>${btn}</div>`;
  const mini=(label,value)=>`<div class="mini-stat"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
  const progress=(ratio)=>`<div class="progress-track" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,Math.max(0,pct(ratio)))}" aria-label="Progress"><div class="progress-fill ${ratio>1?'over':ratio>=.8?'near':''}" style="width:${Math.min(100,Math.max(0,pct(ratio)))}%"></div></div>`;
  const stat=(label,value,detail,symbol,cls='')=>`<article class="stat ${cls}"><div class="stat-top"><span class="stat-label">${esc(label)}</span><span class="stat-icon" aria-hidden="true">${esc(symbol)}</span></div><div class="stat-value">${esc(value)}</div><div class="stat-detail">${esc(detail)}</div></article>`;
  const demoBanner=()=>state.demo?`<div class="demo-strip"><span><strong>Sample workspace.</strong> These are illustrative records, not your actual finances.</span>${action('start-fresh','Start with your own records','plain-button')}</div>`:'';
  const statusBanner=()=>storageError?`<div class="demo-strip" role="alert"><span>${esc(storageError)}</span>${action('backup','Export backup','plain-button')}</div>`:'';
  function render(){
    applyTheme();$('#crumb').textContent=views[view];document.title=views[view]+' | Smart Expense Tracker';
    monthInput.hidden=!isMonthly();monthInput.value=selectedMonth;
    document.querySelectorAll('.nav-item').forEach(b=>{const active=b.dataset.view===view;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    const content=({dashboard,assistant,transactions,budgets,goals,recurring,reports,settings})[view]();
    viewEl.innerHTML=statusBanner()+content;
    if(view==='transactions') renderTransactionResults();
  }
  function chart(){
    const tr=C.trend(state.transactions,selectedMonth), max=Math.max(100000,...tr.flatMap(x=>[x.income,x.expense]));
    const magnitude=Math.pow(10,Math.floor(Math.log10(max/100)));
    const rounded=Math.ceil(max/100/magnitude*2)/2*magnitude*100;
    const short=n=>n===0?'₹0':n>=10000000?'₹'+(n/10000000).toFixed(1)+'L':n>=100000?'₹'+(n/100000).toFixed(n%100000===0?0:1)+'k':money(n);
    const axis=Array.from({length:5},(_,i)=>`<span>${esc(short(rounded*(4-i)/4))}</span>`).join('');
    return `<article class="panel panel-pad">${panelHead('Cash flow','Income and expenses · last 6 months','<div class="legend"><span><i class="income-bg"></i>Income</span><span><i class="expense-bg"></i>Expenses</span></div>')}<div class="chart" role="img" aria-label="${esc(tr.map(x=>C.fmtMonth(x.month)+': income '+money(x.income)+', expenses '+money(x.expense)).join('; '))}"><div class="axis" aria-hidden="true">${axis}</div><div class="plot" aria-hidden="true">${tr.map(x=>`<div class="bar-group"><div class="bar-pair"><div class="bar income" title="${esc(C.fmtMonth(x.month)+' income '+money(x.income))}" style="height:${x.income/rounded*100}%"></div><div class="bar expense" title="${esc(C.fmtMonth(x.month)+' expenses '+money(x.expense))}" style="height:${x.expense/rounded*100}%"></div></div><span class="bar-label ${x.month===selectedMonth?'current':''}">${esc(C.fmtMonth(x.month).split(' ')[0].slice(0,3))}</span></div>`).join('')}</div></div></article>`;
  }
  function breakdown(){
    const groups=C.spending(state.transactions,selectedMonth),total=groups.reduce((n,g)=>n+g.amount,0);
    const chartGroups=groups.length>5?[...groups.slice(0,4),{category:'Other categories',amount:groups.slice(4).reduce((n,g)=>n+g.amount,0)}]:groups;
    let start=0;
    const gradient=chartGroups.map((g,i)=>{const end=start+100*g.amount/total;const str=C.COLORS[i]+' '+start+'% '+end+'%';start=end;return str;}).join(',');
    return `<article class="panel panel-pad">${panelHead('Spending breakdown',C.fmtMonth(selectedMonth))}${total?`<div class="donut-layout"><div class="donut" role="img" aria-label="${esc(chartGroups.map(g=>g.category+' '+money(g.amount)).join(', '))}" style="background:conic-gradient(${gradient})"><div class="donut-hole"><small>Total spent</small><strong>${esc(money(total))}</strong></div></div><div class="donut-list">${chartGroups.map((g,i)=>`<div class="donut-list-row"><i class="swatch" style="background:${C.COLORS[i]}"></i><span class="donut-name" title="${esc(g.category)}">${esc(g.category)}</span><strong>${Math.round(100*g.amount/total)}%</strong></div>`).join('')}</div></div>`:empty('No spending yet','Expenses for this month will appear here.')}</article>`;
  }
  function txTable(items,compact=false){
    if(!items.length)return empty('No transactions found','Add a transaction or change your filters.',action('add-transaction','Add transaction','primary-button'));
    return `<div class="table-wrap"><table class="table"><thead><tr><th>Transaction</th><th>Date</th>${compact?'':'<th>Category</th><th>Type</th>'}<th>Amount</th>${compact?'':'<th><span class="sr-only">Actions</span></th>'}</tr></thead><tbody>${items.map(t=>`<tr><td><div class="tx-name"><span class="tx-icon ${t.type==='income'?'income-icon':''}" aria-hidden="true">${esc(symbols[t.category]||'•')}</span><div><strong title="${esc(t.description||t.category)}">${esc(t.description||t.category)}</strong><small>${esc(t.category)}</small></div></div></td><td>${esc(C.fmtDate(t.date))}</td>${compact?'':`<td><span class="pill">${esc(t.category)}</span></td><td class="${t.type==='income'?'positive':'negative'}">${t.type==='income'?'Income':'Expense'}</td>`}<td class="amount ${t.type==='income'?'positive':'negative'}">${t.type==='income'?'+':'−'}${esc(money(t.amount,true))}</td>${compact?'':`<td><div class="action-row">${iconAction('edit-transaction','Edit transaction','✎',t.id)}${iconAction('delete-transaction','Delete transaction','×',t.id)}</div></td>`}</tr>`).join('')}</tbody></table></div>`;
  }
  function budgetOverview(){
    const bs=C.budgetStatus(state,selectedMonth);
    return `<article class="panel panel-pad">${panelHead('Budget tracker','Monthly category limits',action('view-budgets','Manage','plain-button'))}${bs.length?`<div class="progress-list">${bs.slice(0,4).map(b=>`<div><div class="progress-top"><strong>${esc(b.category)}</strong><span>${esc(money(b.spent))} / ${esc(money(b.limit))}</span></div>${progress(b.ratio)}<div class="progress-caption ${b.ratio>1?'negative':''}">${b.remaining>=0?esc(money(b.remaining))+' remaining':esc(money(-b.remaining))+' over budget'}</div></div>`).join('')}</div>`:empty('Set monthly limits','Create a category budget.',action('add-budget','Add budget','secondary-button'))}</article>`;
  }
  function insights(){
    const t=C.totals(state.transactions,selectedMonth),previous=C.totals(state.transactions,C.monthShift(selectedMonth,-1)),groups=C.spending(state.transactions,selectedMonth),bs=C.budgetStatus(state,selectedMonth),due=state.recurring.filter(r=>r.nextDate<=C.today());
    const messages=[];
    if(groups.length)messages.push(['◎','Largest expense category',groups[0].category+' accounts for '+Math.round(100*groups[0].amount/t.expense)+'% of this month’s expenses.']);
    if(previous.expense>0){const change=(t.expense-previous.expense)/previous.expense;messages.push(['⇅','Month-over-month spending',Math.abs(Math.round(change*100))+'% '+(change>0?'higher':change<0?'lower':'change')+' than the previous month.']);}
    if(bs.some(b=>b.ratio>=.8))messages.push(['◷','Budget attention',bs.filter(b=>b.ratio>=.8).length+' of your category limits are at least 80% used.']);
    if(due.length)messages.push(['↻','Recurring items due',due.length+' scheduled items are due or overdue. Review them before recording payments.']);
    if(!messages.length)messages.push(['✦','Your insights will appear here','Add transactions and monthly budgets to see summaries calculated from your records.']);
    return `<article class="panel panel-pad">${panelHead('Smart insights','Calculated from your records')}${'<div class="insights">'+messages.map(m=>`<div class="insight"><span class="insight-icon" aria-hidden="true">${m[0]}</span><div><strong>${esc(m[1])}</strong><p>${esc(m[2])}</p></div></div>`).join('')+'</div>'}</article>`;
  }
  function dashboard(){
    const t=C.totals(state.transactions,selectedMonth),prev=C.totals(state.transactions,C.monthShift(selectedMonth,-1));
    const diff=(n,p)=>p===0?'No prior month comparison':(n>=p?'+':'−')+Math.abs(Math.round((n-p)/p*100))+'% vs previous month';
    return pageHeading('Your financial overview','Track what comes in, what goes out, and where your money goes.',action('view-assistant','✦ Ask Smart AI','primary-button')+action('scan-receipt','▤ Read receipt')+action('export-month','⇩ Export month'))+demoBanner()+
      `<section class="stats-grid" aria-label="Financial summary">${stat('Balance through month',money(t.balance),'All recorded income less expenses','₹','hero-stat')}${stat('Monthly income',money(t.income),diff(t.income,prev.income),'↓')}${stat('Monthly expenses',money(t.expense),diff(t.expense,prev.expense),'↑')}${stat('Monthly net',money(t.net),t.income?'Net / income: '+Math.round(t.net/t.income*100)+'%':'Income not recorded','≈')}</section>
      <div class="dashboard-grid">${chart()}${breakdown()}<article class="panel table-panel">${panelHead('Recent transactions',C.fmtMonth(selectedMonth),action('view-transactions','View all','plain-button'))}${txTable(C.filterTransactions(state.transactions,{month:selectedMonth}).slice(0,5),true)}</article>${budgetOverview()}${insights()}</div>`;
  }
  const aiPrompts=['How much did I spend?','Predict next month expenses','Am I within budget?','Where can I save money?','Any unusual expenses?','How much to save for my goal?','Compare spending with last month','What bills are due?'];
  function askAI(q){
    const question=String(q||'').trim().slice(0,500);if(!question)return;
    const result=AI.answer(question,state,selectedMonth);chat=[...chat,{question,...result}].slice(-14);chatDraft='';render();
    const thread=$('#ai-thread');if(thread)thread.scrollTop=thread.scrollHeight;
    $('#ai-question')?.focus();
  }
  function assistant(){
    const f=AI.forecast(state,selectedMonth),alerts=AI.budgets(state,selectedMonth),flagged=AI.anomalies(state,selectedMonth);
    const atRisk=alerts.filter(b=>b.status!=='on-track'),period=C.fmtMonth(selectedMonth);
    const budgetLabels={over:'Over limit',limit:'Limit reached',near:'Near limit',risk:'Forecast risk','on-track':'Within limit'};
    return pageHeading('Smart AI','Ask questions, spot spending patterns and plan ahead.',action('ai-clear','Clear chat'))+demoBanner()+
      '<div class="ai-intro"><div class="ai-orb" aria-hidden="true">✦</div><div><strong>Private spending intelligence</strong><p>Answers use your saved records and transparent statistical models. No API key, external AI provider or data upload required.</p></div><span class="ai-local"><i></i> On-device</span></div>'+
      '<div class="ai-metrics">'+
      stat('Next-month estimate',f.available?money(f.estimate):'Not enough data',f.available?C.fmtMonth(f.next)+' · '+f.months+' observed months':'At least 3 completed months needed','≈')+
      stat('Budget attention',String(atRisk.length),alerts.length?'Of '+alerts.length+' category budgets · '+period:'Set category budgets first','◷')+
      stat('Review flags',String(flagged.length),period+' · not proof of fraud','◎')+'</div>'+
      '<div class="ai-layout"><article class="panel ai-chat">'+
      panelHead('Ask Smart AI','Current context: '+period,'<span class="ai-status">Read-only assistant</span>')+
      '<div id="ai-thread" class="ai-thread" role="log" aria-live="polite" aria-label="Assistant conversation">'+(chat.length?chat.map(m=>'<div class="ai-message user"><span>You</span><p>'+esc(m.question)+'</p></div><div class="ai-message assistant-msg"><span>✦ Smart AI · '+esc(C.fmtMonth(m.month))+'</span><p>'+esc(m.text)+'</p>'+(m.detail?'<small>'+esc(m.detail)+'</small>':'')+'</div>').join(''):'<div class="ai-welcome"><div class="ai-orb" aria-hidden="true">✦</div><h2>How can I help with your spending?</h2><p>Ask about expenses, balances, budgets, predicted costs or savings goals.</p></div>')+'</div>'+
      '<div class="ai-prompts">'+aiPrompts.map(q=>action('ai-prompt',q,'ai-chip',q)).join('')+'</div>'+
      '<form id="ai-form" class="ai-composer"><label class="sr-only" for="ai-question">Ask a spending question</label><input id="ai-question" maxlength="500" autocomplete="off" placeholder="e.g. How much did I spend on food last month?" value="'+esc(chatDraft)+'" required><button class="primary-button" type="submit">Ask AI</button></form>'+
      '<p class="ai-foot">Rule-guided language matching and statistical models, not a general-purpose chatbot. Chat is kept only for this session and cleared when you switch workspaces.</p></article>'+
      '<div class="ai-side"><article class="panel panel-pad">'+panelHead('Spending forecast','Weighted recent-month average')+(f.available?'<div class="forecast-estimate">'+esc(money(f.estimate,true))+'</div><p class="ai-note">Estimated '+esc(C.fmtMonth(f.next))+' expenses. Historical observed range: '+esc(money(f.low))+' – '+esc(money(f.high))+'. This is not a confidence interval or guaranteed spending.</p><div class="forecast-bars">'+f.series.map(m=>'<div><span>'+esc(C.fmtMonth(m.month))+'</span><div class="forecast-track"><i style="width:'+Math.round(m.amount/Math.max(...f.series.map(x=>x.amount))*100)+'%"></i></div><strong>'+esc(money(m.amount))+'</strong></div>').join('')+'</div>':empty('More history needed','Add expenses for at least 3 completed months. Missing months are not treated as zero.'))+'</article>'+
      '<article class="panel panel-pad">'+panelHead('Budget alerts',period,action('view-budgets','Manage','plain-button'))+(alerts.length?'<div class="ai-alerts">'+alerts.slice(0,6).map(b=>'<div><div class="ai-alert-title"><strong>'+esc(b.category)+'</strong><span class="ai-tag '+(b.status==='over'?'danger':b.status==='risk'||b.status==='near'||b.status==='limit'?'warn':'good')+'">'+budgetLabels[b.status]+'</span></div>'+progress(b.ratio)+'<small>'+esc(money(b.spent))+' / '+esc(money(b.limit))+(b.projected!==null?' · projected '+esc(money(b.projected)):'')+'</small></div>').join('')+'</div>':empty('No category budgets','Create limits to receive proactive alerts.'))+'</article>'+
      '<article class="panel panel-pad">'+panelHead('Unusual spending','Statistical outliers and possible duplicates')+(flagged.length?'<div class="ai-alerts">'+flagged.slice(0,5).map(a=>'<div><div class="ai-alert-title"><strong>'+esc(a.description)+'</strong><span class="ai-tag warn">'+(a.kind==='duplicate'?'Possible duplicate':'Unusual amount')+'</span></div><small>'+esc(a.reason)+'</small>'+action('edit-transaction','Review transaction','plain-button',a.id)+'</div>').join('')+'</div>':empty('No flags right now','At least 4 historical transactions in a category are needed for amount-outlier detection.'))+'</article></div></div>';
  }
  const options=(values,selected,allLabel)=> (allLabel?`<option value="all">${esc(allLabel)}</option>`:'')+values.map(v=>`<option value="${esc(v)}"${v===selected?' selected':''}>${esc(v)}</option>`).join('');
  function transactions(){
    const categories=[...new Set([...C.CATEGORIES.expense,...C.CATEGORIES.income,...state.transactions.map(t=>t.category)])].sort();
    return pageHeading('Transactions','Search, manage and export your income and expense records.',action('scan-receipt','▤ Read receipt')+action('import-csv','⇧ Import CSV')+action('export-filtered','⇩ Export CSV'))+
      `<article class="panel"><div class="filters"><div class="search-filter"><label class="filter-label" for="tx-search">Search</label><input id="tx-search" placeholder="Description, category, amount…" value="${esc(filters.search)}"></div><div><label class="filter-label" for="tx-type">Type</label><select id="tx-type"><option value="all">All types</option><option value="income"${filters.type==='income'?' selected':''}>Income</option><option value="expense"${filters.type==='expense'?' selected':''}>Expense</option></select></div><div><label class="filter-label" for="tx-category">Category</label><select id="tx-category">${options(categories,filters.category,'All categories')}</select></div><div class="sort-filter"><label class="filter-label" for="tx-sort">Sort</label><select id="tx-sort">${[['latest','Newest first'],['oldest','Oldest first'],['highest','Highest amount'],['lowest','Lowest amount']].map(([v,l])=>`<option value="${v}"${filters.sort===v?' selected':''}>${l}</option>`).join('')}</select></div><label style="display:flex;align-items:center;gap:8px;color:var(--muted);font-size:12px;grid-column:1/-1"><input type="checkbox" id="tx-all-dates" style="min-height:0" ${filters.allDates?'checked':''}> Show all months</label></div><div id="transaction-results"></div></article>`;
  }
  function filtered(){return C.filterTransactions(state.transactions,{...filters,month:filters.allDates?'':selectedMonth});}
  function renderTransactionResults(){
    const items=filtered(),income=items.filter(t=>t.type==='income').reduce((n,t)=>n+t.amount,0),expense=items.filter(t=>t.type==='expense').reduce((n,t)=>n+t.amount,0);
    $('#transaction-results').innerHTML=`<div class="panel-footer"><span>${items.length} record${items.length!==1?'s':''}</span><span>Net <strong>${esc(money(income-expense))}</strong></span></div>${txTable(items)}`;
  }
  function budgets(){
    const bs=C.budgetStatus(state,selectedMonth),total=bs.reduce((n,b)=>n+b.limit,0),spent=bs.reduce((n,b)=>n+b.spent,0);
    return pageHeading('Monthly budgets','Set category limits and track how much you have used in '+C.fmtMonth(selectedMonth)+'.',action('add-budget','＋ Add budget','primary-button'))+
    `<div class="mini-stats">${mini('Total budget',money(total))}${mini('Budgeted spending',money(spent))}${mini('Remaining',money(total-spent))}</div>${bs.length?`<section class="cards">${bs.map(b=>`<article class="feature-card"><div class="feature-top"><div><h2>${esc(b.category)}</h2><small>${esc(C.fmtMonth(b.month))}</small></div><span class="pill ${b.ratio>1?'negative':''}">${pct(b.ratio)}% used</span></div><div class="feature-amount">${esc(money(b.spent))}</div><p>of ${esc(money(b.limit))} limit</p>${progress(b.ratio)}<p class="${b.remaining<0?'negative':''}">${esc(money(Math.abs(b.remaining)))} ${b.remaining<0?'over budget':'remaining'}</p><div class="feature-actions">${action('edit-budget','Edit limit','secondary-button',b.id)}${action('delete-budget','Delete','danger-button',b.id)}</div></article>`).join('')}</section>`: '<section class="panel">'+empty('No budgets this month','Add a category limit to track spending.',action('add-budget','Create budget','primary-button'))+'</section>'}`;
  }
  function goals(){
    const target=state.goals.reduce((n,g)=>n+g.target,0),saved=state.goals.reduce((n,g)=>n+g.saved,0);
    return pageHeading('Savings goals','Track money you have set aside for your own goals. Goal totals are separate from transaction balance.',action('add-goal','＋ New goal','primary-button'))+
      `<div class="mini-stats">${mini('Total target',money(target))}${mini('Marked as saved',money(saved))}${mini('Completed goals',String(state.goals.filter(g=>g.saved>=g.target).length))}</div>${state.goals.length?`<section class="cards">${state.goals.map(g=>`<article class="feature-card"><div class="feature-top"><div><h2>${esc(g.name)}</h2><small>Target: ${esc(C.fmtDate(g.targetDate))}</small></div><span class="pill">${g.saved>=g.target?'Completed':pct(g.saved/g.target)+'%'}</span></div><div class="feature-amount">${esc(money(g.saved))}</div><p>of ${esc(money(g.target))} goal</p>${progress(g.saved/g.target)}<p>${esc(money(Math.max(0,g.target-g.saved)))} left to reach your target</p><div class="feature-actions">${action('contribute-goal','＋ Add savings','primary-button',g.id)}${action('edit-goal','Edit','secondary-button',g.id)}${iconAction('delete-goal','Delete savings goal','×',g.id)}</div></article>`).join('')}</section>`:'<section class="panel">'+empty('Create your first goal','Add a name, target amount and date.',action('add-goal','Create savings goal','primary-button'))+'</section>'}`;
  }
  function recurring(){
    const list=[...state.recurring].sort((a,b)=>a.nextDate.localeCompare(b.nextDate)),due=list.filter(r=>r.nextDate<=C.today());
    return pageHeading('Recurring payments','Manage scheduled bills and income. Nothing is charged automatically; record a due item when it actually occurs.',action('add-recurring','＋ Schedule item','primary-button'))+
      `<div class="mini-stats">${mini('Scheduled items',String(list.length))}${mini('Due or overdue',String(due.length))}${mini('Due expenses',money(due.filter(r=>r.type==='expense').reduce((n,r)=>n+r.amount,0)))}</div>${list.length?`<section class="cards">${list.map(r=>`<article class="feature-card"><div class="feature-top"><div><h2>${esc(r.name)}</h2><small>${esc(r.category)} · ${esc(r.frequency)}</small></div><span class="pill ${r.nextDate<=C.today()?'warning':''}">${r.nextDate<=C.today()?'Due':'Upcoming'}</span></div><div class="feature-amount ${r.type==='income'?'positive':'negative'}">${r.type==='income'?'+':'−'}${esc(money(r.amount))}</div><p>Next date: ${esc(C.fmtDate(r.nextDate))}</p><div class="feature-actions"><button class="primary-button" data-action="record-recurring" data-id="${esc(r.id)}" ${r.nextDate>C.today()?'disabled':''}>Record ${r.type==='income'?'income':'payment'}</button>${action('edit-recurring','Edit','secondary-button',r.id)}${iconAction('delete-recurring','Delete recurring item','×',r.id)}</div></article>`).join('')}</section>`:'<section class="panel">'+empty('No recurring items','Schedule a bill, subscription or regular income.',action('add-recurring','Schedule item','primary-button'))+'</section>'}`;
  }
  function reports(){
    const total=C.totals(state.transactions,selectedMonth),groups=C.spending(state.transactions,selectedMonth);
    const b=C.budgetStatus(state,selectedMonth),past=C.totals(state.transactions,C.monthShift(selectedMonth,-1));
    return pageHeading('Monthly report','Review a printable summary of '+C.fmtMonth(selectedMonth)+'.',action('print-report','Print / Save PDF')+action('export-summary','Export summary CSV'))+
      `<div class="mini-stats">${mini('Income',money(total.income))}${mini('Expenses',money(total.expense))}${mini('Monthly net',money(total.net))}</div><div class="report-grid">${chart()}${breakdown()}<article class="panel panel-pad">${panelHead('Month comparison','Compared with '+C.fmtMonth(C.monthShift(selectedMonth,-1)))}<div class="report-lines"><div><span>Income change</span><strong>${esc(money(total.income-past.income))}</strong></div><div><span>Expense change</span><strong>${esc(money(total.expense-past.expense))}</strong></div><div><span>Recorded transactions</span><strong>${total.count}</strong></div><div><span>Budget limits exceeded</span><strong>${b.filter(x=>x.ratio>1).length}</strong></div></div></article><article class="panel panel-pad">${panelHead('Expenses by category')}${groups.length?'<div class="report-lines">'+groups.map(g=>'<div><span>'+esc(g.category)+'</span><strong>'+esc(money(g.amount,true))+'</strong></div>').join('')+'</div>':empty('No expenses','No spending recorded for this month.')}</article><article class="panel table-panel report-full">${panelHead('Monthly transaction details')}${txTable(C.filterTransactions(state.transactions,{month:selectedMonth}),true)}</article></div>`;
  }
  function summaryCSV(){
    const t=C.totals(state.transactions,selectedMonth);
    const cell=x=>'"'+String(x).replace(/"/g,'""')+'"';
    const safe=x=>cell(/^[\s]*[=+\-@]/.test(x)?"'"+x:x);
    return 'metric,amount_inr\r\n'+[['Income',t.income],['Expense',t.expense],['Net',t.net],['Balance through month',t.balance],...C.spending(state.transactions,selectedMonth).map(g=>['Category: '+g.category,g.amount])].map(([k,v])=>safe(k)+','+C.fromPaise(v)).join('\r\n');
  }
  function settings(){
    return pageHeading('Settings & data','Manage your workspace, imports, backups and privacy.')+
      `<div class="settings-grid"><article class="panel settings-card"><h2>Import & export</h2><p>Import transaction CSVs exported by the original Java desktop edition. Export all records as spreadsheet-friendly CSV. Identical imported records are skipped.</p><div class="settings-actions">${action('import-csv','⇧ Import CSV')}${action('export-all','⇩ Export all CSV')}</div></article><article class="panel settings-card"><h2>Backup & restore</h2><p>Download a JSON backup including transactions, budgets, goals and recurring items. Restoring a backup replaces the current workspace.</p><div class="settings-actions">${action('backup','⇩ Download backup')}${action('restore','⇧ Restore backup')}</div></article><article class="panel settings-card"><h2>Appearance</h2><p>Switch between the dark dashboard and a light appearance. Your preference is saved on this browser.</p><div class="settings-actions">${action('theme',state.theme==='dark'?'☀ Use light mode':'☾ Use dark mode')}</div></article><article class="panel settings-card"><h2>Workspace</h2><p>${state.demo?'You are using a sample-data workspace. Start fresh when you are ready.':'You are using your own local workspace. Back up records before resetting.'}</p><div class="settings-actions">${action('start-fresh','Clear workspace','danger-button')}${action('restore-demo','Load sample records')}</div></article></div><div class="settings-note"><strong>Privacy:</strong> The offline workspace saves in browser storage. Optional local accounts use a SQLite database on this computer. Neither mode connects to banks or makes payments; data is not encrypted at rest. Avoid shared devices and keep backups. The original Java/MySQL edition remains separate.</div>`;
  }
  // Dialog controls
  const field=(label,name,type,value='',attrs='',full=false)=>`<div class="form-field ${full?'full':''}"><label for="field-${name}">${esc(label)}</label><input id="field-${name}" name="${name}" type="${type}" value="${esc(value)}" ${attrs}></div>`;
  const selectField=(label,name,choices,selected,full=false)=>`<div class="form-field ${full?'full':''}"><label for="field-${name}">${esc(label)}</label><select id="field-${name}" name="${name}" required>${choices.map(([v,l])=>`<option value="${esc(v)}"${v===selected?' selected':''}>${esc(l)}</option>`).join('')}</select></div>`;
  const amountField=(name,value,label='Amount (₹)')=>field(label,name,'number',value,'min="0.01" max="100000000" step="0.01" required inputmode="decimal"');
  const categoryField=(type,category='')=>{
    const cats=[...new Set([...C.CATEGORIES[type],...state.transactions.filter(t=>t.type===type).map(t=>t.category),category].filter(Boolean))];
    return `<div class="form-field full"><label for="field-category">Category</label><input id="field-category" name="category" list="category-list" value="${esc(category||cats[0])}" maxlength="100" required><datalist id="category-list">${cats.map(x=>`<option value="${esc(x)}"></option>`).join('')}</datalist></div>`;
  };
  const modalDate=()=>selectedMonth===C.monthOf(C.today())?C.today():selectedMonth+'-01';
  function openModal(title,subtitle,fields,submit,onSave){
    oldFocus=document.activeElement;$('#modal-title').textContent=title;$('#modal-subtitle').textContent=subtitle;$('#modal-fields').innerHTML='<div class="form-grid">'+fields+'</div>';$('#modal-submit').textContent=submit;$('#form-error').textContent='';modalAction=onSave;
    modal.showModal();
    const first=modal.querySelector('#modal-fields input,#modal-fields select,#modal-fields textarea');
    first?.focus();
  }
  function closeModal(){if(modal.open)modal.close();}
  function txModal(item,draft=null){
    const type=item?.type||draft?.type||'expense';
    const fields=selectField('Type','type',[['expense','Expense'],['income','Income']],type)+amountField('amount',item?C.fromPaise(item.amount):draft?.amount||'')+
      field('Date','date','date',item?.date||draft?.date||modalDate(),'required min="1900-01-01" max="2200-12-31"')+
      categoryField(type,item?.category||draft?.category)+`<div class="form-field full"><label for="field-description">Description</label><textarea id="field-description" name="description" rows="2" maxlength="500" placeholder="What was this transaction for?">${esc(item?.description||draft?.description||'')}</textarea><div id="category-suggestion" class="suggestion" hidden></div></div>`;
    openModal(item?'Edit transaction':'Add transaction','Record an income or expense in your workspace.',fields,item?'Save changes':'Add transaction',data=>{
      const t=C.transaction(data,item?.id);
      selectedMonth=C.monthOf(t.date);
      return [{...state,transactions:item?state.transactions.map(x=>x.id===item.id?t:x):[t,...state.transactions]},item?'Transaction updated.':'Transaction added.'];
    });
    updateSuggestion();
  }
  function updateSuggestion(){
    if(!window.SmartTools)return;
    const box=$('#category-suggestion'),desc=$('#field-description'),type=$('#field-type');
    if(!box||!desc||!type)return;
    const result=window.SmartTools.suggest(desc.value,state.transactions,type.value);
    if(!result){box.hidden=true;return;}
    box.hidden=false;box.innerHTML=`<span>Suggested: <strong>${esc(result.category)}</strong> · ${esc(result.method)}</span><button type="button" class="plain-button" data-action="use-suggested-category" data-id="${esc(result.category)}">Apply</button>`;
  }
  function budgetModal(item){
    const fields=categoryField('expense',item?.category)+field('Month','month','month',item?.month||selectedMonth,'required min="1900-01" max="2200-12"')+amountField('limit',item?C.fromPaise(item.limit):'','Monthly limit (₹)');
    openModal(item?'Edit budget':'Add budget','Set a spending limit for one category and month.',fields,'Save budget',data=>{
      const b=C.newBudget(data,item?.id);
      if(state.budgets.some(x=>x.id!==b.id&&x.month===b.month&&x.category===b.category))throw Error('This category already has a budget for the selected month.');
      selectedMonth=b.month;
      return [{...state,budgets:item?state.budgets.map(x=>x.id===item.id?b:x):[...state.budgets,b]},'Budget saved.'];
    });
  }
  function goalModal(item){
    const fields=field('Goal name','name','text',item?.name||'','maxlength="100" required',true)+amountField('target',item?C.fromPaise(item.target):'','Target amount (₹)')+field('Already saved (₹)','saved','number',item?C.fromPaise(item.saved):'0','min="0" max="100000000" step="0.01" required')+field('Target date','targetDate','date',item?.targetDate||C.dateAt(C.monthShift(C.monthOf(C.today()),3),15),'required min="1900-01-01" max="2200-12-31"',true);
    openModal(item?'Edit savings goal':'New savings goal','This is a tracking goal, not a bank account or payment.',fields,'Save goal',data=>{
      const g=C.newGoal(data,item?.id);return [{...state,goals:item?state.goals.map(x=>x.id===item.id?g:x):[...state.goals,g]},'Goal saved.'];
    });
  }
  function contributeModal(g){
    openModal('Add savings',g.name+' · progress tracking only',amountField('amount','','Amount set aside (₹)'),'Update progress',data=>{
      const saved=g.saved+C.toPaise(data.amount);if(saved>10000000000)throw Error('Goal savings exceed the supported amount.');
      return [{...state,goals:state.goals.map(x=>x.id===g.id?{...x,saved}:x)},'Savings progress updated.'];
    });
  }
  function recurringModal(item){
    const type=item?.type||'expense';
    const fields=field('Name','name','text',item?.name||'','maxlength="100" required',true)+selectField('Type','type',[['expense','Expense'],['income','Income']],type)+amountField('amount',item?C.fromPaise(item.amount):'')+
      categoryField(type,item?.category)+field('Next date','date','date',item?.nextDate||C.today(),'required min="1900-01-01" max="2200-12-31"')+
      selectField('Frequency','frequency',[['weekly','Weekly'],['monthly','Monthly'],['yearly','Yearly']],item?.frequency||'monthly');
    openModal(item?'Edit recurring item':'Schedule an item','The date advances only when you record the scheduled transaction.',fields,'Save schedule',data=>{
      if(item&&data.date===item.nextDate)data.preferredDay=item.preferredDay;
      const r=C.newRecurring(data,item?.id);return [{...state,recurring:item?state.recurring.map(x=>x.id===item.id?r:x):[...state.recurring,r]},'Schedule saved.'];
    });
  }
  function remove(collection,id,label){
    if(!state[collection].some(x=>x.id===id))throw Error('Record not found.');
    if(confirm('Delete this '+label+'?'))persist({...state,[collection]:state[collection].filter(x=>x.id!==id)},'Deleted.');
  }
  function download(content,filename,type){
    const url=URL.createObjectURL(new Blob([content],{type}));
    const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  function csvExport(items,tag){
    download(C.exportCSV(items),'smart-expenses-'+tag+'.csv','text/csv;charset=utf-8');
    showToast('Exported '+items.length+' transaction'+(items.length===1?'':'s')+'.');
  }
  function item(collection,id){const x=state[collection].find(x=>x.id===id);if(!x)throw Error('Record no longer exists.');return x;}
  const handlers={
    'add-transaction':()=>txModal(), 'edit-transaction':id=>txModal(item('transactions',id)), 'delete-transaction':id=>remove('transactions',id,'transaction'),
    'add-budget':()=>budgetModal(), 'edit-budget':id=>budgetModal(item('budgets',id)), 'delete-budget':id=>remove('budgets',id,'budget'),
    'add-goal':()=>goalModal(), 'edit-goal':id=>goalModal(item('goals',id)), 'contribute-goal':id=>contributeModal(item('goals',id)), 'delete-goal':id=>remove('goals',id,'goal'),
    'add-recurring':()=>recurringModal(), 'edit-recurring':id=>recurringModal(item('recurring',id)), 'delete-recurring':id=>remove('recurring',id,'recurring item'),
    'record-recurring':id=>{const r=item('recurring',id);if(confirm('Record '+r.name+' as a transaction dated '+C.fmtDate(r.nextDate)+' and advance its schedule?'))persist(C.recordRecurring(state,id),'Transaction recorded and schedule advanced.');},
    'view-assistant':()=>setView('assistant'), 'ai-prompt':q=>askAI(q), 'ai-clear':()=>{chat=[];chatDraft='';render();},
    'view-transactions':()=>setView('transactions'), 'view-budgets':()=>setView('budgets'),
    'export-month':()=>csvExport(C.periodTransactions?C.periodTransactions(state.transactions,selectedMonth):C.filterTransactions(state.transactions,{month:selectedMonth}),selectedMonth),
    'export-filtered':()=>csvExport(filtered(),'filtered'), 'export-all':()=>csvExport(state.transactions,'all'),
    'import-csv':()=>$('#csv-file').click(), 'restore':()=>$('#backup-file').click(),
    'backup':()=>{download(JSON.stringify(state,null,2),'smart-spend-backup-'+C.today()+'.json','application/json');showToast('Backup downloaded.');},
    'start-fresh':()=>{if(confirm('Clear all current records? Export a backup first if you need them.')){chat=[];chatDraft='';persist({...C.emptyState(),theme:state.theme},'Workspace cleared.');}},
    'restore-demo':()=>{if(confirm('Replace current records with sample data? Download a backup first.')){chat=[];chatDraft='';persist({...C.seedState(),theme:state.theme},'Sample workspace loaded.');}},
    'scan-receipt':()=>window.SmartSpendAccount?.openReceipt?.(),
    'use-suggested-category':id=>{if($('#field-category'))$('#field-category').value=id;showToast('Suggested category applied.');},
    'print-report':()=>window.print(),
    'export-summary':()=>{download(summaryCSV(),'smartspend-report-'+selectedMonth+'.csv','text/csv;charset=utf-8');showToast('Monthly summary exported.');},
    'theme':()=>persist({...state,theme:state.theme==='dark'?'light':'dark'}),
    'close-modal':closeModal
  };
  document.addEventListener('click',e=>{
    const nav=e.target.closest('[data-view]');if(nav){setView(nav.dataset.view);return;}
    const button=e.target.closest('[data-action]');if(!button||button.disabled)return;
    try{handlers[button.dataset.action]?.(button.dataset.id);}catch(err){showToast(err.message,true);}
  });
  $('#theme-toggle').addEventListener('click',handlers.theme);
  $('#menu-toggle').addEventListener('click',()=>{const open=$('#sidebar').classList.toggle('open');$('#menu-overlay').hidden=!open;$('#menu-toggle').setAttribute('aria-expanded',String(open));});
  $('#menu-overlay').addEventListener('click',closeMenu);
  monthInput.addEventListener('change',()=>{if(C.validDate(monthInput.value+'-01')){selectedMonth=monthInput.value;render();}else monthInput.value=selectedMonth;});
  viewEl.addEventListener('input',e=>{if(e.target.id==='ai-question')chatDraft=e.target.value;else if(e.target.id==='tx-search'){filters.search=e.target.value;renderTransactionResults();}});
  viewEl.addEventListener('submit',e=>{if(e.target.id==='ai-form'){e.preventDefault();askAI($('#ai-question').value);}});
  viewEl.addEventListener('change',e=>{
    const id=e.target.id;
    if(id==='tx-type')filters.type=e.target.value;else if(id==='tx-category')filters.category=e.target.value;else if(id==='tx-sort')filters.sort=e.target.value;else if(id==='tx-all-dates')filters.allDates=e.target.checked;else return;
    renderTransactionResults();
  });
  $('#modal-fields').addEventListener('change',e=>{
    if(e.target.name!=='type')return;
    const cats=[...new Set([...C.CATEGORIES[e.target.value],...state.transactions.filter(t=>t.type===e.target.value).map(t=>t.category)])];
    $('#category-list').innerHTML=cats.map(x=>`<option value="${esc(x)}"></option>`).join('');
    $('#field-category').value=cats[0];updateSuggestion();
  });
  $('#modal-fields').addEventListener('input',e=>{if(e.target.name==='description')updateSuggestion();});
  $('#modal-form').addEventListener('submit',e=>{
    e.preventDefault();if(!modalAction)return;
    try{if(remoteBusy)throw Error('Wait for the previous account save.');const data=Object.fromEntries(new FormData(e.target));const [next,message]=modalAction(data);C.validateState(next);closeModal();persist(next,message);}
    catch(err){$('#form-error').textContent=err.message;}
  });
  modal.addEventListener('close',()=>{modalAction=null;$('#form-error').textContent='';if(oldFocus?.isConnected)oldFocus.focus();});
  $('#csv-file').addEventListener('change',async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{if(file.size>5000000)throw Error('Select a CSV smaller than 5 MB.');const {items,skipped}=C.importCSV(await file.text(),state.transactions);
      if(!items.length){showToast('No new transactions; '+skipped+' duplicates skipped.');return;}
      if(confirm('Import '+items.length+' new transaction(s)? '+skipped+' identical records will be skipped.')){filters.allDates=true;persist({...state,transactions:[...items,...state.transactions]},'Imported '+items.length+' records; '+skipped+' duplicates skipped.');setView('transactions');}
    }catch(err){showToast(err.message,true);}
  });
  $('#backup-file').addEventListener('change',async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{if(file.size>10000000)throw Error('Backup must be smaller than 10 MB.');const imported=C.validateState(JSON.parse(await file.text()));if(confirm('Replace all current data with this backup? Export existing records first if needed.')){chat=[];chatDraft='';persist(imported,'Backup restored.');}}
    catch(err){showToast('Backup not restored: '+err.message,true);}
  });
  window.addEventListener('hashchange',()=>setView(location.hash.slice(1)));
  window.SmartSpend={
    records:()=>state.transactions.slice(),
    isAccount:()=>!!remoteSession,
    busy:()=>remoteBusy,
    openReceiptTransaction:draft=>txModal(null,draft),
    activateAccount(session,workspace){
      if(remoteBusy)throw Error('Wait for the current account save.');
      if(!remoteSession)localSnapshot={state,storageError,stored};
      chat=[];chatDraft='';remoteSession=session;state=C.validateState(workspace.state);storageError='';stored=true;
      selectedMonth=C.monthOf(C.today());render();showToast('Account workspace opened.');
    },
    leaveAccount(){
      if(remoteBusy)throw Error('Wait for the current account save.');
      if(localSnapshot){state=localSnapshot.state;storageError=localSnapshot.storageError;stored=localSnapshot.stored;}
      chat=[];chatDraft='';remoteSession=null;localSnapshot=null;render();showToast('Offline workspace restored.');
    },
    refreshAccount(workspace){if(remoteSession){state=C.validateState(workspace.state);render();}},
    notify:showToast
  };
  // First load persists seeded records, without replacing a corrupt backup automatically.
  if(!storageError){try{localStorage.setItem(KEY,JSON.stringify(state));}catch(e){stored=false;storageError='Browser storage is unavailable. Export a backup before closing this page.';}}
  applyTheme();setView(location.hash.slice(1)||'dashboard',false);
})();
