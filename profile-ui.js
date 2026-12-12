(function(){
  'use strict';
  const palettes=[['#e0ead5','#386244','#b6ce8a'],['#e2e9f6','#415784','#9eb9e1'],['#f3e3d7','#965f40','#e1b58a'],['#e9e1f3','#695183','#bda1d5'],['#d9eeea','#287469','#8ecdc0'],['#f5ebce','#8a6d29','#dfc56e']];
  function hash(value){let n=2166136261;for(const c of String(value)){n^=c.codePointAt(0);n=Math.imul(n,16777619)}return n>>>0}
  function nickname(seed){const a=['山间','星河','青禾','远山','林间','晴空','云海','松风'],b=['行者','拾光','知秋','观星','研习者','听雨','寻真','新芽'];return a[seed%8]+b[(seed>>>8)%8]+String(seed%1000).padStart(3,'0')}
  function profile(user){const seed=hash(user.id),raw=user.user_metadata?.quant_profile||{};return {nickname:typeof raw.nickname==='string'&&raw.nickname.trim()?Array.from(raw.nickname.trim()).slice(0,24).join(''):nickname(seed),avatarSeed:Number.isSafeInteger(raw.avatarSeed)&&raw.avatarSeed>=0&&raw.avatarSeed<=4294967295?raw.avatarSeed:seed}}
  function avatar(seed){const n=Number(seed)>>>0,[bg,ink,accent]=palettes[n%palettes.length],tilt=(n%5-2)*6;return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="22" fill="'+bg+'"/><g transform="rotate('+tilt+' 32 32)"><path d="M9 64c1-16 10-24 23-24s22 8 23 24" fill="'+ink+'"/><rect x="16" y="12" width="32" height="34" rx="15" fill="'+accent+'"/><path d="M16 25c0-15 9-18 19-15 8 2 13 9 13 15-11 1-18-3-22-7-2 5-5 7-10 7" fill="'+ink+'"/><circle cx="26" cy="30" r="2" fill="'+ink+'"/><circle cx="38" cy="30" r="2" fill="'+ink+'"/><path d="M28 37q4 3 8 0" fill="none" stroke="'+ink+'" stroke-width="2" stroke-linecap="round"/></g></svg>'}
  if(typeof module==='object'&&module.exports){module.exports={hash,nickname,profile,avatar};return}
  const $=id=>document.getElementById(id);let client=null,user=null,draft=null,dirty=false,saving=false,fetching=false,revision=0;
  const form=document.createElement('form');form.id='profileForm';form.innerHTML='<div class="profile-preview"><span id="profileAvatar" class="profile-avatar" aria-hidden="true"></span><div><strong>个人资料</strong><span>选择喜欢的头像，设置你的昵称</span></div></div><label for="profileName">昵称</label><div class="profile-name-row"><input id="profileName" maxlength="48" required autocomplete="nickname" placeholder="输入昵称"><button type="button" id="profileRandomName" title="随机生成昵称">随机</button></div><fieldset class="profile-avatar-field"><legend>头像</legend><div id="profileAvatarChoices" class="profile-avatar-choices"></div><button type="button" id="profileRandomAvatar" class="profile-random-avatar">换一组头像</button></fieldset><p id="profileMessage" role="status" class="profile-message"></p><button id="profileSave" type="submit" class="primary">保存资料</button>';
  $('accountPanel').prepend(form);
  const random=()=>crypto.getRandomValues(new Uint32Array(1))[0];
  function renderHeader(){const b=$('syncOpen');b.replaceChildren();b.classList.toggle('has-profile',!!user);if(!user){b.textContent='登录';b.removeAttribute('title');b.removeAttribute('aria-label');return}
    const p=profile(user),image=document.createElement('span'),label=document.createElement('span');image.className='account-avatar';image.innerHTML=avatar(p.avatarSeed);label.className='account-nickname';label.textContent=p.nickname;b.append(image,label);b.title='编辑个人资料';b.setAttribute('aria-label',p.nickname+'，编辑个人资料');
  }
  function choices(seeds){const box=$('profileAvatarChoices');box.replaceChildren();for(const seed of seeds){const b=document.createElement('button');b.type='button';b.dataset.seed=seed;b.setAttribute('aria-label','选择头像 '+(box.children.length+1));b.innerHTML=avatar(seed);b.onclick=()=>{draft.avatarSeed=seed;dirty=true;preview()};box.append(b)}preview()}
  function preview(){if(!draft)return;$('profileAvatar').innerHTML=avatar(draft.avatarSeed);for(const b of $('profileAvatarChoices').children)b.setAttribute('aria-pressed',String(Number(b.dataset.seed)===draft.avatarSeed))}
  function resetForm(){if(!user)return;draft=profile(user);dirty=false;$('profileName').value=draft.nickname;$('profileMessage').textContent='';choices([draft.avatarSeed,...Array.from({length:7},random)])}
  function setUser(next){const changed=next?.id!==user?.id;user=next;renderHeader();if(!user){draft=null;dirty=false;form.reset();$('profileMessage').textContent='';return}if(changed)revision++;if(changed||!dirty&&!saving)resetForm()}
  async function refresh(){if(!client||!user||fetching||saving)return;const id=user.id,version=revision;fetching=true;try{const {data,error}=await client.auth.getUser();if(!error&&data?.user?.id===id&&user?.id===id&&revision===version)setUser(data.user)}catch(_){}finally{fetching=false}}
  $('profileName').addEventListener('input',()=>{dirty=true});
  $('profileRandomName').onclick=()=>{$('profileName').value=nickname(random());dirty=true};
  $('profileRandomAvatar').onclick=()=>{if(draft)choices([draft.avatarSeed,...Array.from({length:7},random)])};
  form.onsubmit=async e=>{e.preventDefault();if(!user||!client||saving)return;const name=$('profileName').value.trim();if(!name||Array.from(name).length>24){$('profileMessage').textContent='昵称请填写 1–24 个字。';return}
    const id=user.id,payload={nickname:name,avatarSeed:draft.avatarSeed};saving=true;revision++;for(const el of form.elements)el.disabled=true;$('profileMessage').textContent='正在保存…';
    try{const {data,error}=await client.auth.updateUser({data:{quant_profile:payload}});if(error)throw error;if(user?.id!==id)return;user=data.user;dirty=false;renderHeader();resetForm();$('profileMessage').textContent='已保存';}
    catch(_){if(user?.id===id)$('profileMessage').textContent=navigator.onLine?'保存失败，请稍后重试。':'当前离线，请联网后再保存。';}
    finally{saving=false;for(const el of form.elements)el.disabled=false}
  };
  $('syncOpen').addEventListener('click',()=>{if(user){resetForm();refresh()}});
  window.addEventListener('focus',()=>refresh());
  window.QuantProfile={init:c=>{client=c},setUser};
})();
