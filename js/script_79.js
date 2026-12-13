(function(){
  // Saves each finished bot game of a logged-in player:
  //   hb/botGame/<id>        the game itself (anyone with the link can open it)
  //   hb/botHist/<username>/<id>   a small row for the profile list
  // The newest KEEP games are kept per player; older ones are removed.
  var KEEP = 100;
  window.PawniacBotEnd = function(d, onSaved){
    try{
      if(!ME || !ME.username || !d || !d.mv || d.mv.length < 2) return;
      if(['std','hb','double','auction'].indexOf(d.v) < 0 || ['w','l','d'].indexOf(d.res) < 0) return;
      var u = ME.username, ts = serverNow(), id = shortId();
      var rec = {u:u, ts:ts, v:d.v, me:d.me === 'b' ? 'b' : 'w', sk:Math.max(0, Math.min(20, +d.sk || 0)), res:d.res,
                 mv:d.mv.slice(0, 400).join(' ')};
      if(d.v === 'double' && d.sd) rec.sd = String(d.sd).slice(0, 400);
      if(d.v === 'auction' && d.fen) rec.fen = String(d.fen).slice(0, 100);
      if(d.tc && d.tc[0] > 0) rec.tc = [Math.min(36000, Math.round(d.tc[0])), Math.min(600, Math.round(d.tc[1] || 0))];
      if(d.note) rec.note = String(d.note).slice(0, 80);
      var idx = {ts:ts, v:rec.v, me:rec.me, sk:rec.sk, res:rec.res};
      if(rec.tc) idx.tc = rec.tc;
      var up = {};
      up['botGame/' + id] = rec;
      up['botHist/' + u + '/' + id] = idx;
      save(up, id, u, ts, rec, idx, 0).then(function(fid){ try{ if(onSaved) onSaved(fid); }catch(e){} return prune(u); }).catch(function(e){ console.error('bot game not saved', e); });
    }catch(e){ console.error(e); }
  };
  // short readable id for the link, e.g. /botgame/k3x9p2q/ (letters and digits, no look-alikes)
  function shortId(){
    var c = 'abcdefghjkmnpqrstuvwxyz23456789', o = '';
    for(var i = 0; i < 7; i++) o += c.charAt(Math.floor(Math.random() * c.length));
    return o;
  }
  // a taken id is refused by the rules (create only): try a new id, up to 4 times
  async function save(up, id, u, ts, rec, idx, n){
    try{ await db.ref('hb').update(up); return id; }
    catch(e){
      if(n >= 3) throw e;
      var nid = shortId(), nu = {};
      nu['botGame/' + nid] = rec;
      nu['botHist/' + u + '/' + nid] = idx;
      return save(nu, nid, u, ts, rec, idx, n + 1);
    }
  }
  async function prune(u){
    var snap = await db.ref('hb/botHist/' + u).orderByChild('ts').once('value'), all = [];
    snap.forEach(function(c){ all.push({id:c.key, ts:(c.val() || {}).ts || 0}); });
    if(all.length <= KEEP) return;
    all.sort(function(a, b){ return a.ts - b.ts; });
    var up = {};
    all.slice(0, all.length - KEEP).forEach(function(x){ up['botGame/' + x.id] = null; up['botHist/' + u + '/' + x.id] = null; });
    await db.ref('hb').update(up);
  }
})();
