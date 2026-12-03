// Match predictions (step 1): staff add a match, signed-in players predict before it starts, predictions lock at the start time.
// Data:  hb/pred/matches/<id>  = {title, event, white, black, start (ms), round (broadcast id, optional), status:'open'|'done',
//                                 result, opening, moves, capture, end (filled in when the game is over), by, ts}
//        hb/pred/entries/<id>/<username> = {result, opening, moves, capture, end, ts}   (one per player, changeable until the start)
// Scoring and the leaderboard come in the next steps.
(function(){
  'use strict';
  var OPS = window.PAWNIAC_OPENINGS || [];
  var CAPS = [['pawn','a pawn'], ['knight','a knight'], ['bishop','a bishop'], ['rook','a rook'], ['queen','the queen']];
  var ENDS = [['mate','Checkmate'], ['gaveup','Someone gives up (resigns or runs out of time)'], ['draw','A draw']];
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function loggedIn(){ return typeof ME !== 'undefined' && !!ME && !!ME.username; }
  function isStaff(){ return typeof window.pawniacIsAdmin === 'function' && window.pawniacIsAdmin(); }
  function now(){ try{ return serverNow(); }catch(e){ return Date.now(); } }
  function opName(id){ for(var i = 0; i < OPS.length; i++) if(OPS[i].i === id) return OPS[i].n; return id || '-'; }
  function label(list, key){ for(var i = 0; i < list.length; i++) if(list[i][0] === key) return list[i][1]; return key || '-'; }
  function resultText(m, r){ return r === '1-0' ? m.white + ' wins' : r === '0-1' ? m.black + ' wins' : r === '1/2-1/2' ? 'Draw' : '-'; }
  function when(ms){ return new Date(ms).toLocaleString([], {weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}); }
  function left(ms){
    var s = Math.max(0, Math.floor((ms - now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60);
    return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + mi + 'm' : mi + 'm';
  }

  // ---------- scoring ----------
  // Fixed points for every call, plus a bonus for calls few players got right (only once a match has 20+ predictions).
  var BASE = {result:10, end:15, capture:15, opening:40, family:20, moves:20, step:2};
  var BONUS = {result:10, end:15, capture:15, opening:40, moves:10};
  var MIN_CROWD = 20;
  function famOf(id){ for(var i = 0; i < OPS.length; i++) if(OPS[i].i === id) return OPS[i].f; return null; }
  function crowdOf(entries){
    var c = {n:0, result:{}, end:{}, capture:{}, opening:{}, moves:{}};
    Object.keys(entries).forEach(function(u){
      var e = entries[u]; c.n++;
      ['result','end','capture','opening','moves'].forEach(function(k){ c[k][e[k]] = (c[k][e[k]] || 0) + 1; });
    });
    return c;
  }
  function bonusFor(kind, key, crowd){
    if(!crowd || crowd.n < MIN_CROWD) return 0;
    var share = ((crowd[kind] || {})[key] || 0) / crowd.n;
    return Math.round(BONUS[kind] * (1 - share));
  }
  function scoreEntry(e, act, crowd){
    var parts = {}, total = 0, hit = 0;
    function put(k, ok, base, bonus){ parts[k] = {ok:!!ok, base:base, bonus:bonus}; total += base + bonus; if(ok) hit++; }
    ['result','end','capture'].forEach(function(k){
      var ok = e[k] === act[k]; put(k, ok, ok ? BASE[k] : 0, ok ? bonusFor(k, e[k], crowd) : 0);
    });
    var exact = e.opening === act.opening, fam = !exact && famOf(e.opening) && famOf(e.opening) === famOf(act.opening);
    put('opening', exact, exact ? BASE.opening : fam ? BASE.family : 0, exact ? bonusFor('opening', e.opening, crowd) : 0);
    var d = Math.abs((e.moves | 0) - (act.moves | 0));
    put('moves', d === 0, Math.max(0, BASE.moves - BASE.step * d), d === 0 ? bonusFor('moves', e.moves, crowd) : 0);
    return {total:total, hit:hit, parts:parts};
  }

  // ---------- reading a finished game from its PGN ----------
  function norm(m){ return String(m).replace(/[+#!?]/g, ''); }
  function splitPgn(txt){
    return String(txt).replace(/\r/g, '').split(/\n\s*\n(?=\[Event )/).map(function(x){ return x.trim(); }).filter(Boolean);
  }
  function header(g, tag){ var m = g.match(new RegExp('\\[' + tag + ' "([^"]*)"\\]')); return m ? m[1] : ''; }
  function pickGame(games, match){
    if(games.length === 1) return games[0];
    function last(n){ return String(n || '').toLowerCase().split(/[ ,]+/).filter(function(x){ return x.length > 2; }); }
    var best = null, bs = -1;
    games.forEach(function(g){
      var w = header(g, 'White').toLowerCase(), b = header(g, 'Black').toLowerCase(), sc = 0;
      last(match.white).forEach(function(t){ if(w.indexOf(t) >= 0) sc += 2; if(b.indexOf(t) >= 0) sc += 1; });
      last(match.black).forEach(function(t){ if(b.indexOf(t) >= 0) sc += 2; if(w.indexOf(t) >= 0) sc += 1; });
      if(sc > bs){ bs = sc; best = g; }
    });
    return best;
  }
  var PIECE = {p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen'};
  function openingOf(sans){
    var best = null, bl = -1;
    OPS.forEach(function(o){
      var mv = o.m.split(' ').map(norm);
      if(mv.length <= sans.length && mv.length > bl && mv.every(function(x, i){ return x === sans[i]; })){ best = o; bl = mv.length; }
    });
    return best;
  }
  // returns {ok, why} or {ok:true, data:{result, opening, moves, capture, end}, names:{white, black}}
  function deriveFromPgn(txt, match, ChessCls){
    var games = splitPgn(txt); if(!games.length) return {ok:false, why:'The broadcast has no games yet.'};
    var g = pickGame(games, match), res = header(g, 'Result');
    if(res !== '1-0' && res !== '0-1' && res !== '1/2-1/2') return {ok:false, why:'That game is not finished yet.'};
    var c = new ChessCls();
    if(!c.load_pgn(g, {sloppy:true})) return {ok:false, why:'Could not read the moves of that game.'};
    var hist = c.history({verbose:true}); if(!hist.length) return {ok:false, why:'That game has no moves yet.'};
    var sans = hist.map(function(h){ return norm(h.san); }), cap = null;
    for(var i = 0; i < hist.length; i++){ if(hist[i].captured){ cap = PIECE[hist[i].captured]; break; } }
    var mate = c.in_checkmate ? c.in_checkmate() : false;
    var op = openingOf(sans);
    return {ok:true, names:{white:header(g, 'White'), black:header(g, 'Black')}, data:{
      result:res, moves:Math.ceil(hist.length / 2), capture:cap || 'pawn',
      end:mate ? 'mate' : res === '1/2-1/2' ? 'draw' : 'gaveup', opening:op ? op.i : 'other-first-move'}, noCapture:!cap};
  }
  window.PawniacPredict = {scoreEntry:scoreEntry, crowdOf:crowdOf, deriveFromPgn:deriveFromPgn, BASE:BASE, BONUS:BONUS};

  var css = '#screen-predict{--soft:#efe9db;--line:#e4ddcf;--muted:#5f5b52;--accent:#1f6f5c}[data-theme=dark] #screen-predict{--soft:#2c2a25;--line:#3a372f;--muted:#a39d8e;--accent:#52c4a4}' +
    '#screen-predict .pr-wrap{max-width:860px;margin:0 auto}' +
    '#screen-predict h2{margin:0 0 6px}#screen-predict .pr-sub{color:var(--muted,#7a766c);margin:0 0 18px}' +
    '#screen-predict .pr-how{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:0 0 22px}' +
    '#screen-predict .pr-how div{background:var(--soft,#efe9db);border-radius:12px;padding:12px 14px;font-size:14px}#screen-predict .pr-how b{display:block;margin-bottom:2px}' +
    '#screen-predict .pr-card{margin-bottom:16px}#screen-predict .pr-top{display:flex;flex-wrap:wrap;gap:10px;align-items:baseline;justify-content:space-between}' +
    '#screen-predict .pr-vs{font-size:20px;font-weight:700}#screen-predict .pr-ev{font-size:13px;color:var(--muted,#7a766c)}' +
    '#screen-predict .pr-chip{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;border-radius:999px;padding:3px 12px;border:1px solid var(--line,#ddd)}' +
    '#screen-predict .pr-chip.open{color:var(--accent,#1f6f5c);border-color:var(--accent,#1f6f5c)}' +
    '#screen-predict .pr-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px 16px;margin-top:14px}' +
    '#screen-predict .pr-form label{display:block;font-size:13px;font-weight:600;margin-bottom:4px}#screen-predict .pr-form select,#screen-predict .pr-form input{width:100%;box-sizing:border-box}' +
    '#screen-predict .pr-seg{display:flex;gap:6px;flex-wrap:wrap}#screen-predict .pr-seg label{display:inline-flex;align-items:center;gap:6px;margin:0;font-weight:500;border:1px solid var(--line,#ddd);border-radius:9px;padding:8px 12px;cursor:pointer}' +
    '#screen-predict .pr-seg input{width:auto;margin:0}#screen-predict .pr-wide{grid-column:1/-1}' +
    '#screen-predict .pr-msg{min-height:20px;font-size:14px;margin-top:8px}#screen-predict .pr-msg.ok{color:var(--accent,#1f6f5c);font-weight:600}#screen-predict .pr-msg.bad{color:#b3392f}' +
    '#screen-predict .pr-mine{margin-top:12px;font-size:15px;line-height:1.7}#screen-predict .pr-mine span{display:inline-block;background:var(--soft,#efe9db);border-radius:8px;padding:2px 10px;margin:2px 6px 2px 0}' +
    '#screen-predict .pr-staff{border:1px dashed var(--line,#ddd);border-radius:14px;padding:16px;margin-bottom:22px}#screen-predict .pr-staff h3{margin:0 0 10px;font-size:16px}' +
    '#screen-predict details.pr-res{margin-top:14px;border-top:1px solid var(--line,#ddd);padding-top:10px}#screen-predict details.pr-res summary{cursor:pointer;font-weight:600;font-size:14px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var scr = document.createElement('div'); scr.id = 'screen-predict'; scr.style.display = 'none';
  document.querySelector('.wrap').insertBefore(scr, $('pnFooter') || null);
  var root = document.createElement('div'); scr.appendChild(root);

  // ---------- small form pieces ----------
  function opSelect(id, val){
    var fams = [], by = {};
    OPS.forEach(function(o){ if(!by[o.f]){ by[o.f] = []; fams.push(o.f); } by[o.f].push(o); });
    return '<select id="' + id + '"><option value="">Choose an opening</option>' + fams.map(function(f){
      return '<optgroup label="' + esc(f) + '">' + by[f].map(function(o){ return '<option value="' + esc(o.i) + '"' + (o.i === val ? ' selected' : '') + '>' + esc(o.n) + '</option>'; }).join('') + '</optgroup>';
    }).join('') + '</select>';
  }
  function listSelect(id, list, val, ph){
    return '<select id="' + id + '"><option value="">' + ph + '</option>' + list.map(function(x){ return '<option value="' + x[0] + '"' + (x[0] === val ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>';
  }
  function resultRadios(name, m, val){
    return '<div class="pr-seg">' + [['1-0', m.white + ' wins'], ['1/2-1/2', 'Draw'], ['0-1', m.black + ' wins']].map(function(x){
      return '<label><input type="radio" name="' + name + '" value="' + x[0] + '"' + (x[0] === val ? ' checked' : '') + '>' + esc(x[1]) + '</label>';
    }).join('') + '</div>';
  }
  function fields(pfx, m, v){
    v = v || {};
    return '<div class="pr-wide"><label>Result</label>' + resultRadios(pfx + 'res', m, v.result) + '</div>' +
      '<div><label>Opening</label>' + opSelect(pfx + 'op', v.opening) + '</div>' +
      '<div><label>Number of moves (full moves, the move number when the game ends)</label><input type="number" id="' + pfx + 'mv" min="10" max="150" step="1" value="' + esc(v.moves || '') + '" placeholder="For example 42"></div>' +
      '<div><label>First piece captured</label>' + listSelect(pfx + 'cap', CAPS, v.capture, 'Choose') + '</div>' +
      '<div><label>How it ends</label>' + listSelect(pfx + 'end', ENDS, v.end, 'Choose') + '</div>';
  }
  function read(pfx, card){
    var r = card.querySelector('input[name="' + pfx + 'res"]:checked'), mv = parseInt(card.querySelector('#' + pfx + 'mv').value, 10);
    return {result:r ? r.value : '', opening:card.querySelector('#' + pfx + 'op').value, moves:mv, capture:card.querySelector('#' + pfx + 'cap').value, end:card.querySelector('#' + pfx + 'end').value};
  }
  function complete(v){
    if(!v.result) return 'Pick the result.';
    if(!v.opening) return 'Pick an opening.';
    if(!(v.moves >= 10 && v.moves <= 150)) return 'Enter a number of moves between 10 and 150.';
    if(!v.capture) return 'Pick the first piece captured.';
    if(!v.end) return 'Pick how the game ends.';
    return '';
  }
  function mineView(v){
    return '<div class="pr-mine"><span>' + esc(v.resultText) + '</span><span>' + esc(opName(v.opening)) + '</span><span>' + esc(v.moves) + ' moves</span><span>First capture: ' + esc(label(CAPS, v.capture)) + '</span><span>' + esc(label(ENDS, v.end)) + '</span></div>';
  }

  // ---------- one match ----------
  function card(id, m, mine){
    var locked = now() >= m.start, done = m.status === 'done';
    var chip = done ? '<span class="pr-chip">Finished</span>' : locked ? '<span class="pr-chip">Locked, game on</span>' : '<span class="pr-chip open">Open, closes in ' + left(m.start) + '</span>';
    var h = '<div class="card pr-card" data-id="' + esc(id) + '"><div class="pr-top"><div><div class="pr-vs">' + esc(m.white) + ' vs ' + esc(m.black) + '</div>' +
      '<div class="pr-ev">' + esc(m.title) + (m.event ? ' &middot; ' + esc(m.event) : '') + ' &middot; ' + esc(when(m.start)) + '</div></div>' + chip + '</div>';
    if(done){
      h += '<div class="pr-mine"><b>What happened:</b> <span>' + esc(resultText(m, m.result)) + '</span><span>' + esc(opName(m.opening)) + '</span><span>' + esc(m.moves) + ' moves</span><span>First capture: ' + esc(label(CAPS, m.capture)) + '</span><span>' + esc(label(ENDS, m.end)) + '</span></div>';
    }
    if(!loggedIn()){
      h += '<p class="pr-sub" style="margin:12px 0 0">' + (locked ? 'Predictions for this match are closed.' : 'Log in to make your prediction.') + '</p>';
    } else if(!locked){
      h += '<div class="pr-form">' + fields('p_' + id, m, mine) + '</div><div class="pr-wide" style="margin-top:12px"><button class="prSave">' + (mine ? 'Update my prediction' : 'Lock in my prediction') + '</button><div class="pr-msg" role="status"></div></div>';
    } else if(mine){
      mine.resultText = resultText(m, mine.result);
      h += '<div style="margin-top:12px;font-weight:600">Your prediction</div>' + mineView(mine);
    } else {
      h += '<p class="pr-sub" style="margin:12px 0 0">You did not make a prediction for this one.</p>';
    }
    if(isStaff()){
      h += '<details class="pr-res"><summary>Staff: enter the result</summary><div class="pr-form">' + fields('r_' + id, m, done ? m : null) +
        '</div><div class="pr-wide" style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap"><button class="prFin">Save result and mark finished</button><button class="secondary prDel">Delete match</button><div class="pr-msg" role="status"></div></div></details>';
    }
    return h + '</div>';
  }

  async function render(){
    root.innerHTML = '<div class="pr-wrap"><p class="pr-sub">Loading...</p></div>';
    var matches = {}, mine = {};
    try{ matches = (await db.ref('hb/pred/matches').once('value')).val() || {}; }
    catch(e){ root.innerHTML = '<div class="pr-wrap"><h2>Predict the match</h2><p class="pr-sub">Predictions are not switched on yet. Please check back soon.</p></div>'; return; }
    var ids = Object.keys(matches);
    if(loggedIn()){
      await Promise.all(ids.map(function(id){
        return db.ref('hb/pred/entries/' + id + '/' + ME.username).once('value').then(function(s){ if(s.val()) mine[id] = s.val(); }).catch(function(){});
      }));
    }
    ids.sort(function(a, b){
      var A = matches[a], B = matches[b], da = A.status === 'done', dbn = B.status === 'done';
      if(da !== dbn) return da ? 1 : -1;
      return da ? B.start - A.start : A.start - B.start;
    });
    var staff = '';
    if(isStaff()){
      staff = '<div class="pr-staff"><h3>Staff: add a match</h3><div class="pr-form">' +
        '<div><label>Title</label><input id="sTitle" maxlength="80" placeholder="World Championship, Game 9"></div>' +
        '<div><label>Event (optional)</label><input id="sEvent" maxlength="60" placeholder="FIDE World Championship 2026"></div>' +
        '<div><label>White</label><input id="sW" maxlength="40"></div><div><label>Black</label><input id="sB" maxlength="40"></div>' +
        '<div><label>Starts at (your local time)</label><input id="sStart" type="datetime-local"></div>' +
        '<div><label>Broadcast round link (optional)</label><input id="sRound" placeholder="Paste the round link"></div></div>' +
        '<div style="margin-top:12px"><button id="sAdd">Add match</button><div class="pr-msg" id="sMsg" role="status"></div></div></div>';
    }
    root.innerHTML = '<div class="pr-wrap"><h2>Predict the match</h2><p class="pr-sub">Call the result, the opening, the number of moves and how the game ends before it starts. The harder the call, the more it will be worth.</p>' +
      '<div class="pr-how"><div><b>1. Pick</b>Before the first move, choose your five calls.</div><div><b>2. Lock</b>Everything closes when the game starts. You can change it until then.</div><div><b>3. Score</b>When the game ends you get points. Scores and a leaderboard are coming next.</div></div>' +
      staff + (ids.length ? ids.map(function(id){ return card(id, matches[id], mine[id]); }).join('') : '<div class="card"><p class="pr-sub" style="margin:0">No matches yet. The next featured game will appear here.</p></div>') + '</div>';
    wire(matches);
  }

  function msg(el, t, c){ if(el){ el.textContent = t; el.className = 'pr-msg ' + (c || ''); } }

  function wire(matches){
    var add = $('sAdd');
    if(add) add.onclick = async function(){
      var t = $('sTitle').value.trim(), w = $('sW').value.trim(), b = $('sB').value.trim(), s = $('sStart').value, ev = $('sEvent').value.trim(), rl = $('sRound').value.trim(), out = $('sMsg');
      if(!t || !w || !b || !s){ msg(out, 'Fill in the title, both players and the start time.', 'bad'); return; }
      var start = new Date(s).getTime(); if(!isFinite(start)){ msg(out, 'That start time is not valid.', 'bad'); return; }
      var m = {title:t, white:w, black:b, start:start, status:'open', by:ME.username, ts:firebase.database.ServerValue.TIMESTAMP};
      if(ev) m.event = ev;
      var seg = rl.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop(); if(/^[A-Za-z0-9]{8}$/.test(seg)) m.round = seg;
      try{ await db.ref('hb/pred/matches').push().set(m); await render(); }catch(e){ msg(out, 'Could not save. Are the new Firebase rules published?', 'bad'); }
    };
    root.querySelectorAll('.pr-card').forEach(function(cd){
      var id = cd.dataset.id, m = matches[id];
      var sv = cd.querySelector('.prSave');
      if(sv) sv.onclick = async function(){
        var out = cd.querySelector('.pr-msg'), v = read('p_' + id, cd), bad = complete(v);
        if(bad){ msg(out, bad, 'bad'); return; }
        if(now() >= m.start){ msg(out, 'This match has started, so predictions are closed.', 'bad'); return; }
        v.ts = firebase.database.ServerValue.TIMESTAMP;
        sv.disabled = true;
        try{ await db.ref('hb/pred/entries/' + id + '/' + ME.username).set(v); msg(out, 'Saved. You can change it until the game starts.', 'ok'); sv.textContent = 'Update my prediction'; }
        catch(e){ msg(out, 'Could not save. The match may have just started.', 'bad'); }
        sv.disabled = false;
      };
      var fin = cd.querySelector('.prFin');
      if(fin) fin.onclick = async function(){
        var out = cd.querySelector('.pr-res .pr-msg'), v = read('r_' + id, cd), bad = complete(v);
        if(bad){ msg(out, bad, 'bad'); return; }
        v.status = 'done';
        try{ await db.ref('hb/pred/matches/' + id).update(v); await render(); }catch(e){ msg(out, 'Could not save the result.', 'bad'); }
      };
      var del = cd.querySelector('.prDel');
      if(del) del.onclick = async function(){
        if(!confirm('Delete this match and every prediction for it?')) return;
        try{ await db.ref('hb/pred/entries/' + id).remove(); await db.ref('hb/pred/matches/' + id).remove(); await render(); }catch(e){ msg(cd.querySelector('.pr-res .pr-msg'), 'Could not delete.', 'bad'); }
      };
    });
  }

  // ---------- nav link (inside the Play menu), screen, route ----------
  var nav = $('navbar');
  var link = document.createElement('a'); link.setAttribute('data-nav', 'predict'); link.textContent = 'Predict';
  var playA = nav.querySelector('[data-nav="play"]'), grp = playA && playA.parentNode, panel = grp && grp.querySelector && grp.querySelector('.nd-panel');
  if(panel){ panel.appendChild(link); if(grp._kids) grp._kids.push(link); }
  else { var dn = nav.querySelector('[data-nav="donate"]'); if(dn) nav.insertBefore(link, dn); else nav.appendChild(link); }

  window.renderPredict = async function(){
    if(typeof stopPoll === 'function') stopPoll();
    showScreen('predict');
    try{ PW.replace('#/predict'); }catch(e){}
    await render();
    window.scrollTo(0, 0);
  };
  var prevShow = window.showScreen;
  window.showScreen = function(n){
    prevShow(n);
    scr.style.display = (n === 'predict') ? 'block' : 'none';
    if(n === 'predict') nav.querySelectorAll('[data-nav]').forEach(function(a){ a.classList.toggle('active', a.dataset.nav === 'predict'); });
  };
  function open(){
    var s = $('screen-game');
    if(loggedIn() && s && s.style.display === 'block' && typeof gameState !== 'undefined' && gameState && gameState.status === 'active' && !confirm('Your clock keeps running while you are away. Leave the game?')) return;
    window.renderPredict();
  }
  link.onclick = open;
  var RT = /^#\/predict\/?$/i;
  window.addEventListener('hashchange', function(){ if(RT.test(PW.hash()) && scr.style.display !== 'block') open(); });
  var boot = true, prevAfter = window.afterAuth;
  if(typeof prevAfter === 'function') window.afterAuth = async function(){
    var h = boot ? PW.hash() : ''; boot = false;
    var r = await prevAfter.apply(this, arguments);
    try{ var gs = $('screen-game'); if(RT.test(h) && !(gs && gs.style.display === 'block')) window.renderPredict(); }catch(e){ console.error(e); }
    return r;
  };
})();
