(function(){
  'use strict';
  const palettes=[['#e0ead5','#386244','#b6ce8a'],['#e2e9f6','#415784','#9eb9e1'],['#f3e3d7','#965f40','#e1b58a'],['#e9e1f3','#695183','#bda1d5'],['#d9eeea','#287469','#8ecdc0'],['#f5ebce','#8a6d29','#dfc56e']];
  function hash(value){let n=2166136261;for(const c of String(value)){n^=c.codePointAt(0);n=Math.imul(n,16777619)}return n>>>0}
  function nickname(seed){const a=['山间','星河','青禾','远山','林间','晴空','云海','松风'],b=['行者','拾光','知秋','观星','研习者','听雨','寻真','新芽'];return a[seed%8]+b[(seed>>>8)%8]+String(seed%1000).padStart(3,'0')}
  function profile(user){const seed=hash(user.id),raw=user.user_metadata?.quant_profile||{};return {nickname:typeof raw.nickname==='string'&&raw.nickname.trim()?Array.from(raw.nickname.trim()).slice(0,24).join(''):nickname(seed),avatarVersion:raw.avatarVersion===2?2:1,avatarSeed:Number.isSafeInteger(raw.avatarSeed)&&raw.avatarSeed>=0&&raw.avatarSeed<=4294967295?raw.avatarSeed:seed}}
  function legacyAvatar(seed){const n=Number(seed)>>>0,[bg,ink,accent]=palettes[n%palettes.length],tilt=(n%5-2)*6;return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="22" fill="'+bg+'"/><g transform="rotate('+tilt+' 32 32)"><path d="M9 64c1-16 10-24 23-24s22 8 23 24" fill="'+ink+'"/><rect x="16" y="12" width="32" height="34" rx="15" fill="'+accent+'"/><path d="M16 25c0-15 9-18 19-15 8 2 13 9 13 15-11 1-18-3-22-7-2 5-5 7-10 7" fill="'+ink+'"/><circle cx="26" cy="30" r="2" fill="'+ink+'"/><circle cx="38" cy="30" r="2" fill="'+ink+'"/><path d="M28 37q4 3 8 0" fill="none" stroke="'+ink+'" stroke-width="2" stroke-linecap="round"/></g></svg>'}
  const creatures=['猫咪','垂耳兔','小青蛙','熊猫','机器人','小幽灵','星星精灵','云朵'];
  const candy=[['#ede7ff','#9c86ed','#40365e'],['#ffecd9','#f1ae68','#66442c'],['#e1f3e9','#7abf9b','#284d40'],['#ffe5ed','#ec91ad','#613d50'],['#dff0ff','#85b8e3','#294862'],['#fff3c8','#e0bf54','#5d512a']];
  function candidates(name,batch=0){const root=hash(name.trim().normalize('NFKC')+'|'+batch);return Array.from({length:8},(_,i)=>{const n=hash(root+'|'+i);return (n-n%8+i)>>>0})}
  function avatar(seed,version=1){if(version!==2)return legacyAvatar(seed);const n=Number(seed)>>>0,type=n%8,[bg,fill,ink]=candy[(n>>>5)%candy.length],eye=(n>>>10)%3,prop=(n>>>15)%3;
    const stroke='stroke="'+ink+'" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
    const bodies=[
      '<path d="M16 34 14 16 27 24Q32 22 37 24L50 16 48 34Q55 54 32 56 9 54 16 34Z"/>',
      '<path d="M18 34C6 10 20 4 27 28L36 28C41 3 57 10 46 35Q54 55 32 57 9 56 18 34Z"/>',
      '<path d="M13 34C6 18 28 14 29 28L35 28C38 12 59 19 51 35Q57 55 32 57 7 56 13 34Z"/>',
      '<circle cx="17" cy="23" r="8" fill="'+ink+'"/><circle cx="47" cy="23" r="8" fill="'+ink+'"/><rect x="12" y="22" width="40" height="35" rx="18" fill="#fffdf6"/>',
      '<path d="M32 14v8" '+stroke+'/><circle cx="32" cy="12" r="4"/><rect x="10" y="32" width="6" height="13" rx="3"/><rect x="48" y="32" width="6" height="13" rx="3"/><rect x="15" y="23" width="34" height="33" rx="11"/>',
      '<path d="M12 54V37C12 12 52 12 52 37V54L44 50 36 56 28 51 20 56Z"/>',
      '<path d="m32 14 9 14 16 4-11 12 1 16-15-7-15 7 1-16L7 32l16-4Z"/>',
      '<path d="M16 53C1 51 7 32 19 33 16 14 43 13 45 31 60 29 64 50 49 53Z"/>'
    ];
    const eyes=eye===0?'<circle cx="25" cy="38" r="2.4"/><circle cx="39" cy="38" r="2.4"/>':eye===1?'<path d="m22 38 3-2 3 2m8 0 3-2 3 2" fill="none" '+stroke+'/>':'<circle cx="25" cy="38" r="2.4"/><path d="m36 38h6" '+stroke+'/>';
    const extras=prop===0?'<path d="m43 15 2-5 2 5 5 2-5 2-2 5-2-5-5-2Z" fill="'+ink+'"/>':prop===1?'<path d="M25 20q7-10 14 0" fill="'+ink+'"/><path d="M22 21h20" '+stroke+'/>':'<path d="M28 19q-4-8-8-3 0 5 8 3m0 0q2-8 7-4 2 5-7 4" fill="'+ink+'"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="20" fill="'+bg+'"/><circle cx="52" cy="12" r="3" fill="#fff"/><circle cx="10" cy="23" r="2" fill="#fff"/><g fill="'+fill+'">'+bodies[type]+'</g><g fill="'+ink+'">'+eyes+'</g><ellipse cx="20" cy="44" rx="4" ry="2" fill="#ed8e9e" opacity=".6"/><ellipse cx="44" cy="44" rx="4" ry="2" fill="#ed8e9e" opacity=".6"/><path d="M29 45q3 4 6 0" fill="none" '+stroke+'/>'+extras+'</svg>';
  }
  if(typeof module==='object'&&module.exports){module.exports={hash,nickname,profile,avatar,candidates};return}
  const $=id=>document.getElementById(id);let client=null,user=null,draft=null,dirty=false,saving=false,fetching=false,revision=0,batch=0,nameTimer=null;
  const form=document.createElement('form');form.id='profileForm';form.innerHTML='<div class="profile-preview"><span id="profileAvatar" class="profile-avatar" aria-hidden="true"></span><div><strong>个人资料</strong><span>给你的昵称，配一个有趣的灵魂</span></div></div><label for="profileName">昵称</label><div class="profile-name-row"><input id="profileName" maxlength="48" required autocomplete="nickname" placeholder="输入昵称"><button type="button" id="profileRandomName" title="随机生成昵称">随机</button></div><fieldset class="profile-avatar-field"><legend>昵称专属头像</legend><p class="profile-avatar-hint">输入昵称生成 8 位小伙伴，点击选择</p><div id="profileAvatarChoices" class="profile-avatar-choices"></div><button type="button" id="profileRandomAvatar" class="profile-random-avatar">换一批</button></fieldset><p id="profileMessage" role="status" class="profile-message"></p><button id="profileSave" type="submit" class="primary">保存资料</button>';
  $('accountPanel').prepend(form);
  const random=()=>crypto.getRandomValues(new Uint32Array(1))[0];
  function renderHeader(){const b=$('syncOpen');b.replaceChildren();b.classList.toggle('has-profile',!!user);if(!user){b.textContent='登录';b.removeAttribute('title');b.removeAttribute('aria-label');return}
    const p=profile(user),image=document.createElement('span'),label=document.createElement('span');image.className='account-avatar';image.innerHTML=avatar(p.avatarSeed,p.avatarVersion);label.className='account-nickname';label.textContent=p.nickname;b.append(image,label);b.title='编辑个人资料';b.setAttribute('aria-label',p.nickname+'，编辑个人资料');
  }
  function choices(keepSelected=false){const box=$('profileAvatarChoices');box.replaceChildren();const name=$('profileName').value.trim();$('profileRandomAvatar').disabled=!name;
    if(!name){box.textContent='先写一个昵称，小伙伴马上出现。';return}
    const seeds=candidates(name,batch);if(keepSelected&&draft.avatarVersion===2)seeds[draft.avatarSeed%8]=draft.avatarSeed;
    for(const seed of seeds){const b=document.createElement('button');b.type='button';b.dataset.seed=seed;b.setAttribute('aria-label','选择'+creatures[seed%8]+'头像');b.innerHTML=avatar(seed,2)+'<span>'+creatures[seed%8]+'</span>';b.onclick=()=>{draft.avatarSeed=seed;draft.avatarVersion=2;dirty=true;preview()};box.append(b)}preview()}
  function preview(){if(!draft)return;$('profileAvatar').innerHTML=avatar(draft.avatarSeed,draft.avatarVersion);for(const b of $('profileAvatarChoices').children)b.setAttribute('aria-pressed',String(draft.avatarVersion===2&&Number(b.dataset.seed)===draft.avatarSeed))}
  function resetForm(){if(!user)return;clearTimeout(nameTimer);draft=profile(user);dirty=false;batch=0;$('profileName').value=draft.nickname;$('profileMessage').textContent='';choices(true)}
  function setUser(next){const changed=next?.id!==user?.id;user=next;renderHeader();if(!user){draft=null;dirty=false;form.reset();$('profileMessage').textContent='';return}if(changed)revision++;if(changed||!dirty&&!saving)resetForm()}
  async function refresh(){if(!client||!user||fetching||saving)return;const id=user.id,version=revision;fetching=true;try{const {data,error}=await client.auth.getUser();if(!error&&data?.user?.id===id&&user?.id===id&&revision===version)setUser(data.user)}catch(_){}finally{fetching=false}}
  $('profileName').addEventListener('input',e=>{dirty=true;clearTimeout(nameTimer);if(!e.isComposing)nameTimer=setTimeout(()=>{batch=0;choices()},300)});
  $('profileName').addEventListener('compositionend',()=>{clearTimeout(nameTimer);batch=0;choices()});
  $('profileRandomName').onclick=()=>{$('profileName').value=nickname(random());dirty=true;batch=0;clearTimeout(nameTimer);choices()};
  $('profileRandomAvatar').onclick=()=>{if(draft){clearTimeout(nameTimer);batch++;choices()}};
  form.onsubmit=async e=>{e.preventDefault();if(!user||!client||saving)return;const name=$('profileName').value.trim();if(!name||Array.from(name).length>24){$('profileMessage').textContent='昵称请填写 1–24 个字。';return}
    const id=user.id,payload={nickname:name,avatarSeed:draft.avatarSeed,avatarVersion:draft.avatarVersion};saving=true;revision++;for(const el of form.elements)el.disabled=true;$('profileMessage').textContent='正在保存…';
    try{const {data,error}=await client.auth.updateUser({data:{quant_profile:payload}});if(error)throw error;if(user?.id!==id)return;user=data.user;dirty=false;renderHeader();resetForm();$('profileMessage').textContent='已保存';}
    catch(_){if(user?.id===id)$('profileMessage').textContent=navigator.onLine?'保存失败，请稍后重试。':'当前离线，请联网后再保存。';}
    finally{saving=false;for(const el of form.elements)el.disabled=false}
  };
  $('syncOpen').addEventListener('click',()=>{if(user){resetForm();refresh()}});
  window.addEventListener('focus',()=>refresh());
  window.QuantProfile={init:c=>{client=c},setUser};
})();
