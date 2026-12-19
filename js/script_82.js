// Pawniac: every finished game settles for both players, even when the game was not the one on screen.
// Why: each player's rating is written by that player's own browser (the rules allow nothing else). A browser that is
// busy with a second game, or closed, never saw the first game end, so the winner gained rating and the loser lost none.
// Here: keep a short list of my recent games, and sweep it (at login and every minute) for finished games not yet settled.
(function(){
  'use strict';
  var KEY = 'hb:mygames', MAX = 8, done = {}, running = false;
  function me(){ try{ return ME && ME.username ? ME.username : null; }catch(e){ return null; } }

  // remember every game I enter
  var prevKset = window.kset;
  window.kset = function(key, value, shared){
    var r = prevKset.apply(this, arguments);
    if(key === 'hb:lastgame' && shared === false && value && value.gameId){
      (async function(){
        try{
          var l = (await kget(KEY, false)) || [];
          l = [value.gameId].concat(l.filter(function(x){ return x !== value.gameId; })).slice(0, MAX);
          await prevKset(KEY, l, false);
        }catch(e){}
      })();
    }
    return r;
  };

  async function recordStats(g, gid, side){
    if(g.statsApplied && g.statsApplied[me()]) return;
    var v = g.mode === 'team' ? 'team' : (g.variant === 'standard' ? 'std' : 'hb');
    var res = g.winner === 'draw' ? 'd' : (g.winner === side ? 'w' : 'l');
    await db.ref('hb/stats/' + me() + '/' + v).transaction(function(c){ c = c || {}; c.w = c.w || 0; c.l = c.l || 0; c.d = c.d || 0; c[res] += 1; return c; });
    await db.ref('hb/game/' + gid + '/statsApplied/' + me()).set(true);
  }

  async function sweep(){
    if(running || !me() || typeof kget !== 'function') return;
    running = true;
    try{
      var list = (await kget(KEY, false)) || [];
      for(var i = 0; i < list.length; i++){
        var id = list[i];
        if(done[id] || id === currentGameId) continue;              // the game on screen settles itself
        var g = await kget('hb:game:' + id, true);
        if(!g){ done[id] = true; continue; }
        var role = myRole(g); if(!role){ done[id] = true; continue; }
        if(g.status !== 'finished') continue;                        // still being played
        if(g.winner === 'abort'){ done[id] = true; continue; }
        g._gid = id;
        if(g.mode === 'random' || g.mode === 'team'){ try{ await settleMyRating(g); }catch(e){ console.error('settle', e); continue; } }
        try{ await recordStats(g, id, role.side); }catch(e){ console.error('stats', e); }
        try{ if(typeof window.pawniacRecordHistory === 'function') await window.pawniacRecordHistory(g, id); }catch(e){ console.error('history', e); }
        done[id] = true;
      }
    }catch(e){ console.error('sweep', e); }
    running = false;
  }

  var prevAfter = window.afterAuth;
  window.afterAuth = async function(){
    setTimeout(sweep, 1500);
    return prevAfter.apply(this, arguments);
  };
  setInterval(sweep, 60000);
  window.PawniacSettleSweep = sweep;
})();
