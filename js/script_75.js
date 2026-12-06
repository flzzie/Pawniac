// Chessillion: a daily game. Seven open questions ("Name a chess opening"), 25 seconds each, typed answers.
// The rarer the answer, the more it scores: common 10, uncommon 25, rare 50, legendary 100 (max 700 a day).
// Data:  hb/rareRuns/<user>/<day>   = {pts, ts, a:{0..6:{t:text, k:answer key or '', p:points}}}   (written once, owner reads)
//        hb/rareDay/<day>/<user>    = points                                                        (public, today's board)
//        hb/rareBoard/<user>        = {points, days, streak, best, last}                            (public, all-time board)
//        hb/rareCrowd/<day>/<qid>/<key> = how many players gave that answer                         (public, +1 each)
(function(){
  'use strict';
  var BANK = window.PAWNIAC_RARE || [];
  var PTS = {c:10, u:30, r:60, x:100}, TIERS = {c:'Plankton', u:'Minnow', r:'Barracuda', x:'One in a Chessillion'}, ORDER = ['c', 'u', 'r', 'x'];
  var NQ = 7, SECS = 25;
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  // Chessillion is hidden for now: only staff (script_48 ADMINS) can see or open it. Delete isStaff() and its uses to open it to everyone.
  function isStaff(){ try{ return !!(window.pawniacIsAdmin && window.pawniacIsAdmin()); }catch(e){ return false; } }
  function loggedIn(){ return typeof ME !== 'undefined' && !!ME && !!ME.username; }
  function now(){ try{ return serverNow(); }catch(e){ return Date.now(); } }

  // ---------- matching ----------
  function norm(s){
    s = String(s || '').toLowerCase();
    try{ s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); }catch(e){}
    return s.replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^the /, '');
  }
  function slug(s){ return norm(s).replace(/ /g, '-').slice(0, 40); }
  function lev(a, b, max){
    if(Math.abs(a.length - b.length) > max) return max + 1;
    var p = [], i, j; for(j = 0; j <= b.length; j++) p[j] = j;
    for(i = 1; i <= a.length; i++){
      var c = [i], mn = i;
      for(j = 1; j <= b.length; j++){ c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if(c[j] < mn) mn = c[j]; }
      if(mn > max) return max + 1; p = c;
    }
    return p[b.length];
  }
  var cache = {};
  var PEOPLE = {wc:1, '2700':1, ind:1, wwc:1, usa:1, chn:1, strm:1, auth:1};
  function indexOf(q){
    if(cache[q.id]) return cache[q.id];
    var ix = {}, list = [];
    ORDER.forEach(function(t){
      (q[t] || []).forEach(function(a){
        var parts = a.split('|'), name = parts[0], rec = {name:name, key:slug(name), tier:t, pts:PTS[t]};
        parts.forEach(function(p){ var k = norm(p); if(k && !ix[k]){ ix[k] = rec; ix[k.replace(/ /g, '')] = ix[k.replace(/ /g, '')] || rec; } });
        list.push(rec);
      });
    });
    if(q.fide && window.PAWNIAC_FIDE){ addFide(q, ix, list); return cache[q.id] = {map:ix, list:list}; }
    if(q.fide) return {map:ix, list:list};         // player list not loaded yet: use what we have and do not remember it
    // people questions: a first name or a surname alone is enough (magnus, carlsen), unless two different people share it
    if(PEOPLE[q.id]){
      var seen = {};
      list.forEach(function(rec){
        norm(rec.name).split(' ').forEach(function(w){
          if(w.length < 3 || /\d/.test(w)) return;
          if(seen[w] && seen[w] !== rec) seen[w] = 'x'; else if(!seen[w]) seen[w] = rec;
        });
      });
      Object.keys(seen).forEach(function(w){ if(seen[w] !== 'x' && !ix[w]) ix[w] = seen[w]; });
    }
    return cache[q.id] = {map:ix, list:list};
  }
  // FIDE players: q.fide is 'GM' (every grandmaster) or a country code like 'IND'. Points come from rating (higher rated = more common = fewer points).
  // Typing the full name in either order works. Typing only a first name or only a surname works when it points at exactly one player in this question's list
  // (carlsen, magnus, hikaru), so common names like adam or alexander are not accepted on their own.
  function fideTier(r){ return r >= 2650 ? 'c' : r >= 2550 ? 'u' : r >= 2450 ? 'r' : 'x'; }
  function addFide(q, ix, list){
    var people = [];
    String(window.PAWNIAC_FIDE).split('\n').forEach(function(line){
      var f = line.split('|'); if(f.length < 4) return;
      if(q.fide === 'GM' ? f[2] !== 'GM' : f[1] !== q.fide) return;
      var raw = f[0], ci = raw.indexOf(','), first = '', last = raw;
      if(ci > 0){ last = raw.slice(0, ci); first = raw.slice(ci + 1); }
      var name = (first + ' ' + last).replace(/\s+/g, ' ').trim();
      var toks = norm(raw).split(' ').filter(function(t){ return t.length >= 3; });
      people.push({name:name, rating:parseInt(f[3], 10) || 0, orders:[norm(first + ' ' + last), norm(last + ' ' + first)], toks:toks});
    });
    var holders = {};
    people.forEach(function(P){ P.toks.forEach(function(t){ (holders[t] = holders[t] || []).push(P); }); });
    people.forEach(function(P){
      if(ix[P.orders[0]] || ix[P.orders[1]]) return;                         // a curated answer already covers this player
      var t = fideTier(P.rating), rec = {name:P.name, key:slug(P.name), tier:t, pts:PTS[t]};
      list.push(rec);
      P.orders.forEach(function(k){ if(k && !ix[k]){ ix[k] = rec; ix[k.replace(/ /g, '')] = ix[k.replace(/ /g, '')] || rec; } });
      P.toks.forEach(function(k){ if(holders[k].length === 1 && !ix[k]) ix[k] = rec; });
    });
  }
  // returns the answer record {name,key,tier,pts} or null
  function match(q, text){
    var n = norm(text); if(!n) return null;
    var ix = indexOf(q).map, cands = [n, n.replace(/ /g, ''), n.replace(/^1 /, ''), n.replace(/^1 /, '').replace(/ /g, '')];
    for(var i = 0; i < cands.length; i++) if(ix[cands[i]]) return ix[cands[i]];
    var c = n.replace(/ /g, ''), max = c.length >= 10 ? 2 : c.length >= 5 ? 1 : 0; if(!max) return null;
    var best = null, bd = max + 1, tie = false;
    Object.keys(ix).forEach(function(k){
      var d = lev(c, k.replace(/ /g, ''), max);
      if(d < bd){ bd = d; best = ix[k]; tie = false; } else if(d === bd && ix[k] !== best) tie = true;
    });
    return best && !tie && bd <= max ? best : null;
  }

  // ---------- the day's questions ----------
  function rng(seed){ var a = seed >>> 0; return function(){ a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function perm(n, cycle){ var r = rng(cycle * 7919 + 13), a = [], i; for(i = 0; i < n; i++) a.push(i); for(i = n - 1; i > 0; i--){ var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function dayNum(ms){ return Math.floor((ms + 19800000) / 86400000); }        // days are counted in India time
  function dayKey(num){ return new Date(num * 86400000).toISOString().slice(0, 10); }
  function pick(num){
    var N = BANK.length, out = [], used = {}, idx = num * NQ, guard = 0;
    while(out.length < Math.min(NQ, N) && guard++ < N * 4){
      var cycle = Math.floor(idx / N), q = perm(N, cycle)[idx % N]; idx++;
      if(!used[q]){ used[q] = 1; out.push(BANK[q]); }
    }
    return out;
  }
  function score(qs, answers){ return qs.map(function(q, i){ var m = match(q, answers[i]); return {t:answers[i] || '', rec:m, p:m ? m.pts : 0}; }); }

  window.PawniacRare = {norm:norm, match:match, pick:pick, score:score, dayNum:dayNum, dayKey:dayKey, PTS:PTS};

  // ---------- page ----------
  var css = '#screen-chessillion{--soft:#efe9db;--line:#e4ddcf;--muted:#5f5b52;--accent:#1f6f5c}[data-theme=dark] #screen-chessillion{--soft:#2c2a25;--line:#3a372f;--muted:#a39d8e;--accent:#52c4a4}' +
    '#screen-chessillion .rf-wrap{max-width:760px;margin:0 auto}#screen-chessillion h2{margin:0 0 6px}#screen-chessillion .rf-sub{color:var(--muted);margin:0 0 18px}' +
    '#screen-chessillion .rf-tabs,#screen-chessillion .rf-pills{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 16px}' +
    '#screen-chessillion .rf-tab{padding:9px 20px;border-radius:999px;background:transparent;color:inherit;border:1px solid var(--line);font-weight:600;cursor:pointer}#screen-chessillion .rf-tab.on{background:var(--accent);border-color:var(--accent);color:#fff}' +
    /* the ocean stage */
    '#screen-chessillion .rf-stage{position:relative;padding:6px 0 28px;color:#eaf6ff}' +
    '#screen-chessillion .rf-stage:before,#screen-chessillion .rf-stage:after{content:"";position:fixed;z-index:-1;left:0;right:0;bottom:-40px;height:140px;pointer-events:none;background:radial-gradient(circle at 12% 100%,rgba(255,255,255,.22) 0 5px,transparent 6px),radial-gradient(circle at 34% 100%,rgba(255,255,255,.16) 0 8px,transparent 9px),radial-gradient(circle at 58% 100%,rgba(255,255,255,.2) 0 4px,transparent 5px),radial-gradient(circle at 81% 100%,rgba(255,255,255,.14) 0 7px,transparent 8px);animation:rfUp 9s linear infinite}' +
    'html.cz-on #screen-chessillion{--soft:rgba(2,16,31,.5);--line:rgba(255,255,255,.2);--muted:#a9d6ee;--accent:#6fd3ff;color:#eaf6ff}html.cz-on header h1,html.cz-on header .sub,html.cz-on #pnFooter,html.cz-on #pnFooter .sep{color:#eaf6ff!important}html.cz-on header .sub,html.cz-on #pnFooter{opacity:.85}html.cz-on #pnFooter a{color:#8fe3ff!important}html.cz-on #screen-chessillion h2{color:#fff}html.cz-on #screen-chessillion .card{background:rgba(2,16,31,.55);color:#eaf6ff;border-color:rgba(255,255,255,.18)}html.cz-on #screen-chessillion .rf-tab.on{color:#04223a}' +
    '#screen-chessillion .rf-stage:before,#screen-chessillion .rf-stage:after{content:"";position:absolute;left:0;right:0;bottom:-40px;height:140px;pointer-events:none;background:radial-gradient(circle at 12% 100%,rgba(255,255,255,.22) 0 5px,transparent 6px),radial-gradient(circle at 34% 100%,rgba(255,255,255,.16) 0 8px,transparent 9px),radial-gradient(circle at 58% 100%,rgba(255,255,255,.2) 0 4px,transparent 5px),radial-gradient(circle at 81% 100%,rgba(255,255,255,.14) 0 7px,transparent 8px);animation:rfUp 9s linear infinite}' +
    '#screen-chessillion .rf-stage:after{animation-duration:14s;animation-delay:-5s;opacity:.7}@keyframes rfUp{from{transform:translateY(0)}to{transform:translateY(-420px)}}' +
    '#screen-chessillion .rf-stage>*{position:relative;z-index:1}' +
    '#screen-chessillion .rf-stage>.rf-drift{position:fixed;z-index:-1;bottom:-90px;width:84px;height:84px;color:#fff;opacity:.07;animation:rfPiece 26s linear infinite;pointer-events:none}@keyframes rfPiece{from{transform:translateY(0) rotate(-8deg)}to{transform:translateY(-760px) rotate(10deg)}}' +
    '#screen-chessillion .rf-stage>.rf-floor{position:fixed;z-index:-1;left:0;right:0;bottom:0;height:110px;pointer-events:none;background:repeating-conic-gradient(rgba(255,255,255,.10) 0 25%,rgba(0,0,0,.18) 0 50%) 0 0/56px 56px;-webkit-mask-image:linear-gradient(to top,#000,transparent);mask-image:linear-gradient(to top,#000,transparent);transition:opacity 1.2s ease}' +
    '#screen-chessillion .rf-mini{width:36px;height:36px;display:block;margin:0 auto 4px}' +
    '#screen-chessillion .rf-depth{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:#a9d6ee;margin-bottom:6px}#screen-chessillion .rf-depth b{font-size:28px;letter-spacing:0;text-transform:none;color:#fff;font-variant-numeric:tabular-nums}' +
    '#screen-chessillion .rf-gauge{height:8px;border-radius:99px;background:rgba(255,255,255,.14);overflow:hidden;margin-bottom:22px}#screen-chessillion .rf-gauge i{display:block;height:100%;width:0;background:linear-gradient(90deg,#6fd3ff,#2f7bd8);transition:width 1s cubic-bezier(.2,.8,.2,1)}' +
    '#screen-chessillion .rf-qn{font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:#a9d6ee;display:flex;justify-content:space-between;margin-bottom:8px}' +
    '#screen-chessillion .rf-q{font-size:30px;font-weight:800;line-height:1.2;margin:4px 0 20px;text-shadow:0 2px 12px rgba(0,0,0,.35)}' +
    '#screen-chessillion .rf-bar{height:10px;border-radius:99px;background:rgba(255,255,255,.16);overflow:hidden;margin:0 0 18px}#screen-chessillion .rf-bar i{display:block;height:100%;width:100%;background:#6fd3ff;transition:width .25s linear}#screen-chessillion .rf-bar.low i{background:#ff8a6b}' +
    '#screen-chessillion .rf-in{display:flex;gap:10px}#screen-chessillion .rf-in input{flex:1;min-width:0;font-size:19px;padding:15px 18px;border-radius:14px;border:2px solid rgba(255,255,255,.28);background:rgba(2,16,31,.55);color:#fff}#screen-chessillion .rf-in input::placeholder{color:#8fb6cc}#screen-chessillion .rf-in input:focus{outline:none;border-color:#6fd3ff}' +
    '#screen-chessillion .rf-in button,#screen-chessillion .rf-stage .rf-btn{background:#6fd3ff;color:#04223a;border:0;border-radius:14px;padding:0 24px;font-weight:800;font-size:16px;cursor:pointer}#screen-chessillion .rf-stage .rf-btn{padding:14px 30px}#screen-chessillion .rf-stage .rf-btn.ghost{background:rgba(255,255,255,.14);color:#fff}' +
    '#screen-chessillion .rf-msg{min-height:22px;margin-top:12px;font-size:14.5px;color:#a9d6ee}#screen-chessillion .rf-msg.bad{color:#ffb4a2}@keyframes rfShake{20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}#screen-chessillion .shake{animation:rfShake .35s}' +
    '#screen-chessillion .rf-reveal{text-align:center;padding:10px 0 4px;animation:rfPop .45s cubic-bezier(.2,1.4,.4,1)}@keyframes rfPop{from{transform:scale(.7);opacity:0}to{transform:scale(1);opacity:1}}' +
    '#screen-chessillion .rf-fish{width:92px;height:92px;margin:0 auto 8px;display:block}#screen-chessillion .rf-tier{font-size:13px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}#screen-chessillion .rf-plus{font-size:64px;font-weight:900;line-height:1.05;margin:2px 0}#screen-chessillion .rf-ans{font-size:20px;font-weight:700}#screen-chessillion .rf-dm{color:#a9d6ee;margin-top:6px}' +
    '#screen-chessillion .k-c{color:#9fd0e6}#screen-chessillion .k-u{color:#6fe0a8}#screen-chessillion .k-r{color:#ffcf6b}#screen-chessillion .k-x{color:#ff8bd0}#screen-chessillion .k-n{color:#8fa7b6}' +
    '#screen-chessillion .rf-scale{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0 0 20px}#screen-chessillion .rf-scale div{border-radius:14px;padding:12px 8px;text-align:center;background:rgba(2,16,31,.45);border:1px solid rgba(255,255,255,.18)}#screen-chessillion .rf-scale b{display:block;font-size:24px}#screen-chessillion .rf-scale small{font-size:12px;opacity:.9}' +
    '#screen-chessillion .rf-how{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:0 0 20px}#screen-chessillion .rf-how div{background:rgba(2,16,31,.4);border-radius:12px;padding:12px 14px;font-size:14px}#screen-chessillion .rf-how b{display:block;margin-bottom:2px}' +
    '#screen-chessillion .rf-title{font-size:15px;letter-spacing:.2em;text-transform:uppercase;color:#a9d6ee;margin:0 0 4px}#screen-chessillion .rf-big{font-size:34px;font-weight:900;line-height:1.1;margin:0 0 10px}' +
    '#screen-chessillion .rf-total{text-align:center;margin:0 0 18px}#screen-chessillion .rf-total b{display:block;font-size:64px;line-height:1.05;color:#fff;font-variant-numeric:tabular-nums}#screen-chessillion .rf-total span{color:#a9d6ee}' +
    '#screen-chessillion .rf-row{border-radius:14px;padding:12px 16px;margin:0 0 10px;background:rgba(2,16,31,.5);border-left:5px solid #8fa7b6}#screen-chessillion .rf-row.t-c{border-color:#9fd0e6}#screen-chessillion .rf-row.t-u{border-color:#6fe0a8}#screen-chessillion .rf-row.t-r{border-color:#ffcf6b}#screen-chessillion .rf-row.t-x{border-color:#ff8bd0}' +
    '#screen-chessillion .rf-rq{font-size:13px;color:#a9d6ee}#screen-chessillion .rf-ra{display:flex;justify-content:space-between;gap:10px;align-items:baseline;font-size:18px;font-weight:700;margin-top:2px}#screen-chessillion .rf-tag{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}#screen-chessillion .rf-meta{font-size:13px;color:#a9d6ee;margin-top:6px}' +
    '#screen-chessillion .rf-lb{padding:6px 8px}#screen-chessillion .rf-lbh,#screen-chessillion .rf-lbr{display:grid;grid-template-columns:44px 1fr 90px 80px;gap:8px;align-items:center;padding:11px 12px;border-radius:10px}#screen-chessillion .rf-lbh{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}#screen-chessillion .rf-lbr:nth-child(even){background:rgba(127,127,127,.07)}#screen-chessillion .rf-lbr.me{background:var(--soft);box-shadow:inset 0 0 0 2px var(--accent)}' +
    '@media(max-width:560px){#screen-chessillion .rf-q{font-size:23px}#screen-chessillion .rf-stage{padding:20px 16px 22px}#screen-chessillion .rf-scale{grid-template-columns:repeat(2,1fr)}#screen-chessillion .rf-lbh,#screen-chessillion .rf-lbr{grid-template-columns:34px 1fr 64px 56px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var scr = document.createElement('div'); scr.id = 'screen-chessillion'; scr.style.display = 'none';
  document.querySelector('.wrap').appendChild(scr);

  var tab = 'play', timer = null;
  function stopTimer(){ if(timer){ clearInterval(timer); timer = null; } }
  function lsKey(day){ return 'pw-rare-' + (loggedIn() ? ME.username : '') + '-' + day; }
  function lsGet(day){ try{ return JSON.parse(localStorage.getItem(lsKey(day)) || 'null'); }catch(e){ return null; } }
  function lsSet(day, v){ try{ localStorage.setItem(lsKey(day), JSON.stringify(v)); }catch(e){} }

  var MAXD = NQ * 1000;
  function stageBg(d){          // dark ocean blue at the surface, near black at the bottom
    var f = Math.max(0, Math.min(1, d / MAXD)), a = [[9,52,92],[2,10,24]], c = a[0].map(function(v, k){ return Math.round(v + (a[1][k] - v) * f); }),
        c2 = a[0].map(function(v, k){ return Math.round(v + (a[1][k] - v) * Math.min(1, f + .35)); });
    return 'linear-gradient(180deg,rgb(' + c.join(',') + '),rgb(' + c2.join(',') + '))';
  }
  function setSea(d){           // the whole page turns into the ocean while Chessillion is open
    var b = document.body; b.style.background = stageBg(d); b.style.backgroundAttachment = 'fixed'; b.style.transition = 'background 1.2s ease';
    document.documentElement.classList.add('cz-on');
  }
  function clearSea(){ var b = document.body; b.style.background = ''; b.style.backgroundAttachment = ''; b.style.transition = ''; document.documentElement.classList.remove('cz-on'); }
  function fmt(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  // chess pieces drawn as silhouettes; the tiers are pawn, knight, bishop and queen
  var PIECE = {
    c:'<circle cx="48" cy="26" r="12"/><path d="M36 42h24l-3 7c9 6 13 16 14 28H25c1-12 5-22 14-28z"/><rect x="20" y="78" width="56" height="9" rx="3"/>',
    u:'<path d="M26 84c0-22 5-30 16-40-8 2-14 5-22 4l-2-11L42 14c4-4 9-6 14-5 17 3 27 18 26 36v39z"/><circle cx="52" cy="28" r="3" fill="#06324f"/><rect x="20" y="78" width="62" height="9" rx="3"/>',
    r:'<path d="M48 8c12 8 20 20 16 34-2 6-7 9-7 16H39c0-7-5-10-7-16-4-14 4-26 16-34z"/><path d="M44 24l10 12" stroke="#06324f" stroke-width="3" fill="none"/><rect x="30" y="58" width="36" height="9" rx="3"/><rect x="20" y="78" width="56" height="9" rx="3"/>',
    x:'<circle cx="18" cy="26" r="5"/><circle cx="33" cy="16" r="5"/><circle cx="48" cy="12" r="5"/><circle cx="63" cy="16" r="5"/><circle cx="78" cy="26" r="5"/><path d="M18 34l12 30h36l12-30-15 13-9-23-9 23z"/><rect x="28" y="64" width="40" height="9" rx="3"/><rect x="20" y="78" width="56" height="9" rx="3"/>',
    n:'<path d="M26 28l44 44M70 28L26 72" stroke="currentColor" stroke-width="9" stroke-linecap="round" fill="none"/>'
  };
  var FISH = PIECE;
  function mini(t){ return '<svg class="rf-mini" viewBox="0 0 96 96" fill="currentColor" aria-hidden="true">' + PIECE[t] + '</svg>'; }
  function fishSvg(t){ return '<svg class="rf-fish k-' + t + '" viewBox="0 0 96 96" fill="currentColor" aria-hidden="true">' + FISH[t] + '</svg>'; }

  function stageIn(depth){      // sets the sea colour, then faint pieces drifting up and a chequered sea floor that shows more the deeper you go
    setSea(depth);
    var pos = [[6,'p',0],[24,'n',-6],[43,'b',-11],[62,'q',-3],[80,'p',-8],[92,'n',-14]], h = '';
    pos.forEach(function(x){ h += '<svg class="rf-drift" style="left:' + x[0] + '%;animation-delay:' + x[2] + 's" viewBox="0 0 96 96" fill="currentColor" aria-hidden="true">' + PIECE[{p:'c', n:'u', b:'r', q:'x'}[x[1]]] + '</svg>'; });
    return h + '<div class="rf-floor" style="opacity:' + (0.25 + Math.min(1, depth / MAXD) * 0.75) + '"></div>';
  }
  function head(){
    return '<h2>Chessillion</h2><div class="rf-tabs"><button class="rf-tab' + (tab === 'play' ? ' on' : '') + '" data-t="play">Today</button><button class="rf-tab' + (tab === 'lb' ? ' on' : '') + '" data-t="lb">Leaderboard</button></div>';
  }
  function wireTabs(){ scr.querySelectorAll('.rf-tab').forEach(function(b){ b.onclick = function(){ tab = b.dataset.t; stopTimer(); render(); }; }); }

  async function render(){
    stopTimer();
    if(!BANK.length){ scr.innerHTML = '<div class="rf-wrap"><p class="rf-sub">Questions could not load.</p></div>'; return; }
    if(!loggedIn()){ scr.innerHTML = '<div class="rf-wrap">' + head().replace(/<div class="rf-tabs">.*?<\/div>/, '') + '<p class="rf-sub">Log in to play today\'s seven questions.</p></div>'; return; }
    if(tab === 'lb'){ scr.innerHTML = '<div class="rf-wrap">' + head() + '<p class="rf-sub">Loading...</p></div>'; wireTabs(); var h = await leaderboard(); scr.innerHTML = '<div class="rf-wrap">' + head() + h + '</div>'; wireTabs(); wireLb(); return; }
    var num = dayNum(now()), day = dayKey(num), qs = pick(num);
    scr.innerHTML = '<div class="rf-wrap">' + head() + '<p class="rf-sub">Loading...</p></div>'; wireTabs();
    var done = null;
    if(!isStaff()){ try{ done = (await db.ref('hb/rareRuns/' + ME.username + '/' + day).once('value')).val(); }catch(e){} }
    if(done){ await results(day, qs, done); return; }
    var loc = lsGet(day);
    if(loc && loc.fin){ await finish(day, qs, loc.ans); return; }
    if(loc && loc.started) return play(day, qs, loc);
    intro(day, qs);
  }

  function intro(day, qs){
    scr.innerHTML = '<div class="rf-wrap">' + head() + '<div class="rf-stage">' + stageIn(0) + '<div class="rf-title">Daily dive ' + esc(day) + '</div><div class="rf-big">How deep can your answers take you?</div>' +
      '<p style="margin:0 0 18px;color:#cfe9f7">Seven questions. Type the rarest answer you can. Common answers barely get you wet. A rare one drags you down.</p>' +
      '<div class="rf-scale"><div class="k-c">' + mini('c') + '<b>10</b><small>Plankton</small></div><div class="k-u">' + mini('u') + '<b>30</b><small>Minnow</small></div><div class="k-r">' + mini('r') + '<b>60</b><small>Barracuda</small></div><div class="k-x">' + mini('x') + '<b>100</b><small>One in a Chessillion</small></div></div>' +
      '<div class="rf-how"><div><b>25 seconds</b>For each question. A refresh does not reset the clock.</div><div><b>Try again</b>If an answer is not recognised, you can type another until time runs out.</div><div><b>One dive a day</b>' + (isStaff() ? 'Staff can dive as many times as they like. Replays are not saved.' : 'Come back tomorrow for a new set.') + '</div></div>' +
      '<button class="rf-btn" id="rfGo">Dive in</button></div></div>';
    wireTabs();
    $('rfGo').onclick = function(){ var loc = {started:true, i:0, ans:[], qs:now()}; lsSet(day, loc); play(day, qs, loc); };
  }

  function play(day, qs, loc){
    stopTimer();
    var i = loc.i;
    if(i >= qs.length){ loc.fin = true; lsSet(day, loc); finish(day, qs, loc.ans); return; }
    var q = qs[i], depth = 0, left;
    score(qs.slice(0, i), loc.ans).forEach(function(r){ depth += r.p * 10; });
    scr.innerHTML = '<div class="rf-wrap"><div class="rf-stage" id="rfStage">' + stageIn(depth) +
      '<div class="rf-depth"><span>Depth</span><b id="rfD">' + fmt(depth) + ' m</b></div><div class="rf-gauge"><i id="rfG" style="width:' + (depth / MAXD * 100) + '%"></i></div>' +
      '<div class="rf-qn"><span>Question ' + (i + 1) + ' of ' + qs.length + '</span><span>' + esc(q.t) + '</span></div>' +
      '<div class="rf-bar" id="rfBar"><i></i></div><div class="rf-q">' + esc(q.q) + '</div>' +
      '<div class="rf-in" id="rfInBox"><input id="rfIn" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60" placeholder="Type your answer"><button id="rfOk">Lock in</button></div><div class="rf-msg" id="rfMsg"></div></div></div>';
    var inp = $('rfIn'), bar = $('rfBar'), sent = false, last = '';
    function lock(text, rec){
      if(sent) return; sent = true; stopTimer();
      loc.ans[i] = text; loc.i = i + 1; loc.qs = now(); lsSet(day, loc);
      var gain = rec ? rec.pts * 10 : 0, nd = depth + gain, t = rec ? rec.tier : 'n';
      setSea(nd);
      $('rfG').style.width = (nd / MAXD * 100) + '%'; var fl = $('rfStage').querySelector('.rf-floor'); if(fl) fl.style.opacity = 0.25 + Math.min(1, nd / MAXD) * 0.75;
      var from = depth, t0 = Date.now(); (function step(){ var f = Math.min(1, (Date.now() - t0) / 900); $('rfD') && ($('rfD').textContent = fmt(Math.round(from + gain * f)) + ' m'); if(f < 1) requestAnimationFrame(step); })();
      var box = document.createElement('div'); box.className = 'rf-reveal';
      box.innerHTML = fishSvg(t) + '<div class="rf-tier k-' + t + '">' + (rec ? esc(TIERS[t]) : (text ? 'Not recognised' : 'Time ran out')) + '</div><div class="rf-plus k-' + t + '">+' + (rec ? rec.pts : 0) + '</div>' +
        '<div class="rf-ans">' + (rec ? esc(rec.name) : (text ? esc(text) : '')) + '</div><div class="rf-dm">' + (gain ? '+' + fmt(gain) + ' metres' : 'No metres gained') + '</div>' +
        '<div style="margin-top:16px"><button class="rf-btn" id="rfNext">' + (i + 1 >= qs.length ? 'See my dive' : 'Next question') + '</button></div>';
      ['.rf-qn', '.rf-bar', '.rf-q', '.rf-in', '.rf-msg'].forEach(function(sel){ var el = $('rfStage').querySelector(sel); if(el) el.remove(); });
      $('rfStage').appendChild(box);
      var go = function(){ if(go.done) return; go.done = true; play(day, qs, loc); }; $('rfNext').onclick = go; setTimeout(go, 2600);
    }
    function submit(){
      var text = inp.value.trim().slice(0, 60); if(!text || sent) return;
      var rec = match(q, text);
      if(!rec){ last = text; $('rfMsg').textContent = 'Not recognised. Try another answer.'; $('rfMsg').className = 'rf-msg bad'; var b = $('rfInBox'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); inp.select(); return; }
      lock(text, rec);
    }
    $('rfOk').onclick = submit;
    inp.onkeydown = function(e){ if(e.key === 'Enter') submit(); };
    inp.oninput = function(){ $('rfMsg').textContent = ''; };
    inp.focus();
    function tick(){
      left = SECS * 1000 - (now() - loc.qs);
      var f = Math.max(0, Math.min(1, left / (SECS * 1000)));
      bar.firstChild.style.width = (f * 100) + '%'; bar.classList.toggle('low', f < 0.3);
      if(left <= 0 && !sent){ var rec = inp.value.trim() ? match(q, inp.value.trim()) : null; lock(inp.value.trim().slice(0, 60) || last, rec); }
    }
    tick(); timer = setInterval(tick, 200);
  }

  async function finish(day, qs, answers){
    stopTimer();
    var rs = score(qs, answers), total = rs.reduce(function(n, r){ return n + r.p; }, 0);
    scr.innerHTML = '<div class="rf-wrap"><p class="rf-sub">Saving your score...</p></div>';
    var a = {}; rs.forEach(function(r, i){ a[i] = {t:String(r.t).slice(0, 60), k:r.rec ? r.rec.key : '', p:r.p}; });
    if(isStaff()){ lsSet(day, null); return results(day, qs, {pts:total, a:a}); }   // staff can replay: nothing is saved, so no points or stats change
    var me = ME.username, ok = true;
    try{
      await db.ref('hb/rareRuns/' + me + '/' + day).set({pts:total, ts:firebase.database.ServerValue.TIMESTAMP, a:a});
    }catch(e){
      ok = false;
      // maybe it was already saved (a retry); otherwise tell the player
      try{ var ex = (await db.ref('hb/rareRuns/' + me + '/' + day).once('value')).val(); if(ex){ ok = true; return results(day, qs, ex); } }catch(e2){}
    }
    if(!ok){ scr.innerHTML = '<div class="rf-wrap">' + head() + '<p class="rf-sub">Your answers are kept on this device, but the score could not be saved. Check your connection and the Firebase rules, then reload this page.</p></div>'; wireTabs(); return; }
    try{
      var cur = (await db.ref('hb/rareBoard/' + me).once('value')).val() || {}, prev = dayKey(dayNum(now()) - 1);
      var streak = cur.last === prev ? (cur.streak || 0) + 1 : 1;
      await db.ref('hb/rareBoard/' + me).set({points:(cur.points || 0) + total, days:(cur.days || 0) + 1, streak:streak, best:Math.max(cur.best || 0, total), last:day});
      await db.ref('hb/rareDay/' + day + '/' + me).set(total);
    }catch(e){ console.error('rare board', e); }
    rs.forEach(function(r, i){
      var key = r.rec ? r.rec.key : '_other'; if(!String(r.t).trim()) return;
      db.ref('hb/rareCrowd/' + day + '/' + qs[i].id + '/' + key).transaction(function(c){ return (c || 0) + 1; }).catch(function(){});
    });
    await results(day, qs, {pts:total, a:a});
  }

  async function results(day, qs, run){
    stopTimer();
    var crowd = {}; try{ crowd = (await db.ref('hb/rareCrowd/' + day).once('value')).val() || {}; }catch(e){}
    var rows = qs.map(function(q, i){
      var a = (run.a || {})[i] || {}, rec = null, ix = indexOf(q);
      ix.list.forEach(function(r){ if(a.k && r.key === a.k) rec = r; });
      var cr = crowd[q.id] || {}, tot = Object.keys(cr).reduce(function(n, k){ return n + (cr[k] || 0); }, 0);
      var top = Object.keys(cr).filter(function(k){ return k !== '_other'; }).sort(function(x, y){ return cr[y] - cr[x]; }).slice(0, 3).map(function(k){
        var r = ix.list.filter(function(z){ return z.key === k; })[0]; return r ? esc(r.name) + ' ' + Math.round(cr[k] / tot * 100) + '%' : null; }).filter(Boolean);
      var lines = [];
      if(rec && tot >= 3) lines.push(Math.round((cr[rec.key] || 0) / tot * 100) + '% of players gave this answer.');
      if(top.length && tot >= 3) lines.push('Most common today: ' + top.join(', ') + '.');
      var leg = ix.list.filter(function(z){ return z.tier === 'x'; });
      if(!rec || rec.tier !== 'x') lines.push('A one-in-a-Chessillion answer: ' + esc(leg[(i * 7 + 3) % leg.length].name) + '.');
      var t = rec ? rec.tier : 'n';
      return '<div class="rf-row ' + (rec ? 't-' + t : '') + '"><div class="rf-rq">' + esc(q.q) + '</div><div class="rf-ra"><span>' + (a.t ? esc(a.t) : 'No answer') + '</span><span class="k-' + t + '">+' + (a.p || 0) + '</span></div>' +
        '<div class="rf-tag k-' + t + '">' + (rec ? esc(rec.name) + ' - ' + esc(TIERS[t]) : (a.t ? 'Not recognised' : 'Skipped')) + '</div><div class="rf-meta">' + lines.join(' ') + '</div></div>';
    }).join('');
    var depth = run.pts * 10;
    var txt = 'Chessillion ' + day + ': dove ' + fmt(depth) + ' m (' + run.pts + ' / ' + (qs.length * 100) + ')\n' + qs.map(function(q, i){ var a = (run.a || {})[i] || {}; return (i + 1) + '. ' + (a.p || 0); }).join('  ');
    scr.innerHTML = '<div class="rf-wrap">' + head() + '<div class="rf-stage">' + stageIn(depth) + '<div class="rf-title">Your dive</div><div class="rf-total"><b>' + fmt(depth) + ' m</b><span>' + run.pts + ' out of ' + (qs.length * 100) + ' points. Come back tomorrow for a new set.</span></div>' + rows +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px"><button class="rf-btn" id="rfCopy">Copy my score</button><button class="rf-btn ghost" id="rfLb">See the leaderboard</button>' + (isStaff() ? '<button class="rf-btn ghost" id="rfAgain">Play again (staff)</button>' : '') + '</div><div class="rf-msg" id="rfMsg"></div></div></div>';
    wireTabs();
    $('rfLb').onclick = function(){ tab = 'lb'; render(); };
    if($('rfAgain')) $('rfAgain').onclick = function(){ lsSet(day, null); render(); };
    $('rfCopy').onclick = function(){ try{ navigator.clipboard.writeText(txt + '\nPlay at pawniac.fun'); $('rfMsg').textContent = 'Copied.'; }catch(e){ $('rfMsg').textContent = txt; } };
  }

  var lbSel = 'day';
  function wireLb(){ scr.querySelectorAll('.rf-pill').forEach(function(b){ b.onclick = function(){ lbSel = b.dataset.k; render(); }; }); }
  async function leaderboard(){
    var rows = [], day = dayKey(dayNum(now()));
    try{
      if(lbSel === 'day'){
        var d = (await db.ref('hb/rareDay/' + day).once('value')).val() || {};
        rows = Object.keys(d).map(function(u){ return {u:u, a:d[u], b:''}; });
      } else {
        var b = (await db.ref('hb/rareBoard').once('value')).val() || {};
        rows = Object.keys(b).map(function(u){ return {u:u, a:b[u].points || 0, b:b[u].days || 0}; });
      }
    }catch(e){ return '<p class="rf-sub">Could not load the leaderboard.</p>'; }
    rows.sort(function(x, y){ return y.a - x.a || a2(x) - a2(y); }); function a2(r){ return r.u.length; }
    rows = rows.slice(0, 50);
    var pills = '<div class="rf-pills"><button class="rf-tab rf-pill' + (lbSel === 'day' ? ' on' : '') + '" data-k="day">Today</button><button class="rf-tab rf-pill' + (lbSel === 'all' ? ' on' : '') + '" data-k="all">All time</button></div>';
    if(!rows.length) return pills + '<div class="card"><p class="rf-sub" style="margin:0">No scores yet.</p></div>';
    var me = loggedIn() ? ME.username : '';
    return pills + '<div class="card rf-lb"><div class="rf-lbh"><span>#</span><span>Player</span><span>Points</span><span>' + (lbSel === 'all' ? 'Days' : '') + '</span></div>' + rows.map(function(r, i){
      return '<div class="rf-lbr' + (r.u === me ? ' me' : '') + '"><span>' + (i + 1) + '</span><b>' + esc(r.u) + '</b><span>' + esc(r.a) + '</span><span>' + esc(r.b) + '</span></div>';
    }).join('') + '</div>';
  }

  // ---------- nav link (inside the Play menu), screen, route ----------
  var nav = $('navbar');
  var link = document.createElement('a'); link.setAttribute('data-nav', 'chessillion'); link.textContent = 'Chessillion';
  var playA = nav.querySelector('[data-nav="play"]'), grp = playA && playA.parentNode, panel = grp && grp.querySelector && grp.querySelector('.nd-panel');
  if(panel){ panel.appendChild(link); if(grp._kids) grp._kids.push(link); }
  else { var dn = nav.querySelector('[data-nav="donate"]'); if(dn) nav.insertBefore(link, dn); else nav.appendChild(link); }

  // the player list (js/fide_players.js, about 80 KB) is only fetched when a staff member opens Chessillion
  var fideP = null;
  function loadFide(){
    if(window.PAWNIAC_FIDE) return Promise.resolve();
    if(fideP) return fideP;
    return fideP = new Promise(function(res){
      var sc = document.createElement('script'); sc.src = 'js/fide_players.js?v=20261206';
      sc.onload = sc.onerror = function(){ res(); };
      document.head.appendChild(sc);
    });
  }
  window.renderChessillion = async function(){
    if(!isStaff()) return;
    if(typeof stopPoll === 'function') stopPoll();
    showScreen('chessillion');
    try{ PW.replace('#/chessillion'); }catch(e){}
    await loadFide();
    await render();
    window.scrollTo(0, 0);
  };
  var prevShow = window.showScreen;
  window.showScreen = function(n){
    prevShow(n);
    scr.style.display = (n === 'chessillion') ? 'block' : 'none';
    if(n !== 'chessillion'){ stopTimer(); clearSea(); }
    if(n === 'chessillion') nav.querySelectorAll('[data-nav]').forEach(function(a){ a.classList.toggle('active', a.dataset.nav === 'chessillion'); });
  };
  function open(){
    if(!isStaff()) return;
    var s = $('screen-game');
    if(loggedIn() && s && s.style.display === 'block' && typeof gameState !== 'undefined' && gameState && gameState.status === 'active' && !confirm('Your clock keeps running while you are away. Leave the game?')) return;
    tab = 'play'; window.renderChessillion();
  }
  link.onclick = open;
  link.style.display = 'none';
  setInterval(function(){ link.style.display = isStaff() ? '' : 'none'; if(!isStaff() && scr.style.display === 'block'){ try{ window.renderLobby ? showScreen('lobby') : showScreen('home'); }catch(e){} } }, 1500);
  var RT = /^#\/chessillion\/?$/i;
  window.addEventListener('hashchange', function(){ if(RT.test(PW.hash()) && scr.style.display !== 'block' && isStaff()) open(); });
  var boot = true, prevAfter = window.afterAuth;
  if(typeof prevAfter === 'function') window.afterAuth = async function(){
    var h = boot ? PW.hash() : ''; boot = false;
    var r = await prevAfter.apply(this, arguments);
    try{
      if(RT.test(h)){
        if(!isStaff()){ PW.replace(''); }   // visitors who open /chessillion/ land on the home page
        else { var gs = $('screen-game'); if(!(gs && gs.style.display === 'block')) window.renderChessillion(); }
      }
    }catch(e){ console.error(e); }
    return r;
  };
})();
