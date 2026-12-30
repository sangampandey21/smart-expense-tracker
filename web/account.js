/* Optional SQLite accounts and local receipt OCR. Static deployments retain offline functionality. */
(() => {
 'use strict';
 const $=s=>document.querySelector(s);
 const app=window.SmartSpend,smart=window.SmartTools;
 if(!app||!smart)return;
 let capabilities={accounts:false,ocr:false},mode='login',revision=0,user=null,accountBusy=false,receiptBusy=false;
 const accountDialog=$('#account-dialog'),receiptDialog=$('#receipt-dialog');
 async function request(path,{method='GET',body,raw=false,type='application/json'}={}){
  const options={method,credentials:'same-origin',cache:'no-store'};
  if(body!==undefined){options.body=raw?body:JSON.stringify(body);options.headers={'Content-Type':type};}
  const r=await fetch(path,options);
  let data;try{data=await r.json();}catch{throw Object.assign(Error('The local SmartSpend server is unavailable.'),{status:r.status});}
  if(!r.ok)throw Object.assign(Error(data.error||'Request failed.'),{status:r.status});
  return data;
 }
 function syncLabels(){
  $('#account-button').hidden=!capabilities.accounts;
  $('#account-label').textContent=user?user.username:'Sign in / Register';
  $('#account-subtitle').textContent=user?'Sign out · database account':'SQLite account';
  $('#receipt-image-area').hidden=!capabilities.ocr;
 }
 function openAccount(){if(accountBusy||app.busy()){app.notify('Please wait for the previous account operation.',true);return;}$('#account-error').textContent='';$('#account-password').value='';accountDialog.showModal();$('#account-username').focus();}
 function selectMode(next){
  mode=next;
  $('#login-tab').classList.toggle('selected',mode==='login');
  $('#register-tab').classList.toggle('selected',mode==='register');
  $('#account-submit').textContent=mode==='login'?'Sign in':'Create account';
  $('#account-password').autocomplete=mode==='login'?'current-password':'new-password';
  $('#account-error').textContent='';
 }
 function activate(payload){
  const account=payload.user;
  revision=payload.revision;
  app.activateAccount({username:account.username,save:async state=>{
    try{const result=await request('/api/workspace',{method:'PUT',body:{state,revision}});revision=result.revision;return result;}
    catch(e){
      if(e.status===409){
        const latest=await request('/api/workspace');revision=latest.revision;app.refreshAccount(latest);
        throw Error('Another tab changed this account. Latest data loaded; your last change was not saved.');
      }
      if(e.status===401)throw Error('Session expired. Sign out, then sign in again. Your last change was not saved.');
      throw e;
    }
  }},payload);
  user=account;syncLabels();
 }
 $('#account-button').addEventListener('click',async()=>{
  if(accountBusy||app.busy()){app.notify('Wait for the current account save.',true);return;}
  if(!user){openAccount();return;}
  if(!confirm('Sign out of '+user.username+' and return to the offline workspace?'))return;
  accountBusy=true;
  try{await request('/api/logout',{method:'POST',body:{}});app.leaveAccount();user=null;syncLabels();}
  catch(e){app.notify(e.message,true);}finally{accountBusy=false;}
 });
 $('#account-close').addEventListener('click',()=>{if(!accountBusy)accountDialog.close();});
 accountDialog.addEventListener('cancel',e=>{if(accountBusy)e.preventDefault();});
 $('#login-tab').addEventListener('click',()=>selectMode('login'));
 $('#register-tab').addEventListener('click',()=>selectMode('register'));
 $('#account-form').addEventListener('submit',async e=>{
  e.preventDefault();if(accountBusy||app.busy())return;
  accountBusy=true;$('#account-submit').disabled=true;$('#account-error').textContent='';
  try{
    const input=Object.fromEntries(new FormData(e.target));
    const payload=await request('/api/'+mode,{method:'POST',body:input});
    activate(payload);$('#account-password').value='';accountDialog.close();
  }catch(err){$('#account-error').textContent=err.message;}
  finally{accountBusy=false;$('#account-submit').disabled=false;}
 });
 function openReceipt(){
  $('#receipt-text').value='';$('#receipt-image').value='';$('#receipt-error').textContent='';receiptDialog.showModal();
 }
 $('#receipt-close').addEventListener('click',()=>{if(!receiptBusy)receiptDialog.close();});
 receiptDialog.addEventListener('cancel',e=>{if(receiptBusy)e.preventDefault();});
 $('#receipt-scan').addEventListener('click',async()=>{
  if(receiptBusy)return;const file=$('#receipt-image').files[0];
  if(!file){$('#receipt-error').textContent='Select a PNG or JPEG photo first.';return;}
  if(file.size>5*1024*1024){$('#receipt-error').textContent='Select a photo smaller than 5 MB.';return;}
  if(!['image/png','image/jpeg'].includes(file.type)){$('#receipt-error').textContent='Select a PNG or JPEG image.';return;}
  receiptBusy=true;$('#receipt-scan').disabled=true;$('#receipt-review').disabled=true;$('#receipt-scan').textContent='Reading photo…';$('#receipt-error').textContent='';
  try{const result=await request('/api/ocr',{method:'POST',body:file,raw:true,type:file.type});$('#receipt-text').value=result.text;if(!result.text)$('#receipt-error').textContent='No text detected. Try a clearer photo or paste your receipt.';}
  catch(e){$('#receipt-error').textContent=e.message;}
  finally{receiptBusy=false;$('#receipt-scan').disabled=false;$('#receipt-review').disabled=false;$('#receipt-scan').textContent='Read photo locally';}
 });
 $('#receipt-review').addEventListener('click',()=>{
  const value=$('#receipt-text').value.trim();
  if(!value){$('#receipt-error').textContent='Paste or scan receipt text first.';return;}
  const parsed=smart.receipt(value,app.records());
  receiptDialog.close();
  app.openReceiptTransaction({type:'expense',amount:parsed.amount,date:parsed.date,category:parsed.category,description:parsed.merchant?'Receipt: '+parsed.merchant:'Receipt purchase'});
  app.notify('Check the amount, merchant, date and category before saving.');
 });
 window.SmartSpendAccount={openReceipt};
 // No API calls in file:// mode. Hosted static demos fall back gracefully.
 (async()=>{
  if(!['localhost','127.0.0.1'].includes(location.hostname)||document.documentElement.hasAttribute('data-demo'))return;
  try{capabilities=await request('/api/status');syncLabels();
    if(!capabilities.accounts)return;
    const session=await request('/api/session');
    if(session.user){const workspace=await request('/api/workspace');activate({user:session.user,...workspace});}
  }catch{capabilities={accounts:false,ocr:false};syncLabels();}
 })();
})();
