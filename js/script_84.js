// Usage counters, read by admins only (see script_85.js, the Dashboard).
//   hb/usage/<user>      {first, last, m, an, days}   m = active minutes, an = games analysed, days = active days
//   hb/usageDay/<user>/<YYYY-MM-DD>   {m, a}           the same per day (UTC)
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
  window.pawniacUsage = { analysed: function(){ pend.a += 1; flush(); } };
})();
