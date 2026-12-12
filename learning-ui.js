/* UI-only behavior. Does not read/write learning state, storage, or cloud data. */
(()=>{
  const $=id=>document.getElementById(id), mobile=matchMedia('(max-width:700px)');
  const shade=$('drawerShade'), notes=$('notesPane'), toggle=$('notesToggle'), sidebar=$('sidebar');
  let observer=null,returnFocus=null;
  const motion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';
  let noteMode='closed';
  function activeDrawer(){return noteMode==='full'?notes:mobile.matches&&sidebar.classList.contains('open')?sidebar:null}
  function syncPanels(){
    const active=activeDrawer();shade.hidden=!active||active===notes;
    document.body.style.overflow=active?'hidden':'';
    for(const pane of [sidebar,notes]){
      if(pane===active){pane.setAttribute('role','dialog');pane.setAttribute('aria-modal','true')}
      else{pane.removeAttribute('role');pane.removeAttribute('aria-modal')}
    }
  }
  const dock=$('notesDock'),drag=$('notesDrag'),resize=$('notesResize');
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
    $('notesFloat').hidden=mode==='full';$('notesFloat').textContent=mode==='float'?'固定到底部':'悬浮';$('notesFloat').setAttribute('aria-pressed',String(mode==='float'));
    $('notesFull').textContent=mode==='full'?'退出全屏':'全屏';$('notesFull').setAttribute('aria-pressed',String(mode==='full'));
    resize.hidden=mode!=='float';drag.title=mode==='float'?'拖动标题栏移动窗口':'';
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
  function pointerControl(handle,resizing){
    let gesture=null;
    handle.addEventListener('pointerdown',e=>{
      if(noteMode!=='float'||e.button!==0||(!resizing&&e.target.closest('button')))return;
      const r=notes.getBoundingClientRect();gesture={x:e.clientX,y:e.clientY,left:r.left,top:r.top,width:r.width,height:r.height};
      handle.setPointerCapture(e.pointerId);e.preventDefault();
    });
    handle.addEventListener('pointermove',e=>{if(!gesture)return;const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
      placeFloat(resizing?{...gesture,width:Math.min(gesture.width+dx,innerWidth-gesture.left-12),height:Math.min(gesture.height+dy,innerHeight-gesture.top-12)}:{...gesture,left:gesture.left+dx,top:gesture.top+dy});
    });
    const stop=()=>{gesture=null};handle.addEventListener('pointerup',stop);handle.addEventListener('pointercancel',stop);handle.addEventListener('lostpointercapture',stop);
  }
  pointerControl(drag,false);pointerControl(resize,true);
  resize.addEventListener('keydown',e=>{if(noteMode!=='float'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const r=notes.getBoundingClientRect();placeFloat({left:r.left,top:r.top,width:r.width+(e.key==='ArrowRight'?20:e.key==='ArrowLeft'?-20:0),height:r.height+(e.key==='ArrowDown'?20:e.key==='ArrowUp'?-20:0)})});
  window.addEventListener('resize',()=>{if(floatingRect)placeFloat(floatingRect)});
  shade.onclick=()=>closeDrawers();
  $('syncOpen').addEventListener('click',()=>closeDrawers(false));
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
  function refresh(){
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
