/* UI-only behavior. Does not read/write learning state, storage, or cloud data. */
(()=>{
  const $=id=>document.getElementById(id), mobile=matchMedia('(max-width:700px)');
  const shade=$('drawerShade'), notes=$('notesPane'), toggle=$('notesToggle'), sidebar=$('sidebar');
  let observer=null,returnFocus=null;
  const motion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';
  let noteMode='inline';
  function activeDrawer(){return noteMode==='full'?notes:mobile.matches&&sidebar.classList.contains('open')?sidebar:null}
  function syncPanels(){
    const active=activeDrawer();shade.hidden=!active||active===notes;
    document.body.style.overflow=active?'hidden':'';
    for(const pane of [sidebar,notes]){
      if(pane===active){pane.setAttribute('role','dialog');pane.setAttribute('aria-modal','true')}
      else{pane.removeAttribute('role');pane.removeAttribute('aria-modal')}
    }
  }
  function setNoteMode(mode,focus=true){
    const editor=$('note'),start=editor.selectionStart,end=editor.selectionEnd,scroll=editor.scrollTop;
    noteMode=mode;notes.dataset.mode=mode;
    $('notesFloat').hidden=mode!=='inline';$('notesFloat').setAttribute('aria-pressed',String(mode==='float'));
    $('notesFull').textContent=mode==='full'?'退出全屏':'全屏';$('notesFull').setAttribute('aria-pressed',String(mode==='full'));
    $('notesClose').hidden=mode==='inline';
    if(mode!=='inline'){sidebar.classList.remove('open');window.updateDirectoryButton?.()}
    syncPanels();
    if(focus){if(mode==='inline')notes.scrollIntoView({behavior:motion(),block:'center'});editor.focus({preventScroll:true});editor.setSelectionRange(start,end);editor.scrollTop=scroll}
  }
  let beforeFull='inline';
  function closeDrawers(restore=true){setNoteMode('inline',false);sidebar.classList.remove('open');window.updateDirectoryButton?.();syncPanels();if(restore)returnFocus?.focus()}
  toggle.addEventListener('click',()=>{returnFocus=toggle;if(noteMode==='inline')notes.scrollIntoView({behavior:motion(),block:'center'});$('note').focus({preventScroll:true})});
  $('notesFloat').onclick=()=>{returnFocus=$('notesFloat');setNoteMode('float')};
  $('notesFull').onclick=()=>{if(noteMode==='full')setNoteMode(beforeFull);else{beforeFull=noteMode;returnFocus=$('notesFull');setNoteMode('full')}};
  $('notesClose').onclick=()=>setNoteMode('inline');
  $('menu').addEventListener('click',()=>{returnFocus=$('menu');if(mobile.matches){setNoteMode('inline',false);syncPanels();if(sidebar.classList.contains('open'))$('search').focus()}});
  shade.onclick=()=>closeDrawers();
  $('syncOpen').addEventListener('click',()=>closeDrawers(false));
  new MutationObserver(syncPanels).observe(sidebar,{attributes:true,attributeFilter:['class']});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&noteMode!=='inline'){e.preventDefault();setNoteMode(noteMode==='full'?beforeFull:'inline');return}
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
  notes.dataset.mode='inline';notes.setAttribute('aria-labelledby','notesHeading');
  mobile.addEventListener('change',()=>{closeDrawers(false);syncPanels()});
  window.QuantUI={refresh};refresh();
})();
