// Notifications bell next to the username: a list of things that happened (tournament started, Improve invites and reviews), a red count, and a small pop-up when a new one arrives.
// Data: hb/notif/<user>/<key> = {t:type, x:text, l:link, ts, read, from}. Only the owner reads it. Other players can write only their own slot (key inv_<name>, acc_<name>, rv_<name>).
// Tournament notices are made by your own browser from hb/tidx/<user>/<tournament> (set when you join).
(function(){
  'use strict';
  var KEEP_MS = 7 * 86400000, MAX = 30;
  function $(i){ return document.getElementById(i); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function me(){ try{ return ME && ME.username; }catch(e){ return null; } }
  function safe(s){ return String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); }
  function ago(t){ var s = Math.max(0, (Date.now() - t) / 1000); if(s < 90) return 'just now'; if(s < 5400) return Math.round(s / 60) + ' min ago'; if(s < 129600) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; }

  var S = {user:null, items:[], ref:null, cb:null, seen:null, start:Date.now(), open:false, scanT:null, loaded:false};
  var st = document.createElement('style');
  st.textContent = '#ntBell{position:relative;display:inline-flex;align-items:center;margin-right:10px;vertical-align:middle}' +
    '#ntBell>button{width:36px;height:36px;padding:0;border-radius:50%;background:transparent;color:#22201b;border:1px solid #d8d1bf;display:flex;align-items:center;justify-content:center;cursor:pointer}' +
    '#ntBell>button:hover{background:#efe9db}[data-theme=dark] #ntBell>button{border-color:#4a463b;color:#e8e4d8}[data-theme=dark] #ntBell>button:hover{background:#38352d}' +
    '#ntBell svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '#ntBell .n{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;border-radius:9px;background:#d33;color:#fff;font-size:11px;font-weight:700;display:none;align-items:center;justify-content:center;padding:0 4px}' +
    '#ntPanel{position:absolute;right:0;top:100%;margin-top:8px;width:320px;max-width:90vw;max-height:70vh;overflow:auto;background:#fffdf9;color:#22201b;border:1px solid #e4ddcf;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.14);z-index:9500;display:none;text-align:left}' +
    '[data-theme=dark] #ntPanel{background:#252320;color:#e8e4d8;border-color:#3a372f}' +
    '#ntPanel .h{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid #e4ddcf;font-weight:700}[data-theme=dark] #ntPanel .h{border-color:#3a372f}' +
    '#ntPanel .h button{background:none;border:0;box-shadow:none;padding:0;color:#2f9e63;cursor:pointer;font-size:13px;font-weight:600}' +
    '#ntPanel .it{padding:10px 14px;border-bottom:1px solid #eee8da;cursor:pointer;font-size:14px}[data-theme=dark] #ntPanel .it{border-color:#33302a}' +
    '#ntPanel .it:last-child{border-bottom:0}#ntPanel .it:hover{background:#f4f1ea}[data-theme=dark] #ntPanel .it:hover{background:#2e2c27}' +
    '#ntPanel .it.u{background:rgba(212,175,55,.14)}#ntPanel .it small{display:block;opacity:.65;margin-top:2px;font-size:12px}' +
    '#ntPanel .e{padding:18px 14px;opacity:.7;font-size:14px}' +
    '#ntToasts{position:fixed;right:14px;bottom:14px;z-index:9600;display:flex;flex-direction:column;gap:8px;max-width:320px}' +
    '#ntToasts .t{background:#fffdf9;color:#22201b;border:1px solid #e4ddcf;border-radius:8px;padding:10px 14px;font-size:14px;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.18)}' +
    '[data-theme=dark] #ntToasts .t{background:#252320;color:#e8e4d8;border-color:#3a372f}';
  document.head.appendChild(st);

  // ---- sending (used by other scripts) -------------------------------------------------------------------------
  // key is the slot: inv_<from>, acc_<from>, rv_<from> for other people, anything for yourself
  window.pawniacNotify = function(to, key, o){
    try{
      var u = me(); if(!u || !to || !o) return Promise.resolve(false);
      var v = {t:String(o.t || 'info').slice(0, 10), x:String(o.x || '').slice(0, 200), ts:firebase.database.ServerValue.TIMESTAMP, from:u};
      if(o.l) v.l = String(o.l).slice(0, 80);
      return db.ref('hb/notif/' + to + '/' + key).set(v).then(function(){ return true; }, function(){ return false; });
    }catch(e){ return Promise.resolve(false); }
  };

  // ---- bell ----------------------------------------------------------------------------------------------------
  function mount(){
    var hr = document.querySelector('.header-right'), ub = $('userbox'); if(!hr || !ub) return null;
    var b = $('ntBell');
    if(!b){
      b = document.createElement('span'); b.id = 'ntBell';
      b.innerHTML = '<button type="button" aria-label="Notifications"><svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg></button><span class="n" id="ntN"></span><div id="ntPanel"></div>';
      hr.insertBefore(b, ub);
      b.querySelector('button').onclick = function(e){ e.stopPropagation(); S.open = !S.open; drawPanel(); };
      document.addEventListener('click', function(e){ if(S.open && !e.target.closest('#ntBell')){ S.open = false; drawPanel(); } });
    }
    return b;
  }
  function unreadCount(){ return S.items.filter(function(x){ return !x.read; }).length; }
  function drawBell(){
    var b = mount(); if(!b) return; var n = unreadCount(), el = $('ntN');
    el.style.display = n ? 'inline-flex' : 'none'; el.textContent = n > 9 ? '9+' : String(n);
  }
  function drawPanel(){
    var p = $('ntPanel'); if(!p) return; p.style.display = S.open ? 'block' : 'none'; if(!S.open) return;
    var h = '<div class="h"><span>Notifications</span><button id="ntAll">Mark all read</button></div>';
    h += S.items.length ? S.items.map(function(x){ return '<div class="it ' + (x.read ? '' : 'u') + '" data-k="' + esc(x.k) + '">' + esc(x.x) + '<small>' + ago(x.ts) + '</small></div>'; }).join('') : '<div class="e">Nothing yet. Tournament starts and Improve invites show up here.</div>';
    p.innerHTML = h;
    var all = $('ntAll'); if(all) all.onclick = function(e){ e.stopPropagation(); markAll(); };
    p.querySelectorAll('[data-k]').forEach(function(d){ d.onclick = function(){ openItem(d.getAttribute('data-k')); }; });
  }
  function mark(k){ try{ db.ref('hb/notif/' + S.user + '/' + k + '/read').set(true); }catch(e){} }
  function markAll(){ S.items.forEach(function(x){ if(!x.read) mark(x.k); }); }
  function go(l){
    try{
      if(!l) return;
      if(l.indexOf('tour:') === 0 && window.renderTournaments) window.renderTournaments(l.slice(5));
      else if(l === 'achievements') document.querySelector('#navbar [data-nav="achievements"]').click();
      else if(l === 'improve' && window.renderImprove) window.renderImprove();
    }catch(e){ console.error(e); }
  }
  function openItem(k){
    var x = S.items.filter(function(i){ return i.k === k; })[0]; if(!x) return;
    if(!x.read) mark(k); S.open = false; drawPanel(); go(x.l);
  }

  // ---- pop-up --------------------------------------------------------------------------------------------------
  function toast(x){
    var box = $('ntToasts'); if(!box){ box = document.createElement('div'); box.id = 'ntToasts'; document.body.appendChild(box); }
    var d = document.createElement('div'); d.className = 't'; d.textContent = x.x;
    d.onclick = function(){ d.remove(); if(!x.read) mark(x.k); go(x.l); };
    box.appendChild(d); setTimeout(function(){ if(d.parentNode) d.remove(); }, 9000);
    try{ if(typeof playGameStartSound === 'function') playGameStartSound(); }catch(e){}
  }

  // ---- listening -----------------------------------------------------------------------------------------------
  function stop(){
    if(S.ref && S.cb){ try{ S.ref.off('value', S.cb); }catch(e){} }
    S.ref = S.cb = null; S.items = []; S.seen = null; S.loaded = false; if(S.scanT){ clearInterval(S.scanT); S.scanT = null; }
    var b = $('ntBell'); if(b) b.remove();
    var box = $('ntToasts'); if(box) box.remove();
  }
  function start(u){
    S.user = u; S.start = Date.now(); mount();
    S.ref = db.ref('hb/notif/' + u).limitToLast(60);
    S.cb = S.ref.on('value', function(s){
      if(u !== S.user || me() !== u) return;
      var v = s.val() || {}, list = Object.keys(v).map(function(k){ var o = v[k] || {}; return {k:k, t:o.t, x:o.x || '', l:o.l || '', ts:typeof o.ts === 'number' ? o.ts : Date.now(), read:!!o.read}; });
      list.sort(function(a, b){ return b.ts - a.ts; });
      var now = Date.now(), old = list.filter(function(x, i){ if((x.k === 'improve_beta' || x.k.startsWith('zz_og_')) && !x.read) return false;
        return now - x.ts > KEEP_MS || i >= MAX; });
      old.forEach(function(x){ try{ db.ref('hb/notif/' + u + '/' + x.k).remove(); }catch(e){} });
      list = list.filter(function(x){ return old.indexOf(x) < 0; });
      list.forEach(function(x){
        if(x.read || (S.seen && S.seen[x.k])) return;
        if(x.k === 'improve_beta'){
          // Only a notice delivered to this account can trigger the launch toast.
          var key = 'pw-improve-launch-' + u;
          try{
            if(localStorage.getItem(key)) return;
            localStorage.setItem(key, '1');
          }catch(e){}
          toast(x);
        }else if(S.seen && x.ts >= S.start - 5000) toast(x);
      });
      S.seen = {}; list.forEach(function(x){ S.seen[x.k] = 1; });
      S.items = list; S.loaded = true; drawBell(); if(S.open) drawPanel();
    }, function(){});
    S.scanT = setInterval(scan, 60000); setTimeout(scan, 4000); setTimeout(dailyRemind, 6000);
  }

  // ---- tournaments: made by my own browser -------------------------------------------------------------------
  async function scan(){
    var u = S.user; if(!u || !S.loaded) return;
    try{
      // every online player hears about an arena that is running right now (hb/tcur is a small list the admin keeps)
      var cur = (await db.ref('hb/tcur').once('value')).val() || {}, nw = Date.now();
      for(var c in cur){ var o = cur[c]; if(o && nw >= o.start && nw < o.end && !S.seen['t_' + c + '_a']) await put('t_' + c + '_a', o.name + ' is live. Join in.', 'tour:' + c); }
    }catch(e){ console.error(e); }
    try{
      var idx = (await db.ref('hb/tidx/' + u).once('value')).val() || {}, ids = Object.keys(idx).slice(-12), n = Date.now();
      for(var i = 0; i < ids.length; i++){
        var id = ids[i], m = (await db.ref('hb/tour/' + id + '/meta').once('value')).val();
        if(!m){ db.ref('hb/tidx/' + u + '/' + id).remove().catch(function(){}); continue; }
        if(m.status === 'finished') continue;
        var link = 'tour:' + id;
        if(m.type === 'arena'){
          var end = m.start + m.dur * 60000;
          if(n >= m.start && n < end && !S.seen['t_' + id + '_a']) await put('t_' + id + '_a', m.name + ' is live. Play now.', link);
        } else {
          var rs = (await db.ref('hb/tour/' + id + '/rounds').once('value')).val() || {}, ks = Object.keys(rs).map(Number).sort(function(a, b){ return a - b; });
          var last = ks[ks.length - 1];
          if(last && n - (rs[last].at || 0) < 86400000 && !S.seen['t_' + id + '_r' + last]) await put('t_' + id + '_r' + last, m.name + ': round ' + last + ' has started.', link);
        }
      }
    }catch(e){ console.error(e); }
  }
  // Improve: once a day, if you have a Check-Up and have not trained today yet
  async function dailyRemind(){
    var u = S.user; if(!u || !S.loaded) return;
    try{
      var day = window.PawniacDaily ? window.PawniacDaily.dayKey(0) : new Date().toISOString().slice(0, 10), key = 'daily_' + day;
      if(S.seen[key]) return;
      var ls = 'pawniac-daily-remind'; try{ if(localStorage.getItem(ls) === day) return; }catch(e){}
      var rec = (await db.ref('hb/lab/record/' + u + '/ts').once('value')).val(); if(!rec) return;       // no Check-Up yet: nothing to train
      var tr = (await db.ref('hb/lab/record/' + u + '/train').once('value')).val() || {};
      try{ localStorage.setItem(ls, day); }catch(e){}
      if(tr.last === day) return;
      var live = tr.last && (Date.parse(day) - Date.parse(tr.last)) / 864e5 <= 2 ? (+tr.n || 0) : 0;
      await put(key, live >= 2 ? "Keep your " + live + "-day streak: today's training is ready." : "Today's training is ready.", 'improve');
    }catch(e){ console.error(e); }
  }
  async function put(k, text, link){
    S.seen[k] = 1;
    try{ await db.ref('hb/notif/' + S.user + '/' + k).set({t:'tour', x:text, l:link, ts:firebase.database.ServerValue.TIMESTAMP, from:S.user}); }catch(e){ console.error(e); }
  }

  // ---- follow the signed-in user ---------------------------------------------------------------------------------
  setInterval(function(){
    var u = me();
    if(u && u !== S.user){ stop(); start(u); }
    else if(!u && S.user){ stop(); S.user = null; }
    else if(u && !$('ntBell')){ mount(); drawBell(); }
  }, 1500);
})();
