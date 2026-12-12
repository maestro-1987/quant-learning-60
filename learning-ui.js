/* UI-only behavior. Does not read/write learning state, storage, or cloud data. */
(()=>{
  const $=id=>document.getElementById(id), mobile=matchMedia('(max-width:700px)');
  const shade=$('drawerShade'), notes=$('notesPane'), toggle=$('notesToggle'), sidebar=$('sidebar');
  let observer=null,returnFocus=null;
  const motion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';
  let noteMode='closed';
  function activeDrawer(){return noteMode==='full'?notes:mobile.matches&&sidebar.classList.contains('open')?sidebar:null}
  function alignDock(){
    const r=sidebar.getBoundingClientRect();
    const left=!mobile.matches&&getComputedStyle(sidebar).display!=='none'?Math.max(0,r.right):0;
    notes.style.setProperty('--dock-left',left+'px');
    notes.style.setProperty('--dock-width',Math.max(0,innerWidth-left)+'px');
    $('notesDock').style.left=(left+(innerWidth-left)/2)+'px';
  }
  const icons={float:'<rect x="4" y="7" width="13" height="13" rx="2"/><path d="M10 4h10v10M20 4l-9 9"/>',dock:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18M9 10l3 3 3-3"/>',full:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',restore:'<path d="M3 8h5V3m13 5h-5V3M8 21v-5H3m13 5v-5h5"/>',close:'<path d="m6 9 6 6 6-6"/>'};
  function iconButton(id,name,label){const b=$(id);b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';b.title=label;b.setAttribute('aria-label',label)}
  function syncPanels(){
    alignDock();
    const active=activeDrawer();shade.hidden=!active||active===notes;
    document.body.style.overflow=active?'hidden':'';
    for(const pane of [sidebar,notes]){
      if(pane===active){pane.setAttribute('role','dialog');pane.setAttribute('aria-modal','true')}
      else{pane.removeAttribute('role');pane.removeAttribute('aria-modal')}
    }
  }
  const dock=$('notesDock'),drag=$('notesDrag'),resizers=[...notes.querySelectorAll('[data-resize]')];
  let floatingRect=null,beforeFull='dock';
  function fitRect(r){
    const w=Math.min(Math.max(300,r.width),innerWidth-24),h=Math.min(Math.max(240,r.height),innerHeight-24);
    return {left:Math.max(12,Math.min(r.left,innerWidth-w-12)),top:Math.max(12,Math.min(r.top,innerHeight-h-12)),width:w,height:h};
  }
  function placeFloat(r){floatingRect=fitRect(r);for(const [k,v] of Object.entries(floatingRect))notes.style.setProperty('--float-'+k,v+'px')}
  function setNoteMode(mode,focus=true){
    const editor=$('note'),start=editor.selectionStart,end=editor.selectionEnd,scroll=editor.scrollTop;
    if(mode==='float'&&!floatingRect){const r=notes.getBoundingClientRect();placeFloat({left:r.left,top:r.top,width:r.width||640,height:r.height||420})}
    noteMode=mode;notes.dataset.mode=mode;
    dock.hidden=mode!=='closed';dock.setAttribute('aria-expanded',String(mode!=='closed'));toggle.setAttribute('aria-expanded',String(mode!=='closed'));
    $('notesFloat').hidden=mode==='full';iconButton('notesFloat',mode==='float'?'dock':'float',mode==='float'?'固定到底部':'悬浮');$('notesFloat').setAttribute('aria-pressed',String(mode==='float'));
    iconButton('notesFull',mode==='full'?'restore':'full',mode==='full'?'退出全屏':'全屏');iconButton('notesClose','close','收起笔记');$('notesFull').setAttribute('aria-pressed',String(mode==='full'));
    for(const handle of resizers)handle.hidden=!['dock','float'].includes(mode);drag.title='拖动标题栏移动窗口（自动切换悬浮）';
    syncPanels();
    if(focus){if(mode==='closed'){dock.focus({preventScroll:true});return}editor.focus({preventScroll:true});editor.setSelectionRange(start,end);editor.scrollTop=scroll}
  }
  function closeDrawers(restore=true){setNoteMode('closed',false);sidebar.classList.remove('open');window.updateDirectoryButton?.();syncPanels();if(restore)returnFocus?.focus()}
  function openNotes(){returnFocus=dock;setNoteMode(noteMode==='closed'?'dock':noteMode)}
  toggle.addEventListener('click',openNotes);dock.onclick=openNotes;
  $('notesFloat').onclick=()=>setNoteMode(noteMode==='float'?'dock':'float');
  $('notesFull').onclick=()=>{if(noteMode==='full')setNoteMode(beforeFull);else{beforeFull=noteMode;setNoteMode('full')}};
  $('notesClose').onclick=()=>setNoteMode('closed');
  $('menu').addEventListener('click',()=>{returnFocus=$('menu');if(mobile.matches){setNoteMode('closed',false);syncPanels();if(sidebar.classList.contains('open'))$('search').focus()}});
  function resizeRect(r,edge,dx,dy){
    const minW=Math.min(320,innerWidth-24),minH=Math.min(280,innerHeight-24);
    let left=r.left,top=r.top,right=r.left+r.width,bottom=r.top+r.height;
    if(edge.includes('w'))left=Math.max(12,Math.min(right-minW,left+dx));
    if(edge.includes('e'))right=Math.min(innerWidth-12,Math.max(left+minW,right+dx));
    if(edge.includes('n'))top=Math.max(12,Math.min(bottom-minH,top+dy));
    if(edge.includes('s'))bottom=Math.min(innerHeight-12,Math.max(top+minH,bottom+dy));
    return {left,top,width:right-left,height:bottom-top};
  }
  let gesture=null;
  function startPointer(e,edge){
    if(!['dock','float'].includes(noteMode)||e.button!==0||(!edge&&e.target.closest('button,input,textarea,a')))return;
    const r=notes.getBoundingClientRect();
    // Dragging the dock itself detaches it, with no extra mode-selection step.
    placeFloat({left:r.left,top:r.top,width:r.width,height:r.height});setNoteMode('float',false);
    const rect=notes.getBoundingClientRect();
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,edge,left:rect.left,top:rect.top,width:rect.width,height:rect.height};
    notes.classList.add('is-dragging');
    try{e.currentTarget.setPointerCapture(e.pointerId)}catch(_){}
    e.preventDefault();
  }
  drag.addEventListener('pointerdown',e=>startPointer(e,''));
  for(const handle of resizers){
    handle.addEventListener('pointerdown',e=>startPointer(e,handle.dataset.resize));
    handle.addEventListener('keydown',e=>{
      if(!['dock','float'].includes(noteMode)||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();if(noteMode==='dock')setNoteMode('float',false);
      const r=notes.getBoundingClientRect();placeFloat(resizeRect(r,handle.dataset.resize,e.key==='ArrowRight'?20:e.key==='ArrowLeft'?-20:0,e.key==='ArrowDown'?20:e.key==='ArrowUp'?-20:0));
    });
  }
  window.addEventListener('pointermove',e=>{
    if(!gesture||e.pointerId!==gesture.id)return;
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
    placeFloat(gesture.edge?resizeRect(gesture,gesture.edge,dx,dy):{...gesture,left:gesture.left+dx,top:gesture.top+dy});
    e.preventDefault();
  },{passive:false});
  function stopPointer(e){if(gesture&&(!e||e.pointerId===gesture.id)){gesture=null;notes.classList.remove('is-dragging')}}
  window.addEventListener('pointerup',stopPointer);window.addEventListener('pointercancel',stopPointer);window.addEventListener('blur',()=>stopPointer());
  window.addEventListener('resize',()=>{alignDock();if(floatingRect)placeFloat(floatingRect)});
  shade.onclick=()=>closeDrawers();
  $('syncOpen').addEventListener('click',()=>closeDrawers(false));
  new MutationObserver(alignDock).observe(document.body,{attributes:true,attributeFilter:['class']});
  new MutationObserver(syncPanels).observe(sidebar,{attributes:true,attributeFilter:['class']});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&noteMode!=='closed'){e.preventDefault();setNoteMode(noteMode==='full'?beforeFull:'closed');return}
    const active=activeDrawer();if(!active)return;
    if(e.key==='Escape'){e.preventDefault();closeDrawers();return}
    if(e.key!=='Tab')return;
    const focusable=[...active.querySelectorAll('button,input,textarea,summary,a[href]')].filter(el=>!el.disabled&&el.getClientRects().length);
    if(!focusable.length)return;
    const first=focusable[0],last=focusable.at(-1);
    if(e.shiftKey&&(document.activeElement===first||!active.contains(document.activeElement))){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&(document.activeElement===last||!active.contains(document.activeElement))){e.preventDefault();first.focus()}
  });
  $('main').addEventListener('click',e=>{
    const button=e.target.closest('[data-jump]');if(!button)return;
    const section=$('section-'+button.dataset.jump);section?.scrollIntoView({behavior:motion(),block:'start'});
  });
  $('backTop').onclick=()=>{window.scrollTo({top:0,behavior:motion()});$('main').focus({preventScroll:true})};
  window.addEventListener('scroll',()=>{$('backTop').hidden=window.scrollY<800},{passive:true});
  function installCodeCopy(){
    $('copyCode')?.remove();
    for(const pre of document.querySelectorAll('main pre')){
      if(pre.parentElement.classList.contains('code-block'))continue;
      const box=document.createElement('div');box.className='code-block';pre.before(box);box.append(pre);
      const button=document.createElement('button');button.type='button';button.className='code-copy';button.textContent='复制';button.setAttribute('aria-label','复制代码');box.append(button);
      button.onclick=async()=>{
        const code=pre.textContent;let copied=false;
        try{await navigator.clipboard.writeText(code);copied=true}catch(_){
          const active=document.activeElement,input=document.createElement('textarea');input.value=code;input.style.cssText='position:fixed;top:0;left:-9999px';document.body.append(input);input.select();
          try{copied=document.execCommand('copy')}catch(_){}input.remove();active?.focus({preventScroll:true});
        }
        button.textContent=copied?'已复制':'复制失败';button.setAttribute('aria-label',copied?'代码已复制':'复制失败，请重试');
        setTimeout(()=>{button.textContent='复制';button.setAttribute('aria-label','复制代码')},1800);
      };
    }
  }
  function refresh(){
    installCodeCopy();
    observer?.disconnect();
    const sections=[...document.querySelectorAll('main .panel[data-section]')];
    const buttons=[...document.querySelectorAll('[data-jump]')];
    const update=()=>{
      const cutoff=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header'))+140;
      const current=sections.filter(s=>s.getBoundingClientRect().top<cutoff).at(-1)||sections[0];
      for(const b of buttons)b.setAttribute('aria-current',String(b.dataset.jump===current?.dataset.section));
    };
    observer=new IntersectionObserver(update,{rootMargin:'-130px 0px -45% 0px',threshold:[0,.1]});
    sections.forEach(s=>observer.observe(s));update();syncPanels();
  }
  notes.setAttribute('aria-labelledby','notesHeading');setNoteMode('closed',false);
  mobile.addEventListener('change',()=>{closeDrawers(false);syncPanels()});
  window.QuantUI={refresh};refresh();
})();
