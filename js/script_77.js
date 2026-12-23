// TEMPORARY test bot, for testing the cheat detection. Delete this file and its <script> tag in index.html after the test.
// Open the site once with  ?testbot=1  while logged in as the test account. After that the panel comes back by itself in that browser.
// It accepts challenges (from the listed usernames, or from anyone if the list is empty), and can also send challenges to the listed
// usernames. It also joins anyone searching in the lobby (Find opponent), whatever the variant and time control. It plays standard, Hand & Brain, Double Move (with the site's own Double Move search) and Piece Auction. Standard-style play is a 1600-style preset by default. It never joins the random queue.
(function(){
  var KEY = 'pawniac-testbot-allow', LIM = 'pawniac-testbot-limit', AUTO = 'pawniac-testbot-auto', RUN = 'pawniac-testbot-run',
      ELO = 'pawniac-testbot-elo', CH = 'pawniac-testbot-ch', CHV = 'pawniac-testbot-chv', CHT = 'pawniac-testbot-cht';
  try{ if(/[?&]testbot=1(&|$)/.test(location.search)) localStorage.setItem(AUTO, '1'); }catch(e){}
  try{ if(localStorage.getItem(AUTO) !== '1') return; }catch(e){ return; }
  var tournament = get('pawniac-testbot-tournament', '');
  var nextTourCheck = 0;
  var on = false, busy = false, wasInGame = false, games = 0, timer = null, lock = null, outTo = null, outAt = 0, outRef = null, chIdx = 0, tried = [], idleKey = '', idleAt = Date.now();
  function $(id){ return document.getElementById(id); }
  function get(k, d){ try{ return localStorage.getItem(k) || d; }catch(e){ return d; } }
  function put(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }

  var box = document.createElement('div');
  box.id = 'tbPanel';
  box.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:6000;width:290px;background:#fffdf8;color:#2a2823;border:1.5px solid #cfc7b5;border-radius:12px;padding:12px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)';
  box.innerHTML = '<b>Test bot (temporary)</b>' +
    '<div style="margin:8px 0 4px">Usernames (comma separated). Empty = accepts anyone, and challenges players who are online:</div>' +
    '<input id="tbAllow" style="width:100%;box-sizing:border-box;padding:6px" placeholder="dummy1,dummy2">' +
    '<div style="margin:8px 0 4px">Games to play, then stop: <input id="tbLimit" type="number" min="1" max="999" style="width:56px;padding:4px"></div>' +
    '<label style="display:block;margin:6px 0"><input id="tbCh" type="checkbox"> Send challenges (listed users, or online players if empty)</label>' +
    '<select id="tbVar" style="padding:4px"><option value="standard">Standard</option><option value="hb">Hand &amp; Brain</option><option value="double">Double Move</option><option value="auction">Piece Auction</option></select> ' +
    '<input id="tbTc" style="width:64px;padding:4px" placeholder="5+3"> ' +
    '<div style="margin-top:6px">Strength (Elo, 1320 to 3190): <input id="tbElo" type="number" min="1320" max="3190" style="width:70px;padding:4px"></div>' +
    '<div style="margin-top:8px"><button id="tbGo" style="padding:7px 14px;cursor:pointer">Start</button></div>' +
    '<span id="tbStatus" style="display:block;margin-top:8px;opacity:.85">Stopped.</span>';
  function mount(){ if(!document.body || $('tbPanel')) return; document.body.appendChild(box); init(); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  function status(t){ var e = $('tbStatus'); if(e) e.textContent = t; }
  function allowed(){ return String($('tbAllow').value || '').split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean); }
  function raw(){ return String($('tbAllow').value || '').split(',').map(function(s){ return s.trim(); }).filter(Boolean); }
  function init(){
    if(tournament) box.dataset.tournament = tournament;
    $('tbAllow').value = get(KEY, ''); $('tbLimit').value = get(LIM, '10');
    $('tbCh').checked = get(CH, '0') === '1'; $('tbVar').value = get(CHV, 'standard'); $('tbTc').value = get(CHT, '5+3'); $('tbElo').value = get(ELO, '1600');
    $('tbGo').onclick = function(){ on ? stop('Stopped.') : start(); };
    if(get(RUN, '') === '1') start();
  }
  async function start(){
    put(KEY, $('tbAllow').value); put(LIM, $('tbLimit').value); put(RUN, '1');
    put(CH, $('tbCh').checked ? '1' : '0'); put(CHV, $('tbVar').value); put(CHT, $('tbTc').value || '5+3'); put(ELO, $('tbElo').value || '1600');
    on = true; games = 0; wasInGame = false; outTo = null;
    $('tbGo').textContent = 'Stop';
    try{ if(navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); }catch(e){}
    status('Running.');
    timer = setInterval(tick, 300);
  }
  function stop(msg){
    put(RUN, '0'); on = false; clearInterval(timer); try{ if(lock) lock.release(); }catch(e){}
    try{ if(outRef) outRef.remove(); }catch(e){} outTo = null;
    $('tbGo').textContent = 'Start'; status(msg);
  }

  // ---- engine: best move from the site's Stockfish, optionally only among some moves ----
  // Use one completed MultiPV depth. Mixing partial iterations can make
  // a losing move from an earlier search look like a close alternative.
  function choose(lines, elo, random){
    var ranked = lines.slice().sort(function(a,b){ return b.score - a.score; });
    var top = ranked[0];
    if(!top) return null;
    lastInfo = {gap:ranked.length > 1 ? top.score - ranked[1].score : 9999,
      close:ranked.filter(function(x){ return top.score - x.score <= 40; }).length};
    if(Math.abs(top.score) >= 9000 || elo >= 2400) return top.move;
    var scale = Math.max(0.1, (2400 - elo) / 800);
    var choices = ranked.filter(function(x){
      return x.score > -9000 && top.score - x.score <= 90 * scale;
    });
    var weights = choices.map(function(x){ return Math.exp((x.score - top.score) / (38 * scale)); });
    var pick = random() * weights.reduce(function(a,b){ return a+b; }, 0);
    for(var i=0; i<choices.length; i++){
      pick -= weights[i];
      if(pick <= 0) return choices[i].move;
    }
    return top.move;
  }
  async function best(fen, only, mt){
    lastInfo = null;
    var SF = window.PawniacSF; if(!SF) return null;
    var elo = Math.max(1320, Math.min(3190, parseInt(get(ELO, '1600'), 10) || 1600));
    var depth = Math.max(5, Math.round(7 + (elo - 1600) / 160));
    var count = Math.min(5, only ? only.length : new Chess(fen).moves().length);
    if(!count) return null;
    var w = await SF.get();
    return SF.queue(function(){
      return new Promise(function(res){
        var batches = {}, complete = [], latest = 0;
        function finish(move){
          clearTimeout(timer);
          w.removeEventListener('message', h);
          w.postMessage('setoption name MultiPV value 1');
          res(choose(complete, elo, Math.random) || move);
        }
        var timer = setTimeout(function(){
          w.postMessage('stop');
          finish(null);
        }, (mt || 500) + 700);
        function h(e){
          var s = String(e.data);
          if(s.indexOf('bestmove ') === 0){ finish(s.split(' ')[1]); return; }
          var m = /\bdepth (\d+) .*?multipv (\d+) .*?score (cp|mate) (-?\d+) .*?\bpv ([a-h][1-8][a-h][1-8][qrbn]?)(?: |$)/.exec(s);
          if(!m || /lowerbound|upperbound/.test(s)) return;
          var d = +m[1], score = +m[4];
          if(m[3] === 'mate') score = (score > 0 ? 10000 : -10000) - score;
          var batch = batches[d] || (batches[d] = {});
          batch[m[2]] = {score:score, move:m[5]};
          var lines = Object.values(batch);
          if(d >= latest && lines.length === count && new Set(lines.map(function(x){ return x.move; })).size === count){
            complete = lines; latest = d;
          }
        }
        w.addEventListener('message', h);
        // Limit calculation depth and sample once, avoiding a second random
        // selection by Stockfish's built-in skill handicap.
        w.postMessage('setoption name MultiPV value ' + count);
        w.postMessage('setoption name UCI_LimitStrength value false');
        w.postMessage('setoption name Skill Level value 20');
        w.postMessage('position fen ' + fen);
        w.postMessage('go depth ' + depth + ' movetime ' + (mt || 500) + (only && only.length ? ' searchmoves ' + only.join(' ') : ''));
      });
    });
  }
  var lastInfo = null;
  // On engine failure, check the opponent's immediate reply before grabbing material.
  function fallbackMove(fen, only){
    try{
      var board = new Chess(fen), moves = board.moves({verbose:true});
      if(moves.length === 1 && (!only || only.includes(uciOf(moves[0])))) return uciOf(moves[0]);
      var top = null, bestScore = -Infinity;
      function gain(m){
        return (VAL[m.captured] || 0) + (m.promotion ? VAL[m.promotion] - 1 : 0);
      }
      for(var m of moves){
        if(only && only.indexOf(uciOf(m)) < 0) continue;
        if(m.san.endsWith('#')) return uciOf(m);
        board.move(m);
        var risk = 0;
        for(var reply of board.moves({verbose:true})){
          risk = Math.max(risk, reply.san.endsWith('#') ? 1000 : gain(reply));
        }
        board.undo();
        var score = gain(m) - risk + Math.random() * 0.1;
        if(score > bestScore){ top = m; bestScore = score; }
      }
      return top && uciOf(top);
    }catch(e){ return null; }
  }
  function thinkMs(fen, uci, ply, g, side){
    var r = function(a, b){ return a + Math.random() * (b - a); };
    var ch = null; try{ ch = new Chess(fen); }catch(e){}
    var cap = !!(ch && uci && ch.get(uci.slice(2, 4)));
    var legal = ch ? ch.moves().length : 20, i = lastInfo || {n:1, gap:9999, close:1};
    // shorter games get shorter thinking: 5 minutes is the full scale, 1 minute is a fifth, and a low clock goes faster still
    var k = 1, c = g && g.clock;
    if(c && c.initialSec) k = c.initialSec <= 120 ? 0.12 : Math.min(1, Math.max(0.2, c.initialSec / 300));
    var left = c && (side === 'w' ? c.whiteMs : c.blackMs); if(left && left < 15000) k *= 0.3;
    var t;
    if(legal === 1 || i.gap >= 300) t = r(600, 1100);
    else if(cap && i.gap >= 120) t = r(900, 1600);
    else if(ply >= 30 && i.close >= 2) t = r(3500, 5000);
    else if(i.close >= 2) t = r(2000, 3200);
    else t = r(1200, 2200);
    return Math.min(t * k, left > 0 ? left / 25 : Infinity);
  }
  // search time and pace: under 15 s on the clock it moves almost instantly, bullet (2 minutes or less) is quick all game
  function pace(g, side){
    var c = g.clock || {}, left = side === 'w' ? c.whiteMs : c.blackMs;
    if(left && left < 15000) return {mt:100, panic:true};
    if(c.initialSec && c.initialSec <= 120) return {mt:250};
    return {mt:500};
  }
  function uciOf(m){ return m.from + m.to + (m.promotion || ''); }
  function click(sq){ var c = document.querySelector('#screen-game .sq[data-sq="' + sq + '"]'); if(c) c.click(); }
  function play(uci){
    click(uci.slice(0, 2)); click(uci.slice(2, 4));
    setTimeout(function(){ var p = document.querySelector('#screen-game [data-promo="' + (uci[4] || 'q') + '"]'); if(p) p.click(); }, 200);
  }
  // ---- losing streaks: after 4 losses in a row to the same player, ignore that player for one hour ----
  var streak = {}, banned = {}, recorded = {};
  function isBanned(u){ var k = String(u).toLowerCase(); if(banned[k] && Date.now() < banned[k]) return true; delete banned[k]; return false; }
  function recordResult(g){
    var gid = (typeof currentGameId !== 'undefined') ? currentGameId : '';
    if(!gid || recorded[gid] || g.mode === 'team' || !g.seats) return;
    var r = myRole(g); if(!r || (g.winner !== 'w' && g.winner !== 'b' && g.winner !== 'draw')) return;
    recorded[gid] = 1;
    var opp = String(g.seats[r.side === 'w' ? 'black' : 'white'] || '').toLowerCase(); if(!opp) return;
    if(g.winner === 'draw' || g.winner === r.side){ streak[opp] = 0; return; }
    streak[opp] = (streak[opp] || 0) + 1;
    if(streak[opp] >= 4){ banned[opp] = Date.now() + 3600000; streak[opp] = 0; status('Lost 4 in a row to ' + opp + ': ignoring them for 1 hour.'); }
  }

  var VAL = {p:1, n:3, b:3, r:5, q:9, k:100};
  // Double Move has no check, so Stockfish does not fit. Take the king if possible, else the best capture, else any move.
  // Double Move: each side plays two moves per turn and capturing the king wins. The site has its own search for it
  // (PawniacDoubleBot, the one behind "Play vs Bot"), so the bot uses that. Skill is chosen from the Elo box:
  // about 1600 gives depth 3 (sees its own two moves and the opponent's first reply).
  var lastDbl = '';
  async function doubleMove(g){
    var B = window.PawniacDoubleBot, PD = window.PawniacDouble; if(!B || !PD) return null;
    var key = g.fen + '|' + (g.movesLeft || 1) + '|' + (g.moveLog || []).length;
    if(key === lastDbl) return null;   // already sent a move for this position, wait for the database to catch up
    var elo = parseInt(get(ELO, '1600'), 10) || 1600, skill = elo < 1300 ? 5 : elo < 1500 ? 10 : elo < 1900 ? 15 : 20;
    var game = {
      fen: function(){ return g.fen; }, turn: function(){ return g.turn; }, left: function(){ return g.movesLeft || 1; },
      moves: function(o){ return new PD.Chess(g.fen).moves(o); }
    };
    var u = await B.pick(game, 800, skill);
    if(u) lastDbl = key;
    return u;
  }

  // ---- Piece Auction: bidding by clicking the real buttons, army placed with sensible squares ----
  var AV = {p:1, n:3, b:3, r:5, q:9}, WANT = {q:1, r:2, b:2, n:2, p:8}, ORDER = ['q','r','b','n','p'];
  function fair(au, t, over){ return Math.max(1, Math.round(AV[t] * au.budget / 39 * (over ? 0.6 : 1.1))); }
  function roomFor(au, s, t){ var b = au.bought[s]; return t === 'p' ? b.p < 8 : (b.n + b.b + b.r + b.q) < 7; }
  function placeArmy(au, s){
    var b = au.bought[s], steps = [];
    var back = {k:[6], r:[7,0,5,1,2,3,4], q:[3,4,2,5,1,0,7], b:[2,5,3,4,1,6,0,7], n:[1,4,3,2,5,6,0,7]};
    var used = {}, pick = function(t){ var l = back[t]; for(var i = 0; i < l.length; i++) if(!used[l[i]]){ used[l[i]] = 1; return l[i]; } };
    steps.push(['k', 'back', pick('k')]);
    ['q','r','b','n'].forEach(function(t){ for(var i = 0; i < b[t]; i++) steps.push([t, 'back', pick(t)]); });
    var files = [3,4,2,5,1,6,0,7]; for(var i = 0; i < b.p; i++) steps.push(['p', 'pawn', files[i]]);
    var ok = true;
    steps.forEach(function(st){
      if(!ok) return;
      var btn = document.querySelector('#screen-game [data-sel="' + st[0] + '"]'); if(!btn || btn.disabled){ ok = false; return; }
      if(btn.classList.contains('secondary')) btn.click();   // a selected piece has no 'secondary' class; clicking it again would deselect
      var sq = document.querySelector('#screen-game [data-' + st[1] + '="' + st[2] + '"]'); if(!sq){ ok = false; return; }
      sq.click();
    });
    if(!ok){ var rb = $('auRand'); if(rb) rb.click(); }
  }
  function auctionTurn(g, r){
    var au = g.auction, s = r.side;
    if(au.phase === 'place'){
      if(au.place && au.place[s]){ status('Auction: waiting for the opponent to place.'); return; }
      var lk = $('auLock');
      if(lk && !lk.disabled){ lk.click(); status('Auction: army locked in'); return; }
      if(document.querySelector('#screen-game .au-slot .au-g')){ var cl = $('auClear'); if(cl) cl.click(); return; }
      placeArmy(au, s); status('Auction: placing the army'); return;
    }
    if(au.turn !== s){ status('Auction: waiting for the opponent.'); return; }
    var b = au.bought[s];
    if(au.phase === 'nominate'){
      var pick = null;
      ORDER.forEach(function(t){ if(!pick && b[t] < WANT[t] && roomFor(au, s, t) && fair(au, t) <= au.coins[s] && !(document.querySelector('#screen-game [data-nom="' + t + '"]') || {disabled:true}).disabled) pick = t; });
      if(!pick) ORDER.forEach(function(t){ if(!pick && roomFor(au, s, t) && fair(au, t, true) <= au.coins[s] && !(document.querySelector('#screen-game [data-nom="' + t + '"]') || {disabled:true}).disabled) pick = t; });
      var btn = pick ? document.querySelector('#screen-game [data-nom="' + pick + '"]') : document.querySelector('#screen-game [data-stop]');
      if(btn){ btn.click(); status('Auction: ' + (pick ? 'put up a ' + pick : 'stopped buying')); }
      return;
    }
    if(au.phase === 'bid'){
      var t = au.item, over = b[t] >= WANT[t], max = Math.min(fair(au, t, over), au.coins[s]);
      var x = au.bidder ? au.bid + 1 : Math.max(1, Math.floor(max / 2));
      var inp = $('auBid'), bb = $('auBidBtn'), ps = $('auPass');
      if(x <= max && inp && bb && !bb.disabled){ inp.value = x; bb.click(); status('Auction: bid ' + x + ' for a ' + t); }
      else if(ps && !ps.disabled){ ps.click(); status('Auction: passed on a ' + t); }
    }
  }

  async function playTurn(g, r){
    var fen = g.fen, uci = null, team = g.mode === 'team', pc2 = {mt:500};
    if(g.status === 'auction'){ auctionTurn(g, r); return; }
    if(g.variant === 'double'){
      if(g.turn !== r.side){ status('In a game: waiting for the opponent.'); return; }
      uci = await doubleMove(g);
    } else {
      var announced = g.variant === 'auction' ? 'std' : g.announced;   // Piece Auction is normal chess once the armies are placed: nothing to announce
      if(team && r.role === 'brain'){
        if(g.turn !== r.side || announced){ status('In a game: waiting for the Hand.'); return; }
        var b0 = await best(fen, null).catch(function(){ return null; }) || fallbackMove(fen, null); if(!b0 || b0 === '(none)') return;
        var pc = new Chess(fen).get(b0.slice(0, 2));
        var btn = pc && document.querySelector('#screen-game [data-type="' + pc.type + '"]:not([disabled])');
        if(btn){ btn.click(); status('In a game: announced ' + pc.type); }
        return;
      }
      if(g.turn !== r.side){ status('In a game: waiting for the opponent.'); return; }
      if(team && !announced){ status('In a game: waiting for the Brain.'); return; }
      if(!announced){ var rb = $('btnRandomize'); if(rb) rb.click(); return; }
      var legal = new Chess(fen).moves({verbose:true});
      var only = announced === 'std' ? null : legal.filter(function(m){ return m.piece === announced; }).map(uciOf);
      if(only && !only.length) return;
      pc2 = pace(g, r.side);
      uci = await best(fen, only, pc2.mt).catch(function(){ return null; });
      var okMove = false;
      try{ okMove = !!uci && uci !== '(none)' && new Chess(fen).moves({verbose:true}).some(function(m){ return uciOf(m) === uci; }); }catch(e){}
      if(!okMove){ uci = fallbackMove(fen, only); if(uci) status('In a game: the engine gave no usable move, playing a backup move.'); else { status('In a game: no legal move found (' + fen + ')'); return; } }
    }
    var wait = (g.variant === 'double' || !lastInfo) ? 300 + Math.random() * 700 : (pc2.panic ? 60 + Math.random() * 240 : Math.max(60, thinkMs(fen, uci, (g.moveLog || []).length, g, r.side) - pc2.mt));
    lastInfo = null;
    await new Promise(function(res){ setTimeout(res, wait); });
    if(on && uci && uci !== '(none)' && gameState && gameState.fen === fen){ play(uci); status('In a game: played ' + uci); }
  }

  // ---- challenges ----
  async function acceptable(from){
    try{
      return !isBanned(from);
    }catch(e){ return true; }
  }
  async function sendOne(){
    var list = raw(), to;
    if(list.length) to = list[chIdx++ % list.length];
    else {
      // empty list: challenge people who are online right now, not in a game, and not challenged in the last hour. Max 20 per hour.
      var now = Date.now(); tried = tried.filter(function(t){ return now - t.at < 3600000; });
      if(tried.length >= 20) return;
      var on_ = (await db.ref('hb/live/online').once('value')).val() || {}, pl_ = (await db.ref('hb/live/playing').once('value')).val() || {};
      var pool = Object.keys(on_).filter(function(u){
        return u.toLowerCase() !== String(ME.username).toLowerCase() && !isBanned(u) && !pl_[u] && !tried.some(function(t){ return t.u === u; });
      });
      if(!pool.length) return;
      to = pool[Math.floor(Math.random() * pool.length)]; tried.push({u:to, at:now});
    }
    if(to.toLowerCase() === String(ME.username).toLowerCase() || isBanned(to)) return;
    var data = {from:ME.username, to:to, variant:get(CHV, 'standard'), tc:get(CHT, '5+3'), color:'random', ts:firebase.database.ServerValue.TIMESTAMP, status:'pending'};
    var ref = db.ref('hb/challenges/' + to + '/' + ME.username);
    outTo = to; outAt = Date.now(); outRef = ref;
    try{ await ref.set(data); }catch(e){ status('Could not send a challenge to ' + to + ': ' + (e && e.code || e.message)); outTo = null; return; }
    status('Challenge sent to ' + to + ' (' + data.variant + ' ' + data.tc + ')');
    ref.on('value', function(s){
      var v = s.val();
      if(!v){ ref.off('value'); if(outRef === ref) outTo = null; return; }
      if(v.status === 'accepted' && v.gameId){
        ref.off('value'); ref.remove().catch(function(){}); outTo = null;
        currentGameId = v.gameId; enterGameScreen(v.gameId);
      } else if(v.status === 'declined'){ ref.off('value'); ref.remove().catch(function(){}); outTo = null; }
    });
  }

  // ---- lobby: join anyone who is searching in "Find opponent", in any variant and time control ----
  var lobbyAt = 0, lobbyTried = {}, lobbySeen = 0;
  async function lobbyScan(){
    if(Date.now() - lobbyAt < 6000) return false;
    var q = (await db.ref('hb/queue/random').once('value')).val() || {}, now = Date.now(), pick = null;
    lobbySeen = Object.keys(q).length;
    Object.keys(q).forEach(function(u){
      var e = q[u]; if(pick || !e || e.gameId || !e.tc) return;
      if(u.toLowerCase() === String(ME.username).toLowerCase() || isBanned(u)) return;
      if(now - (e.joinedAt || 0) > 45000 || (lobbyTried[u] && now - lobbyTried[u] < 60000)) return;
      pick = {u:u, tc:e.tc, v:e.variant || 'hb'};
    });
    if(!pick) return false;
    if(!$('btnQuick')){ if(typeof renderLobby === 'function') renderLobby(); return true; }
    lobbyAt = now; lobbyTried[pick.u] = now;
    var vb = document.querySelector('#screen-lobby [data-variant="' + pick.v + '"]'); if(vb) vb.click();
    selectedTC = pick.tc;
    var qb = $('btnQuick'); if(!qb || qb.disabled) return false;
    status('Lobby: joining ' + pick.u + ' (' + pick.v + ' ' + pick.tc + ')');
    qb.click();
    return true;
  }

  async function tick(){
    if(!on || busy) return;
    try{
      if(typeof ME === 'undefined' || !ME){ status('Log in as the test account first.'); return; }
      var g = (typeof gameState !== 'undefined') ? gameState : null, sc = $('screen-game');
      var inGame = !!(g && (g.status === 'active' || g.status === 'auction') && sc && sc.style.display === 'block' && myRole(g));
      if(tournament){
        if(inGame && (!g.tour || g.tour.id !== tournament)){
          status('Waiting for unrelated game to close.'); return;
        }
        if(!inGame){
          if(Date.now() < nextTourCheck) return;
          nextTourCheck = Date.now() + 1500;
          if(sc && sc.style.display === 'block' && (!g || g.status === 'waiting')) return;
          busy = true;
          try{
            var state = await window.testBotTournamentStep(tournament, box.dataset.handoff === '1');
            status('Tournament ' + tournament + ' · ' + state);
            if(state === 'ready' || state === 'finished' || state === 'registration closed' || state === 'not found'){
              box.dataset.result = state;
              stop('Tournament ' + tournament + ' · ' + state);
            }
          }finally{ busy = false; }
          return;
        }
      }
      if(inGame){
        wasInGame = true;
        var r = myRole(g);
        // stuck game: the opponent left and nothing has moved. Claim the win when the site offers it, else abort, else resign after 6 minutes.
        var sk = currentGameId + '|' + g.fen + '|' + (g.moveLog || []).length + '|' + (g.movesLeft || '') + '|' + (g.turn || '');
        if(sk !== idleKey){ idleKey = sk; idleAt = Date.now(); }
        var cw = $('abWin'); if(cw){ status('Opponent left: claiming the win.'); cw.click(); return; }
        if(!tournament && Date.now() - idleAt > 360000){
          var ab = $('btnAbort'), rs = $('btnResign');
          if(ab){ status('Opponent is gone: aborting the game.'); ab.click(); idleAt = Date.now(); return; }
          if(rs && typeof resignGame === 'function'){ status('Opponent is gone: resigning to free the bot.'); idleAt = Date.now(); resignGame(r.side); return; }
        }
        busy = true; try{ await playTurn(g, r); } finally { busy = false; }
        return;
      }
      if(g && g.status === 'finished' && sc && sc.style.display === 'block' && myRole(g)){
        recordResult(g);
        var ra = $('btnAcceptRematch'), rd = $('btnDeclineRematch');
        var oppN = String(g.seats[myRole(g).side === 'w' ? 'black' : 'white'] || '');
        if(ra && rd){ if(oppN && isBanned(oppN)){ rd.click(); status('Declined a rematch from ' + oppN + ' (ignored for now).'); } else { ra.click(); status('Accepting a rematch from ' + oppN); } return; }
      }
      if(wasInGame){
        wasInGame = false; games++;
        if(games >= (parseInt(get(LIM, '10'), 10) || 1)){ stop('Test finished after ' + games + ' game(s). The bot has stopped.'); return; }
      }
      var a = allowed(), btns = document.querySelectorAll('[data-iacc]:not([disabled])');
      for(var i = 0; i < btns.length; i++){
        var f = String(btns[i].dataset.iacc);
        if(isBanned(f)){ var dc = document.querySelector('[data-idec="' + f + '"]'); if(dc) dc.click(); continue; }
        if((!a.length || a.indexOf(f.toLowerCase()) > -1) && await acceptable(f)){ status('Accepting a challenge from ' + f); btns[i].click(); return; }
      }
      if(outTo && Date.now() - outAt > 90000){ try{ outRef.off('value'); await outRef.remove(); }catch(e){} outTo = null; }
      var cq = $('btnCancelQuick');   // we ended up waiting in the queue instead of joining: leave it again
      if(cq && Date.now() - lobbyAt > 8000){ cq.click(); return; }
      if(!outTo && !cq && !inGame && await lobbyScan()) return;
      if($('tbCh').checked && !outTo && !inGame && Date.now() - outAt > 15000){ await sendOne(); return; }
      if(!outTo) status('Lobby: ' + lobbySeen + ' searching. Waiting' + (a.length ? ' (' + a.join(', ') + ')' : ' for a challenge from anyone'));
    }catch(e){ busy = false; console.error(e); status('Error: ' + e.message); }
  }
})();
