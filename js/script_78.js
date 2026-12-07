// Referral links: pawniac.fun/?ref=name. The link is remembered in this browser until the person signs up (the first link they used wins). When a brand new account
// (created in the last 2 days) signs in, it is recorded once under hb/referredBy/<username>. Only admins can read the list.
(function(){
  var K = 'pawniac-ref', DAY = 864e5;
  function ok(s){ return /^[a-z0-9_]{3,20}$/.test(String(s || '')); }
  try{
    var m = /[?&]ref=([^&#]*)/.exec(location.search);
    if(m){
      var by = decodeURIComponent(m[1]).trim().toLowerCase();
      if(ok(by)){
        var cur = null; try{ cur = JSON.parse(localStorage.getItem(K) || 'null'); }catch(e){}
        if(!cur || !ok(cur.by)) localStorage.setItem(K, JSON.stringify({by:by, ts:Date.now()}));
      }
    }
  }catch(e){}

  async function record(){
    var raw = null, c = null;
    try{ raw = localStorage.getItem(K); c = raw ? JSON.parse(raw) : null; }catch(e){ return; }
    if(!c) return;
    if(typeof ME === 'undefined' || !ME || !ME.username || typeof auth === 'undefined' || !auth.currentUser) return;
    var u = auth.currentUser, created = u.metadata && Date.parse(u.metadata.creationTime);
    if(!ok(c.by) || c.by === String(ME.username).toLowerCase() || !created || Date.now() - created > 2 * DAY){ try{ localStorage.removeItem(K); }catch(e){} return; }
    try{
      await db.ref('hb/referredBy/' + ME.username).set({by:c.by, ts:firebase.database.ServerValue.TIMESTAMP});
      localStorage.removeItem(K);
    }catch(e){ /* already recorded, or the rules are not published yet: try again next login */ }
  }

  var prev = window.afterAuth;
  window.afterAuth = function(){
    try{ record(); }catch(e){}
    return prev ? prev.apply(this, arguments) : undefined;
  };
})();
