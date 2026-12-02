/* Field-level optimistic synchronization. No credentials or personal data here. */
(function (root) {
  'use strict';
  const groups = ['notes', 'done', 'answers', 'homework', 'extraAnswers'];
  const valid = k => /^(notes|done|answers|homework):([1-9]|[1-5][0-9]|60)$/.test(k) || /^extraAnswers:([1-9]|[1-5][0-9]|60):[01]$/.test(k);
  const empty = () => ({notes:{}, done:{}, answers:{}, homework:{}, extraAnswers:{}, day:1});
  function flatten(s) {
    const out = {};
    for (const group of groups) for (let d=1; d<=60; d++) {
      if (group === 'extraAnswers') {
        for (let i=0; i<2; i++) out[`${group}:${d}:${i}`] = String(s[group]?.[d]?.[i] ?? '');
      } else out[`${group}:${d}`] = group === 'done' ? !!s[group]?.[d] : String(s[group]?.[d] ?? '');
    }
    return out;
  }
  function inflate(fields, day=1) {
    const out = empty(); out.day=day;
    for (const [k,v] of Object.entries(fields)) {
      if (!valid(k)) continue;
      const [g,d,i] = k.split(':');
      if (g==='extraAnswers') (out[g][d] ||= {})[i]=String(v ?? '');
      else out[g][d] = g==='done' ? !!v : String(v ?? '');
    }
    return out;
  }
  function edit(record, value, token) {
    const r = record || {value:typeof value==='boolean'?false:'', version:0};
    return {...r, pending:{value, base_version:r.pending?.base_version ?? r.version, token}, conflict:undefined};
  }
  function reconcile(record, remote, sent, rejected) {
    const r = record || {value:remote.value, version:0};
    if (remote.version < r.version) return r; // A delayed response must not roll back another tab.
    const next = {...r, value:remote.value, version:remote.version};
    if (!r.pending) { delete next.conflict; return next; }
    if (sent && !rejected) {
      if (r.pending.token === sent.token) { delete next.pending; delete next.conflict; }
      else { next.pending={...r.pending,base_version:remote.version}; delete next.conflict; }
    } else if (r.pending.value === remote.value) { delete next.pending; delete next.conflict; }
    else if (remote.version !== r.pending.base_version) next.conflict={value:remote.value,version:remote.version};
    return next;
  }
  const api={empty,flatten,inflate,valid,edit,reconcile};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.QuantSyncCore=api;
})(typeof window!=='undefined'?window:globalThis);
