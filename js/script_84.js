// Usage counters, read by admins only (see script_85.js, the Dashboard).
//   hb/usage/<user>      {first, last, m, an, days}   m = active minutes, an = games analysed, days = active days
//   hb/usageDay/<user>/<YYYY-MM-DD>   {m, a}           the same per day (UTC)
//   hb/usage/<user>/{src, g1, cs}   written once: where the player came from, first game started, Check-Up started
//   hb/featDay/<day>/<feature>      how many times each page or game kind was opened that day, all players together
//   hb/waitDay/<day>/<time control>/<UTC hour>   {n, s}   matches found by quick match and the seconds they waited
// A minute counts only while the tab is visible AND the player clicked, typed, scrolled or moved in the last minute,
// and only in one tab at a time. Nothing is counted before this shipped.
(function(){
  'use strict';
  var TICK = 15000, ACTIVE = 60000, LEAD = 'pawniac-usage-lead', lastAct = Date.now(), acc = 0, id = Math.random().toString(36).slice(2), dayKnown = null, firstKnown = null, busy = false, pend = {m:0, a:0};
  ['pointerdown', 'keydown', 'touchstart', 'wheel', 'mousemove'].forEach(function(ev){ window.addEventListener(ev, function(){ lastAct = Date.now(); }, {passive:true, capture:true}); });
  function me(){ try{ return ME && ME.username ? ME.username : null; }catch(e){ return null; } }
  function now(){ try{ return serverNow(); }catch(e){ return Date.now(); } }
  function dayKey(){ return new Date(now()).toISOString().slice(0, 10); }
  function leader(){
    try{
      var x = JSON.parse(localStorage.getItem(LEAD) || 'null'), t = Date.now();
      if(x && x.id !== id && t - x.t < 2 * TICK + 2000) return false;
      localStorage.setItem(LEAD, JSON.stringify({id:id, t:t})); return true;
    }catch(e){ return true; }
  }
  async function flush(){
    var u = me(); if(!u || busy || (!pend.m && !pend.a)) return;
    busy = true;
    var m = pend.m, a = pend.a; pend = {m:0, a:0};
    try{
      var TS = firebase.database.ServerValue.TIMESTAMP, INC = firebase.database.ServerValue.increment, dk = dayKey(), up = {};
      if(firstKnown !== u){ var f = await db.ref('hb/usage/' + u + '/first').once('value'); if(!f.exists()) up['usage/' + u + '/first'] = TS; firstKnown = u; }
      if(dayKnown !== u + dk){ var d = await db.ref('hb/usageDay/' + u + '/' + dk).once('value'); if(!d.exists()) up['usage/' + u + '/days'] = INC(1); dayKnown = u + dk; }
      up['usage/' + u + '/last'] = TS;
      if(m){ up['usage/' + u + '/m'] = INC(m); up['usageDay/' + u + '/' + dk + '/m'] = INC(m); }
      if(a){ up['usage/' + u + '/an'] = INC(a); up['usageDay/' + u + '/' + dk + '/a'] = INC(a); }
      await db.ref('hb').update(up);
    }catch(e){
      console.error('usage counter failed', e);
      pend.m += m; pend.a += a; if(pend.m > 4) pend.m = 4; if(pend.a > 4) pend.a = 4;       // retry later, never a big burst
      dayKnown = null;
    }finally{ busy = false; }
  }
  setInterval(function(){
    if(!me() || document.visibilityState !== 'visible' || Date.now() - lastAct > ACTIVE || !leader()) return;
    acc += TICK;
    if(acc >= 60000){ acc -= 60000; pend.m += 1; }
    if(pend.m) flush();
  }, TICK);

  // ---- first visit: where did the player come from (kept in this browser until they sign up) ----
  var FT = 'pawniac-ft';
  try{
    if(!localStorage.getItem(FT)){
      var host = '', q = new URLSearchParams(location.search), ref = document.referrer || '';
      try{ host = new URL(ref).hostname.replace(/^www\./, '').toLowerCase(); }catch(e){}
      if(host === location.hostname.replace(/^www\./, '').toLowerCase()) host = '';
      localStorage.setItem(FT, JSON.stringify({r: (host || 'direct').slice(0, 40), u: String(q.get('utm_source') || '').toLowerCase().replace(/[^a-z0-9_.\- ]/g, '').slice(0, 40)}));
    }
  }catch(e){}
  var srcDone = null;
  async function source(u){
    if(srcDone === u) return; srcDone = u;
    try{
      var key = 'pawniac-src-' + u; if(localStorage.getItem(key)) return;
      var ft = JSON.parse(localStorage.getItem(FT) || 'null'); if(!ft) return;
      var j = (await db.ref('hb/profile/' + u + '/joined').once('value')).val();
      if(typeof j === 'number' && now() - j < 3 * 86400000){
        var ex = await db.ref('hb/usage/' + u + '/src').once('value');
        if(!ex.exists()){ var o = {r: ft.r}; if(ft.u) o.u = ft.u; await db.ref('hb/usage/' + u + '/src').set(o); }
      }
      localStorage.setItem(key, '1');
    }catch(e){ srcDone = null; }
  }
  // ---- markers written once per player ----
  var marked = {};
  async function mark(k){
    var u = me(); if(!u || marked[u + k]) return; marked[u + k] = 1;
    try{
      var key = 'pawniac-mk-' + k + '-' + u; if(localStorage.getItem(key)) return;
      var r = db.ref('hb/usage/' + u + '/' + k), ex = await r.once('value');
      if(!ex.exists()) await r.set(firebase.database.ServerValue.TIMESTAMP);
      localStorage.setItem(key, '1');
    }catch(e){ marked[u + k] = 0; }
  }
  // ---- feature use: counted here, sent about once a minute ----
  var SCREENS = {lobby:1, leaderboard:1, bot:1, watch:1, quiz:1, puzzle:1, predict:1, minigames:1, analyze:1, achievements:1, improve:1}, fp = {}, lastScr = null, seenGame = {};
  function feat(k){ fp[k] = (fp[k] || 0) + 1; }
  async function sendFeat(){
    if(!me()) return;
    var keys = Object.keys(fp); if(!keys.length) return;
    var p = fp, up = {}, dk = dayKey(); fp = {};
    keys.forEach(function(k){ up['featDay/' + dk + '/' + k] = firebase.database.ServerValue.increment(Math.min(p[k], 50)); });
    try{ await db.ref('hb').update(up); }catch(e){ console.error('feature counter failed', e); }
  }
  setInterval(sendFeat, 60000);
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'hidden') sendFeat(); });
  var prevShow = window.showScreen;
  if(typeof prevShow === 'function') window.showScreen = function(n){
    var r = prevShow.apply(this, arguments);
    try{ if(n !== lastScr && SCREENS[n]) feat(n); lastScr = n; }catch(e){}
    return r;
  };
  async function gameStarted(code){
    var u = me(); if(!u || seenGame[code]) return; seenGame[code] = 1;
    try{
      var g = (await db.ref('hb/game/' + code).once('value')).val(); if(!g) return;
      var st = g.status, n = g.moveLog ? Object.keys(g.moveLog).length : 0;
      if(st === 'finished' || st === 'aborted' || n > 2) return;
      if(g.mode !== 'team' && !(g.seats && (g.seats.white === u || g.seats.black === u))) return;
      var k = g.mode === 'team' ? 'team' : (g.variant === 'auction' ? 'auction' : g.variant === 'double' ? 'double' : g.variant === 'standard' ? 'standard' : 'hb');
      feat('g_' + k); mark('g1');
    }catch(e){}
  }
  var prevEnter = window.enterGameScreen;
  if(typeof prevEnter === 'function') window.enterGameScreen = function(code){
    var r = prevEnter.apply(this, arguments);
    try{ gameStarted(String(code)); }catch(e){}
    return r;
  };
  // ---- how long a quick match search took, counted by the player who finds the match ----
  async function waited(tc, ms){
    var u = me(); if(!u || typeof ms !== 'number' || !(ms >= 0) || ms > 120000) return;
    try{
      var d = new Date(now()), k = String(tc || 'none').replace(/[.#$\[\]\/]/g, '_').slice(0, 12), INC = firebase.database.ServerValue.increment, base = 'waitDay/' + d.toISOString().slice(0, 10) + '/' + k + '/' + d.getUTCHours();
      var up = {}; up[base + '/n'] = INC(1); up[base + '/s'] = INC(Math.round(ms / 1000));
      await db.ref('hb').update(up);
    }catch(e){ console.error('wait counter failed', e); }
  }
  // ---- device, browser and rough location: written once per device a month, read by admins only (hb/envStat/<user>/<device>) ----
  var SOUTH = /America\/(Sao_Paulo|Argentina|Buenos_Aires|Bogota|Lima|Santiago|Caracas|La_Paz|Montevideo|Asuncion|Guayaquil|Guyana|Cayenne|Paramaribo|Cordoba|Manaus|Bahia|Fortaleza|Recife)/;
  function envNow(){
    var ua = navigator.userAgent || '', tp = navigator.maxTouchPoints || 0, d;
    if(/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && tp > 1) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) d = 'tablet';
    else if(/Mobi|iPhone|iPod|Android/i.test(ua)) d = 'mobile';
    else d = 'desktop';
    var b = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other';
    var o = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'ChromeOS' : /Macintosh/.test(ua) ? (tp > 1 ? 'iOS' : 'macOS') : /Linux/.test(ua) ? 'Linux' : 'Other';
    var tz = ''; try{ tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; }catch(e){}
    var ct = /^Africa\//.test(tz) ? 'Africa' : /^(Asia)\//.test(tz) ? 'Asia' : /^Europe\//.test(tz) ? 'Europe' : /^(Australia|Pacific)\//.test(tz) ? 'Oceania' : /^America\//.test(tz) ? (SOUTH.test(tz) ? 'South America' : 'North America') : /^Antarctica\//.test(tz) ? 'Antarctica' : /^(Atlantic|Indian)\//.test(tz) ? (/Reykjavik|Azores|Madeira|Canary|Faroe/.test(tz) ? 'Europe' : 'Africa') : 'Unknown';
    var c = ''; try{ var m = /[-_]([A-Za-z]{2})$/.exec(navigator.language || ''); if(m) c = m[1].toUpperCase(); }catch(e){}
    return {d:d, b:b, o:o, ct:ct, c:c};
  }
  var envDone = null;
  async function envStat(u){
    if(envDone === u) return; envDone = u;
    try{
      var e = envNow(), key = 'pawniac-env-' + u + '-' + e.d, last = Number(localStorage.getItem(key) || 0);
      if(last && now() - last < 30 * 86400000) return;
      var up = {b:e.b, o:e.o, ct:e.ct, t:firebase.database.ServerValue.TIMESTAMP};
      if(e.c) up.c = e.c;
      else { try{ var f = (await db.ref('hb/country/' + u).once('value')).val(); if(typeof f === 'string' && /^[A-Z][A-Z]$/.test(f)) up.c = f; }catch(x){} }
      await db.ref('hb/envStat/' + u + '/' + e.d).set(up);
      localStorage.setItem(key, String(now()));
    }catch(err){ envDone = null; }
  }
  setInterval(function(){ var u = me(); if(u) source(u); }, 20000);
  setInterval(function(){ var u = me(); if(u) envStat(u); }, 25000);
  window.pawniacUsage = {
    analysed: function(){ pend.a += 1; flush(); },
    game: function(kind){ feat('g_' + kind); mark('g1'); },
    checkup: function(){ mark('cs'); },
    wait: waited
  };
})();
