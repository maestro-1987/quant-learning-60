/* Read the existing per-course notes; editing uses the original course editor. */
(()=>{
  const $=id=>document.getElementById(id),toggle=$('notesToggle');
  toggle.setAttribute('aria-controls','notebookDialog');toggle.setAttribute('aria-haspopup','dialog');toggle.removeAttribute('aria-expanded');
  toggle.lastChild.textContent='笔记';toggle.title='查看所有课程笔记';
  const dialog=document.createElement('dialog');dialog.id='notebookDialog';dialog.setAttribute('aria-labelledby','notebookHeading');
  dialog.innerHTML='<div class="notebook-head"><div><h2 id="notebookHeading">我的笔记</h2><p id="notebookCount" class="muted"></p></div><button id="notebookClose" aria-label="关闭笔记汇总" title="关闭"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><label class="notebook-search"><span class="sr-only">搜索课程或笔记内容</span><input id="notebookSearch" type="search" placeholder="搜索课程或笔记内容" aria-label="搜索课程或笔记内容"></label><div id="notebookList" class="notebook-list"></div>';
  document.body.append(dialog);
  let signature='',poll=null;
  function entries(){return lessons.map((lesson,index)=>({day:index+1,title:lesson.title,text:String(state.notes?.[index+1]??'')})).filter(item=>item.text.trim())}
  function refresh(force=false){
    if(!dialog.open)return;
    const all=entries(),query=$('notebookSearch').value.trim().toLowerCase();
    const next=JSON.stringify([all,query]);if(!force&&next===signature)return;signature=next;
    const list=$('notebookList'),expanded=new Set([...list.querySelectorAll('details[open]')].map(el=>el.dataset.day));
    const focusedDay=document.activeElement?.closest('[data-day]')?.dataset.day;
    $('notebookCount').textContent=`${all.length} / ${lessons.length} 节课已有笔记 · 按课程独立自动保存`;
    const matches=all.filter(item=>`${item.day} ${item.title} ${item.text}`.toLowerCase().includes(query));
    list.replaceChildren();
    if(!matches.length){const empty=document.createElement('p');empty.className='notebook-empty';empty.textContent=all.length?'没有找到匹配的笔记，试试其他关键词。':'还没有课堂笔记。学习时点击底部「课堂笔记」开始记录，保存后会自动汇总到这里。';list.append(empty);return}
    for(const item of matches){
      const card=document.createElement('details');card.className='notebook-card';card.dataset.day=item.day;card.open=expanded.has(String(item.day))||!!query;
      const summary=document.createElement('summary'),meta=document.createElement('span'),title=document.createElement('strong'),preview=document.createElement('span');
      meta.className='notebook-day';meta.textContent='DAY '+String(item.day).padStart(2,'0');title.textContent=item.title;
      preview.className='notebook-preview';preview.textContent=item.text.replace(/\s+/g,' ').slice(0,120);
      summary.append(meta,title,preview);card.append(summary);
      const body=document.createElement('div');body.className='notebook-text';body.textContent=item.text;
      const edit=document.createElement('button');edit.className='notebook-edit';edit.textContent='前往本课继续编辑';edit.onclick=()=>{dialog.close();go(item.day);window.QuantUI.openNotes()};
      card.append(body,edit);list.append(card);
    }
    if(focusedDay)list.querySelector('[data-day="'+focusedDay+'"] summary')?.focus({preventScroll:true});
  }
  toggle.addEventListener('click',()=>{
    window.QuantUI.closeNotes();signature='';dialog.showModal();refresh();$('notebookSearch').focus();
    clearInterval(poll);poll=setInterval(()=>refresh(),1500);
  });
  $('notebookSearch').addEventListener('input',()=>refresh());$('notebookClose').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{clearInterval(poll);poll=null});
})();
