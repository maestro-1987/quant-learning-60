(function () {
  'use strict';
  const C=window.QuantSyncCore, ui=id=>document.getElementById(id);
  const guestKey='quantlab_60_v1', prefix='quantlab_cloud_v2:';
  let client, user=null, running=false, timer, generation=0, last=C.flatten(state), seen={}, ready=false;
  const token=()=>crypto.randomUUID();
  const parse=(v,fallback)=>{try{return JSON.parse(v) ?? fallback;}catch{return fallback;}};
  const recordKey=k=>prefix+user.id+':'+k;
  const read=k=>parse(localStorage.getItem(recordKey(k)),null);
  const write=(k,r)=>localStorage.setItem(recordKey(k),JSON.stringify(r));
  const records=()=>Object.fromEntries(Object.keys(C.flatten(C.empty())).map(k=>[k,read(k)]).filter(([,r])=>r));
  function status(text) { ui('cloudStatus').textContent=text; ui('syncStatus').textContent=text; }
  function errorMessage(e) {
    if (!navigator.onLine || /fetch|network/i.test(e?.message||'')) return '暂时离线：更改已保存在此设备，联网后会重试。';
    if (/rate|limit/i.test(e?.message||'')) return '请求过于频繁，请稍后重试。';
    if (/email.*(authorized|not allowed)/i.test(e?.message||'')) return '此邮箱暂未获准接收登录邮件，请联系网站管理员配置邮件服务。';
    return '云端同步未完成，更改仍保存在此设备。请重试或重新登录。';
  }
  function schedule() { clearTimeout(timer); timer=setTimeout(sync,1000); }
  function saveLocal(next) {
    if (!user) { localStorage.setItem(guestKey,JSON.stringify(next)); last=C.flatten(next); return; }
    const flat=C.flatten(next);
    for (const [k,v] of Object.entries(flat)) if (last[k]!==v) {
      const old=read(k);
      const updated=C.edit(old,v,token());
      if (!old?.pending) updated.pending.base_version=seen[k] ?? 0;
      write(k,updated);
    }
    localStorage.setItem(prefix+user.id+':day',String(next.day));
    last=flat;
    status(navigator.onLine?'更改已保存到此设备，等待同步':'离线保存，联网后同步');
    schedule();
  }
  window.QuantSync={saveLocal};
  function activeField() {
    const el=document.activeElement;
    const g={note:'notes',answer:'answers',hw:'homework'}[el?.id];
    if (g) return `${g}:${day}`;
    if (el?.classList.contains('extraAnswer')) return `extraAnswers:${day}:${el.dataset.index}`;
    return null;
  }
  function project(force=false) {
    if (!user) return;
    const flat=C.flatten(C.empty()), all=records(), focused=force?null:activeField();
    for (const [k,r] of Object.entries(all)) flat[k]=r.pending?r.pending.value:r.value;
    if(focused) flat[focused]=C.flatten(state)[focused];
    for (const k of Object.keys(flat)) if(k!==focused) seen[k]=all[k]?.version||0;
    const before=C.flatten(state);
    state=C.inflate(flat,day); last=flat;
    if(force) render();
    else {
      for(const [id,g] of Object.entries({note:'notes',answer:'answers',hw:'homework'})) {
        const k=`${g}:${day}`; if(k!==focused && ui(id) && before[k]!==flat[k]) ui(id).value=flat[k];
      }
      document.querySelectorAll('.extraAnswer').forEach(el=>{
        const k=`extraAnswers:${day}:${el.dataset.index}`;
        if(k!==focused && before[k]!==flat[k]) el.value=flat[k];
      });
      catalog(); ui('complete').textContent=state.done[day]?'取消完成标记':'标记本课完成 ✓';
    }
    showConflicts(all);
  }
  function showConflicts(all=records()) {
    const host=ui('syncConflicts'); host.replaceChildren();
    const entries=Object.entries(all).filter(([,r])=>r.pending && r.conflict);
    ui('conflictAlert').hidden=!entries.length;
    for(const [k,r] of entries) {
      const [g,d,i]=k.split(':'), names={notes:'课堂笔记',homework:'作业',answers:'测验',done:'完成状态',extraAnswers:'测验第'+(Number(i)+2)+'题'};
      const section=document.createElement('section'); section.className='sync-conflict';
      const title=document.createElement('h3'); title.textContent=`第${d}课 · ${names[g]}`; section.append(title);
      const local=document.createElement('pre'), remote=document.createElement('pre');
      local.textContent='此设备版本：\n'+String(r.pending.value); remote.textContent='云端版本：\n'+String(r.conflict.value);
      section.append(local,remote);
      for(const [label,keep] of [['保留此设备版本',true],['使用云端版本',false]]) {
        const button=document.createElement('button'); button.textContent=label;
        button.onclick=()=>{
          const fresh=read(k); if(!fresh?.conflict)return;
          // Preserve both versions locally before an explicit resolution.
          localStorage.setItem(prefix+user.id+':conflict-backup:'+token(),JSON.stringify({field:k,...fresh}));
          const next={value:fresh.conflict.value,version:fresh.conflict.version};
          if(keep) next.pending={value:fresh.pending.value,base_version:fresh.conflict.version,token:token()};
          write(k,next); project(true); schedule();
        };
        section.append(button);
      }
      host.append(section);
    }
    return entries.length;
  }
  async function exchange(expectedUser,epoch) {
    if(user?.id!==expectedUser || generation!==epoch)return;
    const all=records(), sent={};
    for(const [k,r] of Object.entries(all)) if(r.pending && !r.conflict) sent[k]={...r.pending};
    const changes=Object.entries(sent).map(([field,p])=>({field,value:p.value,base_version:p.base_version}));
    status('正在同步…');
    const {data,error}=await client.rpc('quant_sync',{p_changes:changes}).abortSignal(AbortSignal.timeout(20000));
    if(error)throw error;
    if(user?.id!==expectedUser || generation!==epoch)return;
    if(!data || !Array.isArray(data.rows) || !Array.isArray(data.conflicts))throw Error('Invalid response');
    const rejected=new Set(data.conflicts);
    for(const remote of data.rows) {
      if(!C.valid(remote.field))continue;
      write(remote.field,C.reconcile(read(remote.field),remote,sent[remote.field],rejected.has(remote.field)));
    }
    project(); ready=true; ui('mergeLocal').disabled=false;
    const current=records(), conflicts=showConflicts(current);
    const pending=Object.values(current).some(r=>r.pending && !r.conflict);
    status(conflicts?'有不同版本待确认':pending?'新更改等待同步':'已同步 · '+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}));
    if(pending)schedule();
  }
  async function sync() {
    if(!user || !client || running)return;
    if(!navigator.onLine){status('离线保存，联网后同步');return;}
    running=true;
    const uid=user.id, epoch=generation;
    try {
      if(navigator.locks)await navigator.locks.request('quant-sync:'+uid,()=>exchange(uid,epoch));
      else await exchange(uid,epoch);
    } catch(e) { if(generation===epoch)status(errorMessage(e)); }
    finally { running=false; }
  }
  function setAccount(next) {
    if(next?.id===user?.id)return;
    generation++; clearTimeout(timer); ready=false; seen={}; user=next;
    ui('loginForm').hidden=!!user; ui('accountPanel').hidden=!user;
    ui('mergeLocal').disabled=true; ui('syncConflicts').replaceChildren(); ui('conflictAlert').hidden=true;
    if(user) {
      ui('accountEmail').textContent=user.email||'已登录';
      day=Math.max(1,Math.min(60,Number(localStorage.getItem(prefix+user.id+':day'))||day));
      project(true); status('读取云端记录…'); setTimeout(sync,0);
    } else {
      state=parse(localStorage.getItem(guestKey),C.empty());
      day=Math.max(1,Math.min(60,Number(state.day)||1)); last=C.flatten(state); render(); status('未登录 · 本地保存');
    }
  }
  ui('syncOpen').onclick=()=>ui('syncDialog').showModal();
  ui('syncClose').onclick=()=>ui('syncDialog').close();
  ui('conflictAlert').onclick=()=>ui('syncDialog').showModal();
  ui('syncNow').onclick=sync;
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
    await sync();
    const pending=Object.values(records()).some(r=>r.pending);
    if(pending && !confirm('仍有更改未同步。退出后草稿会留在此设备，重新登录同一账号可继续同步。确定退出？'))return;
    const {error}=await client.auth.signOut({scope:'local'});
    if(error){status('退出未完成，请重试。');return;}
    setAccount(null);
  };
  ui('mergeLocal').onclick=()=>{
    if(!user || !ready)return;
    const guest=parse(localStorage.getItem(guestKey),C.empty()), fields=C.flatten(guest);
    if(!confirm('将此设备未登录时的笔记、作业和已完成课程合并到当前账号。不同内容会保留两份，等待你确认。继续？'))return;
    let skipped=0;
    for(const [k,v] of Object.entries(fields)) {
      if(v==='' || v===false)continue;
      const r=read(k), current=r?.pending?r.pending.value:r?.value;
      if(current===v)continue;
      if(r?.pending){ // Do not replace a newer unsynced account draft with a legacy guest note.
        localStorage.setItem(prefix+user.id+':legacy-backup:'+token(),JSON.stringify({field:k,value:v}));
        skipped++;
        continue;
      }
      const next=C.edit(r,v,token());
      if(r && r.value!=='' && r.value!==false) next.conflict={value:r.value,version:r.version};
      write(k,next);
    }
    project(true); schedule();
    if(skipped)alert(`有 ${skipped} 项尚未同步的账号草稿，本次未合并对应旧记录。旧记录已保留，请同步完成后再次合并。`);
  };
  ui('exportAccount').onclick=()=>{
    const history=[];
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(k.startsWith(prefix+user.id+':conflict-backup:') || k.startsWith(prefix+user.id+':legacy-backup:')) history.push(parse(localStorage.getItem(k),{}));
    }
    download('量化研习所-云端与草稿备份.json',JSON.stringify({account:user?.email,records:records(),history,learning:state},null,2),'application/json');
  };
  window.addEventListener('online',sync);
  window.addEventListener('focus',sync);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
  document.addEventListener('focusout',()=>setTimeout(()=>{if(user)project();},0));
  window.addEventListener('storage',e=>{
    if(user && e.key?.startsWith(prefix+user.id+':')){project();schedule();}
  });
  setInterval(()=>{if(!document.hidden)sync();},15000);
  const config=window.QUANT_SYNC_CONFIG;
  if(!config?.url || !config?.publishableKey || !window.supabase) {
    ui('sendLink').disabled=true;
    ui('loginMessage').textContent='云端服务尚未配置完成。目前仍可本地学习和导出备份。';
    status('本地保存 · 云端待配置'); return;
  }
  client=window.supabase.createClient(config.url,config.publishableKey,{auth:{storageKey:'quantlab_auth_v2',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  client.auth.onAuthStateChange((_event,session)=>{
    // Run outside the SDK auth lock; no Supabase requests inside this callback.
    setTimeout(()=>{
      setAccount(session?.user||null);
      if(_event==='PASSWORD_RECOVERY') {
        recovering=true;ui('loginForm').hidden=true;ui('accountPanel').hidden=true;
        ui('passwordResetForm').hidden=false;
        if(!ui('syncDialog').open)ui('syncDialog').showModal();
      }
    },0);
  });
  client.auth.getSession().then(({data,error})=>{
    if(error){status('登录状态读取失败，请重新登录。');return;}
    setAccount(data.session?.user||null);
  });
})();
