// Pawniac Improve > More > Game report: a switch between the Lichess report (script_83) and the Chess.com one (here).
// Chess.com has no login for outside sites, so this one takes a username and reads that player's public games from
// Chess.com's published-data API: the newest months first, one month at a time (Chess.com asks for serial requests),
// until there are 300 rated standard games. Nothing is sent to Pawniac; the username and the finished report stay in this browser.
// The same rules as the Lichess report run on the games (script_83 analyseNorm), so the two reports read alike.
(function(){
  'use strict';
  var API = 'https://api.chess.com/pub/player/', MAXG = 1000, MAXMONTHS = 6, MINMONTHS = 3;      // the last 3 months (up to 6 if there are few games), newest 1000 games
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function me(){ try{ return ME && ME.username ? ME.username : null; }catch(e){ return null; } }
  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
  function lsDel(k){ try{ localStorage.removeItem(k); }catch(e){} }

  // ---- turning Chess.com games into the shape the shared rules use ------------------------------------------------------
  var FAMILIES = ['Ruy Lopez', 'Sicilian Defense', 'French Defense', 'Caro-Kann Defense', 'Italian Game', 'Scotch Game', 'Vienna Game', 'Petrov Defense', 'Philidor Defense', 'Scandinavian Defense',
    'Pirc Defense', 'Modern Defense', 'Alekhine Defense', 'Queens Gambit Declined', 'Queens Gambit Accepted', 'Queens Gambit', 'Slav Defense', 'Semi-Slav Defense', 'Kings Indian Defense', 'Kings Indian Attack',
    'Nimzo-Indian Defense', 'Queens Indian Defense', 'Grunfeld Defense', 'Benoni Defense', 'Dutch Defense', 'English Opening', 'Reti Opening', 'London System', 'Catalan Opening', 'Bird Opening',
    'Kings Gambit', 'Evans Gambit', 'Danish Gambit', 'Four Knights Game', 'Three Knights Game', 'Bishops Opening', 'Center Game', 'Ponziani Opening', 'Trompowsky Attack', 'Colle System', 'Jobava London System',
    'Owens Defense', 'Latvian Gambit', 'Budapest Defense', 'Old Indian Defense', 'Benko Gambit', 'Blackmar-Diemer Gambit', 'Elephant Gambit', 'Englund Gambit', 'Polish Opening', 'Grob Opening', 'Nimzowitsch Defense', 'Sicilian Defense'];
  var CUT = /^(Defense|Game|Gambit|Opening|Attack|System|Countergambit)$/;
  function family(slug){
    if(!slug) return null;
    var words = String(slug).replace(/[?#].*$/, '').split('/').pop().split('-').filter(Boolean);
    var cut = words.length; for(var i = 0; i < words.length; i++){ if(/\d/.test(words[i]) || words[i] === '...') { cut = i; break; } }     // the move list starts here
    var name = words.slice(0, cut).join(' ');
    if(!name) return null;
    var best = null; FAMILIES.forEach(function(f){ if((name === f || name.indexOf(f + ' ') === 0) && (!best || f.length > best.length)) best = f; });
    if(best) return best;
    var w = name.split(' '); for(var j = 0; j < w.length; j++) if(CUT.test(w[j])) return w.slice(0, j + 1).join(' ');
    return name;
  }
  function speedOf(j){
    var c = String(j.time_class || '').toLowerCase();
    if(c === 'daily') return null;
    var tc = String(j.time_control || ''); if(tc.indexOf('/') >= 0) return null;                 // daily games look like 1/86400
    if(c === 'bullet' || c === 'blitz' || c === 'rapid') return c;
    var base = parseInt(tc, 10); if(!isFinite(base)) return null;
    return base < 180 ? 'bullet' : base < 600 ? 'blitz' : 'rapid';
  }
  var LOSS = {checkmated:'mate', resigned:'resign', timeout:'outoftime', abandoned:'timeout', lose:'other'};
  function pgnTag(pgn, t){ var m = new RegExp('\\[' + t + ' "([^"]*)"\\]').exec(pgn || ''); return m ? m[1] : null; }
  function pgnTime(pgn, d, t){
    var D = pgnTag(pgn, d), T = pgnTag(pgn, t); if(!D || !T) return 0;
    var a = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(D), b = /^(\d{2}):(\d{2}):(\d{2})$/.exec(T); if(!a || !b) return 0;
    return Date.UTC(+a[1], +a[2] - 1, +a[3], +b[1], +b[2], +b[3]);
  }
  function normalise(games, name){
    var low = String(name || '').toLowerCase(), out = [];
    (games || []).forEach(function(j){
      try{
        if(!j || j.rules !== 'chess' || j.rated === false) return;
        var sp = speedOf(j); if(!sp) return;
        var w = j.white || {}, b = j.black || {}, color = null;
        if(String(w.username).toLowerCase() === low) color = 'white'; else if(String(b.username).toLowerCase() === low) color = 'black';
        if(!color) return;
        var me_ = j[color], r = String(me_.result || ''), res = r === 'win' ? 1 : (LOSS[r] ? 0 : 0.5);
        var end = (+j.end_time || 0) * 1000 || pgnTime(j.pgn, 'EndDate', 'EndTime'), start = pgnTime(j.pgn, 'Date', 'StartTime');
        if(start && end && start > end) start = 0;
        out.push({color:color, res:res, speed:sp, status:res === 0 ? LOSS[r] : '', start:start || end, end:end || start, hasStart:!!start, diff:0,
          fam:family(j.eco) || family(pgnTag(j.pgn, 'ECOUrl'))});
      }catch(e){}
    });
    return out;
  }
  function analyse(games, name){
    var g = normalise(games, name).sort(function(a, b){ return b.end - a.end; }).slice(0, MAXG), R = window.ImproveLichess.analyseNorm(g);     // the newest 300
    R.site = 'Chess.com';
    if(R.speeds) Object.keys(R.speeds).forEach(function(k){ R.speeds[k].diff = 0; });
    return R;
  }

  // ---- reading the games ----------------------------------------------------------------------------------------------
  function getJson(url, retry){
    return fetch(url, {headers:{Accept:'application/json'}}).then(function(r){
      if(r.status === 404) throw new Error('notfound');
      if(r.status === 429){ if(retry) throw new Error('busy'); return new Promise(function(ok){ setTimeout(ok, 2500); }).then(function(){ return getJson(url, true); }); }
      if(!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }
  async function fetchGames(user, onProgress){
    var list = await getJson(API + encodeURIComponent(user.toLowerCase()) + '/games/archives'), urls = (list && list.archives || []).slice().reverse(), all = [], got = 0;
    for(var i = 0; i < urls.length && i < MAXMONTHS && got < MAXG && (i < MINMONTHS || got < 300); i++){
      var m = await getJson(urls[i]);                                                        // one at a time on purpose
      var g = (m && m.games) || []; all = all.concat(g); got = normalise(all, user).length;
      if(onProgress) onProgress(i + 1, got);
    }
    return all;
  }
  function explain(e){
    var m = String(e && e.message || e);
    if(m === 'notfound') return 'Chess.com has no player with that username, or the games are not public.';
    if(m === 'busy') return 'Chess.com is busy right now. Try again in a minute.';
    if(e instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Chess.com could not be reached from the browser.';
    return 'Could not read your games from Chess.com. Try again later.';
  }

  // ---- the page ---------------------------------------------------------------------------------------------------------
  var SITE = 'pawniac-gr-site', note = '<p class="hint">Pawniac is not affiliated with Chess.com. Your games are public, so only the username is needed. The report stays in this browser.</p>';
  function key(){ return 'pawniac-cc-' + (me() || ''); }
  function mountCC(body){
    var u = lsGet(key());
    body.innerHTML = '<div class="lg"></div>'; var box = body.firstChild;
    if(!u){
      box.innerHTML = '<div class="c"><h3>Know your openings and your habits</h3><p>Type your Chess.com username and I will read your rated standard games from the last 3 months to show your best and worst openings, your time controls, and whether fast chess or tilt may be holding you back.</p>' +
        '<div class="row"><input type="text" id="ccName" maxlength="40" placeholder="Chess.com username" autocomplete="off" style="padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--ink);font:inherit"><button id="ccGo">Read my games</button></div><p class="bad" id="ccErr"></p>' + note + '</div>';
      var go = function(){
        var v = box.querySelector('#ccName').value.trim();
        if(!/^[A-Za-z0-9_-]{2,40}$/.test(v)){ box.querySelector('#ccErr').textContent = 'That does not look like a Chess.com username.'; return; }
        lsSet(key(), v); mountCC(body);
      };
      box.querySelector('#ccGo').onclick = go; box.querySelector('#ccName').onkeydown = function(e){ if(e.key === 'Enter') go(); };
      return;
    }
    box.innerHTML = '<div class="c"><div class="row"><p>Showing <b>' + esc(u) + '</b> on Chess.com</p><button class="secondary" id="ccRe">Refresh</button><button class="secondary" id="ccOff">Change username</button></div></div><div id="ccOut"></div>' + note;
    var out = box.querySelector('#ccOut'), ck = 'pawniac-cc-rep-' + u.toLowerCase(), L = window.ImproveLichess;
    function show(R, at){
      out.onclick = function(e){ var b = e.target.closest && e.target.closest('[data-sp]'); if(b) L.sprintClick(b); };
      out.innerHTML = L.report(R) + '<p class="hint">Read ' + new Date(at).toLocaleString() + '. Chess.com updates its public data about twice a day, so very recent games may be missing. Press Refresh to read again.</p>';
      try{ var G = window.PawniacGamePuzzles; if(G && u){ if(!G.account()) G.connect('chesscom', u); var d = document.createElement('div'); d.className = 'c'; out.appendChild(d); G.mount(d, {compact:true}); } }catch(e){ console.error(e); }
    }
    function load(){
      out.innerHTML = '<div class="c"><p class="hint" id="ccProg">Reading your games...</p></div>';
      fetchGames(u, function(m, n){ var p = out.querySelector('#ccProg'); if(p) p.textContent = 'Reading your games... ' + n + ' found so far (' + m + (m === 1 ? ' month' : ' months') + ')'; })
        .then(function(games){ var R = analyse(games, u), at = Date.now(); lsSet(ck, JSON.stringify({at: at, R: R})); show(R, at); })
        .catch(function(e){ console.error(e); out.innerHTML = '<div class="c"><p class="bad">' + esc(explain(e)) + '</p></div>'; });
    }
    box.querySelector('#ccOff').onclick = function(){ lsDel(ck); lsDel(key()); mountCC(body); };
    box.querySelector('#ccRe').onclick = function(){ lsDel(ck); load(); };
    var saved = null; try{ saved = JSON.parse(lsGet(ck) || 'null'); }catch(e){}
    if(saved && saved.R && saved.at) show(saved.R, saved.at); else load();
  }
  var CSS = '.gr-sw{display:flex;gap:6px;margin-bottom:14px}.gr-sw button{padding:6px 16px;border-radius:999px}.gr-sw button.on{background:var(--accent);color:#fff;border-color:var(--accent)}';
  function mount(body){
    if(!document.getElementById('grCss')){ var st = document.createElement('style'); st.id = 'grCss'; st.textContent = CSS; document.head.appendChild(st); }
    var site = lsGet(SITE) === 'cc' ? 'cc' : 'li';
    body.innerHTML = '<div class="gr-sw"><button class="secondary' + (site === 'li' ? ' on' : '') + '" data-site="li">Lichess</button><button class="secondary' + (site === 'cc' ? ' on' : '') + '" data-site="cc">Chess.com</button></div><div id="grBody"></div>';
    body.querySelector('.gr-sw').onclick = function(e){ var b = e.target.closest('[data-site]'); if(!b) return; lsSet(SITE, b.getAttribute('data-site')); mount(body); };
    var inner = body.querySelector('#grBody');
    if(site === 'cc') mountCC(inner); else if(window.ImproveLichess) window.ImproveLichess.mount(inner);
  }
  window.ImproveGames = { mount: mount, normalise: normalise, analyse: analyse, family: family };
})();
