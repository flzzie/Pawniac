// Chessillion: a daily game. Seven open questions ("Name a chess opening"), 25 seconds each, typed answers.
// The rarer the answer, the more it scores: common 10, uncommon 25, rare 50, legendary 100 (max 700 a day).
// Data:  hb/rareRuns/<user>/<day>   = {pts, ts, a:{0..6:{t:text, k:answer key or '', p:points}}}   (written once, owner reads)
//        hb/rareDay/<day>/<user>    = points                                                        (public, today's board)
//        hb/rareBoard/<user>        = {points, days, streak, best, last}                            (public, all-time board)
//        hb/rareCrowd/<day>/<qid>/<key> = how many players gave that answer                         (public, +1 each)
(function(){
  'use strict';
  var BANK = window.PAWNIAC_RARE || [];
  var PTS = {c:10, u:25, r:50, x:100}, TIERS = {c:'Common', u:'Uncommon', r:'Rare', x:'Legendary'}, ORDER = ['c', 'u', 'r', 'x'];
  var NQ = 7, SECS = 25;
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function loggedIn(){ return typeof ME !== 'undefined' && !!ME && !!ME.username; }
  // Chessillion is hidden for now: only staff (script_48 ADMINS) can see or open it
  function isStaff(){ try{ return !!(window.pawniacIsAdmin && window.pawniacIsAdmin()); }catch(e){ return false; } }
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
    return cache[q.id] = {map:ix, list:list};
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
    '#screen-chessillion .rf-how{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:0 0 18px}#screen-chessillion .rf-how div{background:var(--soft);border-radius:12px;padding:12px 14px;font-size:14px}#screen-chessillion .rf-how b{display:block;margin-bottom:2px}' +
    '#screen-chessillion .rf-scale{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0 0 18px}#screen-chessillion .rf-scale div{border-radius:12px;padding:10px;text-align:center;border:2px solid var(--line)}#screen-chessillion .rf-scale b{display:block;font-size:22px}#screen-chessillion .rf-scale small{color:var(--muted)}' +
    '#screen-chessillion .t-c{border-color:#8a8678!important}#screen-chessillion .t-u{border-color:#3e9d6a!important}#screen-chessillion .t-r{border-color:#0b4a82!important}[data-theme=dark] #screen-chessillion .t-r{border-color:#1e6aa8!important}#screen-chessillion .t-x{border-color:#d29a2a!important}#screen-chessillion .t-n{border-color:var(--line)!important}' +
    '#screen-chessillion .rf-qn{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);display:flex;justify-content:space-between;margin-bottom:8px}' +
    '#screen-chessillion .rf-q{font-size:26px;font-weight:700;line-height:1.25;margin:6px 0 18px}' +
    '#screen-chessillion .rf-bar{height:10px;border-radius:99px;background:rgba(127,127,127,.18);overflow:hidden;margin:0 0 16px}#screen-chessillion .rf-bar i{display:block;height:100%;width:100%;background:var(--accent);transform-origin:left;transition:width .25s linear}#screen-chessillion .rf-bar.low i{background:#c9533f}' +
    '#screen-chessillion .rf-in{display:flex;gap:10px}#screen-chessillion .rf-in input{flex:1;font-size:18px;padding:14px 16px;border-radius:12px;border:2px solid var(--line);background:transparent;color:inherit}#screen-chessillion .rf-in input:focus{outline:none;border-color:var(--accent)}' +
    '#screen-chessillion .rf-total{text-align:center;margin:6px 0 18px}#screen-chessillion .rf-total b{display:block;font-size:54px;line-height:1.1;color:var(--accent)}#screen-chessillion .rf-total span{color:var(--muted)}' +
    '#screen-chessillion .rf-row{border:2px solid var(--line);border-radius:14px;padding:12px 16px;margin:0 0 10px}#screen-chessillion .rf-row .rf-rq{font-size:13px;color:var(--muted)}#screen-chessillion .rf-row .rf-ra{display:flex;justify-content:space-between;gap:10px;align-items:baseline;font-size:18px;font-weight:700;margin-top:2px}' +
    '#screen-chessillion .rf-tag{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}#screen-chessillion .rf-meta{font-size:13px;color:var(--muted);margin-top:6px}' +
    '#screen-chessillion .rf-lb{padding:6px 8px}#screen-chessillion .rf-lbh,#screen-chessillion .rf-lbr{display:grid;grid-template-columns:44px 1fr 90px 80px;gap:8px;align-items:center;padding:11px 12px;border-radius:10px}#screen-chessillion .rf-lbh{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}#screen-chessillion .rf-lbr:nth-child(even){background:rgba(127,127,127,.07)}#screen-chessillion .rf-lbr.me{background:var(--soft);box-shadow:inset 0 0 0 2px var(--accent)}' +
    '#screen-chessillion .rf-msg{min-height:20px;margin-top:10px;font-size:14px;color:var(--muted)}#screen-chessillion .rf-msg.bad{color:#c9533f}' +
    '@media(max-width:560px){#screen-chessillion .rf-q{font-size:21px}#screen-chessillion .rf-scale{grid-template-columns:repeat(2,1fr)}#screen-chessillion .rf-lbh,#screen-chessillion .rf-lbr{grid-template-columns:34px 1fr 64px 56px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var scr = document.createElement('div'); scr.id = 'screen-chessillion'; scr.style.display = 'none';
  document.querySelector('.wrap').appendChild(scr);

  var tab = 'play', timer = null;
  function stopTimer(){ if(timer){ clearInterval(timer); timer = null; } }
  function lsKey(day){ return 'pw-rare-' + (loggedIn() ? ME.username : '') + '-' + day; }
  function lsGet(day){ try{ return JSON.parse(localStorage.getItem(lsKey(day)) || 'null'); }catch(e){ return null; } }
  function lsSet(day, v){ try{ localStorage.setItem(lsKey(day), JSON.stringify(v)); }catch(e){} }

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
    scr.innerHTML = '<div class="rf-wrap">' + head() + '<p class="rf-sub">Seven questions a day. Type the rarest answer you can. A new set arrives every day at midnight India time.</p>' +
      '<div class="rf-scale"><div class="t-c"><b>10</b><small>Common</small></div><div class="t-u"><b>25</b><small>Uncommon</small></div><div class="t-r"><b>50</b><small>Rare</small></div><div class="t-x"><b>100</b><small>Legendary</small></div></div>' +
      '<div class="rf-how"><div><b>25 seconds</b>You have 25 seconds for each question.</div><div><b>No lookups</b>You cannot go back, and a refresh does not reset the clock.</div><div><b>One try</b>' + (isStaff() ? 'Staff can play as many times as they like. Replays are not saved.' : 'You can play once a day. Come back for the next set.') + '</div></div>' +
      '<button id="rfGo" style="font-size:17px;padding:14px 34px">Start today (' + esc(day) + ')</button></div>';
    wireTabs();
    $('rfGo').onclick = function(){ var loc = {started:true, i:0, ans:[], qs:now()}; lsSet(day, loc); play(day, qs, loc); };
  }

  function play(day, qs, loc){
    stopTimer();
    var i = loc.i;
    if(i >= qs.length){ loc.fin = true; lsSet(day, loc); finish(day, qs, loc.ans); return; }
    var q = qs[i], total = 0, left;
    score(qs.slice(0, i), loc.ans).forEach(function(r){ total += r.p; });
    scr.innerHTML = '<div class="rf-wrap"><div class="rf-qn"><span>Question ' + (i + 1) + ' of ' + qs.length + '</span><span>' + esc(q.t) + '</span></div>' +
      '<div class="rf-bar" id="rfBar"><i></i></div><div class="rf-q">' + esc(q.q) + '</div>' +
      '<div class="rf-in"><input id="rfIn" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60" placeholder="Type your answer"><button id="rfOk">Lock in</button></div><div class="rf-msg" id="rfMsg"></div></div>';
    var inp = $('rfIn'), bar = $('rfBar'), sent = false;
    function submit(){
      if(sent) return; sent = true; stopTimer();
      loc.ans[i] = inp.value.trim().slice(0, 60); loc.i = i + 1; loc.qs = now(); lsSet(day, loc);
      $('rfMsg').textContent = 'Locked in.'; inp.disabled = true; $('rfOk').disabled = true;
      setTimeout(function(){ play(day, qs, loc); }, 450);
    }
    $('rfOk').onclick = submit;
    inp.onkeydown = function(e){ if(e.key === 'Enter') submit(); };
    inp.focus();
    function tick(){
      left = SECS * 1000 - (now() - loc.qs);
      var f = Math.max(0, Math.min(1, left / (SECS * 1000)));
      bar.firstChild.style.width = (f * 100) + '%'; bar.classList.toggle('low', f < 0.3);
      if(left <= 0) submit();
    }
    tick(); timer = setInterval(tick, 200);
  }

  async function finish(day, qs, answers){
    stopTimer();
    var rs = score(qs, answers), total = rs.reduce(function(n, r){ return n + r.p; }, 0);
    var a = {}; rs.forEach(function(r, i){ a[i] = {t:String(r.t).slice(0, 60), k:r.rec ? r.rec.key : '', p:r.p}; });
    if(isStaff()){ lsSet(day, null); return results(day, qs, {pts:total, a:a}); }   // staff can replay: nothing is saved, so no points or stats change
    scr.innerHTML = '<div class="rf-wrap"><p class="rf-sub">Saving your score...</p></div>';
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
      if(!rec || rec.tier !== 'x') lines.push('A legendary answer: ' + esc(leg[(i * 7 + 3) % leg.length].name) + '.');
      return '<div class="rf-row ' + (rec ? 't-' + rec.tier : 't-n') + '"><div class="rf-rq">' + esc(q.q) + '</div><div class="rf-ra"><span>' + (a.t ? esc(a.t) : 'No answer') + '</span><span>+' + (a.p || 0) + '</span></div>' +
        '<div class="rf-tag">' + (rec ? esc(rec.name) + ' - ' + TIERS[rec.tier] : (a.t ? 'Not on the list' : 'Skipped')) + '</div><div class="rf-meta">' + lines.join(' ') + '</div></div>';
    }).join('');
    var txt = 'Chessillion ' + day + ': ' + run.pts + ' / ' + (qs.length * 100) + '\n' + qs.map(function(q, i){ var a = (run.a || {})[i] || {}; return (i + 1) + '. ' + (a.p || 0); }).join('  ');
    scr.innerHTML = '<div class="rf-wrap">' + head() + '<div class="rf-total"><b>' + run.pts + '</b><span>out of ' + (qs.length * 100) + ' today. Come back tomorrow for a new set.</span></div>' + rows +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px"><button id="rfCopy">Copy my score</button><button class="secondary" id="rfLb">See the leaderboard</button>' + (isStaff() ? '<button class="secondary" id="rfAgain">Play again (staff)</button>' : '') + '</div><div class="rf-msg" id="rfMsg"></div></div>';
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

  window.renderChessillion = async function(){
    if(!isStaff()) return;
    if(typeof stopPoll === 'function') stopPoll();
    showScreen('chessillion');
    try{ PW.replace('#/chessillion'); }catch(e){}
    await render();
    window.scrollTo(0, 0);
  };
  var prevShow = window.showScreen;
  window.showScreen = function(n){
    prevShow(n);
    scr.style.display = (n === 'chessillion') ? 'block' : 'none';
    if(n !== 'chessillion') stopTimer();
    if(n === 'chessillion') nav.querySelectorAll('[data-nav]').forEach(function(a){ a.classList.toggle('active', a.dataset.nav === 'chessillion'); });
  };
  function open(){
    if(!isStaff()) return;
    var s = $('screen-game');
    if(loggedIn() && s && s.style.display === 'block' && typeof gameState !== 'undefined' && gameState && gameState.status === 'active' && !confirm('Your clock keeps running while you are away. Leave the game?')) return;
    tab = 'play'; window.renderChessillion();
  }
  link.onclick = open;
  function syncNav(){ link.style.display = isStaff() ? '' : 'none'; }
  syncNav(); setInterval(syncNav, 1500);   // picks up login / logout
  var RT = /^#\/chessillion\/?$/i;
  window.addEventListener('hashchange', function(){ if(RT.test(PW.hash()) && scr.style.display !== 'block' && isStaff()) open(); });
  var boot = true, prevAfter = window.afterAuth;
  if(typeof prevAfter === 'function') window.afterAuth = async function(){
    var h = boot ? PW.hash() : ''; boot = false;
    var r = await prevAfter.apply(this, arguments);
    syncNav();
    try{
      if(RT.test(h)){
        if(!isStaff()){ PW.replace(''); }   // visitors who open /chessillion/ land on the home page
        else { var gs = $('screen-game'); if(!(gs && gs.style.display === 'block')) window.renderChessillion(); }
      }
    }catch(e){ console.error(e); }
    return r;
  };
})();
