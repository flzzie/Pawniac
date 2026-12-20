// Puzzles from your Lichess / Chess.com games.
// Reads your last 50 rated standard games that were 3 minutes or slower (blitz, rapid, classical), checks every move with Stockfish
// in this browser, and saves your real mistakes as "find the better move" puzzles (the same store as "Puzzles from my games").
// Nothing is uploaded to Pawniac. The game list comes straight from Lichess / Chess.com, which publish games publicly.
(function(){
  'use strict';
  var PKEY = 'pawniac-puzzles-v1', PMAX = 300, MAXGAMES = 50, PER_GAME = 3, SKIP_PLIES = 12, MIN_LOSS = 12;
  var MS_ME = 300, MS_OPP = 200, MS_CONFIRM = 1000;
  var LI = 'https://lichess.org', CC = 'https://api.chess.com/pub/player/';

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function me(){ try{ return ME && ME.username ? ME.username : ''; }catch(e){ return ''; } }
  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
  function lsDel(k){ try{ localStorage.removeItem(k); }catch(e){} }
  function jget(k, d){ try{ var v = JSON.parse(lsGet(k) || 'null'); return v == null ? d : v; }catch(e){ return d; } }
  function core(){ return window.__anCore || null; }
  var SITE_NAME = {lichess:'Lichess', chesscom:'Chess.com'};

  // ---------- the account this player linked (one per Pawniac user) and its progress ----------
  function acctKey(){ return 'pawniac-gp-acct-' + (me() || '_'); }
  function stKey(a){ return 'pawniac-gp-' + a.site + '-' + String(a.user).toLowerCase(); }
  function account(){ var a = jget(acctKey(), null); return a && a.site && a.user ? a : null; }
  function state(a){ return jget(stKey(a), {ids:[], done:{}, found:0, at:0, finished:false}); }
  function saveState(a, s){ lsSet(stKey(a), JSON.stringify(s)); }

  var RUN = {on:false, stop:false, a:null, msg:'', err:'', game:0};
  var listeners = [];
  function changed(){ listeners = listeners.filter(function(f){ try{ return f() !== false; }catch(e){ return false; } }); }

  // ---------- getting the games ----------
  async function getJson(url, ndjson){
    var r = await fetch(url, {headers:{Accept: ndjson ? 'application/x-ndjson' : 'application/json'}});
    if(r.status === 404) throw new Error('notfound');
    if(r.status === 429){ await new Promise(function(ok){ setTimeout(ok, 4000); }); r = await fetch(url, {headers:{Accept: ndjson ? 'application/x-ndjson' : 'application/json'}}); if(r.status === 429) throw new Error('busy'); }
    if(!r.ok) throw new Error('http ' + r.status);
    if(!ndjson) return r.json();
    var t = await r.text(); return t.split('\n').filter(Boolean).map(function(l){ try{ return JSON.parse(l); }catch(e){ return null; } }).filter(Boolean);
  }
  // returns [{id, url, white, black, sans:[...], me:'w'|'b'}] newest first, standard games only
  async function listLichess(user){
    var u = '/api/games/user/' + encodeURIComponent(user) + '?max=' + (MAXGAMES + 10) + '&rated=true&perfType=blitz,rapid,classical&moves=true&finished=true&tags=false&clocks=false&opening=false';
    var all = await getJson(LI + u, true), out = [], low = user.toLowerCase();
    all.forEach(function(g){
      try{
        if(g.variant && g.variant !== 'standard') return;
        if(g.initialFen) return;
        if(g.status === 'aborted' || g.status === 'noStart') return;
        var w = g.players && g.players.white && g.players.white.user && g.players.white.user.name, b = g.players && g.players.black && g.players.black.user && g.players.black.user.name;
        var mine = String(w).toLowerCase() === low ? 'w' : String(b).toLowerCase() === low ? 'b' : null; if(!mine) return;
        var sans = String(g.moves || '').split(' ').filter(Boolean);
        if(sans.length < SKIP_PLIES + 6) return;
        out.push({id:g.id, url:LI + '/' + g.id + (mine === 'b' ? '/black' : ''), sans:sans, me:mine, white:w, black:b});
      }catch(e){}
    });
    return out.slice(0, MAXGAMES);
  }
  async function listChesscom(user){
    var idx = await getJson(CC + encodeURIComponent(user.toLowerCase()) + '/games/archives'), urls = (idx && idx.archives || []).slice().reverse(), out = [], low = user.toLowerCase();
    for(var i = 0; i < urls.length && i < 8 && out.length < MAXGAMES; i++){
      var m = await getJson(urls[i]), games = ((m && m.games) || []).slice().sort(function(a, b){ return (b.end_time || 0) - (a.end_time || 0); });
      games.forEach(function(j){
        try{
          if(out.length >= MAXGAMES) return;
          if(!j || j.rules !== 'chess' || j.rated === false) return;
          var tc = String(j.time_class || '').toLowerCase(); if(tc !== 'blitz' && tc !== 'rapid') return;     // 3 minutes or slower, not daily
          if(String(j.time_control || '').indexOf('/') >= 0) return;
          if(/\[(SetUp|FEN) /.test(j.pgn || '')) return;
          var w = (j.white || {}).username, b = (j.black || {}).username;
          var mine = String(w).toLowerCase() === low ? 'w' : String(b).toLowerCase() === low ? 'b' : null; if(!mine) return;
          var c = new Chess(); if(!c.load_pgn(j.pgn || '')) return;
          var sans = c.history(); if(sans.length < SKIP_PLIES + 6) return;
          out.push({id:String(j.url || j.uuid || '').split('/').pop(), url:j.url || ('https://www.chess.com/member/' + user), sans:sans, me:mine, white:w, black:b});
        }catch(e){}
      });
    }
    return out;
  }
  async function listGames(a){ return a.site === 'lichess' ? listLichess(a.user) : listChesscom(a.user); }

  // ---------- finding the mistakes in one game ----------
  function uciOf(m){ return m.from + m.to + (m.promotion || ''); }
  function replay(g){
    var c = new Chess(), fens = [c.fen()], moves = [];
    for(var i = 0; i < g.sans.length; i++){
      var m = c.move(g.sans[i], {sloppy:true}); if(!m) return null;
      moves.push(m); fens.push(c.fen());
    }
    return {fens:fens, moves:moves};
  }
  function winOf(C, cp){ return C.winPct(cp); }
  async function analyseGame(g, a){
    var C = core(); if(!C) throw new Error('noengine');
    var eng = await C.getEngine(function(){});
    if(!eng || eng.kind !== 'stockfish') throw new Error('noengine');
    var rp = replay(g); if(!rp) return [];
    var n = rp.moves.length, ev = {}, sign = g.me === 'w' ? 1 : -1, last = n;
    for(var i = SKIP_PLIES; i <= n; i++){
      if(RUN.stop) return null;
      var mineTurn = i < n && rp.moves[i].color === g.me;
      ev[i] = await C.evalFen(eng, rp.fens[i], mineTurn ? MS_ME : MS_OPP, mineTurn ? 3 : 1);
      if(Math.abs(ev[i].cp) >= 1000 && !C.isMate(ev[i].cp) ){ last = i; break; }       // already decided: nothing left to find
    }
    var cands = [];
    for(var j = SKIP_PLIES; j < last; j++){
      var m = rp.moves[j]; if(m.color !== g.me || !ev[j] || !ev[j + 1] || !ev[j].best) continue;
      var uci = uciOf(m), cpB = sign * ev[j].cp, cpA = sign * ev[j + 1].cp;
      var loss = Math.max(0, winOf(C, cpB) - winOf(C, cpA));
      var tops = [{u:ev[j].best, cp:ev[j].cp}].concat((ev[j].alts || []).map(function(x){ return {u:x.best, cp:x.cp}; })), hit = tops.filter(function(x){ return x.u === uci; })[0];
      if(hit){ loss = Math.min(loss, Math.max(0, winOf(C, cpB) - winOf(C, sign * hit.cp))); if(!C.isMate(cpA) && !C.isMate(sign * hit.cp)) cpA = sign * hit.cp; }
      if(uci === ev[j].best || loss < MIN_LOSS) continue;
      if(cpB < -400 || (C.isMate(cpB) && cpB < 0)) continue;                            // already lost: nothing to find
      if(cpB >= 400 && cpA >= 250 && cpB - cpA < 250) continue;                          // already winning, a small slip changes nothing
      cands.push({j:j, loss:loss});
    }
    cands.sort(function(x, y){ return y.loss - x.loss; });
    var items = [];
    for(var k = 0; k < cands.length && items.length < PER_GAME; k++){
      if(RUN.stop) return null;
      var jj = cands[k].j, mv = rp.moves[jj], fen = rp.fens[jj], u = uciOf(mv);
      // confirm with a deeper look at the position and at the position after your move
      var d1 = await C.evalFen(eng, fen, MS_CONFIRM, 3), d2 = await C.evalFen(eng, rp.fens[jj + 1], MS_CONFIRM, 1);
      if(!d1.best) continue;
      var cB = sign * d1.cp, cA = sign * d2.cp, ltops = [{u:d1.best, cp:d1.cp}].concat((d1.alts || []).map(function(x){ return {u:x.best, cp:x.cp}; })), h = ltops.filter(function(x){ return x.u === u; })[0];
      var ls = Math.max(0, winOf(C, cB) - winOf(C, cA));
      if(h){ ls = Math.min(ls, Math.max(0, winOf(C, cB) - winOf(C, sign * h.cp))); }
      if(d1.best === u || ls < MIN_LOSS) continue;
      if(cB < -400 || (C.isMate(cB) && cB < 0)) continue;
      var bm = C.tryMove(fen, d1.best); if(!bm) continue;
      var ok = [d1.best], bw = winOf(C, cB);
      (d1.alts || []).forEach(function(x){ if(x && x.best && bw - winOf(C, sign * x.cp) <= 3) ok.push(x.best); });
      var line = '', why = '', better = '';
      try{
        var cc = new Chess(fen), sans = [];
        (d1.pv || []).slice(0, 4).forEach(function(p){ var q = cc.move({from:p.slice(0, 2), to:p.slice(2, 4), promotion:p.slice(4, 5) || undefined}); if(q) sans.push(q.san); });
        line = sans.join(' ');
      }catch(e){}
      try{ if(window.PawniacWhy){ var X = window.PawniacWhy.explain(fen, u, d1.best); better = X && X.bestWhy ? X.bestWhy : ''; if(!better) better = 'Stockfish prefers ' + bm.san + ' here.'; why = X && X.yoursWhy ? X.yoursWhy : ''; } }catch(e){}
      items.push({id:'gp:' + a.site + ':' + g.id + ':' + jj, fen:fen, me:g.me, best:d1.best, ok:ok, cp:cB, bestSan:bm.san, line:line, better:better, why:why,
        played:mv.san, playedUci:u, label:ls >= 15 ? 'blunder' : 'mistake', no:Math.floor(jj / 2) + 1, t:Date.now() - jj, solved:0, fails:0, std:true,
        src:SITE_NAME[a.site], gameUrl:g.url});
    }
    return items;
  }

  function addPuzzles(items){
    if(!items.length) return;
    var old = jget(PKEY, []), have = {}; old.forEach(function(o){ have[o.id] = 1; });
    var all = old.concat(items.filter(function(it){ return !have[it.id]; }));
    while(all.length > PMAX){ var k = all.findIndex(function(o){ return o.solved > 0; }); all.splice(k >= 0 ? k : 0, 1); }
    lsSet(PKEY, JSON.stringify(all));
  }

  // ---------- the run ----------
  function busyPlaying(){ try{ return !!(currentGameId && gameState && gameState.status === 'active'); }catch(e){ return false; } }
  async function run(a){
    if(RUN.on) return;
    RUN = {on:true, stop:false, a:a, msg:'Looking up your games...', err:'', game:0};
    changed();
    try{
      var st = state(a), games = await listGames(a);
      if(!games.length){ RUN.err = 'No rated blitz, rapid or classical games (3 minutes or slower) found for ' + a.user + ' on ' + SITE_NAME[a.site] + '.'; st.ids = []; st.finished = true; saveState(a, st); return; }
      st.ids = games.map(function(g){ return g.id; }); st.finished = false; saveState(a, st);
      for(var i = 0; i < games.length; i++){
        if(RUN.stop) break;
        var g = games[i]; if(st.done[g.id]) continue;
        while(busyPlaying() && !RUN.stop){ RUN.msg = 'Paused while you play a game...'; changed(); await new Promise(function(ok){ setTimeout(ok, 8000); }); }
        RUN.game = i + 1; RUN.msg = 'Checking game ' + (i + 1) + ' of ' + games.length + '...'; changed();
        var items = null;
        try{ items = await analyseGame(g, a); }
        catch(e){ if(String(e && e.message) === 'noengine'){ RUN.err = 'The chess engine could not start in this browser, so puzzles cannot be made here.'; break; } console.warn('game skipped', g.id, e); items = []; }
        if(items === null) break;
        addPuzzles(items); st = state(a); st.done[g.id] = 1; st.found = (st.found || 0) + items.length; st.at = Date.now(); saveState(a, st); changed();
      }
      st = state(a);
      if(!RUN.stop && !RUN.err){ st.finished = st.ids.every(function(id){ return st.done[id]; }); saveState(a, st); }
    }catch(e){
      console.error(e);
      var m = String(e && e.message || e);
      RUN.err = m === 'notfound' ? SITE_NAME[a.site] + ' does not know the username "' + a.user + '".' : m === 'busy' ? SITE_NAME[a.site] + ' asked us to wait. Try again in a minute.' : 'Could not read your games from ' + SITE_NAME[a.site] + '. Check your connection and try again.';
    }finally{
      RUN.on = false; RUN.msg = ''; changed();
    }
  }

  // ---------- public ----------
  var API = {
    account: account,
    // link an account and start (does nothing if this account is already linked and finished/running)
    connect: function(site, user, force){
      user = String(user || '').trim(); if(!user) return;
      var a = {site:site, user:user}, cur = account();
      var same = cur && cur.site === site && cur.user.toLowerCase() === user.toLowerCase();
      lsSet(acctKey(), JSON.stringify(a));
      if(same && !force){ var st = state(a); if(st.finished || RUN.on) { changed(); return; } }
      if(force){ var s2 = state(a); s2.done = {}; s2.found = 0; s2.finished = false; saveState(a, s2); }
      run(a);
    },
    // the Improve report was opened for this account: link it if none is linked, or if the report's account changed since last time
    followReport: function(site, user){
      var k = acctKey() + '-rep', mark = site + ':' + String(user).toLowerCase(), cur = account();
      var seen = lsGet(k); lsSet(k, mark);
      if(!cur || (seen !== mark && !(cur.site === site && cur.user.toLowerCase() === String(user).toLowerCase()))) API.connect(site, user);
    },
    onChange: function(f){ listeners.push(f); },
    refresh: function(){ var a = account(); if(!a || RUN.on) return; var s = state(a); s.finished = false; saveState(a, s); run(a); },
    stop: function(){ RUN.stop = true; },
    disconnect: function(){ var a = account(); API.stop(); lsDel(acctKey()); if(a) lsDel(stKey(a)); changed(); },
    // resume an unfinished run quietly after the page loads
    resume: function(){ var a = account(); if(!a || RUN.on) return; var s = state(a); if(!s.finished && s.ids && s.ids.length) run(a); },
    status: function(){
      var a = account(); if(!a) return null;
      var s = state(a), total = (s.ids || []).length, done = Object.keys(s.done || {}).length;
      return {site:a.site, user:a.user, running:RUN.on, msg:RUN.msg, err:RUN.err, total:total, done:Math.min(done, total || done), found:s.found || 0, finished:!!s.finished};
    },
    // a small line for the Improve reports and the puzzle page
    mount: function(box, opts){
      if(!box) return; opts = opts || {};
      function paint(){
        if(!document.body.contains(box)) return false;
        box.innerHTML = html(opts);
        wire(box, opts);
        return true;
      }
      listeners.push(paint); paint();
    }
  };
  function html(opts){
    var s = API.status();
    if(!s){
      if(opts.compact) return '';
      return '<h3 style="margin:0 0 6px">Puzzles from your Lichess or Chess.com games</h3>' +
        '<p class="desc" style="margin:0 0 10px">Connect your account and Pawniac checks your last 50 rated games that were 3 minutes or slower, then turns your real mistakes into puzzles. It takes a few minutes and runs in the background. Only the username is needed, because your games are public.</p>' +
        '<div class="gp-row"><select id="gpSite"><option value="lichess">Lichess</option><option value="chesscom">Chess.com</option></select><input id="gpUser" type="text" maxlength="40" placeholder="Your username" autocomplete="off"><button id="gpGo">Make my puzzles</button></div><p class="hint" id="gpMsg" style="margin:6px 0 0"></p>';
    }
    var site = SITE_NAME[s.site], bar = s.total ? '<div class="gp-bar"><i style="width:' + Math.round(100 * s.done / s.total) + '%"></i></div>' : '';
    var head = '<h3 style="margin:0 0 6px">Puzzles from your ' + esc(site) + ' games</h3>';
    var line;
    if(s.err) line = '<p class="bad" style="margin:0 0 8px">' + esc(s.err) + '</p>';
    else if(s.running) line = '<p style="margin:0 0 8px">' + esc(s.msg || 'Working...') + ' Found <b>' + s.found + '</b> puzzle' + (s.found === 1 ? '' : 's') + ' so far. You can leave this page open or come back later: it keeps going from where it stopped.</p>' + bar;
    else if(s.finished) line = '<p style="margin:0 0 8px">Done. Made <b>' + s.found + '</b> puzzle' + (s.found === 1 ? '' : 's') + ' from your last ' + s.total + ' games on ' + esc(site) + ' (' + esc(s.user) + ').</p>';
    else line = '<p style="margin:0 0 8px">Checked ' + s.done + ' of ' + s.total + ' games, found <b>' + s.found + '</b> puzzles. It stopped before it finished.</p>' + bar;
    var btns = '<div class="gp-row">' + (s.running ? '<button class="secondary" id="gpStop">Pause</button>' : '<button class="secondary" id="gpRe">' + (s.finished ? 'Check for new games' : 'Continue') + '</button>') + '<button class="secondary" id="gpOff">Disconnect</button></div>';
    var where = opts.compact ? '<p class="hint" style="margin:8px 0 0">Your mistakes from these games become puzzles. Try them under <b>Analyze</b>, then <b>Puzzles from my games</b>, and they also show up in your daily training.</p>' : '';
    return head + line + btns + where;
  }
  function wire(box, opts){
    var q = function(id){ return box.querySelector(id); };
    if(q('#gpGo')) q('#gpGo').onclick = function(){
      var u = (q('#gpUser').value || '').trim(), m = q('#gpMsg');
      if(!/^[A-Za-z0-9_-]{2,30}$/.test(u)){ m.textContent = 'Type your username as it is on the site.'; return; }
      API.connect(q('#gpSite').value, u, true);
    };
    if(q('#gpUser')) q('#gpUser').onkeydown = function(e){ if(e.key === 'Enter') q('#gpGo').click(); };
    if(q('#gpStop')) q('#gpStop').onclick = function(){ API.stop(); };
    if(q('#gpRe')) q('#gpRe').onclick = function(){ API.refresh(); };
    if(q('#gpOff')) q('#gpOff').onclick = function(){ API.disconnect(); };
  }
  var css = document.createElement('style');
  css.textContent = '.gp-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.gp-row input,.gp-row select{flex:1 1 140px;min-width:0}.gp-bar{height:8px;border-radius:6px;background:color-mix(in srgb,var(--ink,#888) 14%,transparent);overflow:hidden;margin:0 0 10px}.gp-bar i{display:block;height:100%;background:var(--accent,#1f9d55);border-radius:6px;transition:width .4s}';
  document.head.appendChild(css);

  window.PawniacGamePuzzles = API;
  // keep going quietly after a reload, once the site has loaded and the player is signed in
  setTimeout(function tick(){ try{ if(me()) API.resume(); else setTimeout(tick, 4000); }catch(e){} }, 6000);
})();
