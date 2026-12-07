// TEMPORARY test bot, for testing the cheat detection. Delete this file and its <script> tag in index.html after the test.
// Open the site once with  ?testbot=1  while logged in as the test account. After that the panel comes back by itself in that browser.
// It accepts challenges (from the listed usernames, or from anyone if the list is empty), and can also send challenges to the listed
// usernames. It plays standard, Hand & Brain and Double Move. It does not play Piece Auction. It never joins the random queue.
(function(){
  var KEY = 'pawniac-testbot-allow', LIM = 'pawniac-testbot-limit', AUTO = 'pawniac-testbot-auto', RUN = 'pawniac-testbot-run',
      CH = 'pawniac-testbot-ch', CHV = 'pawniac-testbot-chv', CHT = 'pawniac-testbot-cht';
  try{ if(/[?&]testbot=1(&|$)/.test(location.search)) localStorage.setItem(AUTO, '1'); }catch(e){}
  try{ if(localStorage.getItem(AUTO) !== '1') return; }catch(e){ return; }
  var on = false, busy = false, wasInGame = false, games = 0, timer = null, lock = null, outTo = null, outAt = 0, outRef = null, chIdx = 0, tried = [];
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
    '<select id="tbVar" style="padding:4px"><option value="standard">Standard</option><option value="hb">Hand &amp; Brain</option><option value="double">Double Move</option></select> ' +
    '<input id="tbTc" style="width:64px;padding:4px" placeholder="5+3"> ' +
    '<div style="margin-top:8px"><button id="tbGo" style="padding:7px 14px;cursor:pointer">Start</button></div>' +
    '<span id="tbStatus" style="display:block;margin-top:8px;opacity:.85">Stopped.</span>';
  function mount(){ if(!document.body || $('tbPanel')) return; document.body.appendChild(box); init(); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  function status(t){ var e = $('tbStatus'); if(e) e.textContent = t; }
  function allowed(){ return String($('tbAllow').value || '').split(',').map(function(s){ return s.trim().toLowerCase(); }).filter(Boolean); }
  function raw(){ return String($('tbAllow').value || '').split(',').map(function(s){ return s.trim(); }).filter(Boolean); }
  function init(){
    $('tbAllow').value = get(KEY, ''); $('tbLimit').value = get(LIM, '10');
    $('tbCh').checked = get(CH, '0') === '1'; $('tbVar').value = get(CHV, 'standard'); $('tbTc').value = get(CHT, '5+3');
    $('tbGo').onclick = function(){ on ? stop('Stopped.') : start(); };
    if(get(RUN, '') === '1') start();
  }
  async function start(){
    put(KEY, $('tbAllow').value); put(LIM, $('tbLimit').value); put(RUN, '1');
    put(CH, $('tbCh').checked ? '1' : '0'); put(CHV, $('tbVar').value); put(CHT, $('tbTc').value || '5+3');
    on = true; games = 0; wasInGame = false; outTo = null;
    $('tbGo').textContent = 'Stop';
    try{ if(navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); }catch(e){}
    status('Running.');
    timer = setInterval(tick, 800);
  }
  function stop(msg){
    put(RUN, '0'); on = false; clearInterval(timer); try{ if(lock) lock.release(); }catch(e){}
    try{ if(outRef) outRef.remove(); }catch(e){} outTo = null;
    $('tbGo').textContent = 'Start'; status(msg);
  }

  // ---- engine: best move from the site's Stockfish, optionally only among some moves ----
  async function best(fen, only){
    var SF = window.PawniacSF; if(!SF) return null;
    var w = await SF.get();
    return SF.queue(function(){
      return new Promise(function(res){
        var h = function(e){
          var s = String(e.data);
          if(s.indexOf('bestmove') === 0){ w.removeEventListener('message', h); res(s.split(' ')[1]); }
        };
        w.addEventListener('message', h);
        w.postMessage('setoption name MultiPV value 1');
        w.postMessage('position fen ' + fen);
        w.postMessage('go movetime 500' + (only && only.length ? ' searchmoves ' + only.join(' ') : ''));
      });
    });
  }
  function uciOf(m){ return m.from + m.to + (m.promotion || ''); }
  function click(sq){ var c = document.querySelector('#screen-game .sq[data-sq="' + sq + '"]'); if(c) c.click(); }
  function play(uci){
    click(uci.slice(0, 2)); click(uci.slice(2, 4));
    setTimeout(function(){ var p = document.querySelector('#screen-game [data-promo="' + (uci[4] || 'q') + '"]'); if(p) p.click(); }, 200);
  }
  var VAL = {p:1, n:3, b:3, r:5, q:9, k:100};
  // Double Move has no check, so Stockfish does not fit. Take the king if possible, else the best capture, else any move.
  function doubleMove(g){
    var C = window.PawniacDouble && window.PawniacDouble.Chess; if(!C) return null;
    var ms = new C(g.fen).moves({verbose:true}); if(!ms.length) return null;
    var top = null, topV = -1;
    ms.forEach(function(m){ var v = m.captured ? VAL[m.captured] || 1 : 0; if(v > topV || (v === topV && Math.random() < .3)){ top = m; topV = v; } });
    return uciOf(top || ms[0]);
  }

  async function playTurn(g, r){
    var fen = g.fen, uci = null, team = g.mode === 'team';
    if(g.variant === 'double'){
      if(g.turn !== r.side){ status('In a game: waiting for the opponent.'); return; }
      uci = doubleMove(g);
    } else if(g.variant === 'auction'){
      status('Piece Auction is not supported by the test bot.'); return;
    } else {
      var announced = g.announced;
      if(team && r.role === 'brain'){
        if(g.turn !== r.side || announced){ status('In a game: waiting for the Hand.'); return; }
        var b0 = await best(fen, null); if(!b0 || b0 === '(none)') return;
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
      uci = await best(fen, only);
    }
    await new Promise(function(res){ setTimeout(res, 300 + Math.random() * 700); });
    if(on && uci && uci !== '(none)' && gameState && gameState.fen === fen){ play(uci); status('In a game: played ' + uci); }
  }

  // ---- challenges ----
  async function acceptable(from){
    try{
      var s = await db.ref('hb/challenges/' + ME.username + '/' + from).once('value'), v = s.val();
      return !(v && v.variant === 'auction');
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
        return u.toLowerCase() !== String(ME.username).toLowerCase() && !pl_[u] && !tried.some(function(t){ return t.u === u; });
      });
      if(!pool.length) return;
      to = pool[Math.floor(Math.random() * pool.length)]; tried.push({u:to, at:now});
    }
    if(to.toLowerCase() === String(ME.username).toLowerCase()) return;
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

  async function tick(){
    if(!on || busy) return;
    try{
      if(typeof ME === 'undefined' || !ME){ status('Log in as the test account first.'); return; }
      var g = (typeof gameState !== 'undefined') ? gameState : null, sc = $('screen-game');
      var inGame = !!(g && g.status === 'active' && sc && sc.style.display === 'block' && myRole(g));
      if(inGame){
        wasInGame = true;
        var r = myRole(g);
        busy = true; try{ await playTurn(g, r); } finally { busy = false; }
        return;
      }
      if(wasInGame){
        wasInGame = false; games++;
        if(games >= (parseInt(get(LIM, '10'), 10) || 1)){ stop('Test finished after ' + games + ' game(s). The bot has stopped.'); return; }
      }
      var a = allowed(), btns = document.querySelectorAll('[data-iacc]:not([disabled])');
      for(var i = 0; i < btns.length; i++){
        var f = String(btns[i].dataset.iacc);
        if((!a.length || a.indexOf(f.toLowerCase()) > -1) && await acceptable(f)){ status('Accepting a challenge from ' + f); btns[i].click(); return; }
      }
      if(outTo && Date.now() - outAt > 90000){ try{ outRef.off('value'); await outRef.remove(); }catch(e){} outTo = null; }
      if($('tbCh').checked && !outTo && typeof inGameNow === 'function' && !inGameNow() && Date.now() - outAt > 15000){ await sendOne(); return; }
      if(!outTo) status('Waiting' + (a.length ? ' (' + a.join(', ') + ')' : ' for a challenge from anyone'));
    }catch(e){ busy = false; console.error(e); status('Error: ' + e.message); }
  }
})();
