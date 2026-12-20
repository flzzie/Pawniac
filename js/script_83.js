// Pawniac Improve: "My games", a report from your Lichess games (openings, fast chess, how losses end, tilt).
// - Connects with Lichess login (OAuth2 with PKCE, NO permissions asked). The login token is used once to read your Lichess
//   username and is then revoked and thrown away. The username and the finished report are kept on this device (localStorage)
//   and in your own Pawniac record (hb/lab/lichess/<you>) so they follow you to other devices. Disconnect deletes both.
// - Your games are public on Lichess, so they are read with the username only: the last 300 rated standard games.
// - Only the finished report is saved to Pawniac, never a token or anything private.
// The rules live in analyse() (pure, no browser needed) so they can be tested.
(function(){
  'use strict';
  var LI = 'https://lichess.org', MAXG = 300, MIN_GAMES = 30, MIN_OPEN = 15, MIN_LOSS = 10, FAST_SHARE = 0.4, TIME_SHARE = 0.3, TILT_STREAK = 3, TILT_GAP = 40000, TILT_MIN = 3, MIN_SPEED = 3;
  var SS_STATE = 'pawniac-li-state', SS_VER = 'pawniac-li-verifier', SS_TAB = 'pawniac-li-tab', SS_ERR = 'pawniac-li-error', LS_PENDING = 'pawniac-li-pending', SS_RED = 'pawniac-li-redirect';
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function me(){ try{ return ME && ME.username ? ME.username : null; }catch(e){ return null; } }
  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
  function lsDel(k){ try{ localStorage.removeItem(k); }catch(e){} }
  function ssGet(k){ try{ return sessionStorage.getItem(k); }catch(e){ return null; } }
  function ssSet(k, v){ try{ sessionStorage.setItem(k, v); }catch(e){} }
  function ssDel(k){ try{ sessionStorage.removeItem(k); }catch(e){} }
  function pct(x){ return Math.round(x * 100) + '%'; }
  function signed(n){ return (n > 0 ? '+' : '') + n; }
  var SPEED_NAME = {ultraBullet:'Bullet', bullet:'Bullet', blitz:'Blitz', rapid:'Rapid', classical:'Classical'};
  function fast(sp){ return sp === 'bullet' || sp === 'ultraBullet'; }

  // ---- the rules ----------------------------------------------------------------------------------------------------
  // games: Lichess game objects (newest first or any order). name: the player's Lichess username.
  function normalise(games, name){
    var low = String(name || '').toLowerCase(), out = [];
    (games || []).forEach(function(j){
      try{
        if(!j || j.variant !== 'standard' || !j.rated) return;
        var w = j.players && j.players.white, b = j.players && j.players.black, color = null;
        if(w && w.user && String(w.user.name).toLowerCase() === low) color = 'white';
        else if(b && b.user && String(b.user.name).toLowerCase() === low) color = 'black';
        if(!color) return;
        var res = !j.winner ? 0.5 : (j.winner === color ? 1 : 0);
        out.push({color:color, res:res, hasStart:true, speed:j.speed, status:j.status, start:+j.createdAt || 0, end:+j.lastMoveAt || +j.createdAt || 0,
          diff:+((j.players[color] || {}).ratingDiff) || 0, fam:j.opening && j.opening.name ? String(j.opening.name).split(':')[0].trim() : null});
      }catch(e){}
    });
    return out.sort(function(a, b){ return a.start - b.start; });
  }
  function analyse(games, name){ return analyseNorm(normalise(games, name)); }
  // g: normalised games (any site). Fields: color, res, speed, status, start, end, diff, fam, hasStart
  function analyseNorm(g){
    g = g.slice().sort(function(a, b){ return a.end - b.end; });
    var R = {n:g.length};
    if(g.length < MIN_GAMES){ R.few = true; return R; }
    R.from = g[0].start; R.to = g[g.length - 1].end;
    // by speed
    R.speeds = {}; g.forEach(function(x){ var k = SPEED_NAME[x.speed] || 'Other', s = R.speeds[k] || (R.speeds[k] = {n:0, diff:0}); s.n++; s.diff += x.diff; });
    // 1. openings, per colour
    R.open = {};
    ['white', 'black'].forEach(function(col){
      var by = {};
      g.forEach(function(x){ if(x.color !== col || !x.fam) return; var o = by[x.fam] || (by[x.fam] = {name:x.fam, n:0, pts:0}); o.n++; o.pts += x.res; });
      var list = Object.keys(by).map(function(k){ var o = by[k]; o.score = o.pts / o.n; return o; }).filter(function(o){ return o.n >= MIN_OPEN; }).sort(function(a, b){ return b.score - a.score; });
      R.open[col] = list.length ? {best:list[0], worst:list.length > 1 ? list[list.length - 1] : null, count:list.length} : null;
    });
    // 2. too much fast chess
    var nf = g.filter(function(x){ return fast(x.speed); }).length;
    R.fastShare = nf / g.length; R.fastFlag = R.fastShare > FAST_SHARE;
    // 3. how losses end (blitz and slower only: running out of time is normal in bullet)
    var losses = g.filter(function(x){ return x.res === 0 && !fast(x.speed); }), L = {n:losses.length, mate:0, resign:0, time:0, left:0, other:0};
    losses.forEach(function(x){ if(x.status === 'mate') L.mate++; else if(x.status === 'resign') L.resign++; else if(x.status === 'outoftime') L.time++; else if(x.status === 'timeout') L.left++; else L.other++; });
    R.loss = L; R.timeFlag = L.n >= MIN_LOSS && L.time / L.n >= TIME_SHARE;
    // 4. tilt: a game that starts within 40 seconds after 3 or more losses in a row
    var streak = 0, tilt = 0, withStart = g.filter(function(x){ return x.hasStart !== false; }).length;
    if(withStart < g.length * 0.8) R.tiltNA = true;                          // no start times for most games: say so, do not guess
    for(var i = 0; i < g.length && !R.tiltNA; i++){
      if(i > 0 && streak >= TILT_STREAK && g[i].start - g[i - 1].end < TILT_GAP) tilt++;
      streak = g[i].res === 0 ? streak + 1 : 0;
    }
    R.tilt = tilt; R.tiltFlag = !R.tiltNA && tilt >= TILT_MIN;
    return R;
  }

  // ---- the page -----------------------------------------------------------------------------------------------------
  var CSS = '.lg{display:flex;flex-direction:column;gap:14px}.lg .c{border:1px solid var(--line);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:8px}' +
    '.lg h3{margin:0}.lg .k{color:var(--gold);font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}.lg .tip{background:var(--soft);border-radius:8px;width:fit-content;max-width:100%;padding:5px 10px;font-size:13px;line-height:1.35}' +
    '.lg .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.lg .chips{display:flex;gap:6px;flex-wrap:wrap}.lg .chips i{font-style:normal;font-size:12px;padding:3px 10px;border-radius:999px;border:1px solid var(--line)}' +
    '.lg p{margin:0}.lg .bad{color:#c0392b}' +
    '.lg .nn{height:64px;width:auto;max-width:140px;flex:none}.lg .lgo{width:24px;height:24px;margin-left:auto;opacity:.85}.lg .k{display:flex;align-items:center;gap:12px}.lg .ic{width:30px;height:30px;border-radius:10px;background:color-mix(in srgb,var(--gold) 16%,transparent);display:inline-flex;align-items:center;justify-content:center;flex:none}' +
    '.lg svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.lg .ic svg{stroke:var(--gold);width:17px;height:17px;min-height:17px;flex:none}' +
    '.lg .sp{margin:10px 0 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.lg .tip{display:flex;gap:8px;align-items:center;margin:8px 0 0}.lg .tip svg{flex:none;margin-top:2px;color:var(--gold)}.lg .chips i{display:inline-flex;align-items:center;gap:5px}.lg .chips i svg{width:13px;height:13px}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  function key(){ var u = me(); return u ? 'pawniac-li-' + u : null; }
  function connected(){ var k = key(); return k ? lsGet(k) : null; }
  function adopt(){ var p = lsGet(LS_PENDING), k = key(); if(p && k){ lsSet(k, p); lsDel(LS_PENDING); } }

  function openLine(col, o){
    if(!o) return '<p>As ' + col + ': no opening has ' + MIN_OPEN + ' games yet, so there is nothing reliable to say.</p>';
    var s = 'As ' + col + ' your strongest opening is <b>' + esc(o.best.name) + '</b> (' + pct(o.best.score) + ' in ' + o.best.n + ' games)';
    if(o.worst) s += ' and your weakest is <b>' + esc(o.worst.name) + '</b> (' + pct(o.worst.score) + ' in ' + o.worst.n + ' games).';
    else s += '. It is the only opening with ' + MIN_OPEN + ' games.';
    return '<p>' + s + '</p>';
  }
  // small line icons (inline SVG, they take the colour of the text)
  var ICONS = {
    games: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 3v18M3 12h18"/>',
    book: '<path d="M5 4h13a1 1 0 0 1 1 1v14H6a1 1 0 0 0-1 1z"/><path d="M5 20V4"/>',
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    glass: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
    tilt: '<path d="M3 17l6-6 4 4 8-9"/><path d="M15 6h6v6"/>'
  };
  function svg(n){ return '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; }
  var STK = {games:'games', book:'think', clock:'clock', flag:'lose', tilt:'tilt'};
  function kk(icon, text){ return '<div class="k"><img class="nn" src="/images/stickers/' + (STK[icon] || 'think') + '.png" alt="">' + text + '</div>'; }
  function tip(text){ return '<p class="tip">' + svg('bulb') + '<span>' + text + '</span></p>'; }
  var SPEED_ICON = {UltraBullet:'bolt', Bullet:'bolt', Blitz:'bolt', Rapid:'clock', Classical:'glass'};
  // a button that starts a 4-week Sprint in an Improve area (only after the Check-Up; asks before replacing a Sprint under way)
  function sprintOffer(area, label){
    return '<div class="sp"><button class="secondary" data-sp="' + esc(area) + '">' + esc(label) + ': start a ' + esc(area) + ' Sprint</button><span class="hint sp-msg"></span></div>';
  }
  async function sprintClick(btn){
    var area = btn.getAttribute('data-sp'), msg = btn.parentNode.querySelector('.sp-msg'), force = btn.getAttribute('data-force') === '1';
    msg.textContent = '';
    try{
      var r = await window.ImproveLab.startSprint(area, force);
      if(r.status === 'started') msg.textContent = ' Your ' + area + ' Sprint has started. Open the Record tab to train.';
      else if(r.status === 'same') msg.textContent = ' Your ' + area + ' Sprint is already running (day ' + r.days + ' of 28).';
      else if(r.status === 'nocheckup') msg.textContent = ' Do the Check-Up first (Record tab), then a Sprint can start here.';
      else if(r.status === 'confirm'){ btn.setAttribute('data-force', '1'); msg.textContent = ' You are on day ' + r.cur.days + ' of a ' + r.cur.area + ' Sprint. Press again to switch to ' + area + ' and start over.'; }
      else msg.textContent = ' Could not start it.';
      if(r.status !== 'confirm') btn.removeAttribute('data-force');
    }catch(e){ console.error(e); msg.textContent = ' Could not start it. Try again.'; }
  }
  // links this account to "Puzzles from my games" (once) and shows how it is going
  function gpNote(out, site, user){
    try{
      var G = window.PawniacGamePuzzles; if(!G || !out || !user) return;
      if(!G.account()) G.connect(site, user);
      var d = document.createElement('div'); d.className = 'c'; out.appendChild(d); G.mount(d, {compact:true});
    }catch(e){ console.error(e); }
  }
  function report(R){
    if(R.few) return '<div class="c"><h3>Not enough games yet</h3><p class="hint">I found ' + R.n + ' rated standard ' + (R.n === 1 ? 'game' : 'games') + ' on ' + (R.site || 'Lichess') + '. The report needs at least ' + MIN_GAMES + ' to say anything reliable.</p></div>';
    var d = function(t){ return new Date(t).toLocaleDateString(undefined, {month:'short', day:'numeric', year:'numeric'}); };
    var h = '<div class="c">' + kk('games', 'Your games') + '<p>' + R.n + ' rated games, ' + d(R.from) + ' to ' + d(R.to) + '.</p><div class="chips">' +
      Object.keys(R.speeds).map(function(k){ return '<i>' + svg(SPEED_ICON[k] || 'clock') + esc(k) + ' ' + R.speeds[k].n + '</i>'; }).join('') + '</div></div>';
    var weakOpen = !!((R.open.white && R.open.white.worst) || (R.open.black && R.open.black.worst));
    h += '<div class="c">' + kk('book', 'Openings') + openLine('White', R.open.white) + openLine('Black', R.open.black) + (weakOpen ? sprintOffer('Opening', 'Train your openings') : '') + '</div>';
    h += '<div class="c">' + kk('clock', 'Time control mix') + '<p>' + pct(R.fastShare) + ' of these ' + R.n + ' games are bullet.</p>';
    if(R.fastFlag){
      var parts = Object.keys(R.speeds).filter(function(k){ return R.speeds[k].n >= MIN_SPEED; }).map(function(k){ return esc(k) + ' ' + signed(R.speeds[k].diff) + ' (' + R.speeds[k].n + ' games)'; });
      h += tip('Slower games may help you practise calculation and positional thinking.') + (parts.length && R.site !== 'Chess.com' ? '<p class="hint">Rating change over these games: ' + parts.join(', ') + '.</p>' : '');
    }
    h += '</div>';
    var L = R.loss, cc = R.site === 'Chess.com', hs = h.length;     // Chess.com does not say how a loss ended in a way we can trust, so that card is Lichess only
    h += '<div class="c">' + kk('flag', 'How you lose (blitz and slower)');
    if(L.n < MIN_LOSS) h += '<p class="hint">Fewer than ' + MIN_LOSS + ' losses in blitz or slower games, not enough to say.</p>';
    else{
      h += '<p>Of your ' + L.n + ' losses: checkmate ' + pct(L.mate / L.n) + ', resigned ' + pct(L.resign / L.n) + ', out of time ' + pct(L.time / L.n) + ', left the game ' + pct(L.left / L.n) + (L.other ? ', other ' + pct(L.other / L.n) : '') + '.</p>';
      if(R.timeFlag) h += tip('Many of your losses are on time. Playing a little faster in the opening may help.') + sprintOffer('Calculation', 'Train calculation');
    }
    if(cc) h = h.slice(0, hs);
    h += (cc ? '' : '</div>') + '<div class="c">' + kk('tilt', 'Tilt');
    if(R.tiltNA) return h + '<p class="hint">Not available for these games: ' + esc(R.site || 'the site') + ' did not give start times for most of them.</p></div>';
    h += R.tiltFlag ? '<p>You started ' + R.tilt + ' games within seconds of losing ' + TILT_STREAK + ' or more in a row.</p>' + tip('A short break after a few losses may help.') : '<p class="hint">No tilt pattern found in these games.</p>';
    return h + '</div>';
  }

  function explain(e){
    var m = String(e && e.message || e);
    if(m === 'notfound') return 'Lichess does not know that username.';
    if(m === 'busy') return 'Lichess asked us to wait. Try again in a minute.';
    return 'Could not reach Lichess. Check your connection and try again.';
  }
  function fetchGames(user){
    var url = LI + '/api/games/user/' + encodeURIComponent(user) + '?max=' + MAXG + '&rated=true&perfType=ultraBullet,bullet,blitz,rapid,classical&opening=true&moves=false&sort=dateDesc';
    return fetch(url, {headers:{Accept:'application/x-ndjson'}}).then(function(r){
      if(r.status === 404) throw new Error('notfound');
      if(r.status === 429) throw new Error('busy');
      if(!r.ok) throw new Error('http ' + r.status);
      return r.text();
    }).then(function(t){ return t.split('\n').filter(Boolean).map(function(l){ try{ return JSON.parse(l); }catch(e){ return null; } }).filter(Boolean); });
  }

  // the saved report is also kept in Firebase (own record only) so it follows the player to other devices
  function fbGet(){ try{ return db.ref('hb/lab/lichess/' + me()).once('value').then(function(x){ return x.val(); }).catch(function(){ return null; }); }catch(e){ return Promise.resolve(null); } }
  function fbPut(li, at, R){ try{ var j = JSON.stringify(R); if(j.length <= 12000) db.ref('hb/lab/lichess/' + me()).set({li: li, at: at, r: j}).catch(function(e){ console.error(e); }); }catch(e){} }
  function fbDel(){ try{ db.ref('hb/lab/lichess/' + me()).remove().catch(function(){}); }catch(e){} }

  var busy = false;
  function mount(body){
    adopt();
    if(busy){ body.innerHTML = '<div class="lg"><div class="c"><p class="hint">Finishing the Lichess login...</p></div></div>'; return; }
    var u = connected(), err = ssGet(SS_ERR); ssDel(SS_ERR);
    body.innerHTML = '<div class="lg"></div>'; var box = body.firstChild;
    if(!u && !body._fbTried && me()){
      body._fbTried = true;
      fbGet().then(function(v){ if(v && v.li){ lsSet(key(), v.li); } mount(body); });
      return;
    }
    if(!u){
      box.innerHTML = '<div class="c">' + kk('games', 'My games') + '<h3>Know your openings and your habits</h3>' +
        '<p>Connect your Lichess account and I will read your last ' + MAXG + ' rated games to show your best and worst openings, how you lose, and whether fast chess or tilt may be holding you back.</p>' +
        '<p class="hint">Lichess will only ask you to confirm who you are. Pawniac gets no other access and cannot play or post anything. Your games are public, so nothing private is read. The finished report is saved to your Pawniac account so you see it on any device. Disconnect deletes it.</p>' +
        (err ? '<p class="bad">' + esc(err) + '</p>' : '') + '<div class="row"><button id="lgGo">Connect Lichess</button></div></div>';
      box.querySelector('#lgGo').onclick = login;
      return;
    }
    box.innerHTML = '<div class="c"><div class="row"><p>Connected as <b>' + esc(u) + '</b></p><button class="secondary" id="lgRe">Refresh</button><button class="secondary" id="lgOff">Disconnect</button></div></div><div id="lgOut"><div class="c"><p class="hint">Reading your games from Lichess...</p></div></div>';
    var out = box.querySelector('#lgOut'), ck = 'pawniac-li-rep-' + u;
    function show(R, at){ out.onclick = function(e){ var b = e.target.closest && e.target.closest('[data-sp]'); if(b) sprintClick(b); }; out.innerHTML = report(R) + '<p class="hint">Read ' + new Date(at).toLocaleString() + '. Press Refresh to read your games again.</p>';  gpNote(out, 'lichess', u); }
    function load(){
      out.innerHTML = '<div class="c"><p class="hint">Reading your games...</p></div>';
      fetchGames(u).then(function(games){ var R = analyse(games, u), at = Date.now(); lsSet(ck, JSON.stringify({at: at, R: R})); fbPut(u, at, R); show(R, at); })
        .catch(function(e){ console.error(e); out.innerHTML = '<div class="c"><p class="bad">' + esc(explain(e)) + '</p></div>'; });
    }
    box.querySelector('#lgOff').onclick = function(){ lsDel(ck); lsDel(key()); fbDel(); mount(body); };
    box.querySelector('#lgRe').onclick = function(){ lsDel(ck); load(); };
    var saved = null; try{ saved = JSON.parse(lsGet(ck) || 'null'); }catch(e){}
    if(saved && saved.R && saved.at) show(saved.R, saved.at);
    else fbGet().then(function(v){
      var R = null; try{ if(v && v.li === u && v.r) R = JSON.parse(v.r); }catch(e){}
      if(R){ lsSet(ck, JSON.stringify({at: v.at, R: R})); show(R, v.at); } else load();
    });
  }

  // ---- login (OAuth2 + PKCE, no scopes) -----------------------------------------------------------------------------
  function b64url(buf){ var s = ''; new Uint8Array(buf).forEach(function(b){ s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function rand(n){ var a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a.buffer); }
  function redirectUri(){ return location.origin + '/'; }
  function login(){
    try{
      var ver = rand(48), state = rand(16);
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver)).then(function(h){
        ssSet(SS_VER, ver); ssSet(SS_STATE, state); ssSet(SS_RED, redirectUri());
        location.href = LI + '/oauth?response_type=code&client_id=' + encodeURIComponent(location.hostname) + '&redirect_uri=' + encodeURIComponent(redirectUri()) +
          '&code_challenge_method=S256&code_challenge=' + b64url(h) + '&state=' + state;
      }).catch(function(){ alert('Could not start the Lichess login in this browser.'); });
    }catch(e){ alert('Could not start the Lichess login in this browser.'); }
  }
  (function handleReturn(){
    try{
      // read the answer by hand, so it works however Lichess glues "?code=..." onto the address
      var qs = location.search, pick = function(k){ var m = new RegExp('[?&]' + k + '=([^&#]*)').exec(qs); try{ return m ? decodeURIComponent(m[1]) : null; }catch(e){ return m ? m[1] : null; } };
      var st = pick('state'); if(!st) return;
      var saved = ssGet(SS_STATE), code = pick('code'), ver = ssGet(SS_VER), denied = pick('error'), red = ssGet(SS_RED) || redirectUri();
      if(!saved || saved !== st) return;                  // not our login (for example the Discord one)
      ssDel(SS_STATE); ssDel(SS_VER); ssDel(SS_RED);
      history.replaceState(null, '', '/improve/'); ssSet(SS_TAB, '1');           // back to Improve, on the My games tab
      if(denied || !code){ ssSet(SS_ERR, 'The Lichess login was cancelled.'); return; }
      var tok = null; busy = true;
      fetch(LI + '/api/token', {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:new URLSearchParams({grant_type:'authorization_code', code:code, code_verifier:ver, redirect_uri:red, client_id:location.hostname})})
        .then(function(r){ if(!r.ok) throw new Error('token'); return r.json(); })
        .then(function(j){ tok = j.access_token; return fetch(LI + '/api/account', {headers:{Authorization:'Bearer ' + tok}}); })
        .then(function(r){ if(!r.ok) throw new Error('account'); return r.json(); })
        .then(function(a){
          lsSet(LS_PENDING, a.username || a.id);
          fetch(LI + '/api/token', {method:'DELETE', headers:{Authorization:'Bearer ' + tok}}).catch(function(){});      // the token is not needed again
          busy = false; var el = document.querySelector('#hbBody .lg'); if(el && me()) mount(el.parentNode);
        })
        .catch(function(e){ console.error(e); busy = false; ssSet(SS_ERR, 'The Lichess login did not finish. Please try again.'); var el = document.querySelector('#hbBody .lg'); if(el && me()) mount(el.parentNode); });
    }catch(e){ console.error(e); }
  })();

  window.ImproveLichess = { mount: mount, tabFlag: function(){ var f = ssGet(SS_TAB); if(f) ssDel(SS_TAB); return !!f; }, analyse: analyse, analyseNorm: analyseNorm, report: report, sprintClick: sprintClick };
})();
