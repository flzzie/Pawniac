// Game chat: players of an online game can talk while they play. Text only.
//   hb/gchat/<game>/m/<id>        {u, t, ts}   one message (200 characters at most)
//   hb/gchat/<game>/last/<user>   ts           when this player last sent one (the rules use it for the 1.5 s limit)
//   hb/gchat/<game>/off/<user>    true         this player turned chat off for this game (nobody can send until they turn it on)
// Only the players seated in the game can read or write. The room is deleted a couple of minutes after the game ends.
// "Report" next to a message files the usual report (reason: abuse) with the message text in the note.
(function(){
  'use strict';
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function me(){ try{ return ME && ME.username ? ME.username : null; }catch(e){ return null; } }
  function now(){ try{ return serverNow(); }catch(e){ return Date.now(); } }
  var MAX = 200, GAP = 1600, KEEP = 120000, SEATS = ['white', 'black', 'whiteBrain', 'whiteHand', 'blackBrain', 'blackHand'], DAILY = 20;

  var st = document.createElement('style');
  st.textContent = '#gchat{display:block;margin-top:14px;border:1px solid color-mix(in srgb,var(--ink) 20%,transparent);border-radius:12px;background:var(--card);color:var(--ink);font-size:14px;overflow:hidden}' +
    '#gchat .gh{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;cursor:pointer}#gchat .gh b{font-size:14px}' +
    '#gchat .gh button{padding:4px 10px;font-size:12px}#gchat .gp{border-top:1px solid var(--line)}#gchat.shut .gp{display:none}' +
    '#gchat .gl{min-height:96px;max-height:min(260px,32vh);overflow-y:auto;padding:8px 12px;display:flex;flex-direction:column;gap:6px;scrollbar-width:thin;scrollbar-color:#6b665a transparent}' +
    '#gchat .gl::-webkit-scrollbar{width:8px}#gchat .gl::-webkit-scrollbar-thumb{background:#6b665a;border-radius:8px}#gchat .gl::-webkit-scrollbar-track{background:transparent}' +
    '#gchat .gm{word-break:break-word;line-height:1.35}#gchat .gm b{margin-right:4px}#gchat .gm.mine b{color:var(--accent)}' +
    '#gchat .gr{margin-left:8px;font-size:11px;color:var(--muted);cursor:pointer;text-decoration:underline;background:none;border:0;padding:0}' +
    '#gchat .gn{color:var(--muted);font-size:12px;padding:2px 0}#gchat .gf{display:flex;gap:6px;padding:8px;border-top:1px solid var(--line)}' +
    '#gchat .gf input{flex:1;min-width:0;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--ink);font:inherit}#gchat .gf button{padding:8px 14px}' +
    '#gchat .ge{color:#c0392b;font-size:12px;padding:0 12px 6px}#gchat .ge:empty{display:none}' +
    '@media(min-width:900px){#screen-game .panel>#gchat{flex:1 1 190px;min-height:150px;display:flex;flex-direction:column}#gchat:not(.shut) .gp{flex:1;display:flex;flex-direction:column;min-height:0}#gchat:not(.shut) .gl{flex:1;max-height:none;min-height:60px}#gchat .gl .gn:only-child{margin:auto}}';
  document.head.appendChild(st);
  // the chat lives in the game's side panel, right under the move list; the panel is redrawn often, so it is put back after each redraw
  var box = document.createElement('div'); box.id = 'gchat'; box.style.display = 'none';
  box.innerHTML = '<div class="gh" id="gcHead"><b>Game chat</b><span><button class="secondary" id="gcOff">Turn off</button></span></div>' +
    '<div class="gp"><div class="gl" id="gcList"></div><div class="ge" id="gcErr"></div><div class="gf"><input type="text" id="gcIn" maxlength="' + MAX + '" placeholder="Say something nice" autocomplete="off"><button id="gcSend">Send</button></div></div>';
  function $(i){ return box.querySelector('#' + i); }
  function mount(){
    if(!R.code) return;
    var scr = document.getElementById('screen-game'), panel = scr && scr.querySelector('.panel');
    if(!panel){ box.style.display = 'none'; return; }
    var after = panel.querySelector('.movelog-wrap');
    if(box.parentNode !== panel || (after && box.previousElementSibling !== after)){ panel.appendChild(box); mounted = true; }
    box.style.display = '';
  }
  var mounted = false;
  (function(){
    var scr = document.getElementById('screen-game'); if(!scr) return;
    var mo = new MutationObserver(function(){ mount(); mo.takeRecords(); });
    mo.observe(scr, {childList:true, subtree:true});
  })();

  var R = {code:null, msgs:[], off:{}, refs:[], timer:null, lastSent:0, reported:{}, scr:null};
  function seated(g){
    var u = me(); if(!u || !g || !g.seats) return false;
    return SEATS.some(function(k){ return g.seats[k] === u; });
  }
  function names(g){ var o = []; SEATS.forEach(function(k){ var n = g.seats && g.seats[k]; if(n && o.indexOf(n) < 0) o.push(n); }); return o; }
  function root(){ return db.ref('hb/gchat/' + R.code); }
  function detach(){
    R.refs.forEach(function(r){ try{ r.off(); }catch(e){} }); R.refs = [];
    if(R.timer){ clearTimeout(R.timer); R.timer = null; }
    R.code = null; R.msgs = []; R.off = {}; R.reported = {}; R.over = false;
    box.style.display = 'none'; if(box.parentNode) box.parentNode.removeChild(box);
  }
  function attach(code, g){
    R.code = code; R.msgs = []; R.off = {};
    var m = root().child('m').limitToLast(60), o = root().child('off');
    m.on('child_added', function(s){ var v = s.val(); if(v && typeof v.t === 'string'){ R.msgs.push({id:s.key, u:String(v.u), t:v.t, ts:v.ts || 0}); paint(true); } }, function(e){ console.error('chat read', e); });
    o.on('value', function(s){ R.off = s.val() || {}; paint(false); }, function(e){ console.error('chat read', e); });
    R.refs = [m, o];
    mount();
  }
  function disabledBy(){ var k = Object.keys(R.off || {}); return k.length ? k : null; }
  function paint(stick){
    if(!R.code) return;
    var L = $('gcList'), u = me(), dis = disabledBy(), mineOff = !!(R.off && R.off[u]);
    var near = L.scrollHeight - L.scrollTop - L.clientHeight < 40;
    var h = '';
    if(mineOff) h += '<div class="gn">You turned chat off for this game.</div>';
    else {
      h += R.msgs.map(function(x){
        var mine = x.u === u;
        return '<div class="gm' + (mine ? ' mine' : '') + '"><b>' + esc(x.u) + '</b>' + esc(x.t) + (mine ? '' : (R.reported[x.id] ? '<span class="gn"> reported</span>' : '<button class="gr" data-r="' + esc(x.id) + '" title="Send this message to the moderators">Report</button>')) + '</div>';
      }).join('') || '<div class="gn">No messages yet.</div>';
      if(dis) h += '<div class="gn">' + esc(dis.filter(function(n){ return n !== u; }).join(', ')) + ' turned chat off for this game. Nobody can send until it is back on.</div>';
    }
    L.innerHTML = h; if(stick && near || stick && R.msgs.length < 3) L.scrollTop = L.scrollHeight;
    L.querySelectorAll('[data-r]').forEach(function(b){ b.onclick = function(){ report(b.getAttribute('data-r'), b); }; });
    $('gcOff').textContent = mineOff ? 'Turn on' : 'Turn off';
    $('gcIn').disabled = $('gcSend').disabled = !!dis;
    $('gcIn').placeholder = dis ? 'Chat is off' : 'Say something nice';
  }
  $('gcHead').onclick = function(e){ if(e.target.closest('#gcOff')) return; box.classList.toggle('shut'); var L = $('gcList'); L.scrollTop = L.scrollHeight; };
  $('gcOff').onclick = async function(){
    if(!R.code) return; var u = me(), r = root().child('off/' + u);
    try{ if(R.off && R.off[u]) await r.remove(); else await r.set(true); }catch(e){ console.error(e); $('gcErr').textContent = 'Could not change that. Try again.'; }
  };
  async function send(){
    var inp = $('gcIn'), t = inp.value.replace(/\s+/g, ' ').trim().slice(0, MAX), err = $('gcErr'); err.textContent = '';
    if(!t || !R.code || inp.disabled) return;
    if(Date.now() - R.lastSent < GAP){ err.textContent = 'Slow down a little.'; return; }
    R.lastSent = Date.now(); inp.value = '';
    var u = me(), TS = firebase.database.ServerValue.TIMESTAMP, id = db.ref().push().key, up = {};
    up['hb/gchat/' + R.code + '/m/' + id] = {u:u, t:t, ts:TS};
    up['hb/gchat/' + R.code + '/last/' + u] = TS;
    try{ await db.ref().update(up); }
    catch(e){ console.error('chat send', e); inp.value = t; err.textContent = (R.off && Object.keys(R.off).length) ? 'Chat is turned off for this game.' : 'Could not send. You may be sending too fast.'; }
  }
  $('gcSend').onclick = send; $('gcIn').onkeydown = function(e){ if(e.key === 'Enter'){ e.preventDefault(); send(); } };

  async function report(id, btn){
    var x = R.msgs.filter(function(m){ return m.id === id; })[0], u = me(); if(!x || !u || x.u === u) return;
    if(btn.getAttribute('data-sure') !== '1'){ btn.setAttribute('data-sure', '1'); btn.textContent = 'Really report?'; setTimeout(function(){ try{ btn.setAttribute('data-sure', ''); btn.textContent = 'Report'; }catch(e){} }, 4000); return; }
    var err = $('gcErr'); err.textContent = '';
    try{
      var day = new Date(now()).toISOString().slice(0, 10), limRef = db.ref('hb/reportLimits/' + u + '/' + day), lim = (await limRef.once('value')).val() || {};
      if((lim.n || 0) >= DAILY){ err.textContent = 'You have reached today\'s limit of ' + DAILY + ' reports.'; return; }
      if(lim.t && lim.t[x.u]){ err.textContent = 'You already reported ' + x.u + ' today.'; return; }
      var note = ('Game chat, game ' + R.code + ': "' + x.t + '"').slice(0, 300);
      await db.ref('hb/reports/' + day + '_' + u + '_' + x.u).set({from:u, to:x.u, reason:'abuse', note:note, status:'open', ts:firebase.database.ServerValue.TIMESTAMP, day:day});
      var t = lim.t || {}; t[x.u] = 1; await limRef.set({n:(lim.n || 0) + 1, t:t});
      R.reported[id] = 1; paint(false); err.textContent = 'Reported. A moderator will take a look.';
    }catch(e){ console.error('chat report', e); err.textContent = 'Could not send the report. Try again.'; }
  }

  // follow the game on screen
  function over(g){ return g && (g.status === 'finished' || g.status === 'aborted'); }
  var cleanup = null;
  function wipe(code){ try{ db.ref('hb/gchat/' + code).remove(); }catch(e){} }
  function tick(){
    try{
      var sg = document.getElementById('screen-game'), onGame = sg && sg.style.display !== 'none';
      var code = typeof currentGameId !== 'undefined' ? currentGameId : null, g = typeof gameState !== 'undefined' ? gameState : null;
      if(R.code && (!onGame || code !== R.code)){
        var old = R.code, was = R.over; detach();
        if(was) wipe(old);
        return;
      }
      if(!onGame || !code || !g || !me()) return;
      if(!R.code){
        if(!seated(g) || g.mode === 'bot') return;
        if(over(g)){ wipe(code); return; }
        attach(code, g);
      }
      if(R.code && over(g) && !R.over){ R.over = true; var c = R.code; R.timer = setTimeout(function(){ wipe(c); if(R.code === c) detach(); }, KEEP); }
    }catch(e){ console.error('chat', e); }
  }
  setInterval(tick, 1000);

  // Cleanup sweep, run by a staff account (at most every 6 hours): removes chat rooms left behind, that is rooms of finished or
  // missing games and rooms with nothing new for 24 hours. Normal rooms are already removed by the players' own browsers.
  async function sweep(){
    try{
      if(!me() || !(window.pawniacIsAdmin && window.pawniacIsAdmin())) return;
      var K = 'pawniac-chat-sweep'; try{ if(Date.now() - (+localStorage.getItem(K) || 0) < 6 * 3600e3) return; localStorage.setItem(K, String(Date.now())); }catch(e){}
      var rooms = (await db.ref('hb/gchat').once('value')).val() || {}, codes = Object.keys(rooms).slice(0, 300), gone = 0, t = Date.now();
      for(var i = 0; i < codes.length; i++){
        var c = codes[i], r = rooms[c] || {}, newest = 0;
        Object.keys(r.m || {}).forEach(function(k){ newest = Math.max(newest, +((r.m[k] || {}).ts) || 0); });
        Object.keys(r.last || {}).forEach(function(k){ newest = Math.max(newest, +r.last[k] || 0); });
        var status = (await db.ref('hb/game/' + c + '/status').once('value')).val();
        if(!status || status === 'finished' || status === 'aborted' || (newest && t - newest > 86400000)){ await db.ref('hb/gchat/' + c).remove(); gone++; }
      }
      if(gone) console.log('chat sweep removed ' + gone + ' old rooms');
    }catch(e){ console.error('chat sweep', e); }
  }
  setTimeout(sweep, 25000); setInterval(sweep, 30 * 60000);
  window.pawniacChat = {state: function(){ return {code:R.code, n:R.msgs.length, off:R.off}; }};
})();
