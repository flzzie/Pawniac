(function(){
  var FILES = 'abcdefgh';
  var NM = {p:'Pawn', n:'Knight', b:'Bishop', r:'Rook', q:'Queen', k:'King'};
  var GL = {p:'\u265F\uFE0E', n:'\u265E\uFE0E', b:'\u265D\uFE0E', r:'\u265C\uFE0E', q:'\u265B\uFE0E', k:'\u265A\uFE0E'};
  var VALS = {p:1, n:3, b:3, r:5, q:9};
  var T = ['p','n','b','r','q'];
  var PRESETS = [{n:'Beginner', s:0}, {n:'Easy', s:5}, {n:'Medium', s:10}, {n:'Hard', s:15}, {n:'Expert', s:20}];
  var SF_URLS = [
    'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js',
    'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js',
    'https://unpkg.com/stockfish.js@10.0.2/stockfish.js'
  ];
  var PKEY = 'pawniac-bot';
  var S = {variant:'std', hbMode:'brain', skill:10, color:'random', tc:'5+3', custom:false, cmin:10, cinc:0};
  try{ var raw = localStorage.getItem(PKEY); if(raw) Object.assign(S, JSON.parse(raw)); }catch(e){}
  function saveS(){ if(GUEST) return; try{ localStorage.setItem(PKEY, JSON.stringify(S)); }catch(e){} }
  S.skill = Math.min(20, Math.max(0, parseInt(S.skill, 10) || 0));
  var G = null;
  var GUEST = false, S_BAK = null;   // guest mode: logged-out visitors get one fixed game (Standard, about 1600), nothing saved

  // ---------- screen + nav link ----------
  var scr = document.createElement('div');
  scr.id = 'screen-bot'; scr.style.display = 'none';
  document.querySelector('.wrap').appendChild(scr);
  var nav = document.getElementById('navbar');
  var link = document.createElement('a');
  link.dataset.nav = 'bot'; link.textContent = 'Play bot';
  nav.querySelector('[data-nav="play"]').after(link);
  link.onclick = function(){
    var gs = document.getElementById('screen-game');
    if(gs && gs.style.display === 'block' && gameState && gameState.status === 'active' &&
       !confirm('Your clock keeps running while you are away. Leave the game view?')) return;
    stopPoll(); renderBot();
  };
  var prevShow = window.showScreen;
  window.showScreen = function(n){
    prevShow(n);
    scr.style.display = (n === 'bot') ? 'block' : 'none';
    if(n === 'bot') nav.querySelectorAll('[data-nav]').forEach(function(a){ a.classList.toggle('active', a.dataset.nav === 'bot'); });
  };
  function renderBot(){ showScreen('bot'); draw(); }

  // ---------- helpers ----------
  function snd(n){ try{ if(typeof window[n] === 'function') window[n](); }catch(e){} }
  function opp(s){ return s === 'w' ? 'b' : 'w'; }
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function shuffle(a){ for(var i = a.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pimg(c, t){
    return '<img class="piece-img" src="' + pieceImgUrl(c, t) + '" alt="" draggable="false" onerror="this.outerHTML=\'<span style=&quot;font-size:1em;line-height:1;&quot;>' + PIECE_UNICODE[c][t] + '</span>\'">';
  }
  function randomMove(fen){
    var l = new Chess(fen).moves({verbose:true});
    if(!l.length) return null;
    var m = l[Math.floor(Math.random() * l.length)];
    return m.from + m.to + (m.promotion || '');
  }
  function levelName(){
    var n = PRESETS[0].n;
    PRESETS.forEach(function(p){ if(S.skill >= p.s) n = p.n; });
    return n;
  }

  // ---------- Stockfish: several sources, two loading methods, retries, cached ----------
  var eng = {w:null, state:'idle', p:null};
  var chain = Promise.resolve();
  function paintEng(){
    var e = document.getElementById('bEng'), b = document.getElementById('bStart');
    if(b) b.disabled = (eng.state !== 'ready' && S.variant !== 'double');   // Double Move uses its own search, no Stockfish needed
    if(!e) return;
    if(eng.state === 'ready') e.innerHTML = 'Engine ready.';
    else if(eng.state === 'fail') e.innerHTML = 'Could not load the engine (check your connection or ad blocker). <span class="backlink" id="bRetry">Retry</span>';
    else e.innerHTML = 'Loading the engine... (first time only, then it is saved on your device)';
    var r = document.getElementById('bRetry');
    if(r) r.onclick = function(){ eng.p = null; eng.state = 'idle'; boot(); };
  }
  function setEng(s){ eng.state = s; paintEng(); }
  function mk(blobUrl){
    return new Promise(function(res, rej){
      var w;
      try{ w = new Worker(blobUrl); }catch(e){ rej(e); return; }
      var to = setTimeout(function(){ try{ w.terminate(); }catch(e){} rej(new Error('timeout')); }, 30000);
      w.onmessage = function(e){ if(String(e.data).indexOf('uciok') >= 0){ clearTimeout(to); w.onmessage = null; res(w); } };
      w.onerror = function(){ clearTimeout(to); try{ w.terminate(); }catch(e){} rej(new Error('worker')); };
      w.postMessage('uci');
    });
  }
  async function tryUrl(url){
    var txt = null, cache = null;
    try{
      cache = window.caches ? await caches.open('pawniac-sf-v1') : null;
      var hit = cache ? await cache.match(url) : null;
      if(hit) txt = await hit.text();
      else {
        var r = await fetch(url);
        if(!r.ok) throw new Error('http');
        txt = await r.text();
        if(txt.length < 20000) throw new Error('small');
        if(cache) cache.put(url, new Response(txt)).catch(function(){});
      }
    }catch(e){ txt = null; }
    if(txt){
      try{ return await mk(URL.createObjectURL(new Blob([txt], {type:'application/javascript'}))); }
      catch(e){ if(cache) cache.delete(url).catch(function(){}); }
    }
    // second method: let the worker import the script itself (no CORS needed)
    return await mk(URL.createObjectURL(new Blob(["importScripts('" + url + "');"], {type:'application/javascript'})));
  }
  function loadSF(){
    if(eng.p) return eng.p;
    setEng('loading');
    eng.p = (async function(){
      if(window.PawniacSF){
        try{
          var w0 = await window.PawniacSF.get();
          w0.onerror = function(){ eng.w = null; eng.p = null; eng.state = 'idle'; };
          eng.w = w0; setEng('ready'); return w0;
        }catch(e){ console.warn('local engine not available, using the CDN one', e); }
      }
      for(var a = 0; a < 3; a++){
        for(var i = 0; i < SF_URLS.length; i++){
          try{
            var w = await tryUrl(SF_URLS[i]);
            w.onerror = function(){ eng.w = null; eng.p = null; eng.state = 'idle'; };
            eng.w = w; setEng('ready'); return w;
          }catch(e){ console.warn('bot engine source failed', SF_URLS[i], e); }
        }
        await sleep(1500 * (a + 1));
      }
      setEng('fail');
      return null;
    })();
    eng.p.then(function(w){ if(!w) eng.p = null; });
    return eng.p;
  }
  function boot(){ if(eng.state !== 'ready' && eng.state !== 'loading') loadSF(); else paintEng(); }

  function baseMs(){ return 100 + (G && G.skill != null ? G.skill : S.skill) * 70; }                          // 100 ms ... 1500 ms
  function thinkMs(side){
    var ms = baseMs();
    if(G && G.clock) ms = Math.min(ms, Math.max(50, remMs(side) / 30));    // think faster when short on time
    return Math.round(ms);
  }
  // Bot strength. Targets: Beginner about 700, Easy 1250, Medium 1700, Hard 2200, Expert full strength. The engine's own limiter
  // (UCI_Elo) cannot go below 1320, so under that the bot also makes a human-style mistake now and then: it asks the engine for its
  // 20 best moves and plays one that loses between 0.6 and a few pawns (an inaccuracy or a mistake, never a random move, so it does
  // not hang its queen on purpose). How often, and how bad a mistake may be, was set from matches against the limiter. The skill slider (0 to 20) is
  // interpolated between the anchors.
  var ELO_AT = [[0, 700], [5, 1250], [10, 1700], [15, 2200], [19, 2900]];
  var MIST_AT = [[0, 0.33, 600], [5, 0.04, 400]];     // [skill, chance per move, worst allowed loss in centipawns]
  function eloOf(sk){
    sk = Math.max(0, Math.min(20, +sk || 0));
    for(var i = 1; i < ELO_AT.length; i++) if(sk <= ELO_AT[i][0]){ var a = ELO_AT[i - 1], b = ELO_AT[i]; return a[1] + (b[1] - a[1]) * (sk - a[0]) / (b[0] - a[0]); }
    return 3190;
  }
  function levelCfg(sk){
    if(sk >= 20) return {elo:0, blunder:0, win:0};                // Expert: full strength
    var e = eloOf(sk);
    if(e >= 1320) return {elo:Math.round(e), blunder:0, win:0};
    var t = Math.max(0, Math.min(1, sk / 5)), a = MIST_AT[0], b = MIST_AT[1];
    return {elo:1320, blunder:a[1] + (b[1] - a[1]) * t, win:Math.round(a[2] + (b[2] - a[2]) * t)};
  }
  // the engine's MultiPV lines {cp, mv} by rank -> one human-style mistake (or null)
  function pickMistake(lines, win){
    var ks = Object.keys(lines).map(Number).sort(function(a, b){ return a - b; });
    if(ks.length < 2) return null;
    var top = lines[ks[0]].cp, c = ks.slice(1).filter(function(k){ var loss = top - lines[k].cp; return loss >= 60 && loss <= win && lines[k].cp > -5000; });
    return c.length ? lines[c[Math.floor(Math.random() * c.length)]].mv : null;
  }
  function run(fen, ms, only, hw){
    if(window.PawniacSF && window.PawniacSF.queue) return window.PawniacSF.queue(function(){ return run0(fen, ms, only, hw); });
    return run0(fen, ms, only, hw);
  }
  function run0(fen, ms, only, hw){
    return loadSF().then(function(w){
      if(!w) return randomMove(fen);
      return new Promise(function(res){
        var guard = setTimeout(function(){ w.removeEventListener('message', h); res(randomMove(fen)); }, ms + 10000);
        var lines = {};
        function h(e){
          var s = String(e.data);
          if(hw && s.indexOf('info') === 0 && s.indexOf(' multipv ') > 0 && s.indexOf(' score ') > 0 && !/lowerbound|upperbound/.test(s)){
            var q = /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(s);
            if(q) lines[q[1]] = {cp:q[2] === 'mate' ? (+q[3] > 0 ? 9000 : -9000) : +q[3], mv:q[4]};
          }
          if(s.indexOf('bestmove') === 0){
            clearTimeout(guard); w.removeEventListener('message', h);
            var m = s.split(' ')[1];
            if(hw){ var mm = pickMistake(lines, hw); if(mm) m = mm; }
            res(m && m !== '(none)' ? m : randomMove(fen));
          }
        }
        w.addEventListener('message', h);
        w.postMessage('setoption name MultiPV value ' + (hw ? 20 : 1));
        var lv = levelCfg(G && G.skill != null ? G.skill : S.skill);
        w.postMessage('setoption name UCI_LimitStrength value ' + (lv.elo ? 'true' : 'false'));
        if(lv.elo) w.postMessage('setoption name UCI_Elo value ' + lv.elo);
        w.postMessage('setoption name Skill Level value 20');
        w.postMessage('position fen ' + fen);
        w.postMessage('go movetime ' + ms + (only && only.length ? ' searchmoves ' + only.join(' ') : ''));   // only: the bot's hand may move just this piece
      });
    });
  }
  function best(fen, ms, only, hw){ var p = chain.then(function(){ return run(fen, ms, only, hw); }); chain = p.catch(function(){}); return p; }

  // ---------- clock ----------
  function tcVals(){
    if(S.custom) return {init:Math.max(1, S.cmin) * 60, inc:Math.max(0, S.cinc)};
    var t = getTC(S.tc);
    return {init:t.initial || 300, inc:t.increment || 0};
  }
  function mkClock(){
    var v = tcVals(), ms = v.init * 1000;
    if(G) G.tci = [v.init, v.inc];            // remembered for the analysis / share link
    return {w:ms, b:ms, inc:v.inc * 1000, t0:Date.now()};
  }
  function remMs(side){
    var c = G && G.clock;
    if(!c) return 0;
    var r = c[side];
    if(G.phase === 'play' && !G.over && G.chess && G.chess.turn() === side) r -= (Date.now() - c.t0);
    return r;
  }
  function flagCheck(){
    if(!G || G.over || G.phase !== 'play' || !G.clock || !G.chess) return;
    var loser = G.chess.turn();
    if(remMs(loser) > 0) return;
    G.clock[loser] = 0;
    var winner = opp(loser);
    if(window.PawniacMate.flagIsDraw(G.chess.fen(), loser, G.variant)) finish('Draw (time ran out, but the other side cannot checkmate)', 'd');
    else finish(winner === G.me ? 'You win on time!' : 'Bot wins on time', winner === G.me ? 'w' : 'l');
  }
  setInterval(function(){
    if(!G || !G.clock || G.over || G.phase !== 'play') return;
    flagCheck();
    if(G.over) return;
    ['w','b'].forEach(function(s){
      var e = document.getElementById('bk' + s);
      if(e) e.textContent = fmtClock(remMs(s));
    });
  }, 200);
  function clkHtml(color){
    var on = G.phase === 'play' && !G.over && G.chess.turn() === color;
    return '<div class="clock' + (on ? ' active' : '') + '"><span class="label">' + (color === G.me ? 'You' : 'Bot') + '</span><span id="bk' + color + '">' + fmtClock(remMs(color)) + '</span></div>';
  }

  // ---------- starting a game ----------
  function startNew(){
    if(eng.state !== 'ready' && S.variant !== 'double'){ boot(); return; }
    var me = S.color === 'random' ? (Math.random() < .5 ? 'w' : 'b') : S.color;
    G = {variant:S.variant, hbMode:S.hbMode, me:me, bot:opp(me), phase:'play', chess:null, ann:null, sel:null, last:null,
         log:[], said:'', msg:'', busy:false, over:null, au:null, layout:null, sel2:null, clock:null, skill:S.skill};
    try{ if(window.pawniacUsage) window.pawniacUsage.game('bot'); }catch(e){}
    if(eng.w) try{ eng.w.postMessage('ucinewgame'); }catch(e){}
    if(G.variant === 'auction'){ initAuction(); }
    else { G.chess = G.variant === 'double' ? new window.PawniacDoubleBot.Game() : new Chess(); G.sides = ''; G.clock = mkClock(); nextTurn(); }
  }

  // ---------- playing ----------
  function canMove(){
    return !!G && G.phase === 'play' && !G.over && !G.busy && !G.promo && G.chess.turn() === G.me && (G.variant !== 'hb' || !!G.ann);
  }
  function autoQ(){
    try{ return !!JSON.parse(localStorage.getItem('pawniac-settings') || '{}').autoQueen; }catch(e){ return false; }
  }
  function humanMove(m){
    if(m.promotion && !autoQ()){ G.promo = {from:m.from, to:m.to}; G.sel = null; draw(); return; }
    play(m.from, m.to, m.promotion ? 'q' : undefined); nextTurn();
  }
  function allowed(){
    var l = G.chess.moves({verbose:true});
    return (G.variant === 'hb' && G.ann) ? l.filter(function(m){ return m.piece === G.ann; }) : l;
  }
  function play(from, to, promo){
    flagCheck();
    if(G.over) return null;
    var mover = G.chess.turn();
    var mv = G.chess.move({from:from, to:to, promotion:promo || 'q'});
    if(!mv) return null;
    if(G.clock){
      var now = Date.now();
      G.clock[mover] = G.clock[mover] - (now - G.clock.t0) + ((G.variant === 'double' && G.chess.turn() === mover && !G.chess.game_over()) ? 0 : G.clock.inc);   // Double Move: the increment is paid once per turn
      G.clock.t0 = now;
    }
    G.last = {from:mv.from, to:mv.to}; G.sides = (G.sides || '') + mover; G.log.push(mv.san); G.ann = null; G.sel = null;
    snd(/[+#]/.test(mv.san) ? 'playCheckSound' : (mv.captured ? 'playCaptureSound' : 'playMoveSound'));
    return mv;
  }
  function finish(text, r){
    G.over = text; G.busy = false;
    snd(r === 'w' ? 'playWinSound' : (r === 'l' ? 'playLossSound' : 'playDrawSound'));
    try{      // keep the game in the player's history (script_79; logged-in players only)
      if(!GUEST && !G.saved && window.PawniacBotEnd){
        G.saved = true;
        var gg = G;
        gg.savePromise = window.PawniacBotEnd({v:G.variant, me:G.me, sk:G.skill, res:r, mv:G.log.slice(), sd:G.sides || '', fen:G.startFen || '', tc:G.tci || null, note:String(text || '')}, function(id){ gg.savedId = id; });
      }
    }catch(e){ console.error('bot history', e); }
    draw();
  }
  function checkEnd(){
    var c = G.chess;
    if(!c.game_over()) return false;
    if(c.in_checkmate()){
      var botWon = c.turn() === G.me;
      var how = G.variant === 'double' ? 'by capturing the king' : 'by checkmate';
      finish(botWon ? 'Bot wins ' + how : 'You win ' + how + '!', botWon ? 'l' : 'w');
    } else {
      finish('Draw' + (c.in_stalemate() ? ' (stalemate)' : c.insufficient_material() ? ' (insufficient material)' : c.in_threefold_repetition() ? ' (repetition)' : ' (50-move rule)'), 'd');
    }
    return true;
  }
  function nextTurn(){
    if(!G || G.over) return;
    if(checkEnd()) return;
    if(G.chess.turn() === G.me){
      if(G.variant === 'hb' && !G.ann && G.hbMode === 'brain') brainName();
      else draw();
    } else botMove();
  }
  function brainName(){
    var g = G, t0 = Date.now(); g.busy = true; g.msg = 'Your bot Brain is choosing a piece...'; draw();
    best(g.chess.fen(), thinkMs(g.me)).then(function(u){ return sleep(Math.max(0, 0.6 * humanDelay(g, 0) - (Date.now() - t0))).then(function(){ return u; }); }).then(function(u){   // the Brain also takes a moment
      if(G !== g || g.over) return;
      var p = u ? g.chess.get(u.slice(0, 2)) : null, types = g.chess.moves({verbose:true}).map(function(m){ return m.piece; });
      g.ann = p ? p.type : types[0];
      g.busy = false; g.msg = ''; draw();
    });
  }
  // Every bot game: the bot takes a human-looking moment. How long depends on (1) the time control, which sets the longest
  // wait, (2) the bot's level (weak bots move quicker, strong ones think longer), (3) the position and (4) the clock left.
  function pacingCap(g){
    var tc = g.tci;
    if(!g.clock || !tc) return 8000;                       // no clock: a fixed ceiling
    var est = (+tc[0] || 0) + 40 * (+tc[1] || 0);          // about how long a whole game lasts for one side
    return est <= 90 ? 1500 : est <= 240 ? 3500 : est <= 480 ? 5000 : est <= 700 ? 7500 : est <= 1500 ? 10000 : 15000;   // 1+0, 3+0, 5+3, 10+0, 15+10, 30+0
  }
  function humanDelay(g, spent){
    var cap = pacingCap(g), sk = g.skill != null ? g.skill : S.skill, n = 99, sans = [];
    try{ sans = g.chess.moves(); n = sans.length; }catch(e){}
    var d;
    if(n <= 1) d = 450 + Math.random() * 300;              // only one legal move
    else {
      var lf = 0.55 + 0.45 * Math.max(0, Math.min(20, sk)) / 20;          // level 0 -> 55% of the cap, level 20 -> 100% (beginners hesitate)
      d = cap * lf * (0.45 + 0.55 * Math.random());
      if(g.log.length < 8) d *= 0.4;                                        // opening moves come quickly
      var hot = 0; sans.forEach(function(m){ if(/[x+]/.test(m)) hot++; });
      if(hot >= 4) d *= 1.3; else if(hot >= 2) d *= 1.1; else if(hot === 0) d *= 0.9;   // tactical positions take longer, quiet ones less
      var last = g.log.length ? String(g.log[g.log.length - 1].san || g.log[g.log.length - 1]) : '';
      if(last.indexOf('x') >= 0 && hot >= 1) d *= 0.7;                      // a quick recapture
      if(Math.random() < 0.1) d = Math.min(d * 1.8, cap * 1.3);            // now and then, a long think
    }
    if(g.clock){
      var rem = remMs(g.bot);
      if(rem < 15000) d = 250 + Math.random() * 350;
      else if(rem < 60000) d *= 0.5;
      d = Math.min(d, Math.max(300, rem / 20));            // never burn a big share of the time left
    }
    return Math.max(0, Math.round(Math.max(Math.max(350, cap * (g.log.length < 8 ? 0.1 : 0.2)), d) - spent));   // never faster than a fifth of the cap
  }
  function botMove(){
    var g = G, t0 = Date.now();
    g.busy = true; g.msg = 'Bot is thinking...'; draw();
    // Hand & Brain with "Random pieces": the bot gets a random piece too (rolled the same way as yours), and its hand may move only that piece
    var rolled = null, only = null;
    if(g.variant === 'hb' && g.hbMode === 'random'){
      var legal = g.chess.moves({verbose:true});
      if(legal.length){
        rolled = legal[Math.floor(Math.random() * legal.length)].piece;
        only = legal.filter(function(m){ return m.piece === rolled; }).map(function(m){ return m.from + m.to + (m.promotion || ''); });
      }
    }
    (g.variant === 'double' ? window.PawniacDoubleBot.pick(g.chess, thinkMs(g.bot), S.skill) : best(g.chess.fen(), thinkMs(g.bot), only, (function(){ var c = levelCfg(g.skill != null ? g.skill : S.skill); return c.blunder && Math.random() < c.blunder ? c.win : 0; })())).then(function(u){
      if(only && only.length && only.indexOf(u) < 0) u = only[Math.floor(Math.random() * only.length)];   // the engine could not honour it: still obey the rolled piece
      setTimeout(function(){
        if(G !== g || g.over) return;
        var mv = u ? play(u.slice(0, 2), u.slice(2, 4), u.slice(4, 5) || 'q') : null;
        if(g.over) return;
        if(!mv){ var r = only && only.length ? only[Math.floor(Math.random() * only.length)] : randomMove(g.chess.fen()); if(r) mv = play(r.slice(0, 2), r.slice(2, 4), r.slice(4, 5) || 'q'); }
        if(g.over) return;
        g.busy = false; g.msg = '';
        if(mv) g.said = g.variant === 'hb' ? (rolled ? 'Bot rolled the ' + NM[mv.piece].toLowerCase() + ' and played ' + mv.san + '.' : 'Bot (Brain) named the ' + NM[mv.piece].toLowerCase() + ' and played ' + mv.san + '.') : 'Bot played ' + mv.san + '.';
        nextTurn();
      }, humanDelay(g, Date.now() - t0));
    });
  }
  function cellClick(sq){
    if(!canMove()) return;
    var al = allowed();
    if(G.sel){
      var mv = al.filter(function(m){ return m.from === G.sel && m.to === sq; })[0];
          if(mv){ humanMove(mv); return; }
    }
    G.sel = al.some(function(m){ return m.from === sq; }) ? sq : null;
    draw();
  }
  function randomize(){
    if(!G || G.variant !== 'hb' || G.over || G.busy || G.ann || G.chess.turn() !== G.me) return;
    var l = G.chess.moves({verbose:true});
    if(!l.length) return;
    G.ann = l[Math.floor(Math.random() * l.length)].piece;
    snd('playRandomizeSound'); draw();
  }

  // ---------- Piece Auction (same rules as the online version) ----------
  function roomFor(au, s, t){ var b = au.bought[s]; return t === 'p' ? b.p < 8 : (b.n + b.b + b.r + b.q) < 7; }
  function canBid(au, s, t, min){ return !au.done[s] && roomFor(au, s, t) && au.coins[s] >= min; }
  function canNom(au, s){ return !au.done[s] && au.coins[s] >= 1 && T.some(function(t){ return roomFor(au, s, t); }); }
  function nomOk(au, t){ return canBid(au, 'w', t, 1) || canBid(au, 'b', t, 1); }
  function startNom(au){
    au.item = ''; au.bid = 0; au.bidder = ''; au.np = 0; au.phase = 'nominate';
    if(au.unsold >= 3 || au.round >= 60 || (!canNom(au, 'w') && !canNom(au, 'b'))){ au.phase = 'place'; au.turn = ''; return; }
    if(!canNom(au, au.nom)) au.nom = opp(au.nom);
    au.turn = au.nom;
  }
  function sell(au, w){
    au.coins[w] -= au.bid; au.bought[w][au.item]++;
    au.lastW = w; au.lastT = au.item; au.lastBid = au.bid;
    au.unsold = 0; au.round++; au.nom = opp(au.nom); startNom(au);
  }
  function noSale(au){
    au.lastW = ''; au.lastT = au.item; au.lastBid = 0;
    au.unsold++; au.round++; au.nom = opp(au.nom); startNom(au);
  }
  function doAct(au, s, a){
    if(au.phase === 'nominate'){
      if(au.turn !== s) return false;
      if(a.k === 'stop'){ au.done[s] = true; startNom(au); return true; }
      if(a.k === 'nom' && T.indexOf(a.t) >= 0 && nomOk(au, a.t) && canNom(au, s)){
        au.item = a.t; au.bid = 0; au.bidder = ''; au.np = 0; au.phase = 'bid';
        if(canBid(au, s, a.t, 1)) au.turn = s; else { au.turn = opp(s); au.np = 1; }
        return true;
      }
      return false;
    }
    if(au.phase === 'bid'){
      if(au.turn !== s) return false;
      var o = opp(s);
      if(a.k === 'bid'){
        var x = Math.floor(a.x);
        if(!(x > au.bid) || !canBid(au, s, au.item, x)) return false;
        au.bid = x; au.bidder = s; au.np = 0;
        if(canBid(au, o, au.item, x + 1)) au.turn = o; else sell(au, s);
        return true;
      }
      if(a.k === 'pass'){
        if(au.bidder){ sell(au, au.bidder); return true; }
        au.np++;
        if(au.np >= 2 || !canBid(au, o, au.item, 1)) noSale(au); else au.turn = o;
        return true;
      }
    }
    return false;
  }
  function initAuction(){
    var B = 15 + Math.floor(Math.random() * 36), z = function(){ return {p:0, n:0, b:0, r:0, q:0}; };
    G.phase = 'auction';
    G.au = {budget:B, coins:{w:B, b:B}, bought:{w:z(), b:z()}, done:{w:false, b:false}, nom:'w', phase:'nominate', item:'', bid:0,
            bidder:'', turn:'w', np:0, unsold:0, round:0, lastW:'', lastT:'', lastBid:0};
    afterAct();
  }
  function afterAct(){
    var au = G.au;
    if(au.phase === 'place'){
      if(!G.layout) G.layout = randLayout(au.bought[G.me]);
      G.phase = 'place'; draw(); return;
    }
    draw();
    if(au.turn === G.bot){ var g = G; setTimeout(function(){ if(G === g && g.phase === 'auction') botAuc(); }, Math.round((700 + Math.random() * 1500) * (0.6 + 0.4 * (g.skill != null ? g.skill : S.skill) / 20))); }
  }
  function aucAct(a){
    if(!G || G.phase !== 'auction') return;
    if(doAct(G.au, G.me, a)){ G.msg = ''; afterAct(); } else { G.msg = 'That is not a valid move.'; draw(); }
  }
  function botAuc(){
    var au = G.au, s = G.bot;
    if(au.turn !== s) return;
    if(au.phase === 'nominate'){
      var ok = T.filter(function(t){ return nomOk(au, t); });
      if(!ok.length) doAct(au, s, {k:'stop'});
      else {
        var w = {p:3, n:3, b:3, r:2, q:1}, pool = [];
        ok.forEach(function(t){ for(var i = 0; i < w[t]; i++) pool.push(t); });
        doAct(au, s, {k:'nom', t:pool[Math.floor(Math.random() * pool.length)]});
      }
    } else if(au.phase === 'bid'){
      var t = au.item, maxB = Math.max(1, Math.round(VALS[t] * au.budget / 18 * (0.7 + Math.random() * 0.7)));
      maxB = Math.min(maxB, au.coins[s]);
      var nx = au.bid + 1;
      if(nx <= maxB && canBid(au, s, t, nx)) doAct(au, s, {k:'bid', x: au.bidder ? nx : Math.max(1, Math.min(maxB, Math.round(maxB * 0.35)))});
      else doAct(au, s, {k:'pass'});
    }
    afterAct();
  }
  function randLayout(b){
    var list = ['k'];
    ['q','r','b','n'].forEach(function(t){ for(var i = 0; i < b[t]; i++) list.push(t); });
    var sl = shuffle([0,1,2,3,4,5,6,7]), back = ['','','','','','','',''];
    list.forEach(function(t, i){ back[sl[i]] = t; });
    var fl = shuffle([0,1,2,3,4,5,6,7]), pw = ['','','','','','','',''];
    for(var i = 0; i < b.p; i++) pw[fl[i]] = 'p';
    return {back:back, pawns:pw};
  }
  function rowF(a, up){
    var o = '', e = 0;
    a.forEach(function(x){ if(!x){ e++; } else { if(e){ o += e; e = 0; } o += up ? x.toUpperCase() : x; } });
    return o + (e ? e : '');
  }
  function startAuctionGame(){
    var L = {}; L[G.me] = G.layout; L[G.bot] = randLayout(G.au.bought[G.bot]);
    var fen = rowF(L.b.back, 0) + '/' + rowF(L.b.pawns, 0) + '/8/8/8/8/' + rowF(L.w.pawns, 1) + '/' + rowF(L.w.back, 1) + ' w - - 0 1';
    try{
      var bIn = new Chess(fen.replace(' w ', ' b ')).in_check(), wIn = new Chess(fen).in_check();
      if(bIn && !wIn) fen = fen.replace(' w ', ' b ');
    }catch(e){}
    var c = new Chess();
    if(!c.load(fen)) c = new Chess();
    G.chess = c; G.phase = 'play'; G.layout = null; G.sel2 = null; G.startFen = fen;
    G.clock = mkClock();                      // the clock starts when the game starts
    nextTurn();
  }

  // ---------- drawing ----------
  function boardHtml(){
    var c = G.chess, b = c.board(), flip = G.me === 'b', idx = [0,1,2,3,4,5,6,7];
    var rows = flip ? idx.slice().reverse() : idx, cols = flip ? idx.slice().reverse() : idx;
    var dests = {}, froms = {}, mv = canMove();
    if(mv){
      var al = allowed();
      al.forEach(function(m){ froms[m.from] = 1; });
      if(G.sel) al.filter(function(m){ return m.from === G.sel; }).forEach(function(m){ dests[m.to] = m.captured ? 2 : 1; });
    }
    var chk = null;
    if(c.in_check()) for(var r0 = 0; r0 < 8; r0++) for(var f0 = 0; f0 < 8; f0++){
      var p0 = b[r0][f0]; if(p0 && p0.type === 'k' && p0.color === c.turn()) chk = FILES[f0] + (8 - r0);
    }
    var h = '<div class="board">';
    rows.forEach(function(r){
      cols.forEach(function(f){
        var sq = FILES[f] + (8 - r), p = b[r][f], cls = 'sq ' + (((r + f) % 2 === 0) ? 'light' : 'dark');
        if(G.last && (sq === G.last.from || sq === G.last.to)) cls += ' last';
        if(sq === G.sel) cls += ' from';
        if(sq === chk) cls += ' in-check';
        if(dests[sq]) cls += ' dest' + (dests[sq] === 2 ? ' capture' : '');
        if(mv && (froms[sq] || dests[sq])) cls += ' selectable';
        var co = '';
        if(f === cols[0]) co += '<span class="coord rank">' + (8 - r) + '</span>';
        if(r === rows[7]) co += '<span class="coord file">' + FILES[f] + '</span>';
        h += '<div class="' + cls + '" data-sq="' + sq + '">' + co + (p ? pimg(p.color, p.type) : '') + '</div>';
      });
    });
    return h + '</div>';
  }

  function draw(){
    window.__botActive = !!G && !G.over;
    if(!G) return drawSetup();
    if(G.phase === 'auction') return drawAuc();
    if(G.phase === 'place') return drawPlace();
    drawPlay();
  }

  function skillHtml(id){
    if(GUEST) return '';
    return '<div class="bt-h">Bot skill: <span id="' + id + 'L">' + S.skill + ' / 20 (' + levelName() + ', about ' + (S.skill >= 20 ? '2800+' : Math.round(eloOf(S.skill) / 50) * 50) + ')</span></div>' +
      '<input type="range" id="' + id + '" min="0" max="20" step="1" value="' + S.skill + '">' +
      '<div class="hint">0 = makes lots of mistakes, 20 = full strength.</div>';
  }
  function wireSkill(id, redraw){
    var r = document.getElementById(id), l = document.getElementById(id + 'L');
    if(!r) return;
    r.oninput = function(){ S.skill = +r.value; if(l) l.textContent = S.skill + ' / 20 (' + levelName() + ', about ' + (S.skill >= 20 ? '2800+' : Math.round(eloOf(S.skill) / 50) * 50) + ')'; };
    r.onchange = function(){ S.skill = +r.value; saveS(); if(redraw) draw(); };
  }

  function drawSetup(){
    if(GUEST) return drawGuestSetup();
    var vs = [['std','Standard Chess','Normal chess against the bot'], ['hb','Hand &amp; Brain','A piece is named for each side, and the hand must move it'], ['auction','Piece Auction','Bid coins, build an army, then play'], ['double','Double Move','Two moves every turn']];
    function tb(attr, key, label, on){ return '<div class="tcbtn' + (on ? ' active' : '') + '" data-' + attr + '="' + key + '">' + label + '</div>'; }
    var near = PRESETS[0];
    PRESETS.forEach(function(p){ if(Math.abs(p.s - S.skill) < Math.abs(near.s - S.skill)) near = p; });
    S.skill = near.s;
    var hb = S.variant === 'hb' ? '<div class="bt-h">Who names the pieces (for both sides)</div><div class="tc-row">' + tb('hm', 'brain', 'Stockfish is the Brain (both sides)', S.hbMode === 'brain') + tb('hm', 'random', 'Random pieces (both sides)', S.hbMode === 'random') + '</div>' : '';
    var h = '<div class="card"><h2>Play a bot</h2><p class="desc">You play against Stockfish on your device. Games are timed, not rated, and nothing is saved.</p>' +
      '<div class="modes">' + vs.map(function(v){
        return '<div class="modebtn' + (S.variant === v[0] ? ' active' : '') + '" data-v="' + v[0] + '">' + v[1] + '<div class="hint">' + v[2] + '</div></div>';
      }).join('') + '</div>' +
      '<div class="bt-grid">' +
        '<div><div class="bt-h">Time control</div><div class="tc-row">' +
          TIME_CONTROLS.filter(function(t){ return t.key !== 'none'; }).map(function(t){ return tb('tc', t.key, t.label, !S.custom && S.tc === t.key); }).join('') + tb('tc', 'custom', 'Custom', S.custom) + '</div>' +
          (S.custom ? '<div class="row"><input type="number" id="bMin" min="1" max="180" value="' + S.cmin + '"><span class="hint">min +</span><input type="number" id="bInc" min="0" max="60" value="' + S.cinc + '"><span class="hint">sec</span></div>' : '') + '</div>' +
        '<div><div class="bt-h">Bot level</div><div class="tc-row">' + PRESETS.map(function(p){ return tb('ps', p.s, p.n, S.skill === p.s); }).join('') + '</div></div>' +
        '<div><div class="bt-h">You play</div><div class="tc-row">' + tb('co', 'random', 'Random', S.color === 'random') + tb('co', 'w', 'White', S.color === 'w') + tb('co', 'b', 'Black', S.color === 'b') + '</div>' + hb + '</div>' +
      '</div>' +
      '<button id="bStart" style="margin-top:16px;" disabled>Start game</button><div class="bt-eng hint" id="bEng"></div></div>';
    scr.innerHTML = h;
    scr.querySelectorAll('[data-v]').forEach(function(b){ b.onclick = function(){ S.variant = b.dataset.v; saveS(); drawSetup(); }; });
    scr.querySelectorAll('[data-hm]').forEach(function(b){ b.onclick = function(){ S.hbMode = b.dataset.hm; saveS(); drawSetup(); }; });
    scr.querySelectorAll('[data-tc]').forEach(function(b){
      b.onclick = function(){ if(b.dataset.tc === 'custom') S.custom = true; else { S.custom = false; S.tc = b.dataset.tc; } saveS(); drawSetup(); };
    });
    scr.querySelectorAll('[data-ps]').forEach(function(b){ b.onclick = function(){ S.skill = +b.dataset.ps; saveS(); drawSetup(); }; });
    scr.querySelectorAll('[data-co]').forEach(function(b){ b.onclick = function(){ S.color = b.dataset.co; saveS(); drawSetup(); }; });
    var mi = document.getElementById('bMin'), ii = document.getElementById('bInc');
    if(mi) mi.oninput = function(){ S.cmin = Math.min(180, Math.max(1, parseInt(mi.value, 10) || 1)); saveS(); };
    if(ii) ii.oninput = function(){ S.cinc = Math.min(60, Math.max(0, parseInt(ii.value, 10) || 0)); saveS(); };
    document.getElementById('bStart').onclick = startNew;
    boot(); paintEng();
  }

  function guestBar(){
    scr.insertAdjacentHTML('afterbegin', '<div class="card guest-bar"><b>Guest game.</b> Nothing is saved or rated. <span class="backlink" id="gbSign">Create a free account</span> to play every mode online, <span class="backlink" id="gbBack">or go back</span>.</div>');
    var a = document.getElementById('gbSign'), b = document.getElementById('gbBack');
    if(a) a.onclick = function(){ if(window.PawniacHome) window.PawniacHome.openAuth('signup'); };
    if(b) b.onclick = function(){ if(window.PawniacHome) window.PawniacHome.show(); };
  }
  function guestUsed(){ try{ return localStorage.getItem('pawniac-guest-used') === '1'; }catch(e){ return false; } }
  function drawGuestSetup(){
    var home = function(){ if(window.PawniacHome) window.PawniacHome.show(); };
    var sign = function(m){ return function(){ if(window.PawniacHome) window.PawniacHome.openAuth(m); }; };
    if(guestUsed()){
      scr.innerHTML = '<div class="card"><h2>That was your free guest game</h2><p class="desc">Log in or create a free account to keep playing: every mode, ratings, friends and your game history.</p>' +
        '<div class="row" style="gap:10px;"><button id="gbSign2">Create a free account</button><button class="secondary" id="gbLog2">Log in</button></div>' +
        '<div style="margin-top:14px;"><span class="backlink" id="gbBack2">Back to home</span></div></div>';
      document.getElementById('gbSign2').onclick = sign('signup'); document.getElementById('gbLog2').onclick = sign('login');
      document.getElementById('gbBack2').onclick = home;
      return;
    }
    var vs = [['std','Standard Chess'], ['hb','Hand &amp; Brain'], ['auction','Piece Auction'], ['double','Double Move']];
    function tb(attr, key, label, on){ return '<div class="tcbtn' + (on ? ' active' : '') + '" data-' + attr + '="' + key + '">' + label + '</div>'; }
    scr.innerHTML = '<div class="card"><h2>Play one free game against the bot</h2><p class="desc">The bot plays at around 2300 strength. As a guest you get one game, and nothing is saved or rated. To play again you need an account.</p>' +
      '<div class="bt-h">Mode</div><div class="modes">' + vs.map(function(v){ return '<div class="modebtn' + (S.variant === v[0] ? ' active' : '') + '" data-v="' + v[0] + '">' + v[1] + '</div>'; }).join('') + '</div>' +
      '<div class="bt-h">Time control</div><div class="tc-row">' + TIME_CONTROLS.map(function(t){ return tb('tc', t.key, t.label, S.tc === t.key); }).join('') + '</div>' +
      '<button id="bStart" style="margin-top:16px;" disabled>Start game</button> <button class="secondary" id="gbBack2" style="margin-top:16px;">Back</button><div class="bt-eng hint" id="bEng"></div></div>';
    scr.querySelectorAll('[data-v]').forEach(function(b){ b.onclick = function(){ S.variant = b.dataset.v; drawGuestSetup(); }; });
    scr.querySelectorAll('[data-tc]').forEach(function(b){ b.onclick = function(){ S.tc = b.dataset.tc; drawGuestSetup(); }; });
    document.getElementById('bStart').onclick = function(){
      try{ localStorage.setItem('pawniac-guest-used', '1'); }catch(e){}
      startNew();
    };
    document.getElementById('gbBack2').onclick = home;
    boot(); paintEng();
  }
  // ---------- Improve: practice from a position (about equal), against a bot of about the player's level ----------
  window.PawniacPractice = {
    start: function(o){
      if(GUEST || !o || !o.fen) return false;
      function go(){
        var c = new Chess();
        if(!c.load(o.fen)) return;
        var me = c.turn(), sk = Math.min(20, Math.max(0, Math.round(+o.skill || 0)));
        G = {variant:'std', hbMode:S.hbMode, me:me, bot:opp(me), phase:'play', chess:c, ann:null, sel:null, last:null,
             log:[], said:'', msg:'', busy:false, over:null, au:null, layout:null, sel2:null, clock:null, skill:sk, sides:'',
             startFen:o.fen, practice:{area:o.area, again:o.again}};
        G.clock = {w:1800000, b:1800000, inc:0, t0:Date.now()}; G.tci = [1800, 0];       // 30 minutes each, no pressure
        if(eng.w) try{ eng.w.postMessage('ucinewgame'); }catch(e){}
        window.scrollTo(0, 0); renderBot(); nextTurn();
      }
      if(eng.state === 'ready'){ go(); return true; }
      G = null; showScreen('bot');
      scr.innerHTML = '<div class="card"><p class="desc">Getting the practice board ready...</p></div>';
      loadSF().then(function(w){
        if(w) go(); else scr.innerHTML = '<div class="card"><h2>Practice is not available right now</h2><p class="desc">The chess engine could not load. Check your connection and try again.</p></div>';
      });
      return true;
    }
  };
  window.PawniacGuestBot = {
    enter: function(){
      if(guestUsed() && window.PawniacHome){ window.PawniacHome.openAuth('signup'); return; }
      if(!GUEST){ S_BAK = JSON.stringify(S); }
      GUEST = true; G = null;
      S.variant = 'std'; S.skill = 15; S.color = 'random'; S.tc = '5+3'; S.custom = false;
      renderBot();
    },
    active: function(){ return GUEST; },
    leave: function(){
      if(!GUEST) return;
      GUEST = false; G = null;
      try{ Object.assign(S, JSON.parse(S_BAK)); }catch(e){}
      window.__botActive = false;
    }
  };


  // ---------- share / analyze a finished bot game (standard and Hand & Brain only: the moves are plain chess) ----------
  function botShareable(g){ return !GUEST && g && !g.practice && g.over && (g.variant === 'std' || g.variant === 'hb') && g.log && g.log.length >= 2; }
  function botPgn(g){
    var res = '*', o = String(g.over || '');
    if(/^You win/.test(o)) res = g.me === 'w' ? '1-0' : '0-1';
    else if(/^Bot wins|resigned/.test(o)) res = g.me === 'w' ? '0-1' : '1-0';
    else if(/^Draw/.test(o)) res = '1/2-1/2';
    var mt = '';
    g.log.forEach(function(san, i){ mt += (i % 2 === 0 ? (i / 2 + 1) + '. ' : '') + san + ' '; });
    var ti = g.tci || [0, 0];
    return '[Event "Pawniac bot game"]\n' + (g.variant && g.variant !== 'std' ? '[Variant "' + ({hb:'Hand & Brain', auction:'Piece Auction', double:'Double Move'}[g.variant] || g.variant) + '"]\n' : '') + (g.practice && g.startFen ? '[SetUp "1"]\n[FEN "' + g.startFen + '"]\n' : '') + '[White "' + (g.me === 'w' ? 'You' : 'Bot') + '"]\n[Black "' + (g.me === 'b' ? 'You' : 'Bot') + '"]\n[Result "' + res + '"]\n' + (ti[0] > 0 ? '[TimeControl "' + ti[0] + '+' + ti[1] + '"]\n' : '') + '\n' + mt + res;
  }
  function botShareLink(g){
    var ti = g.tci || [0, 0], raw = [g.me, ti[0], ti[1], g.log.join(' ')].join('|');
    var b64 = btoa(unescape(encodeURIComponent(raw))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return PW.url('#/analyze') + '?g=' + b64;
  }

  function drawPlay(){
    var g = G, c = g.chess, p = '';
    if(g.over){
      p += '<div class="result-banner">' + g.over + '</div>' + (GUEST ? '<div class="status-msg">That was your free guest game. Log in or create a free account to play again.</div><button class="full-btn" id="gbSign3">Create a free account</button><button class="secondary full-btn" id="gbLog3">Log in</button>' : (botShareable(g) ? '<button class="full-btn" id="bAn">Analyze this game</button><button class="secondary full-btn" id="bShare">Copy share link</button>' : '') + (g.practice ? '<button class="full-btn" id="bPrAgain">Another position</button><button class="secondary full-btn" id="bPrBack">Back to Improve</button>' : '<button class="full-btn" id="bAgain">Play again</button><button class="secondary full-btn" id="bNew">Change settings</button>'));
    } else {
      if(g.practice) p += '<div class="status-msg"><b>Practice: ' + String(g.practice.area || '').replace(/[<>&"]/g, '') + '</b>. About equal to start with. Play it out.</div>';
      p += '<div class="status-msg"><b>You</b> (' + (g.me === 'w' ? 'White' : 'Black') + ') vs <b>Bot</b> (' + (GUEST ? 'about 2300' : 'skill ' + (g.skill != null ? g.skill : S.skill)) + ')</div>';
      if(g.variant === 'double') p += '<div class="status-msg"><b>' + (g.log.length ? 'Move ' + (c.left() === 2 ? 1 : 2) + ' of 2' : 'Opening move') + '</b> ' + (c.turn() === g.me ? 'for you' : 'for the bot') + (g.log.length ? '. Capture the king to win.' : ': White plays just one move.') + '</div>';
      // Hand & Brain: the piece is rolled for you the moment it is your turn (no button press needed)
      if(g.variant === 'hb' && !g.ann && !g.busy && !g.promo && c.turn() === g.me){
        var rl = c.moves({verbose:true});
        if(rl.length){ g.ann = rl[Math.floor(Math.random() * rl.length)].piece; snd('playRandomizeSound'); }
      }
      if(g.variant === 'hb') p += '<div class="announce' + (g.ann ? '' : ' empty') + '">' + (g.ann ? 'Announced: ' + NM[g.ann] : 'No piece announced yet') + '</div>';
      if(g.said) p += '<div class="status-msg">' + g.said + '</div>';
      if(c.in_check()) p += '<div class="draw-offer">' + (G.variant === 'double' ? 'King attacked!' : 'Check!') + '</div>';
            if(g.promo){
        p += '<div class="hint" style="margin-bottom:10px;">Promote to:</div><div class="types">' +
          [['q','Queen'],['r','Rook'],['b','Bishop'],['n','Knight']].map(function(x){ return '<button data-promo="' + x[0] + '">' + x[1] + '</button>'; }).join('') +
          '</div><button class="secondary" id="bPromoCancel" style="margin-top:10px;">Cancel</button>';
      } else if(g.busy) p += '<div class="status-msg">' + (g.msg || 'Bot is thinking...') + '</div>';
      else if(c.turn() === g.me){
        if(g.variant === 'hb' && !g.ann) p += '<button id="bRand">Randomize piece</button>';
        else p += '<div class="status-msg">Your move: click a piece, then a square.</div>';
      }
      p += skillHtml('bSk2');
      p += '<div class="game-actions"><button class="secondary danger" id="bResign">Resign</button>' + (GUEST ? '' : '<button class="secondary" id="bNew">New game</button>') + '</div>';
    }
    p += renderMoveLog(g.log, {variant:g.variant, mvSides:g.sides, startFen:g.practice ? g.startFen : ''});
    var top = g.me === 'w' ? 'b' : 'w';
    scr.innerHTML = '<div class="card"><div class="board-wrap"><div class="bt-bw">' + clkHtml(top) + (window.PawniacMat ? PawniacMat.row(c.fen(), top) : '') + boardHtml() + (window.PawniacMat ? PawniacMat.row(c.fen(), g.me) : '') + clkHtml(g.me) + '</div><div class="panel">' + p + '</div></div></div>';
    if(GUEST) guestBar();
    scr.querySelectorAll('[data-sq]').forEach(function(cell){ cell.onclick = function(){ cellClick(cell.dataset.sq); }; });
    var q = function(id){ return document.getElementById(id); };
    if(q('bRand')) q('bRand').onclick = randomize;
    if(q('bResign')) q('bResign').onclick = function(){ if(confirm('Resign this game?')) finish('You resigned', 'l'); };
    if(q('bNew')) q('bNew').onclick = function(){ if(g.over || confirm('Leave this game?')){ G = null; draw(); } };
    if(q('bPrAgain')) q('bPrAgain').onclick = function(){ var pr = g.practice; if(pr && pr.again) pr.again(); };
    if(q('bPrBack')) q('bPrBack').onclick = function(){ G = null; try{ window.renderImprove(); }catch(e){ draw(); } };
        if(q('bAgain')) q('bAgain').onclick = startNew;
    if(q('bAn')) q('bAn').onclick = function(){
      try{ var ti = g.tci || [0, 0]; window.PawniacAnalyzePgn(botPgn(g), g.me, ti[0] / 60, ti[1]); }catch(e){ console.error('analyze failed', e); }
    };
    if(q('bShare')) q('bShare').onclick = async function(){
      var btn = q('bShare'), id = g.savedId;
      if(!id && g.savePromise){ btn.textContent = 'Saving...'; try{ id = await g.savePromise; }catch(e){ id = null; } }
      if(!id){      // not saved (not logged in, or the database refused it): no long link, say so
        btn.textContent = 'Could not save this game';
        setTimeout(function(){ btn.textContent = 'Copy share link'; }, 2500);
        return;
      }
      var link = PW.url('#/botgame/' + id);
      try{ await navigator.clipboard.writeText(link); btn.textContent = 'Link copied!'; setTimeout(function(){ btn.textContent = 'Copy share link'; }, 1800); }
      catch(e){ prompt('Copy this link:', link); }
    };
    if(q('gbSign3')) q('gbSign3').onclick = function(){ if(window.PawniacHome) window.PawniacHome.openAuth('signup'); };
    if(q('gbLog3')) q('gbLog3').onclick = function(){ if(window.PawniacHome) window.PawniacHome.openAuth('login'); };
    scr.querySelectorAll('[data-promo]').forEach(function(b){
      b.onclick = function(){ var pr = g.promo; if(!pr) return; g.promo = null; play(pr.from, pr.to, b.dataset.promo); nextTurn(); };
    });
    if(q('bPromoCancel')) q('bPromoCancel').onclick = function(){ g.promo = null; draw(); };
    wireSkill('bSk2', false);
  }

  function panelA(s, isMe){
    var au = G.au, b = au.bought[s];
    var army = ['q','r','b','n','p'].map(function(t){ return b[t] ? '<span class="au-pc">' + GL[t] + '<b>\u00d7' + b[t] + '</b></span>' : ''; }).join('') || '<span class="hint">no pieces yet</span>';
    return '<div class="au-p' + (isMe ? ' me' : '') + '"><div class="au-nm">' + (isMe ? 'You' : 'Bot') + '</div><div class="au-coins">' + au.coins[s] + ' <small>coins</small></div>' +
      '<div class="au-army">' + army + '</div><div class="hint">' + (b.n + b.b + b.r + b.q) + '/7 pieces \u00b7 ' + b.p + '/8 pawns' + (au.done[s] ? ' \u00b7 stopped buying' : '') + '</div></div>';
  }
  function drawAuc(){
    var au = G.au, me = G.me, mine = au.turn === me, body = '';
    var last = au.lastT ? (au.lastW ? (au.lastW === me ? 'You' : 'Bot') + ' bought a ' + NM[au.lastT].toLowerCase() + ' for ' + au.lastBid + ' coins.' : 'The ' + NM[au.lastT].toLowerCase() + ' went unsold.') : '';
    if(au.phase === 'nominate'){
      body = mine
        ? '<div class="au-lot">Your turn: put a piece up for auction.<div class="au-acts">' +
          T.slice().reverse().map(function(t){ return '<button data-nom="' + t + '"' + (nomOk(au, t) ? '' : ' disabled') + '>' + GL[t] + ' ' + NM[t] + ' <small>(' + VALS[t] + ')</small></button>'; }).join('') +
          '<button class="secondary" data-stop="1">Stop buying</button></div></div>'
        : '<div class="au-lot">Bot is choosing a piece...</div>';
    } else {
      body = '<div class="au-lot"><div class="au-big">' + GL[au.item] + '</div><div><b>' + NM[au.item] + '</b> (standard value ' + VALS[au.item] + ')</div><div style="margin:6px 0;">' +
        (au.bidder ? 'Current bid: <b>' + au.bid + '</b> by ' + (au.bidder === me ? 'you' : 'the bot') : 'No bids yet') + '</div>' +
        (mine ? '<div class="au-acts"><input type="number" id="auBid" min="' + (au.bid + 1) + '" max="' + au.coins[me] + '" value="' + (au.bid + 1) + '"><button id="auBidBtn">Bid</button><button class="secondary" id="auPass">' + (au.bidder ? 'Drop out' : 'Pass') + '</button></div>'
                : '<div class="hint">Bot is deciding...</div>') + '</div>';
    }
    scr.innerHTML = '<div class="card"><h2>Piece Auction vs bot</h2><p class="desc">Everyone always has a king. Bid coins for pieces one at a time (' + au.budget + ' coins each this game). You can hold at most 8 pawns and 7 other pieces. The clock starts when the game starts.</p>' +
      '<div class="au-top">' + panelA(me, true) + panelA(G.bot, false) + '</div>' + (last ? '<p class="au-last">' + last + '</p>' : '') +
      (G.msg ? '<div class="draw-offer">' + G.msg + '</div>' : '') + body +
      '<div style="margin-top:12px;"><span class="backlink" id="bNew">Leave this game</span></div></div>';
    scr.querySelectorAll('[data-nom]').forEach(function(b){ b.onclick = function(){ aucAct({k:'nom', t:b.dataset.nom}); }; });
    scr.querySelectorAll('[data-stop]').forEach(function(b){ b.onclick = function(){ aucAct({k:'stop'}); }; });
    var bb = document.getElementById('auBidBtn'), inp = document.getElementById('auBid');
    if(bb){ bb.onclick = function(){ aucAct({k:'bid', x:parseInt(inp.value, 10)}); }; inp.onkeydown = function(e){ if(e.key === 'Enter') bb.click(); }; }
    var ps = document.getElementById('auPass'); if(ps) ps.onclick = function(){ aucAct({k:'pass'}); };
    document.getElementById('bNew').onclick = function(){ G = null; draw(); };
  }

  function slotRow(arr, isP, kind){
    var h = '<div class="au-row">';
    for(var i = 0; i < 8; i++){
      var v = arr[i], sel = G.sel2 && G.sel2.k === kind && G.sel2.i === i;
      h += '<div class="au-slot ' + (((i + (isP ? 1 : 0)) % 2) ? 'dk' : 'lt') + (sel ? ' sel' : '') + '" data-slot="' + kind + ':' + i + '">' +
        (v ? '<span class="au-g ' + (G.me === 'w' ? 'wh' : 'bk') + '">' + GL[isP ? 'p' : v] + '</span>' : '') + '</div>';
    }
    return h + '</div>';
  }
  function drawPlace(){
    scr.innerHTML = '<div class="card"><h2>Place your army</h2><p class="desc">The auction is over. Click one slot, then another slot in the same row, to swap them. Pawns stay on your 2nd rank and everything else on your back rank. The bot places its army at random. Your clock starts when you press Start game.</p>' +
      '<div class="au-lot"><div class="hint">Pawn rank</div>' + slotRow(G.layout.pawns, true, 'pawns') + '<div class="hint">Back rank</div>' + slotRow(G.layout.back, false, 'back') +
      '<div class="au-acts"><button class="secondary" id="auShuf">Shuffle</button><button id="auGo">Start game</button></div></div>' +
      '<div style="margin-top:12px;"><span class="backlink" id="bNew">Leave this game</span></div></div>';
    scr.querySelectorAll('[data-slot]').forEach(function(el){
      el.onclick = function(){
        var parts = el.dataset.slot.split(':'), k = parts[0], i = +parts[1], s = G.sel2;
        if(s && s.k === k){ var a = G.layout[k], t = a[s.i]; a[s.i] = a[i]; a[i] = t; G.sel2 = null; }
        else G.sel2 = {k:k, i:i};
        drawPlace();
      };
    });
    document.getElementById('auShuf').onclick = function(){ G.layout = randLayout(G.au.bought[G.me]); G.sel2 = null; drawPlace(); };
    document.getElementById('auGo').onclick = startAuctionGame;
    document.getElementById('bNew').onclick = function(){ G = null; draw(); };
  }

  // ===== v3 add-on: drag & drop, premoves, layout, no slider in game =====
  var st = document.createElement('style');
  st.textContent =
    '#screen-bot{--sq:clamp(30px,9vw,80px);}' +
    '#screen-bot .board{touch-action:none;}' +
    '#screen-bot .board-wrap{justify-content:center;}' +
    '#screen-bot .bt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:0 32px;}' +
    '#screen-bot .sq.selectable{cursor:grab;}';
  document.head.appendChild(st);

  function killSlider(id){
    var r = document.getElementById(id); if(!r) return;
    var a = r.previousElementSibling, b = r.nextElementSibling;
    if(b && b.classList.contains('hint')) b.remove();
    r.remove();
    if(a && a.classList.contains('bt-h')) a.remove();
  }
  // premoves: every game type, while it is the bot's turn. Queue as many as you like: they play one by one and the queue stops at
  // the first one that is no longer legal. In Hand & Brain a premove only plays if the piece you are given (rolled, or named by
  // your bot Brain) is that piece type; otherwise the queue is cleared.
  function canPre(){ return !!G && G.phase === 'play' && !G.over && G.chess.turn() === G.bot; }
  function pq(){ return G.pq || (G.pq = []); }
  function preFull(){ return false; }
  function preAdd(from, to){ pq().push({from:from, to:to}); }
  // the pieces as they will stand after the premoves already queued, so a queued piece can be premoved again
  function preChess(){
    var q = pq(), n = q.length;
    if(!n || !window.PawniacFenAfter) return G.chess;
    var fen = G.chess.fen();
    for(var i = 0; i < n; i++) fen = window.PawniacFenAfter(fen, q[i].from, q[i].to);
    var K = (G.variant === 'double' && window.PawniacChessFor) ? window.PawniacChessFor('double') : Chess;
    return new K(fen);
  }
  // same rules as premoves in the main game: where this piece COULD go once the bot has moved.
  // Ignores enemy pieces in the way and checks. Squares with your OWN piece count too (that is how
  // you premove a recapture), and a pawn can aim at its diagonals even when they are empty now.
  function preDests(from){
    var chess = preChess(), color = G.me, p = chess.get(from);
    if(!p || p.color !== color) return [];
    var f = FILES.indexOf(from[0]), r = parseInt(from[1], 10) - 1, out = [];
    function sqAt(nf, nr){ return (nf < 0 || nf > 7 || nr < 0 || nr > 7) ? null : FILES[nf] + (nr + 1); }
    function own(s){ var q = chess.get(s); return !!q && q.color === color; }
    function ray(dirs, max){
      dirs.forEach(function(d){
        for(var i = 1; i <= max; i++){
          var s = sqAt(f + d[0] * i, r + d[1] * i);
          if(!s) break;
          out.push(s);
          if(own(s)) break;          // can aim at your own piece (recapture) but not past it
        }
      });
    }
    var ORTH = [[1,0],[-1,0],[0,1],[0,-1]], DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]];
    if(p.type === 'n'){
      [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]].forEach(function(d){ ray([d], 1); });
    } else if(p.type === 'b'){ ray(DIAG, 7); }
    else if(p.type === 'r'){ ray(ORTH, 7); }
    else if(p.type === 'q'){ ray(ORTH.concat(DIAG), 7); }
    else if(p.type === 'k'){
      ray(ORTH.concat(DIAG), 1);
      var home = color === 'w' ? 0 : 7;
      if(f === 4 && r === home){
        [6, 2].forEach(function(cf){ var s = sqAt(cf, home); if(s && !own(s)) out.push(s); });
      }
    } else if(p.type === 'p'){
      var dir = color === 'w' ? 1 : -1, start = color === 'w' ? 1 : 6;
      var one = sqAt(f, r + dir);
      if(one && !own(one)){
        out.push(one);
        var two = sqAt(f, r + 2 * dir);
        if(r === start && two && !own(two)) out.push(two);
      }
      [-1, 1].forEach(function(df){ var s = sqAt(f + df, r + dir); if(s) out.push(s); });   // diagonals: captures and recaptures
    }
    return out;
  }
  var _nt = nextTurn;
  nextTurn = function(){
    if(G && !G.over && G.chess.turn() === G.me){
      if(G.psel){ if(allowed().some(function(m){ return m.from === G.psel; })) G.sel = G.psel; G.psel = null; }
      if(pq().length && G.variant !== 'hb'){
        var pm = pq().shift();
        var m = allowed().filter(function(x){ return x.from === pm.from && x.to === pm.to; })[0];
        if(m){
          if(m.promotion && !autoQ()){ G.pq = []; G.promo = {from:m.from, to:m.to}; draw(); return; }
          play(m.from, m.to, m.promotion ? 'q' : undefined);
          return nextTurn();          // Double Move: the next queued premove plays now; otherwise this goes on to the bot's turn
        }
        G.pq = [];                    // not legal any more: the rest were planned on a board that did not happen
      }
    }
    return _nt();
  };
  var _cc = cellClick;
  cellClick = function(sq){
    if(canPre()){
      if(preFull()){                    // both queued: other taps are ignored; tapping a highlighted premove square cancels them
        if(pq().some(function(q){ return q.from === sq || q.to === sq; })){ G.psel = null; G.pq = []; draw(); }
        return;
      }
      var p = preChess().get(sq);
      if(G.psel && G.psel !== sq && preDests(G.psel).indexOf(sq) >= 0){ preAdd(G.psel, sq); G.psel = null; draw(); return; }
      if(p && p.color === G.me){ G.psel = sq; } else { G.psel = null; G.pq = []; }
      draw(); return;
    }
    return _cc(sq);
  };
  function mark(sq, cls){ var el = scr.querySelector('.sq[data-sq="' + sq + '"]'); if(el) el.classList.add(cls); return el; }
  var _dp = drawPlay;
  drawPlay = function(){
    _dp();
    try{
      // Hand & Brain: the piece for your turn is only known once it has been rolled or named, so the queue fires from here
      if(G && !G.over && G.variant === 'hb' && pq().length && G.chess.turn() === G.me && G.ann && !G.busy && !G.promo){
        var hp = pq().shift();
        var hm = allowed().filter(function(x){ return x.from === hp.from && x.to === hp.to; })[0];
        if(!hm) G.pq = [];                                   // not the piece you were given, or no longer legal: drop the whole queue
        else if(hm.promotion && !autoQ()){ G.pq = []; G.promo = {from:hm.from, to:hm.to}; draw(); return; }
        else { play(hm.from, hm.to, hm.promotion ? 'q' : undefined); nextTurn(); return; }
      }
      killSlider('bSk2');
      if(!G || G.over) return;
      if(canPre()){
        pq().forEach(function(q){ mark(q.from, 'pm-from'); mark(q.to, 'pm-to'); });
        var vc = preChess();
        if(G.psel){
          mark(G.psel, 'pm-from');
          preDests(G.psel).forEach(function(s){ var el = mark(s, 'pm-dest'); if(el && vc.get(s)) el.classList.add('pm-cap'); });
        }
        scr.querySelectorAll('.sq[data-sq]').forEach(function(c){ var p = vc.get(c.dataset.sq); if(p && p.color === G.me) c.classList.add('selectable'); });
      }
      var acts = scr.querySelector('.game-actions');
      if(acts && !scr.querySelector('.bt-pmh')){
        var hh = document.createElement('div');
        hh.className = 'hint bt-pmh'; hh.style.margin = '10px 0';
        hh.textContent = 'Drag pieces to move. Premove as many moves as you like while the bot thinks (right-click or Esc cancels them all).' + (G.variant === 'hb' ? ' In Hand & Brain a premove only plays if it uses the piece you are given.' : '');
        acts.parentNode.insertBefore(hh, acts);
      }
    }catch(e){ console.error('bot decorate failed', e); }
  };
  scr.addEventListener('contextmenu', function(e){
    if(G && (pq().length || G.psel) && e.target.closest && e.target.closest('.board')){ e.preventDefault(); G.pq = []; G.psel = null; draw(); }
  });
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && G && (pq().length || G.psel)){ G.pq = []; G.psel = null; if(scr.style.display === 'block') draw(); }
  });

  // drag and drop
  var D = null, supUntil = 0;
  function cellOf(t){ return (t && t.closest) ? t.closest('#screen-bot .sq[data-sq]') : null; }
  function clearGhost(){
    document.querySelectorAll('.dnd-ghost').forEach(function(x){ x.remove(); });
    document.querySelectorAll('#screen-bot .dnd-src').forEach(function(x){ x.classList.remove('dnd-src'); });
    document.body.classList.remove('dnd-dragging');
  }
  document.addEventListener('pointerdown', function(e){
    if(D || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    var cell = cellOf(e.target);
    if(!cell || !G || G.over || G.phase !== 'play') return;
    var sq = cell.dataset.sq, mode;
    if(canMove()){
      if(!allowed().some(function(m){ return m.from === sq; })) return;
      mode = 'move'; G.sel = sq;
    } else if(canPre()){
      if(preFull()) return;
      var pc = preChess().get(sq);
      if(!pc || pc.color !== G.me) return;
      // a piece is already picked up and this square of yours is one of its targets: that is a
      // recapture premove, so queue it instead of switching the selection (same as the main game)
      if(G.psel && G.psel !== sq && preDests(G.psel).indexOf(sq) >= 0){
        e.preventDefault();
        preAdd(G.psel, sq); G.psel = null; draw();
        return;
      }
      mode = 'pre'; G.psel = sq;
    } else return;
    e.preventDefault();
    D = {mode:mode, from:sq, id:e.pointerId, x:e.clientX, y:e.clientY, drag:false, ghost:null, w:0};
    draw();
  });
  document.addEventListener('pointermove', function(e){
    if(!D || e.pointerId !== D.id) return;
    if(!D.drag){
      if(Math.hypot(e.clientX - D.x, e.clientY - D.y) < 5) return;
      var cell = scr.querySelector('.sq[data-sq="' + D.from + '"]'), pe = cell && cell.querySelector('img.piece-img, span:not(.coord)');
      if(!pe){ D = null; return; }
      var r = cell.getBoundingClientRect(), gh = pe.cloneNode(true);
      gh.removeAttribute('onerror'); gh.className = 'dnd-ghost'; gh.draggable = false;
      D.w = r.width * 0.95; gh.style.width = D.w + 'px'; gh.style.height = D.w + 'px';
      if(gh.tagName !== 'IMG'){ gh.style.fontSize = getComputedStyle(cell).fontSize; gh.style.display = 'block'; gh.style.textAlign = 'center'; }
      document.body.appendChild(gh);
      cell.classList.add('dnd-src'); document.body.classList.add('dnd-dragging');
      D.ghost = gh; D.drag = true;
    }
    D.ghost.style.transform = 'translate(' + (e.clientX - D.w / 2) + 'px,' + (e.clientY - D.w / 2) + 'px)';
  });
  document.addEventListener('pointerup', function(e){
    if(!D || e.pointerId !== D.id) return;
    var d = D; D = null;
    if(!d.drag) return;                                   // plain click: already selected on pointerdown
    supUntil = Date.now() + 150;
    var cell = cellOf(document.elementFromPoint(e.clientX, e.clientY)), to = cell ? cell.dataset.sq : null;
    clearGhost();
    if(!G || G.over) return;
    var mode = d.mode;
    if(mode === 'pre' && canMove()) mode = 'move';         // the bot moved while you were dragging
    if(mode === 'move'){
      if(canMove() && to && to !== d.from){
        var m = allowed().filter(function(x){ return x.from === d.from && x.to === to; })[0];
                if(m){ humanMove(m); return; }
      }
      G.sel = (to === d.from) ? d.from : null; draw(); return;
    }
    if(canPre() && to && to !== d.from && preDests(d.from).indexOf(to) >= 0){ preAdd(d.from, to); G.psel = null; }
    else if(to !== d.from) G.psel = null;
    draw();
  });
  document.addEventListener('pointercancel', function(e){
    if(!D || e.pointerId !== D.id) return;
    D = null; clearGhost();
  });
  document.addEventListener('click', function(e){
    if(Date.now() < supUntil && cellOf(e.target)){ e.stopPropagation(); e.preventDefault(); }
  }, true);
})();
