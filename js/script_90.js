// Tournaments: Arena (timed, paired with whoever is waiting) and Swiss (admin starts each round). Only admins create them.
// Data (all under hb/tour/<id>): meta, players/<user>, wait/<user> (arena), gl/<game> (games started), games/<game> (results, checked by the rules
// against the real game), rounds/<n> (swiss pairs), adj/<key> (admin results: byes, forfeits, manual), final.
// hb/tstats/<user>/<id> is written by the admin when a tournament is finalized and feeds the achievements.
(function(){
  'use strict';
  var KEY = 'tour';
  var TCS = [['1+0', 'Bullet 1+0'], ['3+2', 'Blitz 3+2'], ['5+3', 'Blitz 5+3'], ['10+5', 'Rapid 10+5'], ['15+10', 'Rapid 15+10']];
  var VARS = [['standard', 'Standard'], ['auction', 'Piece Auction'], ['double', 'Double Move'], ['hb', 'Hand and Brain (2 players)']];
  var NOSHOW = 5 * 60000, FRESH = 25000, BEAT = 8000;
  function $(i){ return document.getElementById(i); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function admin(){ try{ return !!(window.pawniacIsAdmin && window.pawniacIsAdmin()); }catch(e){ return false; } }
  function now(){ try{ return serverNow(); }catch(e){ return Date.now(); } }
  function lab(list, k){ for(var i = 0; i < list.length; i++) if(list[i][0] === k) return list[i][1]; return k; }
  function fmtT(t){ return new Date(t).toLocaleString(undefined, {month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'}); }
  function durationLabel(minutes){ return minutes === 1440 ? '24 hours' : minutes + ' min'; }
  function left(ms){ var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? h + ' h ' + m + ' min' : m + ' min ' + (s % 60) + ' s'; }

  // ---------------------------------------------------------------------------------------------------------------- scoring (pure)
  // results: [{w, b, res:'w'|'b'|'d', at}]  ->  {user:{pts, g, win, draw, loss, streak}}
  function arenaStandings(players, results){
    var T = {}; players.forEach(function(u){ T[u] = {u:u, pts:0, g:0, win:0, draw:0, loss:0, streak:0, hot:false}; });
    results.slice().sort(function(a, b){ return a.at - b.at; }).forEach(function(r){
      [['w', r.w], ['b', r.b]].forEach(function(p){
        var u = p[1], t = T[u]; if(!t) return;
        var won = r.res === p[0], dr = r.res === 'd'; t.g++;
        if(won){ t.win++; t.pts += t.streak >= 2 ? 4 : 2; t.streak++; }
        else if(dr){ t.draw++; t.pts += t.streak >= 2 ? 2 : 1; t.streak = 0; }
        else { t.loss++; t.streak = 0; }
      });
    });
    Object.keys(T).forEach(function(u){ T[u].hot = T[u].streak >= 2; });
    return T;
  }
  function swissScores(players, rounds, resOf){
    var T = {}; players.forEach(function(u){ T[u] = {u:u, pts:0, g:0, win:0, draw:0, loss:0, opp:[], bye:false, wc:0, bc:0}; });
    (rounds || []).forEach(function(R){
      (R && R.pairs || []).forEach(function(p, i){
        if(p.bye){ if(T[p.w]){ T[p.w].pts += 1; T[p.w].bye = true; } return; }
        var t1 = T[p.w], t2 = T[p.b]; if(t1){ t1.wc++; if(t2) t1.opp.push(p.b); } if(t2){ t2.bc++; if(t1) t2.opp.push(p.w); }
        var r = resOf(R, i, p); if(!r) return;
        if(t1) t1.g++; if(t2) t2.g++;
        if(r === 'w'){ if(t1){ t1.pts += 1; t1.win++; } if(t2) t2.loss++; }
        else if(r === 'b'){ if(t2){ t2.pts += 1; t2.win++; } if(t1) t1.loss++; }
        else if(r === 'x'){ if(t1) t1.loss++; if(t2) t2.loss++; }
        else { if(t1){ t1.pts += .5; t1.draw++; } if(t2){ t2.pts += .5; t2.draw++; } }
      });
    });
    Object.keys(T).forEach(function(u){ T[u].bh = T[u].opp.reduce(function(n, o){ return n + (T[o] ? T[o].pts : 0); }, 0); });
    return T;
  }
  function rank(T){
    return Object.keys(T).map(function(u){ return T[u]; }).sort(function(a, b){ return (b.pts - a.pts) || ((b.bh || 0) - (a.bh || 0)) || (b.win - a.win) || (a.g - b.g) || (a.u < b.u ? -1 : 1); });
  }
  // swiss pairing: by score then rating, nobody meets twice if it can be avoided, the odd player out (lowest, no earlier bye) gets a bye
  function swissPair(players, T, ratings){
    var list = players.slice().sort(function(a, b){ return ((T[b] ? T[b].pts : 0) - (T[a] ? T[a].pts : 0)) || ((ratings[b] || 1200) - (ratings[a] || 1200)) || (a < b ? -1 : 1); });
    var bye = null;
    if(list.length % 2){
      for(var i = list.length - 1; i >= 0; i--){ if(!(T[list[i]] && T[list[i]].bye)){ bye = list[i]; break; } }
      if(bye === null) bye = list[list.length - 1];
      list = list.filter(function(u){ return u !== bye; });
    }
    function met(a, b){ return !!(T[a] && T[a].opp.indexOf(b) >= 0); }
    function solve(rest, strict){
      if(!rest.length) return [];
      var a = rest[0];
      for(var i = 1; i < rest.length; i++){
        var b = rest[i]; if(strict && met(a, b)) continue;
        var tail = solve(rest.slice(1, i).concat(rest.slice(i + 1)), strict);
        if(tail) return [[a, b]].concat(tail);
      }
      return null;
    }
    var pairs = solve(list, true) || solve(list, false) || [];
    var out = pairs.map(function(p){
      var a = p[0], b = p[1], da = (T[a] ? T[a].wc - T[a].bc : 0), db_ = (T[b] ? T[b].wc - T[b].bc : 0);
      var aWhite = da !== db_ ? da < db_ : (ratings[a] || 1200) >= (ratings[b] || 1200);
      return aWhite ? {w:a, b:b} : {w:b, b:a};
    });
    if(bye) out.push({w:bye, b:'', bye:true});
    return out;
  }

  // ---------------------------------------------------------------------------------------------------------------- state
  var S = {view:'list', list:null, id:null, T:null, tick:null, unsub:[], busy:false, pairing:false, hb:0, pairT:0, joined:{}, recorded:{}};
  var st = document.createElement('style');
  st.textContent = '#screen-tour .tp{display:flex;flex-direction:column;gap:14px}#screen-tour .tp .c{border:1px solid #e4ddcf;border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:10px}' +
    '#screen-tour .tp h2,#screen-tour .tp h3{margin:0}#screen-tour .tp .k{color:#b8892b;font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}' +
    '#screen-tour .tp .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}#screen-tour .tp .hint{color:#7a766c;font-size:13px;margin:0}' +
    '#screen-tour .tp table{width:100%;border-collapse:collapse}#screen-tour .tp td,#screen-tour .tp th{padding:6px 8px;text-align:left;border-bottom:1px solid #e4ddcf;font-size:14px}' +
    '#screen-tour .tp .tl{border:1px solid #e4ddcf;border-radius:12px;padding:12px 14px;cursor:pointer;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}' +
    '#screen-tour .tp .bg{display:inline-block;border:1px solid #e4ddcf;border-radius:999px;padding:2px 10px;font-size:12px}#screen-tour .tp .bg.live{border-color:#2e9b57;color:#2e9b57}' +
    '#screen-tour .tp label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:#7a766c}' +
    '#screen-tour .tp input,#screen-tour .tp select{padding:9px 12px;border-radius:10px;border:1px solid #e4ddcf;background:transparent;color:#22201b;font:inherit}' +
    '#screen-tour .tp .th{border:1px solid #e4ddcf;border-radius:16px;padding:26px;display:flex;flex-direction:column;gap:12px;background:linear-gradient(135deg,rgba(212,175,55,.12),rgba(47,158,99,.06))}' +
    '#screen-tour .tp .th h1{margin:0;font-size:32px;letter-spacing:-.5px}#screen-tour .tp .chips{display:flex;gap:8px;flex-wrap:wrap}' +
    '#screen-tour .tp .chip{border:1px solid #d8d1bf;border-radius:999px;padding:4px 12px;font-size:13px}#screen-tour .tp .big{font-size:26px;font-weight:800;min-height:1em}' +
    '#screen-tour .tp .tg{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:14px;align-items:start}#screen-tour .tp .col{display:flex;flex-direction:column;gap:14px;min-width:0}' +
    '#screen-tour .tp .pr{display:flex;justify-content:space-between;gap:10px;padding:8px 6px;border-bottom:1px solid #eee8da;font-size:14px;flex-wrap:wrap}#screen-tour .tp .pr:last-child{border-bottom:0}' +
    '#screen-tour .tp .pod{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}#screen-tour .tp .pod>div{border:1px solid #e4ddcf;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:2px;text-align:center}' +
    '#screen-tour .tp .pod .p1{border-color:#d4af37;background:rgba(212,175,55,.14)}#screen-tour .tp .pod b{font-size:20px}#screen-tour .tp .pod small{opacity:.7}' +
    '#screen-tour .tp .rk{font-weight:800;width:34px}#screen-tour .tp .r1{color:#c9a227}#screen-tour .tp .r2{color:#9a9a9a}#screen-tour .tp .r3{color:#b0723a}' +
    '[data-theme=dark] #screen-tour .tp .th,[data-theme=dark] #screen-tour .tp .pod>div{border-color:#3a372f}[data-theme=dark] #screen-tour .tp .chip{border-color:#4a463b}[data-theme=dark] #screen-tour .tp .pr{border-color:#33302a}' +
    '@media(max-width:760px){#screen-tour .tp .tg{grid-template-columns:1fr}#screen-tour .tp .th h1{font-size:26px}}' +
    '#tourBar{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:9000;max-width:94vw;background:#fffdf9;color:#22201b;border:1px solid #e4ddcf;border-radius:12px;padding:10px 14px;display:flex;gap:14px;align-items:center;flex-wrap:wrap;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,.18);font-size:14px}' +
    '#tourBar .ti{display:flex;gap:12px;align-items:center;flex-wrap:wrap}#tourBar .ta{display:flex;gap:8px;align-items:center}#tourBar button{padding:7px 14px;font-size:13px}' +
    '[data-theme=dark] #tourBar{background:#252320;color:#e8e4d8;border-color:#3a372f}' +
    '#screen-tour .tp .me{background:rgba(212,175,55,.12)}#screen-tour .tp .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}' +
    '#tourBanner{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9000;background:#fffdf9;color:#22201b;border:1px solid #e4ddcf;border-radius:14px;padding:12px 16px;display:flex;gap:12px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.35)}' +
    '#screen-tour .tp select option{background:#fffdf9;color:#22201b}' +
    '[data-theme=dark] #screen-tour .tp{color:#e8e4d8}[data-theme=dark] #screen-tour .tp .c,[data-theme=dark] #screen-tour .tp .tl,[data-theme=dark] #screen-tour .tp .bg,[data-theme=dark] #screen-tour .tp td,[data-theme=dark] #screen-tour .tp th,[data-theme=dark] #screen-tour .tp input,[data-theme=dark] #screen-tour .tp select{border-color:#3a372f}' +
    '[data-theme=dark] #screen-tour .tp .hint,[data-theme=dark] #screen-tour .tp label{color:#a9a498}[data-theme=dark] #screen-tour .tp .k{color:#d4af37}' +
    '[data-theme=dark] #screen-tour .tp input,[data-theme=dark] #screen-tour .tp select{color:#e8e4d8;background:#1b1a17}[data-theme=dark] #screen-tour .tp select option{background:#252320;color:#e8e4d8}' +
    '[data-theme=dark] #tourBanner{background:#252320;color:#e8e4d8;border-color:#3a372f}';
  document.head.appendChild(st);
  var wrap = document.querySelector('.wrap'); if(!wrap) return;
  var scr = document.createElement('div'); scr.id = 'screen-' + KEY; scr.style.display = 'none'; wrap.appendChild(scr);
  function ref(p){ return db.ref('hb/tour' + (p ? '/' + p : '')); }
  function stopAll(){ clearBans(S); if(S.pairing) stopPairing(true); S.unsub.forEach(function(f){ try{ f(); }catch(e){} }); S.unsub = []; if(S.tick){ clearInterval(S.tick); S.tick = null; } }
  function listen(r, fn){ var cb = r.on('value', fn, function(){}); S.unsub.push(function(){ r.off('value', cb); }); }
  function frame(h){ scr.innerHTML = '<div class="tp">' + h + '</div>'; }

  // ---------------------------------------------------------------------------------------------------------------- list
  function statusOf(m, T){
    var n = now();
    if(m.status === 'finished') return {k:'done', t:'Finished'};
    if(m.type === 'arena'){ var end = m.start + m.dur * 60000; if(n < m.start) return {k:'soon', t:'Starts ' + fmtT(m.start)}; if(n < end) return {k:'live', t:'Live'}; return {k:'ended', t:'Ended'}; }
    var rs = T && T.rounds ? Object.keys(T.rounds).length : 0;
    if(!rs) return {k:'soon', t:n < m.start ? 'Registration open, starts ' + fmtT(m.start) : 'Registration open'};
    return {k:'live', t:'Round ' + rs + ' of ' + m.rounds};
  }
  function drawList(){
    stopAll(); S.view = 'list'; try{ PW.replace('#/tournaments'); }catch(e){}
    frame('<div class="c"><div class="k">Tournaments</div><h2>Compete for the top of the standings</h2><p class="hint">Arena: play as many games as you can before the clock runs out. Swiss: a fixed number of rounds, one game per round. Games are rated.</p>' +
      (admin() ? '<div class="row"><button id="tnNew">Create a tournament</button></div>' : '') + '</div><div id="tnList" class="c"><p class="hint">Loading...</p></div>');
    if($('tnNew')) $('tnNew').onclick = drawCreate;
    listen(ref().limitToLast(40), function(s){
      var v = s.val() || {}, ids = Object.keys(v).filter(function(k){ return v[k] && v[k].meta; });
      ids.sort(function(a, b){ return v[b].meta.start - v[a].meta.start; });
      var h = ids.map(function(id){
        var m = v[id].meta, ss = statusOf(m, v[id]), np = Object.keys(v[id].players || {}).length;
        return '<div class="tl" data-id="' + esc(id) + '"><div><b>' + esc(m.name) + '</b><br><span class="hint">' + (m.type === 'arena' ? 'Arena, ' + durationLabel(m.dur) : 'Swiss, ' + m.rounds + ' rounds') + ' &middot; ' + esc(lab(TCS, m.tc)) + ' &middot; ' + esc(lab(VARS, m.variant)) + '</span></div>' +
          '<div style="text-align:right"><span class="bg ' + (ss.k === 'live' ? 'live' : '') + '">' + esc(ss.t) + '</span><br><span class="hint">' + np + ' player' + (np === 1 ? '' : 's') + '</span></div></div>';
      }).join('');
      var box = $('tnList'); if(!box) return;
      box.innerHTML = '<div class="k">All tournaments</div>' + (h || '<p class="hint">No tournaments yet.</p>');
      box.querySelectorAll('[data-id]').forEach(function(e){ e.onclick = function(){ open(e.dataset.id); }; });
    });
  }

  // ---------------------------------------------------------------------------------------------------------------- create (admins)
  function drawCreate(){
    stopAll();
    var d = new Date(Date.now() + 3600000); d.setMinutes(0, 0, 0);
    var loc = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    frame('<div class="c"><div class="k">New tournament</div><h2>Create</h2><div class="grid">' +
      '<label>Name<input id="cName" maxlength="40" placeholder="Sunday Arena"></label>' +
      '<label>Format<select id="cType"><option value="arena">Arena</option><option value="swiss">Swiss</option></select></label>' +
      '<label>Game type<select id="cVar">' + VARS.map(function(v){ return '<option value="' + v[0] + '">' + v[1] + '</option>'; }).join('') + '</select></label>' +
      '<label>Time control<select id="cTc">' + TCS.map(function(v){ return '<option value="' + v[0] + '"' + (v[0] === '3+2' ? ' selected' : '') + '>' + v[1] + '</option>'; }).join('') + '</select></label>' +
      '<label>Start time<input id="cStart" type="datetime-local" value="' + loc + '"></label>' +
      '<label id="cDurL">Duration<select id="cDur">' +
        [30, 45, 60, 90, 120, 180, 1440].map(function(minutes){
          return '<option value="' + minutes + '"' + (minutes === 60 ? ' selected' : '') + '>' + durationLabel(minutes) + '</option>';
        }).join('') + '</select></label>' +
      '<label id="cRdL" style="display:none">Rounds<select id="cRd"><option>3</option><option>4</option><option selected>5</option><option>6</option><option>7</option><option>9</option></select></label></div>' +
      '<p class="hint" id="cSchedule" aria-live="polite"></p>' +
      '<div class="row"><button id="cGo">Create</button><button id="cBack" class="secondary">Cancel</button></div><p class="hint" id="cMsg"></p></div>');
    function updateSchedule(){
      var arena = $('cType').value === 'arena';
      $('cDurL').style.display = arena ? '' : 'none';
      $('cRdL').style.display = arena ? 'none' : '';
      var start = new Date($('cStart').value).getTime();
      var zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if(zone === 'Asia/Calcutta' || zone === 'Asia/Kolkata') zone = 'IST';
      $('cSchedule').textContent = 'Local time (' + zone + ')' +
        (arena && isFinite(start) ? ' · Ends ' + fmtT(start + Number($('cDur').value) * 60000) : '');
    }
    $('cType').onchange = $('cDur').onchange = $('cStart').oninput = updateSchedule;
    updateSchedule();
    $('cBack').onclick = drawList;
    $('cGo').onclick = async function(){
      var name = $('cName').value.trim(), t = $('cType').value, start = new Date($('cStart').value).getTime();
      if(!name){ $('cMsg').textContent = 'Give it a name.'; return; }
      if(!isFinite(start)){ $('cMsg').textContent = 'Pick a start time.'; return; }
      var m = {name:name, type:t, variant:$('cVar').value, tc:$('cTc').value, start:start, by:ME.username, created:now(), status:'open'};
      if(t === 'arena') m.dur = +$('cDur').value; else m.rounds = +$('cRd').value;
      var id = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      try{ await ref(id + '/meta').set(m); if(t === 'arena') await db.ref('hb/tcur/' + id).set({name:name, start:start, end:start + m.dur * 60000}); open(id); }catch(e){ console.error(e); $('cMsg').textContent = "Couldn't create it."; }
    };
  }

  // ---------------------------------------------------------------------------------------------------------------- one tournament
  function normRounds(r){ var o = []; if(!r) return o; Object.keys(r).sort(function(a, b){ return a - b; }).forEach(function(k){ var R = r[k]; var pairs = R.pairs; if(pairs && !Array.isArray(pairs)) pairs = Object.keys(pairs).sort(function(a, b){ return a - b; }).map(function(i){ return pairs[i]; }); o.push({at:R.at, pairs:pairs || [], n:+k}); }); return o; }
  function resultsOf(T){
    var out = [], g = T.games || {}, gl = T.gl || {};
    Object.keys(g).forEach(function(id){ var x = g[id]; if(x && x.res) out.push({id:id, w:x.w, b:x.b, res:x.res, at:(gl[id] && gl[id].at) || 0}); });
    return out;
  }
  // The public flag carries no private moderation details. Only admins can
  // persist a DQ or certify a fair-play violation under the tournament.
  function entrantsOf(T){
    var names = new Set(Object.keys(T.players || {}));
    [T.gl,T.games].forEach(function(map){
      Object.values(map || {}).forEach(function(g){ if(g){ names.add(g.w); names.add(g.b); } });
    });
    return Array.from(names).filter(Boolean);
  }
  function clearBans(ctx){
    if(ctx.flags) ctx.flags.forEach(function(off){ off(); });
    ctx.flags = new Map(); ctx.banned = new Set();
  }
  function watchBans(ctx, tid, T){
    if(!T || !T.meta || T.meta.status === 'finished'){ clearBans(ctx); return; }
    if(!ctx.flags) clearBans(ctx);
    var flags = ctx.flags;
    entrantsOf(T).forEach(function(u){
      if(flags.has(u) || T.dq?.[u]) return;
      var r = db.ref('hb/bannedPublic/' + u);
      function changed(sn){
        if(ctx.flags !== flags || !sn.exists() || ctx.banned.has(u)) return;
        ctx.banned.add(u);
        if(ctx === S) drawOne();
        if(admin()) ref(tid).update({['dq/'+u]:true,['wait/'+u]:null}).catch(console.error);
      }
      flags.set(u, function(){ r.off('value', changed); });
      r.on('value', changed, console.error);
    });
  }
  function disqualified(T,u){
    var ctx = T === S.T ? S : T === BAR.T ? BAR : null;
    return !!(T.dq?.[u] || (T.meta.status !== 'finished' && ctx?.banned?.has(u)));
  }
  async function checkRoster(id){
    var T = (await ref(id).once('value')).val();
    if(!T || T.meta.status === 'finished') throw Error('Tournament closed');
    var dq = Object.assign({}, T.dq);
    await Promise.all(entrantsOf(T).map(async function(u){
      if((await db.ref('hb/bannedPublic/'+u).once('value')).exists()) dq[u] = true;
    }));
    if(S.id !== id || S.view !== 'one') throw Error('Tournament changed');
    T.dq = dq;
    // The game log is only an index. Check actual seats and status before
    // crediting an unfinished game, including forfeits before move four.
    var updates = {};
    Object.keys(dq).forEach(function(u){ updates['dq/'+u] = true; });
    await Promise.all(Object.keys(T.gl || {}).map(async function(gid){
      var entry = T.gl[gid];
      if(T.games?.[gid] || !(dq[entry.w] || dq[entry.b])) return;
      var game = (await db.ref('hb/game/'+gid).once('value')).val();
      if(!game || game.tour?.id !== id || !game.seats) return;
      var pair = {w:game.seats.white,b:game.seats.black};
      var outcome = adjusted(T,pair,null);
      if(!outcome || outcome === 'x') return;
      if(game.status === 'finished'){
        if(T.meta.type === 'arena' && !game.moveLog?.[3] && game.statusNote !== 'won by disqualification') return;
        outcome = game.winner === 'draw' ? 'd' : game.winner;
      } else if(!['active','auction'].includes(game.status)) return;
      if(!['w','b','d'].includes(outcome)) return;
      pair.res = outcome;
      if(!T.games) T.games = {};
      T.games[gid] = updates['games/'+gid] = pair;
    }));
    if(Object.keys(updates).length) await ref(id).update(updates);
    if(S.id !== id || S.view !== 'one') throw Error('Tournament changed');
    return T;
  }
  function adjusted(T,p,res){
    var w = disqualified(T,p.w), b = disqualified(T,p.b);
    if(!w && !b) return res;
    if(w && b) return 'x';
    var bannedSide = w ? 'w' : 'b';
    if(!res || (res === bannedSide && T.fairPlay?.[p[bannedSide]])) return w ? 'b' : 'w';
    return res;
  }
  function roundResult(T, byId, R, i, p){
    var a = T.adj?.['r'+R.n+'_'+i];
    return adjusted(T,p,a?.res || byId[p.game]?.res);
  }
  var forfeiting = new Set();
  async function forfeit(T,tid,id,g){
    if(forfeiting.has(id) || !g.seats || T.meta.status === 'finished') return;
    var w = g.seats.white, b = g.seats.black;
    var winner = adjusted(T,{w:w,b:b},null);
    if(!winner || winner === 'x' || ME.username !== (winner === 'w' ? w : b)) return;
    forfeiting.add(id);
    try{
      await db.ref('hb/game/'+id).transaction(function(cur){
        if(!cur || !['active','auction'].includes(cur.status) || cur.tour?.id !== tid ||
           cur.seats?.white !== w || cur.seats?.black !== b) return;
        return Object.assign({},cur,{status:'finished',winner:winner,statusNote:'won by disqualification'});
      },null,false);
    }catch(e){ console.error(e); }
    finally{ forfeiting.delete(id); }
  }
  function compute(T){
    var m = T.meta, players = Object.keys(T.players || {}), results = resultsOf(T), byId = {}; var dq = entrantsOf(T).filter(function(u){ return disqualified(T,u); });
    players = players.filter(function(u){ return !disqualified(T,u); });
    results.forEach(function(r){
      var score = adjusted(T,r,r.res);
      r.adjusted = score !== r.res;
      r.res = score; byId[r.id] = r;
    });
    var table;
    if(m.type === 'arena'){
      // Old clients could remove an arena registration after a scored game.
      var entrants = new Set(players);
      results.forEach(function(r){ entrants.add(r.w); entrants.add(r.b); });
      dq.forEach(function(u){ entrants.delete(u); });
      table = arenaStandings(Array.from(entrants), results);
    } else {
      var rounds = normRounds(T.rounds);
      table = swissScores(players, rounds, function(R, i, p){
        return roundResult(T,byId,R,i,p);
      });
    }
    return {dq:dq, rows:rank(table), table:table, results:results, byId:byId, rounds:normRounds(T.rounds)};
  }
  function open(id){
    stopAll(); S.view = 'one'; S.id = id; S.T = null; S.lastK = null;
    try{ window.scrollTo(0, 0); PW.replace('#/tournaments/' + id); }catch(e){}
    S.sig = null;
    listen(ref(id), function(s){
      var v = s.val(), c = v ? Object.assign({}, v) : v; if(c) delete c.wait;
      var sig = JSON.stringify(c); S.T = v;
      if(sig === S.sig){ tickOne(); return; }                 // only the waiting list moved: no redraw
      S.sig = sig; watchBans(S,id,v); drawOne();
    });
    S.tick = setInterval(function(){ if(S.view === 'one' && S.T) tickOne(); }, 1000);
  }
  function mePair(C){
    var rs = C.rounds; if(!rs.length) return null; var R = rs[rs.length - 1];
    for(var i = 0; i < R.pairs.length; i++){ var p = R.pairs[i]; if(p.w === ME.username || p.b === ME.username) return {R:R, i:i, p:p}; }
    return null;
  }
  function pairDone(T, C, R, i, p){
    return p.bye || !!roundResult(T,C.byId,R,i,p);
  }
  function drawOne(){
    var T = S.T; if(S.view !== 'one') return;
    if(!T || !T.meta){ frame('<div class="c"><p>This tournament is not available.</p><div class="row"><button id="tBack">Back</button></div></div>'); $('tBack').onclick = drawList; return; }
    var m = T.meta, C = compute(T), me = ME.username, joined = !!(T.players && T.players[me]), ss = statusOf(m, T), isA = m.type === 'arena';
    var done = m.status === 'finished', rc = C.rounds.length, regOpen = !done && (isA || !rc);
    function resTxt(r){ return r === 'w' ? '1-0' : r === 'b' ? '0-1' : r === 'x' ? '0-0' : '1/2'; }
    var np = C.rows.length, chips = [lab(VARS, m.variant), lab(TCS, m.tc), 'Rated', isA ? durationLabel(m.dur) : m.rounds + ' rounds', np + ' player' + (np === 1 ? '' : 's')];
    var big = isA ? '' : (done ? 'Final standings' : rc ? 'Round ' + rc + ' of ' + m.rounds : 'Waiting for round 1');
    var h = '<div class="th"><div class="row" style="justify-content:space-between"><div class="row"><span class="k">' + (isA ? 'Arena' : 'Swiss') + '</span><span class="bg ' + (ss.k === 'live' ? 'live' : '') + '">' + esc(ss.t) + '</span></div><button id="tBack" class="secondary">All tournaments</button></div>' +
      '<h1>' + esc(m.name) + '</h1><div class="chips">' + chips.map(function(c){ return '<span class="chip">' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<div class="big" id="tClock">' + esc(big) + '</div><div class="row" id="tAct"></div><p class="hint" id="tMsg"></p></div><div class="tg"><div class="col">';
    if(C.dq.length) h += '<div class="c">Disqualified · 0 pts · ' + C.dq.map(function(u){ return esc(u); }).join(', ') + '</div>';
    // swiss: this round's pairings
    if(!isA && rc && !done){
      var R = C.rounds[rc - 1];
      h += '<div class="c"><div class="k">Round ' + rc + ' pairings</div>' + R.pairs.map(function(p, i){
        var mine = p.w === me || p.b === me, r = p.bye ? null : roundResult(T,C.byId,R,i,p);
        var txt = p.bye ? esc(p.w) + ' has a bye (1 point)' : esc(p.w) + ' vs ' + esc(p.b);
        var st2 = p.bye ? '' : (r ? resTxt(r) : p.game ? '<a href="#/watch/' + esc(p.game) + '">Watch</a>' : 'not started');
        var adm = admin() && !p.bye && !r ? ' <select data-adj="' + i + '"><option value="">Set result</option><option value="w">White wins</option><option value="b">Black wins</option><option value="d">Draw</option><option value="x">Both lose</option></select>' : '';
        return '<div class="pr' + (mine ? ' me' : '') + '"><span>' + txt + '</span><span>' + st2 + adm + '</span></div>';
      }).join('') + '</div>';
    }
    if(done && C.rows.length){
      h += '<div class="pod">' + C.rows.slice(0, 3).map(function(t, i){ return '<div class="p' + (i + 1) + '"><b>' + ['1st', '2nd', '3rd'][i] + '</b><span>' + esc(t.u) + '</span><small>' + t.pts + ' pts</small></div>'; }).join('') + '</div>';
    }
    h += '<div class="c"><div class="k">Standings</div>' + (C.rows.length ? '<table><thead><tr><th>#</th><th>Player</th><th>Pts</th><th>Games</th>' + (isA ? '' : '<th>Tie-break</th>') + '</tr></thead><tbody>' +
      C.rows.map(function(t, i){ return '<tr class="' + (t.u === me ? 'me' : '') + '"><td class="rk r' + (i < 3 ? i + 1 : 0) + '">' + (i + 1) + '</td><td>' + esc(t.u) + (t.hot ? ' <span class="bg live">double points</span>' : '') + '</td><td><b>' + t.pts + '</b></td><td>' + t.g + '</td>' + (isA ? '' : '<td>' + t.bh + '</td>') + '</tr>'; }).join('') + '</tbody></table>' : '<p class="hint">Nobody has joined yet. Be the first.</p>') + '</div></div><div class="col">';
    h += '<div class="c"><div class="k">How it works</div><p class="hint">' + (isA
      ? 'Press Play to find an opponent. After each game the search starts again automatically. Pause to take a break and keep your points. A win scores 2 points, a draw 1 and a loss 0. Two wins in a row make your next result count double. Play as many games as you can before the clock ends. You can join late.'
      : 'One game per round against a player with a similar score. A win scores 1 point, a draw half a point, and a bye counts as 1. Ties are broken by Buchholz, the total score of your opponents. The organizer starts each round, and registration closes when round 1 starts.') + '</p></div>';
    var gl = T.gl || {}, ids = Object.keys(gl).sort(function(a, b){ return gl[b].at - gl[a].at; }).slice(0, 12);
    h += '<div class="c"><div class="k">Games</div>' + (ids.length ? ids.map(function(id){ var g = gl[id], r = C.byId[id];
      return '<div class="pr"><span>' + esc(g.w) + ' vs ' + esc(g.b) + '</span><span>' + (r ? resTxt(r.res) + (r.adjusted ? ' (adjusted) ' : ' ') : 'live ') + '<a href="#/watch/' + esc(id) + '">Watch</a></span></div>'; }).join('') : '<p class="hint">No games yet.</p>') + '</div>';
    if(admin()) h += '<div class="c"><div class="k">Admin</div><div class="row" id="tAdm"></div></div>';
    h += '</div></div>';
    frame(h);
    $('tBack').onclick = drawList;
    scr.querySelectorAll('[data-adj]').forEach(function(sel){ sel.onchange = function(){ if(sel.value) setAdj(sel.dataset.adj, sel.value); }; });
    drawActions(T, C, joined, ss, regOpen);
    if(S.autoId === S.id){ S.autoId = null; if(isA && joined && ss.k === 'live' && !S.pairing && !paused(S.id)) startPairing(); }
    tickOne();
  }
  function btn(id, label, fn, cls){ var b = document.createElement('button'); b.id = id; b.textContent = label; if(cls) b.className = cls; b.onclick = fn; return b; }
  function drawActions(T, C, joined, ss, regOpen){
    var m = T.meta, isA = m.type === 'arena', box = $('tAct'), me = ME.username, done = m.status === 'finished'; if(!box) return; box.innerHTML = '';
    if(done){ box.appendChild(document.createTextNode('This tournament is over.')); }
    else if(disqualified(T,me)) box.textContent = 'Disqualified';
    else if(!joined){ if(regOpen) box.appendChild(btn('tJoin', 'Join', join)); else box.appendChild(document.createTextNode('Registration is closed.')); }
    else {
      if(isA){
        if(ss.k === 'live'){
          if(S.pauseError === S.id){
            box.textContent = 'Pause not confirmed. Check your connection. ';
            box.appendChild(btn('tRetry', 'Retry pause', function(){ S.pauseError = null; pauseSearch(S.id); }));
          } else if(S.stopping === S.id){
            box.textContent = 'Pausing… checking for an already confirmed game.';
          } else if(S.committing === S.id){
            box.textContent = 'Confirming match… ';
            box.appendChild(btn('tStop', 'Pause after this match', function(){ setPause(S.id, true); redrawSearch(); }));
            if(paused(S.id)) box.textContent = 'Confirming match… next search paused.';
          } else if(S.pairing){
            box.appendChild(document.createTextNode('Searching for an opponent… '));
            box.appendChild(btn('tStop', 'Pause', function(){ pauseSearch(S.id); }));
          }
          else {
            if(paused(S.id)) box.appendChild(document.createTextNode('Paused · '));
            box.appendChild(btn('tPlay', 'Play', startPairing));
          }
        } else if(ss.k === 'soon') box.appendChild(document.createTextNode('You are in. Play opens at the start time.'));
        if(ss.k === 'soon') box.appendChild(btn('tLeave', 'Withdraw', leave, 'secondary'));
      } else {
        var mp = mePair(C);
        if(!mp) box.appendChild(btn('tLeave', 'Leave', leave, 'secondary')), box.appendChild(document.createTextNode(' You are in. Wait for round 1.'));
        else if(mp.p.bye) box.appendChild(document.createTextNode('You have a bye this round (1 point).'));
        else if(pairDone(T, C, mp.R, mp.i, mp.p)) box.appendChild(document.createTextNode('Your game this round is finished. Wait for the next round.'));
        else box.appendChild(btn('tPlay', mp.p.game ? 'Join your game' : 'Play your game', function(){ swissPlay(mp); }));
      }
    }
    var adm = $('tAdm'); if(adm){
      adm.innerHTML = '';
      if(!done) C.dq.forEach(function(u,i){
        if(T.fairPlay?.[u]) return;
        adm.appendChild(btn('dq'+i,'Confirm cheating · '+u,async function(){
          var id = S.id;
          if(!confirm('Confirm cheating by '+u+'? Their previous wins will count as wins for their opponents. Draws stay unchanged.')) return;
          try{ await ref(id).update({['dq/'+u]:true,['fairPlay/'+u]:true}); }
          catch(e){ msg('Could not save correction.'); }
        }));
      });
      if(!done && !isA){
        var rc = C.rounds.length, open_ = 0;
        if(rc){ var R = C.rounds[rc - 1]; R.pairs.forEach(function(p, i){ if(!pairDone(T, C, R, i, p)) open_++; }); }
        if(rc >= m.rounds && !open_) adm.appendChild(btn('aFin', 'Finalize', function(){ finalize(T, C); }));
        else adm.appendChild(btn('aNext', rc ? 'Start round ' + (rc + 1) : 'Start round 1', function(){ nextRound(T, C); }));
        if(open_) adm.appendChild(document.createTextNode(' ' + open_ + ' game' + (open_ === 1 ? '' : 's') + ' still open'));
      }
      if(!done && isA && ss.k === 'ended') adm.appendChild(btn('aFin', 'Finalize', function(){ finalize(T, C); }));
      adm.appendChild(btn('aDel', 'Delete tournament', function(){ if(confirm('Delete this tournament and its results?')) ref(S.id).remove().then(function(){ db.ref('hb/tcur/' + S.id).remove().catch(function(){}); drawList(); }); }, 'secondary'));
    }
  }
  function tickOne(){
    var T = S.T; if(!T || !T.meta) return; var m = T.meta, ck = $('tClock'), n = now();
    if(ck && m.type === 'arena' && m.status !== 'finished'){ var end = m.start + m.dur * 60000; ck.textContent = n < m.start ? 'starts in ' + left(m.start - n) : n < end ? left(end - n) + ' left' : ''; }
    var ss = statusOf(m, T); if(S.lastK && S.lastK !== ss.k){ S.lastK = ss.k; drawOne(); return; } S.lastK = ss.k;
    reconcile(T); if(S.pairing) pairLoop(T);
  }
  function msg(t){ var e = $('tMsg'); if(e) e.textContent = t || ''; }

  // ---------------------------------------------------------------------------------------------------------------- join / leave
  async function join(){ try{ await ref(S.id + '/players/' + ME.username).set({at:now()}); db.ref('hb/tidx/' + ME.username + '/' + S.id).set(true).catch(function(){}); }catch(e){ console.error(e); msg("Couldn't join."); } }
  async function leave(){
    if(S.T.meta.type === 'arena' && statusOf(S.T.meta, S.T).k !== 'soon') return;
    stopPairing(true); try{ await ref(S.id + '/players/' + ME.username).remove(); db.ref('hb/tidx/' + ME.username + '/' + S.id).remove().catch(function(){}); }catch(e){ console.error(e); msg("Couldn't leave."); } }

  // ---------------------------------------------------------------------------------------------------------------- game creation
  async function busyNow(){
    try{
      var lg = await kget('hb:lastgame', false);
      if(lg && lg.gameId){ var g = await kget('hb:game:' + lg.gameId, true); if(g && g.status === 'active' && myRole(g)){ return lg.gameId; } }
    }catch(e){}
    return null;
  }
  async function makeGame(m, tid, white, black){
    var std = m.variant === 'standard', lbp = std ? 'hb:leaderboardStd:' : 'hb:leaderboard:';
    var wp = (await kget(lbp + white, true)) || {rating:1200}, bp = (await kget(lbp + black, true)) || {rating:1200};
    var flags = await Promise.all([white,black].map(function(u){
      return db.ref('hb/bannedPublic/'+u).once('value');
    }));
    if(flags.some(function(sn){ return sn.exists(); })) return null;
    if(!S.T || S.id !== tid || disqualified(S.T,white) || disqualified(S.T,black)) return null;
    var code = genCode();
    var game = {mode:'random', status:'active', fen:new Chess().fen(), turn:'w', announced:std ? 'std' : null, moveLog:[], winner:null, drawOffer:'', clock:freshClock(m.tc),
      seats:{white:white, black:black}, ratingSnapshot:{white:wp.rating, black:bp.rating}, wantAuction:m.variant === 'auction', wantDouble:m.variant === 'double', tour:{id:tid, next:m.type}};
    if(std) game.variant = 'standard';
    var ok = await kset('hb:game:' + code, game, true);
    if(!ok) return null;
    // the Piece Auction and Double Move hooks rebuild the whole game document, which drops extra fields: tag it afterwards
    try{ await db.ref('hb/game/' + code + '/tour').set({id:tid, next:m.type}); }catch(e){ console.error(e); try{ await db.ref('hb/game/' + code).remove(); }catch(e2){} return null; }
    return code;
  }
  function enter(code){
    kset('hb:lastgame', {gameId:code, savedAt:Date.now()}, false);
    currentGameId = code; enterGameScreen(code);
  }
  async function logGame(tid, code, w, b){ try{ await ref(tid + '/gl/' + code).set({w:w, b:b, at:now()}); }catch(e){ console.error(e); } }

  // swiss: the first of the two to press Play makes the game, the other joins it
  async function swissPlay(mp){
    if(S.busy || disqualified(S.T,mp.p.w) || disqualified(S.T,mp.p.b)) return; S.busy = true;
    try{
      var cur = await busyNow(); if(cur){ enter(cur); return; }
      var m = S.T.meta, p = mp.p, pr = ref(S.id + '/rounds/' + mp.R.n + '/pairs/' + mp.i + '/game');
      var existing = (await pr.once('value')).val();
      if(existing){ enter(existing); return; }
      var code = await makeGame(m, S.id, p.w, p.b); if(!code){ msg("Couldn't start the game."); return; }
      var res = await pr.transaction(function(c){ return c ? undefined : code; });
      if(res && res.committed){ await logGame(S.id, code, p.w, p.b); enter(code); }
      else { try{ await db.ref('hb/game/' + code).remove(); }catch(e){} var g2 = (await pr.once('value')).val(); if(g2) enter(g2); }
    }catch(e){ console.error(e); msg("Couldn't start the game."); }
    finally{ S.busy = false; }
  }

  // ---------------------------------------------------------------------------------------------------------------- arena pairing
  var generation = 0, pauses = Object.create(null);
  function pauseKey(id){ return 'arenaPause:' + ME.username + ':' + id; }
  function paused(id){
    var key = pauseKey(id);
    try{ return localStorage.getItem(key) === '1'; }catch(e){ return !!pauses[key]; }
  }
  function setPause(id, on){
    var key = pauseKey(id);
    pauses[key] = on;
    try{ if(on) localStorage.setItem(key, '1'); else localStorage.removeItem(key); }catch(e){}
  }
  function redrawSearch(){
    if(ME && S.view === 'one' && S.T && S.T.meta)
      drawActions(S.T, compute(S.T), !!(S.T.players && S.T.players[ME.username]), statusOf(S.T.meta, S.T), true);
  }
  function startPairing(){
    if(!S.T || disqualified(S.T,ME.username)) return;
    if(S.stopping || S.committing || S.pairing || S.pauseError === S.id) return;
    setPause(S.id, false); generation++; S.pairing = true; S.hb = 0; S.pairT = 0;
    redrawSearch(); beat();
  }
  // Remove an unassigned queue entry atomically. Never discard a confirmed game.
  function withdraw(slot){
    return slot.transaction(function(row){ return row && row.gid ? undefined : null; }, null, false);
  }
  async function pauseSearch(id){
    if(S.stopping || !ME) return;
    setPause(id, true); S.autoId = null;
    if(S.committing === id){ redrawSearch(); return; }
    generation++; S.pairing = false; S.stopping = id; redrawSearch();
    var user = ME.username, slot = ref(id + '/wait/' + user);
    try{
      var result = await withdraw(slot);
      if(!result.committed && result.snapshot.val().gid && ME && ME.username === user && S.id === id && S.view === 'one'){
        var code = result.snapshot.val().gid;
        await slot.remove();
        if(!ME || ME.username !== user || S.id !== id || S.view !== 'one') return;
        msg('Game already confirmed. Next search paused.');
        enter(code);
      }
    }catch(e){
      console.error(e);
      if(S.id === id) S.pauseError = id;
    }finally{ S.stopping = null; redrawSearch(); }
  }
  window.addEventListener('storage', function(e){
    if(ME && S.id && S.pairing && e.key === pauseKey(S.id) && e.newValue === '1'){
      pauseSearch(S.id);
    }
  });
  async function stopPairing(removeWait){
    generation++; S.pairing = false; if(removeWait) S.autoId = null;
    if(removeWait && S.id && ME){ try{ await ref(S.id + '/wait/' + ME.username).remove(); }catch(e){} }
    if(S.view === 'one' && S.T) drawActions(S.T, compute(S.T), !!(S.T.players && S.T.players[ME.username]), statusOf(S.T.meta, S.T), true);
  }
  async function beat(){
    if(!S.pairing || !S.id || paused(S.id)) return;
    S.hb = Date.now();
    try{ await ref(S.id + '/wait/' + ME.username).update({at:now()}); }catch(e){ console.error(e); }
  }
  async function pairLoop(T){
    var tid = S.id, m = T.meta, n = now(); if(m.type !== 'arena' || statusOf(m, T).k !== 'live'){ stopPairing(true); return; }
    if(disqualified(T,ME.username)){ stopPairing(true); return; }
    var turn = generation;
    function current(){ return turn === generation && S.pairing && S.id === tid && !paused(tid) && statusOf(m, T).k === 'live'; }
    if(S.busy || !current()) return;
    if(Date.now() - S.hb > BEAT){ await beat(); }
    if(!current()) return;
    if(Date.now() - S.pairT < 3000 || S.busy) return; S.pairT = Date.now();
    var me = ME.username, w = T.wait || {}, mine = w[me];
    if(mine && mine.gid){
      S.busy = true; S.pairing = false; S.committing = tid; redrawSearch();
      try{ await ref(tid + '/wait/' + me).remove(); }
      catch(e){ console.error(e); }
      finally{ S.busy = false; S.committing = null; }
      if(S.id === tid && turn === generation) enter(mine.gid);
      return;
    }
    if(!mine) return;
    var fresh = Object.keys(w).filter(function(u){ return !disqualified(T,u) && w[u] && !w[u].gid && n - w[u].at < FRESH; }).sort(function(a, b){ return (w[a].at - w[b].at) || (a < b ? -1 : 1); });
    var i = fresh.indexOf(me); if(i < 0 || i % 2 !== 0) return;               // the earlier of each pair makes the game
    var cands = fresh.slice(i + 1); if(!cands.length) return;
    var last = S.last || {}, cand = cands.filter(function(u){ return last[u] !== true; })[0] || cands[0];
    S.busy = true;
    try{
      var cur = await busyNow();
      if(!current()) return;
      if(cur){ S.pairing = false; await ref(tid + '/wait/' + me).remove(); enter(cur); return; }
      var white = Math.random() < .5 ? me : cand, black = white === me ? cand : me;
      var code = await makeGame(m, tid, white, black); if(!code) return;
      var confirmed = false;
      try{
        if(!current()) return;
        // Leave the pool before claiming another player. A competing assignment wins.
        var slot = ref(tid + '/wait/' + me);
        var out = await withdraw(slot);
        if(!out.committed || !current()) return;
        var other = S.T && S.T.wait && S.T.wait[cand];
        if(disqualified(S.T,cand) || disqualified(S.T,me) || !other || other.gid || other.at !== w[cand].at || now() - other.at >= FRESH) return;
        S.committing = tid; redrawSearch();
        var res = await ref(tid + '/wait/' + cand + '/gid').transaction(function(c){ return c ? undefined : code; }, null, false);
        if(!res.committed) return;
        confirmed = true;
        await logGame(tid, code, white, black);
        if(S.id === tid && S.view === 'one' && turn === generation){
          S.last = {}; S.last[cand] = true; S.pairing = false; enter(code);
        }
      }finally{
        S.committing = null;
        if(!confirmed){
          try{ await db.ref('hb/game/' + code).remove(); }catch(e){ console.error(e); }
          if(current()) await beat();
          else if(S.id === tid && paused(tid)) S.pairing = false;
          redrawSearch();
        }
      }
    }catch(e){ console.error(e); }
    finally{ S.busy = false; }
  }

  // ---------------------------------------------------------------------------------------------------------------- results
  // any signed-in player can write a result: the rules check it against the finished game itself
  var recBusy = false;
  async function reconcile(T){
    if(recBusy || T.meta.status === 'finished') return; var gl = T.gl || {}, done = T.games || {}, tid = S.id;
    var todo = Object.keys(gl).filter(function(id){ return !done[id] && !S.recorded[id]; }).slice(0, 6); if(!todo.length) return;
    recBusy = true;
    try{
      for(var i = 0; i < todo.length; i++){
        var id = todo[i], g = (await db.ref('hb/game/' + id).once('value')).val();
        if(!g) continue;
        if(g.status !== 'finished' && S.T === T) await forfeit(T,S.id,id,g);
        if(g.status !== 'finished' || !g.winner) continue;
        await recordGame(tid, id, g);
      }
    }catch(e){ console.error(e); }
    finally{ recBusy = false; }
  }
  async function recordGame(tid, id, g){
    // Short arena games require an admin to record the DQ at roster review.
    if(g.statusNote === 'won by disqualification' && g.tour.next === 'arena' && !g.moveLog?.[3] && !admin()){
      S.recorded[id] = 1; return;
    }
    var res = g.winner === 'draw' ? 'd' : g.winner; if(res !== 'w' && res !== 'b' && res !== 'd') return;
    S.recorded[id] = 1;
    try{ await ref(tid + '/games/' + id).set({w:g.seats.white, b:g.seats.black, res:res}); }catch(e){ console.error(e); S.recorded[id] = 0; }
  }
  // gameState is a top-level let in script_02, not a property of window.
  function returnToTournament(tid, search){
    var g = gameState, gid = currentGameId;
    if(!gid || !g || !g.tour || g.tour.id !== tid || g.status !== 'finished' || !ME || !myRole(g)) return;
    if(!S.recorded[gid] && !(BAR.T && BAR.T.games && BAR.T.games[gid])) recordGame(tid, gid, g);
    clearLastGame();
    currentGameId = null;
    var stop = !search && (g.tour.next === 'arena' || (BAR.T && BAR.T.meta.type === 'arena'));
    if(stop) setPause(tid, true);
    S.autoId = search && !paused(tid) ? tid : null;
    barHide();
    barFollow(null);
    window.renderTournaments(tid);
    if(stop) pauseSearch(tid);
  }
  document.addEventListener('click', function(e){
    var t = e.target && e.target.closest && e.target.closest('#btnTourNext');
    if(t) returnToTournament(t.dataset.tid, !!(gameState && gameState.tour && gameState.tour.next === 'arena'));
  });

  // ---- tournament bar on the board: rank, points, time left, and the way on after a game ------------------------------------------------
  var BAR = {tid:null, T:null, off:null, el:null, count:0};
  function barFollow(tid){
    if(BAR.tid === tid) return;
    if(BAR.off){ try{ BAR.off(); }catch(e){} BAR.off = null; }
    clearBans(BAR); BAR.tid = tid; BAR.T = null; BAR.count = 0; if(!tid) return;
    var r = ref(tid), cb = r.on('value', function(sn){ if(BAR.tid === tid){ BAR.T = sn.val(); watchBans(BAR,tid,BAR.T); } }, function(){});
    BAR.off = function(){ r.off('value', cb); };
  }
  function barHide(){ if(BAR.el){ BAR.el.remove(); BAR.el = null; } }
  setInterval(function(){
    try{
      var g = gameState, gs = $('screen-game'), on = currentGameId && g && g.tour && g.tour.id && ME && myRole(g) && gs && gs.style.display === 'block';
      if(!on){ barHide(); barFollow(null); return; }
      var tid = g.tour.id; barFollow(tid);
      var T = BAR.T; if(!T || !T.meta) return;
      var m = T.meta, me = ME.username, C = compute(T), n = now(), isA = m.type === 'arena', fin = g.status === 'finished';
      var idx = -1; C.rows.forEach(function(t, i){ if(t.u === me) idx = i; });
      if(!fin) forfeit(T,tid,currentGameId,g);
      var row = idx >= 0 ? C.rows[idx] : null, end = isA ? m.start + m.dur * 60000 : 0, liveA = isA && n >= m.start && n < end && m.status !== 'finished';
      if(!BAR.el){ BAR.el = document.createElement('div'); BAR.el.id = 'tourBar'; document.body.appendChild(BAR.el); }
      var info = '<b>' + esc(m.name) + '</b> <span>' + (row ? 'Rank ' + (idx + 1) + ' of ' + C.rows.length + ' &middot; ' + row.pts + ' pts' + (row.hot ? ' &middot; double points' : '') : 'No points yet') + '</span>' +
        (isA ? '<span>' + (liveA ? left(end - n) + ' left' : 'Arena ended') + '</span>' : '<span>Round ' + C.rounds.length + ' of ' + m.rounds + '</span>');
      var acts = '';
      if(fin){
        if(!S.recorded[currentGameId] && !(T.games && T.games[currentGameId])) recordGame(tid, currentGameId, g);
        if(disqualified(T,me)) acts = '<span>Disqualified</span>';
        else if(liveA && !paused(tid) && T.players && T.players[me]){
          if(!BAR.count || BAR.gid !== currentGameId){ BAR.count = 2; BAR.gid = currentGameId; BAR.last = Date.now(); }
          if(Date.now() - BAR.last >= 1000){ BAR.count--; BAR.last = Date.now(); }
          if(BAR.count <= 0){ returnToTournament(tid, true); return; }
          acts = '<span>Searching again in ' + BAR.count + 's</span><button id="tbNow">Play now</button><button class="secondary" id="tbStop">Pause</button>';
        } else if(liveA && paused(tid)) acts = '<span>Paused</span><button id="tbNow">Play again</button>';
        else if(isA && liveA) acts = '<button id="tbNow">Find next game</button>';
        acts += '<button class="secondary" id="tbStand">Standings</button>';
      }
      if(liveA && !fin && T.players && T.players[me]){
        acts = '<button class="secondary" id="tbAuto">' + (paused(tid) ? 'Resume auto-pairing' : 'Pause after game') + '</button>';
      }
      var h = '<div class="ti">' + info + '</div>' + (acts ? '<div class="ta">' + acts + '</div>' : '');
      if(BAR.el.getAttribute('data-h') !== h){
        BAR.el.setAttribute('data-h', h); BAR.el.innerHTML = h;
        var q = function(i){ return BAR.el.querySelector(i); };
        if(q('#tbAuto')) q('#tbAuto').onclick = function(){ setPause(tid, !paused(tid)); };
        if(q('#tbNow')) q('#tbNow').onclick = function(){ setPause(tid, false); returnToTournament(tid, true); };
        if(q('#tbStop')) q('#tbStop').onclick = function(){ returnToTournament(tid, false); };
        if(q('#tbStand')) q('#tbStand').onclick = function(){ returnToTournament(tid, false); };
      }
    }catch(e){ console.error(e); }
  }, 500);

  // ---------------------------------------------------------------------------------------------------------------- admin: rounds, results, finalize
  async function ratingsFor(m, players){
    var lbp = m.variant === 'standard' ? 'hb:leaderboardStd:' : 'hb:leaderboard:', o = {};
    await Promise.all(players.map(async function(u){ var p = await kget(lbp + u, true); o[u] = p && p.rating || 1200; }));
    return o;
  }
  async function nextRound(T, C){
    var id = S.id;
    try{ T = await checkRoster(id); C = compute(T); }
    catch(e){ msg('Could not verify eligibility. Try again.'); return; }
    var m = T.meta, players = Object.keys(C.table); if(players.length < 2){ msg('At least 2 players are needed.'); return; }
    try{
      var ratings = await ratingsFor(m, players), pairs = swissPair(players, C.table, ratings), n = C.rounds.length + 1;
      await ref(id + '/rounds/' + n).set({at:now(), pairs:pairs.map(function(p){ return p.bye ? {w:p.w, b:'', bye:true} : {w:p.w, b:p.b}; })});
    }catch(e){ console.error(e); msg("Couldn't start the round."); }
  }
  async function setAdj(i, val){
    var C = compute(S.T), R = C.rounds[C.rounds.length - 1]; if(!R) return;
    try{ await ref(S.id + '/adj/r' + R.n + '_' + i).set({res:val, rd:R.n, by:ME.username}); }catch(e){ console.error(e); msg("Couldn't save it."); }
  }
  async function finalize(T, C){
    var m = T.meta; if(!confirm('Finalize "' + m.name + '"? Standings become final.')) return;
    try{
      var id = S.id, displayed = JSON.stringify([C.rows,C.dq]);
      T = await checkRoster(id); C = compute(T);
      if(displayed !== JSON.stringify([C.rows,C.dq])){
        msg('Results changed. Review corrected standings before finalizing.'); return;
      }
      var up = {}, rows = C.rows;
      C.dq.forEach(function(u){
        up['hb/tour/'+id+'/dq/'+u] = true;
        up['hb/tstats/'+u+'/'+id] = null;
      });
      rows.forEach(function(t, i){ up['hb/tstats/' + t.u + '/' + S.id] = {rank:i + 1, n:rows.length, pts:t.pts, g:t.g, win:t.win, name:m.name}; });
      up['hb/tour/' + S.id + '/meta/status'] = 'finished';
      up['hb/tour/' + S.id + '/final'] = rows.map(function(t){ return {u:t.u, pts:t.pts}; });
      await db.ref().update(up);
    }catch(e){ console.error(e); msg("Couldn't finalize."); }
  }

  // ---------------------------------------------------------------------------------------------------------------- screen + nav
  window.renderTournaments = function(id){
    if(typeof stopPoll === 'function') stopPoll();
    showScreen(KEY);
    if(id) open(id); else drawList();
  };
  // The workflow uses the same registration, matchmaking and result paths as a player.
  if(/[?&]testbot=1(&|$)/.test(location.search)){
    var recovered = false, openedAt = 0;
    window.testBotTournamentStep = async function(id, handoff){
      if(!ME || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) return 'not found';
      var user = ME.username;
      if(S.busy || S.stopping || S.committing) return 'pairing';
      if(currentGameId && gameState && gameState.status === 'finished' &&
         gameState.tour && gameState.tour.id === id && myRole(gameState)){
        returnToTournament(id, !handoff);
        return 'returning after game';
      }
      if(scr.style.display !== 'block' || S.id !== id || S.view !== 'one'){
        openedAt = Date.now();
        window.renderTournaments(id);
        return 'opening';
      }
      var T = S.T;
      if(!T || !T.meta){
        if(Date.now() - openedAt > 30000){
          if(!(await ref(id + '/meta').once('value')).exists()) return 'not found';
          openedAt = Date.now(); open(id);
        }
        return 'loading';
      }
      // A replacement Actions runner has no previous browser's local last-game key.
      if(!recovered){
        var pending = Object.keys(T.gl || {}).filter(function(code){
          var entry = T.gl[code];
          return !(T.games && T.games[code]) && (entry.w === user || entry.b === user);
        }).sort(function(a,b){ return T.gl[b].at - T.gl[a].at; });
        for(var code of pending){
          var game = (await db.ref('hb/game/' + code).once('value')).val();
          if(game && game.tour && game.tour.id === id && myRole(game) &&
             (game.status === 'active' || game.status === 'auction')){
            recovered = true; enter(code); return 'resuming game';
          }
        }
        recovered = true;
      }
      var phase = statusOf(T.meta, T).k;
      if(phase === 'done' || phase === 'ended') return 'finished';
      if(handoff){
        if(S.pairing){ await pauseSearch(id); return 'leaving queue'; }
        return S.pauseError === id ? 'waiting for queue confirmation' : 'ready';
      }
      if(!T.players || !T.players[user]){
        if(!$('tJoin')) return 'registration closed';
        await join(); return 'joining';
      }
      if(phase === 'soon') return 'waiting for start';
      if($('tPlay')){ $('tPlay').click(); return 'starting play'; }
      return S.pairing ? 'searching' : 'waiting for next round';
    };
  }
  window.pawniacTournamentLogic = {arenaStandings:arenaStandings, swissScores:swissScores, swissPair:swissPair, rank:rank};
  var prevShow = window.showScreen;
  window.showScreen = function(n){
    prevShow(n); scr.style.display = (n === KEY) ? 'block' : 'none';
    if(n !== KEY){ stopAll(); var a = document.querySelector('#navbar [data-nav="' + KEY + '"]'); if(a) a.classList.remove('active'); }
    else document.querySelectorAll('#navbar [data-nav]').forEach(function(a){ a.classList.toggle('active', a.dataset.nav === KEY); });
  };
  function syncNav(){
    var nav = $('navbar'); if(!nav || !ME) return;
    if(!nav.querySelector('[data-nav="' + KEY + '"]')){
      var l = document.createElement('a'); l.dataset.nav = KEY; l.textContent = 'Tournaments';
      var playA = nav.querySelector('[data-nav="play"]'), grp = playA && playA.parentNode, panel = grp && grp.querySelector && grp.querySelector('.nd-panel');
      if(panel){ panel.insertBefore(l, panel.firstChild); if(grp._kids) grp._kids.unshift(l); }           // first item of the Play menu, above Play bot
      else { var help = nav.querySelector('[data-nav="help"]'); nav.insertBefore(l, help || null); }
      l.onclick = function(){ window.renderTournaments(); };
    }
  }
  setInterval(syncNav, 3000); setTimeout(syncNav, 800);
  var RT = /^#\/tournaments(?:\/([A-Za-z0-9_-]+))?\/?$/i, boot = true, prevAfter = window.afterAuth;
  window.addEventListener('hashchange', function(){ var mm = RT.exec(PW.hash()); if(mm && scr.style.display !== 'block') window.renderTournaments(mm[1]); });
  window.afterAuth = async function(){
    var h = boot ? PW.hash() : ''; boot = false;
    var r = await prevAfter.apply(this, arguments);
    try{ syncNav(); var gs = $('screen-game'); var hm = RT.exec(h); if(hm && !(gs && gs.style.display === 'block')) window.renderTournaments(hm[1]); }catch(e){ console.error(e); }
    return r;
  };
})();
