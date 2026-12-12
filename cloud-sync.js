(function () {
  'use strict';
  const C=window.QuantSyncCore, ui=id=>document.getElementById(id);
  const guestKey='quantlab_60_v1', prefix='quantlab_cloud_v2:', readingField='reading:position';
  let client,user=null,timer=null,running=null,again=false,generation=0,last=C.flatten(state),seen={},ready=false,channel=null;
  let touched=false,restored=false,readingTimer=null,suppressScroll=false,failed=false;
  const token=()=>crypto.randomUUID();
  const parse=(v,fallback)=>{try{return JSON.parse(v)??fallback;}catch{return fallback;}};
  const recordKey=k=>prefix+user.id+':'+k;
  const read=k=>parse(localStorage.getItem(recordKey(k)),null);
  const write=(k,r)=>{const value=JSON.stringify(r);if(localStorage.getItem(recordKey(k))!==value)localStorage.setItem(recordKey(k),value);};
  const records=()=>Object.fromEntries([...Object.keys(C.flatten(C.empty())),readingField].map(k=>[k,read(k)]).filter(([,r])=>r));
  function status(text='') {ui('cloudStatus').textContent=text;ui('cloudStatus').hidden=!text;}
  function errorMessage(e) {
    if(!navigator.onLine || /fetch|network/i.test(e?.message||''))return '暂时离线，联网后自动保存';
    if(e?.code==='PGRST301' || /jwt|expired/i.test(e?.message||''))return '登录已过期，请重新登录';
    return '暂未保存到云端，正在自动重试';
  }
  function schedule(){if(timer!==null)return;timer=setTimeout(()=>{timer=null;sync();},700);}
  function saveLocal(next) {
    touched=true;
    if(!user){localStorage.setItem(guestKey,JSON.stringify(next));last=C.flatten(next);return;}
    const flat=C.flatten(next);let changed=false;
    for(const [k,v] of Object.entries(flat))if(last[k]!==v){
      const old=read(k),updated=C.edit(old,v,token());
      if(!old?.pending){updated.pending.base_version=seen[k]??0;updated.pending.base_value=last[k];}
      write(k,updated);changed=true;
    }
    const prevDay=Number(localStorage.getItem(prefix+user.id+':day'));
    localStorage.setItem(prefix+user.id+':day',String(next.day));last=flat;
    if(prevDay!==next.day)storeReading(0);
    if(changed || prevDay!==next.day)schedule();
    if(!navigator.onLine)status('暂时离线，联网后自动保存');
  }
  function storeReading(ratio){
    if(!user)return;
    const value=JSON.stringify({day,ratio:Math.max(0,Math.min(1,ratio||0))});
    const r=read(readingField);
    if((r?.pending?.value??r?.value)!==value)write(readingField,C.edit(r,value,token()));
  }
  function noteReading(){
    if(suppressScroll)return;touched=true;
    if(!user)return;
    const height=Math.max(1,(document.documentElement?.scrollHeight||0)-(window.innerHeight||0));
    storeReading(Math.round(Math.min(1,(window.scrollY||0)/height)*100)/100);schedule();
  }
  window.QuantSync={saveLocal,noteReading,flush:()=>sync()};
  function activeField(){
    const el=document.activeElement,g={note:'notes',answer:'answers',hw:'homework'}[el?.id];
    if(g)return `${g}:${day}`;
    if(el?.classList.contains('extraAnswer'))return `extraAnswers:${day}:${el.dataset.index}`;
    return null;
  }
  function project(force=false){
    if(!user)return;
    const flat=C.flatten(C.empty()),all=records(),focused=force?null:activeField();
    for(const [k,r] of Object.entries(all))if(k!==readingField)flat[k]=r.pending?r.pending.value:r.value;
    if(focused)flat[focused]=C.flatten(state)[focused];
    for(const k of Object.keys(flat))if(k!==focused)seen[k]=all[k]?.version||0;
    const before=C.flatten(state);state=C.inflate(flat,day);last=flat;
    if(force)render();
    else {
      for(const [id,g] of Object.entries({note:'notes',answer:'answers',hw:'homework'})){
        const k=`${g}:${day}`;if(k!==focused && ui(id) && before[k]!==flat[k])ui(id).value=flat[k];
      }
      document.querySelectorAll('.extraAnswer').forEach(el=>{const k=`extraAnswers:${day}:${el.dataset.index}`;if(k!==focused && before[k]!==flat[k])el.value=flat[k];});
      if(Object.keys(flat).some(k=>k.startsWith('done:') && before[k]!==flat[k]))catalog();
      ui('complete').textContent=state.done[day]?'取消完成标记':'标记本课完成 ✓';
    }
  }
  function archive(field,r,reason='自动保留版本'){
    const key=prefix+user.id+':conflict-backup:'+field+':'+(r.pending?.token||token());
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({field,...r,reason,savedAt:new Date().toISOString()}));
  }
  function resolve(field,r){
    if(!r?.pending || !r.conflict)return r;
    if(field!==readingField)archive(field,r);
    const remote=r.conflict;
    const value=field===readingField?r.pending.value:C.merge(r.pending.base_value,r.pending.value,remote.value,true);
    const next={value:remote.value,version:remote.version};
    if(value!==remote.value)next.pending={value,base_version:remote.version,base_value:remote.value,token:token()};
    return next;
  }
  function archives(){
    const result=[];
    for(let i=0;i<localStorage.length && result.length<30;i++){
      const k=localStorage.key(i);
      if(!k.startsWith(prefix+user.id+':conflict-backup:') && !k.startsWith(prefix+user.id+':legacy-backup:'))continue;
      const r=parse(localStorage.getItem(k),null);if(!r || r.cloudSaved || !C.valid(r.field))continue;
      result.push({id:k.slice((prefix+user.id+':').length),field:r.field,payload:r});
    }
    return result;
  }
  function migrateGuest(){
    const ownerKey='quantlab_guest_owner_v3',owner=localStorage.getItem(ownerKey),doneKey=prefix+user.id+':guest-import-v3';
    if(owner && owner!==user.id || localStorage.getItem(doneKey))return;
    // Claim once, preventing another account on this browser from receiving these notes.
    localStorage.setItem(ownerKey,user.id);
    const guest=C.flatten(parse(localStorage.getItem(guestKey),C.empty()));
    for(const [k,v] of Object.entries(guest)){
      if(v==='' || v===false)continue;
      const r=read(k),current=r?.pending?.value??r?.value;
      if(current===v)continue;
      if(r)archive(k,{...r,pending:{value:v,token:token()}},'旧学习记录');
      else write(k,C.edit(r,v,token()));
    }
    localStorage.setItem(doneKey,'1');
  }
  function restoreReading(){
    if(restored)return;restored=true;
    if(touched || location.hash)return;
    const r=read(readingField),pos=parse(r?.pending?.value??r?.value,null);
    if(!pos || !Number.isInteger(pos.day) || pos.day<1 || pos.day>60)return;
    day=pos.day;project(true);localStorage.setItem(prefix+user.id+':day',String(day));
    suppressScroll=true;
    setTimeout(()=>{
      const height=Math.max(0,(document.documentElement?.scrollHeight||0)-(window.innerHeight||0));
      window.scrollTo?.(0,height*Math.max(0,Math.min(1,Number(pos.ratio)||0)));
      setTimeout(()=>{suppressScroll=false;},250);
    },0);
  }
  async function exchange(uid,epoch){
    if(user?.id!==uid || generation!==epoch)return;
    for(const [k,r] of Object.entries(records()))if(r.conflict)write(k,resolve(k,r));
    const sent={};for(const [k,r] of Object.entries(records()))if(r.pending)sent[k]={...r.pending};
    const changes=Object.entries(sent).map(([field,p])=>({field,value:p.value,base_version:p.base_version}));
    const batch=archives();
    const {data,error}=await client.rpc('quant_sync_v3',{p_changes:changes,p_archives:batch}).abortSignal(AbortSignal.timeout(20000));
    if(error)throw error;
    if(user?.id!==uid || generation!==epoch)return;
    if(!Array.isArray(data?.rows) || !Array.isArray(data?.conflicts))throw Error('Invalid response');
    for(const id of data.archived||[]){const key=prefix+uid+':'+id,r=parse(localStorage.getItem(key),null);if(r)localStorage.setItem(key,JSON.stringify({...r,cloudSaved:true}));}
    const rejected=new Set(data.conflicts);
    for(const remote of data.rows)if(C.valid(remote.field)){
      const current=read(remote.field);
      // Own accepted revision becomes the editing base even while its textarea is focused.
      if(sent[remote.field] && !rejected.has(remote.field))seen[remote.field]=remote.version;
      write(remote.field,resolve(remote.field,C.reconcile(current,remote,sent[remote.field],rejected.has(remote.field))));
    }
    if(!ready){migrateGuest();ready=true;}
    project();restoreReading();failed=false;status();
    if(Object.values(records()).some(r=>r.pending) || archives().length)schedule();
  }
  function sync(){
    if(!user || !client)return Promise.resolve();
    if(running){again=true;return running;}
    if(!navigator.onLine){status('暂时离线，联网后自动保存');return Promise.resolve();}
    const uid=user.id,epoch=generation;
    running=(async()=>{
      try{if(navigator.locks)await navigator.locks.request('quant-sync:'+uid,()=>exchange(uid,epoch));else await exchange(uid,epoch);}
      catch(e){if(generation===epoch){failed=true;status(errorMessage(e));}}
      finally{running=null;if(again){again=false;schedule();}}
    })();
    return running;
  }
  function setAccount(next){
    if(next?.id===user?.id){user=next;window.QuantProfile?.setUser(next);return;}
    generation++;clearTimeout(timer);timer=null;ready=false;seen={};restored=false;
    if(channel){client.removeChannel(channel);channel=null;}
    user=next;ui('loginForm').hidden=!!user;ui('accountPanel').hidden=!user;
    ui('authIntro').hidden=!!user;ui('syncTitle').textContent=user?'账号':'登录';
    ui('syncOpen').textContent=user?'我的账号':'登录';window.QuantProfile?.setUser(user);
    ui('saveHint').textContent=user?'笔记、作业和回答会自动保存':'登录后，笔记、作业和回答将自动保存到云端';
    status();
    if(user){
      ui('accountEmail').textContent=user.email||'已登录';
      day=Math.max(1,Math.min(60,Number(localStorage.getItem(prefix+user.id+':day'))||day));
      project(true);
      if(client.channel)channel=client.channel('learning:'+user.id).on('postgres_changes',{event:'*',schema:'public',table:'quant_learning_fields',filter:'user_id=eq.'+user.id},()=>schedule()).subscribe(s=>{if(s==='SUBSCRIBED')schedule();});
      setTimeout(sync,0);
    }else{
      state=parse(localStorage.getItem(guestKey),C.empty());day=Math.max(1,Math.min(60,Number(state.day)||1));last=C.flatten(state);render();
    }
  }
  ui('syncOpen').onclick=()=>ui('syncDialog').showModal();
  ui('syncClose').onclick=()=>ui('syncDialog').close();
  let authMode='login', recovering=false;
  function authMessage(e) {
    const code=e?.code||'', message=e?.message||'';
    if(code==='invalid_credentials')return '邮箱或密码不正确。首次使用请先注册；曾使用邮件链接登录，请通过忘记密码设置密码。';
    if(code==='user_already_exists' || code==='email_exists')return '此邮箱已注册，请直接登录，或使用忘记密码。';
    if(code==='email_not_confirmed')return '请先打开注册确认邮件验证邮箱，再登录。';
    if(code==='weak_password' || /password.*(short|least|weak)/i.test(message))return '密码不符合要求，请使用至少 8 位且不易猜测的密码。';
    if(/rate|limit/i.test(code+' '+message))return '请求过于频繁，请稍后重试。';
    if(code==='over_email_send_rate_limit')return '邮件发送次数已达限制，请稍后重试。';
    if(/email.*(authorized|not allowed)/i.test(message))return '此邮箱暂不能接收验证邮件，请联系管理员配置邮件服务。';
    if(!navigator.onLine || /fetch|network/i.test(message))return '网络暂时不可用，请联网后重试。';
    return '操作未完成，请检查邮箱和密码后重试。';
  }
  function mode(next) {
    authMode=next;
    const signup=next==='signup', reset=next==='reset';
    ui('authTitle').textContent=signup?'注册学习账号':reset?'找回密码':'邮箱密码登录';
    ui('passwordFields').hidden=reset; ui('syncPassword').required=!reset;
    ui('syncPassword').minLength=signup?8:1; ui('syncPassword').autocomplete=signup?'new-password':'current-password';
    ui('confirmPasswordRow').hidden=!signup; ui('confirmPassword').required=signup;
    ui('syncPassword').value='';ui('confirmPassword').value='';
    ui('sendLink').textContent=signup?'注册':reset?'发送重置邮件':'登录';
    ui('switchAuth').textContent=next==='login'?'没有账号？注册':'已有账号？登录';
    ui('forgotPassword').hidden=reset;
    ui('loginMessage').textContent='';
    ui('authHint').textContent=signup?'填写邮箱并设置至少 8 位密码，两次密码须一致。注册成功后直接登录，无需邮件验证。':reset?'输入学习账号邮箱，打开邮件中的链接设置新密码。':'手机和电脑使用同一邮箱登录，即可同步学习记录。学习网站账号与 Supabase 管理账号独立。';
  }
  ui('switchAuth').onclick=()=>mode(authMode==='login'?'signup':'login');
  ui('forgotPassword').onclick=()=>mode('reset');
  ui('loginForm').onsubmit=async e=>{
    e.preventDefault(); const button=ui('sendLink'); button.disabled=true;
    const email=ui('syncEmail').value.trim(), password=ui('syncPassword').value;
    try {
      if(authMode==='signup' && (password.length<8 || password!==ui('confirmPassword').value)) {
        ui('loginMessage').textContent=password.length<8?'请设置至少 8 位密码。':'两次密码不一致。';return;
      }
      let result;
      if(authMode==='signup') result=await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
      else if(authMode==='reset') result=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
      else result=await client.auth.signInWithPassword({email,password});
      if(result.error)throw result.error;
      ui('syncPassword').value='';ui('confirmPassword').value='';
      if(authMode==='reset')ui('loginMessage').textContent='如果该邮箱已注册，将收到重置密码邮件。请打开邮件链接继续。';
      else if(result.data?.session){setAccount(result.data.session.user);ui('loginMessage').textContent='登录成功，正在同步学习记录。';}
      else ui('loginMessage').textContent='账号未能自动登录，请返回登录页面重试。已有账号可使用忘记密码。';
    }catch(e){ui('loginMessage').textContent=authMessage(e);}
    finally{button.disabled=false;}
  };
  ui('passwordResetForm').onsubmit=async e=>{
    e.preventDefault(); const password=ui('newPassword').value;
    if(password.length<8 || password!==ui('newPasswordConfirm').value){ui('resetMessage').textContent='请确保密码至少 8 位，且两次输入一致。';return;}
    ui('savePassword').disabled=true;
    try{
      const {error}=await client.auth.updateUser({password});if(error)throw error;
      ui('newPassword').value='';ui('newPasswordConfirm').value='';recovering=false;
      ui('passwordResetForm').hidden=true;ui('accountPanel').hidden=!user;
      status('密码已更新，可在其他设备用新密码登录');
    }catch(e){ui('resetMessage').textContent=authMessage(e);}
    finally{ui('savePassword').disabled=false;}
  };

  ui('signOut').onclick=async()=>{
    const button=ui('signOut');button.disabled=true;
    try{
      await sync();
      if(user && (Object.values(records()).some(r=>r.pending) || archives().length))await sync();
      if(user && (Object.values(records()).some(r=>r.pending) || archives().length)){
        status('更改尚未上传，请联网后再退出');return;
      }
      const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;setAccount(null);ui('syncDialog').close();
    }catch(e){status('暂时无法退出，请重试');}finally{button.disabled=false;}
  };
  window.addEventListener('online',()=>sync());
  window.addEventListener('offline',()=>{if(user)status('暂时离线，联网后自动保存');});
  window.addEventListener('focus',()=>sync());
  window.addEventListener('pagehide',()=>{noteReading();sync();});
  window.addEventListener('scroll',()=>{
    if(suppressScroll || !user)return;
    clearTimeout(readingTimer);readingTimer=setTimeout(noteReading,800);
  },{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)noteReading();sync();});
  document.addEventListener('focusout',()=>{setTimeout(()=>{if(user)project();},0);sync();});
  window.addEventListener('storage',e=>{if(user && e.key?.startsWith(prefix+user.id+':')){project();schedule();}});
  setInterval(()=>{if(!document.hidden)sync();},15000);
  const config=window.QUANT_SYNC_CONFIG;
  if(!config?.url || !config?.publishableKey || !window.supabase){ui('sendLink').disabled=true;ui('loginMessage').textContent='服务暂时不可用，请稍后重试';return;}
  client=window.supabase.createClient(config.url,config.publishableKey,{auth:{storageKey:'quantlab_auth_v2',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  window.QuantProfile?.init(client);
  client.auth.onAuthStateChange((_event,session)=>{
    setTimeout(()=>{
      setAccount(session?.user||null);
      if(_event==='PASSWORD_RECOVERY'){
        recovering=true;ui('loginForm').hidden=true;ui('accountPanel').hidden=true;ui('passwordResetForm').hidden=false;
        if(!ui('syncDialog').open)ui('syncDialog').showModal();
      }
    },0);
  });
  client.auth.getSession().then(({data,error})=>{if(error){status('请重新登录');return;}setAccount(data.session?.user||null);});
})();
