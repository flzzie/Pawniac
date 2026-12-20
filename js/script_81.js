// Pawniac Improve: practice games from a position, and invitations to play a position with a training partner.
// Practice: a position from the player's weak area that is about equal (js/practice_bank.js), against a bot of about their level.
// Invitations: hb/lab/invites/<to>/<from> = {code, fen, area, col, ts}. The game itself is a normal friends room with a set position
// (startFen, practice:true), so it is never rated and never shows the Analyze button.
(function(){
  'use strict';
  var AREAS = ['Tactics', 'Calculation', 'Strategy', 'Opening', 'King and defence', 'Endgame'];
  var INVITE_MS = 7 * 24 * 3600 * 1000;         // an invitation lasts 7 days
  function me(){ try{ return ME && ME.username ? ME.username : null; }catch(e){ return null; } }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function num(v, d){ v = +v; return isFinite(v) ? v : (d || 0); }

  var css = '.prc{border:1px solid var(--line);border-radius:16px;padding:20px 22px;margin-top:14px;display:flex;flex-direction:column;gap:10px}' +
    '.prc h3{margin:0;font-size:20px}.prc p{margin:0;color:var(--muted);line-height:1.6}.prc .acts{display:flex;gap:10px;flex-wrap:wrap;align-items:center}' +
    '.prc select{font:inherit;padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink)}.prc select option{background:var(--card);color:var(--ink)}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ---- practice ------------------------------------------------------------------------------
  var bankLoading = null;
  function bank(){
    if(window.PAWNIAC_PRACTICE) return Promise.resolve(window.PAWNIAC_PRACTICE);
    if(bankLoading) return bankLoading;
    bankLoading = new Promise(function(res){
      var s = document.createElement('script'); s.src = '/js/practice_bank.js';
      s.onload = function(){ res(window.PAWNIAC_PRACTICE || []); };
      s.onerror = function(){ res([]); };
      document.head.appendChild(s);
    });
    return bankLoading;
  }
  // the bot's skill (0 to 20) for an estimate: 900 = 0, 1800 = 10, 2250 = 15 (the same scale as the Play bot presets)
  function skillFor(est){ return Math.max(0, Math.min(20, Math.round((num(est, 1200) - 900) / 90))); }
  function seenKey(){ return 'pawniac-prc-' + (me() || ''); }
  function seenGet(){ try{ return JSON.parse(localStorage.getItem(seenKey()) || '{}') || {}; }catch(e){ return {}; } }
  function seenPut(o){ try{ localStorage.setItem(seenKey(), JSON.stringify(o)); }catch(e){} }
  function pickFor(list, area){
    var l = list.filter(function(p){ return p.a === area; });
    if(!l.length) return null;
    var seen = seenGet(), fresh = l.filter(function(p){ return !seen[p.i]; });
    if(!fresh.length){ fresh = l; seen = {}; }                     // all used once: start over
    var p = fresh[Math.floor(Math.random() * fresh.length)];
    seen[p.i] = 1; seenPut(seen);
    return p;
  }
  function play(area, est){
    return bank().then(function(list){
      var p = pickFor(list, area);
      if(!p || !window.PawniacPractice) return false;
      return window.PawniacPractice.start({fen:p.f, area:area, skill:skillFor(est), again:function(){ play(area, est); }});
    });
  }
  function mount(el, rec, area){
    rec = rec || {}; var est = rec.est || {};
    bank().then(function(list){
      if(!el.isConnected) return;
      var have = {}; list.forEach(function(p){ have[p.a] = (have[p.a] || 0) + 1; });
      var cur = area;
      function draw(){
        var n = have[cur] || 0;
        el.innerHTML = '<div class="prc">' +
          '<p style="margin:0 0 8px">A ' + esc(cur) + ' position against a bot of about your level (around ' + (Math.round(num(est[cur], 1200) / 50) * 50) + '). Both sides start about equal.</p>' +
          '<div class="acts"><button id="prcGo"' + (n ? '' : ' disabled') + '>Play a practice game</button>' +
          '<select id="prcArea" aria-label="Area">' + AREAS.map(function(a){ return '<option' + (a === cur ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select></div>' +
          (n ? '' : '<p>Practice positions for this area are being added.</p>') + '</div>';
        el.querySelector('#prcGo').onclick = function(){ this.disabled = true; play(cur, est[cur]); };
        el.querySelector('#prcArea').onchange = function(){ cur = this.value; draw(); };
      }
      draw();
    });
  }
  window.ImprovePractice = { mount: mount, skillFor: skillFor, pick: function(area){ return bank().then(function(l){ return pickFor(l, area); }); } };

  // ---- invitations ---------------------------------------------------------------------------
  // send: create a waiting room from the position with me in my colour, tell the partner, and wait.
  async function invite(to, pos, myCol){
    var u = me(); if(!u || !to || !pos || !pos.f) return false;
    var code = genCode(), stm = pos.f.split(' ')[1] === 'b' ? 'b' : 'w', seats = {white:'', black:''};
    seats[myCol === 'b' ? 'black' : 'white'] = u;
    var game = {mode:'random', variant:'standard', status:'waiting', fen:pos.f, turn:stm, startFen:pos.f, practice:true, area:pos.a || '',
                announced:'std', moveLog:[], winner:null, drawOffer:'', clock:freshClock('10+5'), seats:seats};
    var ok = await kset('hb:game:' + code, game, true);
    if(!ok) return false;
    await db.ref('hb/lab/invites/' + to + '/' + u).set({code:code, fen:pos.f, area:pos.a || '', col:myCol === 'b' ? 'b' : 'w', ts:firebase.database.ServerValue.TIMESTAMP});
    try{ if(window.pawniacNotify) window.pawniacNotify(to, 'inv_' + u, {t:'inv', x:u + ' invited you to practise' + (pos.a ? ' ' + pos.a : '') + '.', l:'improve'}); }catch(e){}
    try{ localStorage.setItem('pawniac-prc-out', JSON.stringify({code:code, to:to, ts:Date.now()})); }catch(e){}
    currentGameId = code; renderWaiting(code);
    return true;
  }
  async function inbox(){
    var u = me(); if(!u) return [];
    var v = null; try{ v = (await db.ref('hb/lab/invites/' + u).once('value')).val(); }catch(e){ return []; }
    var now = Date.now(), out = [];
    Object.keys(v || {}).forEach(function(k){ var x = v[k]; if(x && x.code && now - num(x.ts) < INVITE_MS) out.push({from:k, code:x.code, fen:x.fen, area:x.area, col:x.col, ts:x.ts}); });
    return out.sort(function(a, b){ return b.ts - a.ts; });
  }
  async function accept(inv){
    var u = me(); if(!u) return 'none';
    var on = false; try{ on = (await db.ref('hb/live/online/' + inv.from).once('value')).val() === true; }catch(e){}
    if(!on) return 'offline';      // the game needs both players present, so the invitation stays open until they are both here
    var g = await kget('hb:game:' + inv.code, true);
    if(!g || g.status !== 'waiting' || !g.practice){ try{ await db.ref('hb/lab/invites/' + u + '/' + inv.from).remove(); }catch(e){} return 'gone'; }
    await takeSeat(inv.code, inv.col === 'w' ? 'black' : 'white');
    var after = await kget('hb:game:' + inv.code, true);
    if(!after || after.status !== 'active') return 'gone';
    try{ await db.ref('hb/lab/invites/' + u + '/' + inv.from).remove(); }catch(e){}
    try{ if(window.pawniacNotify) window.pawniacNotify(inv.from, 'acc_' + u, {t:'acc', x:u + ' accepted your practice invite.', l:'improve'}); }catch(e){}
    currentGameId = inv.code; enterGameScreen(inv.code);
    return 'ok';
  }
  async function decline(inv){ try{ await db.ref('hb/lab/invites/' + me() + '/' + inv.from).remove(); }catch(e){} }
  window.ImprovePlay = { invite: invite, inbox: inbox, accept: accept, decline: decline };

  // ---- notifications: shown anywhere on the site, not just on the Improve page --------------------
  var NCSS = '#prcN{position:fixed;right:16px;bottom:16px;z-index:9999;display:flex;flex-direction:column;gap:10px;max-width:min(340px,calc(100vw - 32px))}' +
    '#prcN .n{background:var(--card,#fff);color:var(--ink,#111);border:1px solid var(--line,#ddd);border-radius:14px;padding:14px 16px;box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:10px;font-size:14px;line-height:1.45}' +
    '#prcN .n .acts{display:flex;gap:8px;flex-wrap:wrap}';
  var nst = document.createElement('style'); nst.textContent = NCSS; document.head.appendChild(nst);
  function box(){ var b = document.getElementById('prcN'); if(!b){ b = document.createElement('div'); b.id = 'prcN'; document.body.appendChild(b); } return b; }
  function toast(key, html, btns){
    var b = box(), old = b.querySelector('[data-k="' + key + '"]'); if(old) old.remove();
    if(!old){ try{ playGameStartSound(); }catch(e){} }
    var d = document.createElement('div'); d.className = 'n'; d.setAttribute('data-k', key);
    d.innerHTML = '<div>' + html + '</div><div class="acts"></div>';
    btns.forEach(function(x){ var bt = document.createElement('button'); bt.textContent = x[0]; if(x[2]) bt.className = 'ghost'; bt.onclick = function(){ d.remove(); x[1](); }; d.querySelector('.acts').appendChild(bt); });
    b.appendChild(d);
    try{ if(typeof playGameStartSound === 'function') playGameStartSound(); }catch(e){}
  }
  function busy(){ try{ return !!(window.gameState && gameState.status === 'active' && document.getElementById('screen-game') && document.getElementById('screen-game').style.display === 'block'); }catch(e){ return false; } }
  var W = { u: null, inRef: null, outRef: null, outCode: null };
  function watch(){
    var u = me();
    if(u === W.u) { watchOut(); return; }
    try{ if(W.inRef) W.inRef.off(); }catch(e){}
    W.u = u; W.inRef = null;
    if(!u || typeof db === 'undefined') return;
    W.inRef = db.ref('hb/lab/invites/' + u);
    var upd = function(s){
      var x = s.val(); if(!x || !x.code || Date.now() - num(x.ts) > INVITE_MS) return;
      var inv = {from:s.key, code:x.code, fen:x.fen, area:x.area, col:x.col, ts:x.ts};
      toast('in-' + s.key, '<b>' + esc(s.key) + '</b> invited you to practise' + (x.area ? ' <b>' + esc(x.area) + '</b>' : '') + ' from a set position. Casual game, no rating change.', [
        ['Accept', async function(){
          if(busy()){ alert('Finish your current game first, then accept from Improve > Training partners.'); return; }
          var r = await accept(inv); if(r === 'offline') alert(inv.from + ' is not online right now. The invitation stays open for 7 days, so accept again when they are back.'); else if(r !== 'ok') alert('That invitation is no longer available.');
        }],
        ['Not now', function(){ decline(inv); }, true]
      ]);
    };
    W.inRef.on('child_added', upd); W.inRef.on('child_changed', upd);
    W.inRef.on('child_removed', function(s){ var t = box().querySelector('[data-k="in-' + s.key + '"]'); if(t) t.remove(); });
    watchOut();
  }
  function watchOut(){
    var o = null; try{ o = JSON.parse(localStorage.getItem('pawniac-prc-out') || 'null'); }catch(e){}
    if(!o || !o.code || Date.now() - o.ts > INVITE_MS){ if(o){ try{ localStorage.removeItem('pawniac-prc-out'); }catch(e){} } return; }
    if(W.outCode === o.code) return;
    try{ if(W.outRef) W.outRef.off(); }catch(e){}
    W.outCode = o.code; W.outRef = db.ref(dbPath('hb:game:' + o.code + '/status'));
    W.outRef.on('value', function(s){
      var v = s.val();
      if(v === 'active'){
        try{ W.outRef.off(); }catch(e){} W.outCode = null; try{ localStorage.removeItem('pawniac-prc-out'); }catch(e){}
        if(typeof currentGameId !== 'undefined' && currentGameId === o.code && busy()) return;   // already in it
        toast('out', '<b>' + esc(o.to) + '</b> accepted your practice invitation.', [['Join game', function(){ currentGameId = o.code; enterGameScreen(o.code); }], ['Later', function(){}, true]]);
      } else if(v == null || v === 'aborted'){ try{ W.outRef.off(); }catch(e){} W.outCode = null; try{ localStorage.removeItem('pawniac-prc-out'); }catch(e){} }
    });
  }
  setInterval(function(){ try{ watch(); }catch(e){ console.error(e); } }, 3000);
})();
