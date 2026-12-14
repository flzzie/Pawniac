// Faster page changes: remembers public Firebase reads for a minute, so going back to a page (or opening a profile
// you just looked at) draws straight away instead of asking the database again. It also starts loading a page's data
// when you point at its link, so the data is often there by the time you click.
//
// Only read-only, public, "nobody is waiting on the exact number" data is remembered:
//   the leaderboard lists, and other players' profile / stats / title / country / avatar entries.
// (Account entries are left out: sign-up and delete-account check them and must always see the real answer.)
// Never remembered: your own entries, games, anything with a rating that a game depends on, or any listener (on).
// Anything written through the site clears the matching entries at once.
(function(){
  'use strict';
  var Ref = window.firebase && firebase.database && firebase.database.Reference;
  if(!Ref || !Ref.prototype || typeof Ref.prototype.once !== 'function') return;     // unknown SDK: change nothing
  var TTL = 60 * 1000, MAX = 200;
  var LISTS = {'hb/leaderboard':1, 'hb/leaderboardStd':1, 'hb/leaderboardAuc':1, 'hb/leaderboardDbl':1};
  var PER_USER = {profile:1, stats:1, ktLeaderboard:1, titles:1, country:1, avatar:1};
  var cache = {};     // path -> {t, p}
  var size = 0;

  function pathOf(ref){
    try{ return decodeURIComponent(String(ref.toString()).replace(/^https?:\/\/[^\/]+\/?/, '').replace(/\/+$/, '')); }
    catch(e){ return null; }
  }
  function me(){ try{ return (typeof ME !== 'undefined' && ME && ME.username) ? ME.username : null; }catch(e){ return null; } }
  function cacheable(p){
    if(!p) return false;
    if(LISTS[p]) return true;
    var s = p.split('/');
    return s.length === 3 && s[0] === 'hb' && PER_USER[s[1]] === 1 && s[2] !== me();
  }
  function drop(p){
    if(!p){ cache = {}; size = 0; return; }
    Object.keys(cache).forEach(function(k){
      if(k === p || k.indexOf(p + '/') === 0 || p.indexOf(k + '/') === 0){ delete cache[k]; size--; }
    });
  }

  var realOnce = Ref.prototype.once;
  Ref.prototype.once = function(ev){
    // only the plain promise form: ref.once('value')
    if(arguments.length !== 1 || ev !== 'value') return realOnce.apply(this, arguments);
    var p = pathOf(this);
    if(!cacheable(p)) return realOnce.apply(this, arguments);
    var hit = cache[p], now = Date.now();
    if(hit && now - hit.t < TTL) return hit.p;
    if(size >= MAX){ cache = {}; size = 0; }
    var pr = realOnce.apply(this, arguments);
    if(!hit) size++;
    cache[p] = {t: now, p: pr};
    pr.catch(function(){ if(cache[p] && cache[p].p === pr){ delete cache[p]; size--; } });   // a failed read is never kept
    return pr;
  };

  // writes through the site clear what they touch
  ['set', 'update', 'remove', 'push', 'transaction'].forEach(function(m){
    var real = Ref.prototype[m];
    if(typeof real !== 'function') return;
    Ref.prototype[m] = function(){
      try{ drop(pathOf(this)); }catch(e){ drop(null); }
      var r = real.apply(this, arguments);
      try{ if(r && typeof r.then === 'function') r.then(function(){ try{ drop(pathOf(this)); }catch(e){} }.bind(this), function(){}); }catch(e){}
      return r;
    };
  });
  // someone else's write to the same data is picked up when the minute is over, or on a reload

  // ---------- start loading when you point at a link ----------
  function warm(path){ try{ db.ref(path).once('value').catch(function(){}); }catch(e){} }
  var timer = null, lastEl = null;
  function aim(el){
    if(!el || el === lastEl || typeof db === 'undefined') return;
    lastEl = el;
    var nav = el.closest && el.closest('[data-nav="leaderboard"]');
    if(nav){ warm('hb/leaderboard'); warm('hb/leaderboardStd'); return; }
    var u = el.closest && el.closest('[data-user]');
    if(u && u.dataset.user && /^[A-Za-z0-9_]{3,20}$/.test(u.dataset.user)){
      var n = u.dataset.user;
      if(n === me()) return;
      ['profile', 'stats', 'ktLeaderboard'].forEach(function(k){ warm('hb/' + k + '/' + n); });
    }
  }
  function start(e){
    clearTimeout(timer);
    var el = e.target;
    timer = setTimeout(function(){ aim(el); }, e.type === 'touchstart' ? 0 : 150);   // a short hover, so moving across a list loads nothing
  }
  function stop(){ clearTimeout(timer); lastEl = null; }
  document.addEventListener('pointerover', start, {passive: true});
  document.addEventListener('pointerout', stop, {passive: true});
  document.addEventListener('touchstart', start, {passive: true});
})();
