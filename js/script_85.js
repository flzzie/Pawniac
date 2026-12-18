// Admin Dashboard (staff only): look up any player, and leaderboards of time on the site, games analysed, active days and games played.
// Read only. Data: hb/usage, hb/usageDay (script_84.js, counts from the day it shipped) plus what already exists (stats, history, ratings, achievements).
(function(){
  'use strict';
  var KEY = 'dash';
  function $(i){ return document.getElementById(i); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function admin(){ try{ return !!(window.pawniacIsAdmin && window.pawniacIsAdmin()); }catch(e){ return false; } }
  function val(p){ return db.ref(p).once('value').then(function(s){ return s.val(); }); }
  function num(x){ return typeof x === 'number' && isFinite(x) ? x : 0; }
  function mins(m){ m = Math.round(num(m)); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'; }
  function dt(t){ return t ? new Date(t).toLocaleString(undefined, {year:'numeric', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'}) : 'never'; }
  function d0(t){ return t ? new Date(t).toLocaleDateString(undefined, {year:'numeric', month:'short', day:'numeric'}) : ''; }
  function ago(t){ if(!t) return 'never'; var s = Math.max(0, (Date.now() - t) / 1000); if(s < 90) return 'just now'; if(s < 5400) return Math.round(s / 60) + ' min ago'; if(s < 129600) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' days ago'; }

  var st = document.createElement('style');
  st.textContent = '#screen-dash .dp{display:flex;flex-direction:column;gap:14px}#screen-dash .dp .c{border:1px solid var(--line);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:8px}' +
    '#screen-dash .dp h2,#screen-dash .dp h3{margin:0}#screen-dash .dp .k{color:var(--gold);font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}' +
    '#screen-dash .dp .tabs{display:flex;gap:8px;flex-wrap:wrap}#screen-dash .dp .tabs button.on{background:var(--accent);color:#fff}' +
    '#screen-dash .dp .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}#screen-dash .dp .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}' +
    '#screen-dash .dp .st{border:1px solid var(--line);border-radius:12px;padding:10px 12px}#screen-dash .dp .st b{display:block;font-size:20px}#screen-dash .dp .st span{font-size:12px;color:var(--muted)}' +
    '#screen-dash .dp table{width:100%;border-collapse:collapse}#screen-dash .dp td,#screen-dash .dp th{padding:6px 8px;text-align:left;border-bottom:1px solid var(--line);font-size:14px}' +
    '#screen-dash .dp a[data-u]{cursor:pointer;text-decoration:underline}#screen-dash .dp .bars{display:flex;align-items:flex-end;gap:4px;height:80px}' +
    '#screen-dash .dp .bars i{flex:1;background:var(--accent);border-radius:3px 3px 0 0;min-height:2px;opacity:.85}#screen-dash .dp .bars.z i{background:var(--line)}' +
    '#screen-dash .dp .hint{color:var(--muted);font-size:13px;margin:0}#screen-dash .dp .bad{color:#c0392b}' +
    '#screen-dash .dp .bg{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:2px 10px;font-size:12px;margin:2px 4px 2px 0}' +
    '#screen-dash .dp input[type=text]{padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--ink);font:inherit}';
  document.head.appendChild(st);
  var wrap = document.querySelector('.wrap'); if(!wrap) return;
  var scr = document.createElement('div'); scr.id = 'screen-' + KEY; scr.style.display = 'none'; wrap.appendChild(scr);

  var S = {tab:'players', who:null, usage:null, stats:null, err:null};

  // ---- leaderboards -------------------------------------------------------------------------------------------------
  async function loadBoards(){
    var r = await Promise.all([val('hb/usage'), val('hb/stats')]);
    S.usage = r[0] || {}; S.stats = r[1] || {};
  }
  function table(title, rows, fmt, note){
    return '<div class="c"><div class="k">' + esc(title) + '</div>' + (rows.length ? '<table><tbody>' + rows.map(function(x, i){
      return '<tr><td>' + (i + 1) + '</td><td><a data-u="' + esc(x.u) + '">' + esc(x.u) + '</a></td><td>' + esc(fmt(x)) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="hint">Nothing yet.</p>') + (note ? '<p class="hint">' + esc(note) + '</p>' : '') + '</div>';
  }
  function boards(){
    var U = S.usage, names = Object.keys(U), rows = names.map(function(u){ var x = U[u] || {}; return {u:u, m:num(x.m), an:num(x.an), days:num(x.days), last:num(x.last), first:num(x.first)}; });
    var games = Object.keys(S.stats).map(function(u){ var v = S.stats[u] || {}, n = 0; Object.keys(v).forEach(function(k){ var o = v[k] || {}; n += num(o.w) + num(o.l) + num(o.d); }); return {u:u, n:n}; });
    var top = function(list, key){ return list.filter(function(x){ return x[key] > 0; }).sort(function(a, b){ return b[key] - a[key]; }).slice(0, 20); };
    var firsts = rows.map(function(x){ return x.first; }).filter(Boolean), since = firsts.length ? Math.min.apply(null, firsts) : 0;
    var day = Date.now() - 86400000, week = Date.now() - 7 * 86400000;
    var h = '<div class="c"><div class="k">Overview</div><div class="grid">' +
      '<div class="st"><b>' + rows.length + '</b><span>players tracked</span></div>' +
      '<div class="st"><b>' + rows.filter(function(x){ return x.last > day; }).length + '</b><span>seen in the last 24 h</span></div>' +
      '<div class="st"><b>' + rows.filter(function(x){ return x.last > week; }).length + '</b><span>seen in the last 7 days</span></div>' +
      '<div class="st"><b>' + mins(rows.reduce(function(n, x){ return n + x.m; }, 0)) + '</b><span>active time, all players</span></div>' +
      '<div class="st"><b>' + rows.reduce(function(n, x){ return n + x.an; }, 0) + '</b><span>games analysed</span></div></div>' +
      '<p class="hint">' + (since ? 'Tracking started ' + d0(since) + '. Nothing before that is counted.' : 'No data yet. Counting starts as players use the site.') + ' Everyone is included, admins too.</p></div>';
    h += table('Most active time', top(rows, 'm'), function(x){ return mins(x.m); });
    h += table('Most games analysed', top(rows, 'an'), function(x){ return x.an + ' games'; });
    h += table('Most active days', top(rows, 'days'), function(x){ return x.days + ' days'; });
    h += table('Most games played (all history)', top(games, 'n'), function(x){ return x.n + ' games'; }, 'From the win, loss and draw records. Bot games are not included.');
    h += table('Seen most recently', rows.filter(function(x){ return x.last; }).sort(function(a, b){ return b.last - a.last; }).slice(0, 20), function(x){ return ago(x.last); });
    return h;
  }

  // ---- one player ---------------------------------------------------------------------------------------------------
  async function loadPlayer(u){
    var P = function(p){ return val(p).catch(function(e){ return {__err:e && e.code || 'error'}; }); }, g = function(x){ return x && x.__err ? null : x; };
    var r = await Promise.all([P('hb/usage/' + u), db.ref('hb/usageDay/' + u).orderByKey().limitToLast(14).once('value').then(function(s){ return s.val(); }).catch(function(){ return null; }),
      P('hb/stats/' + u), P('hb/profile/' + u), P('hb/streak/' + u), P('hb/puzzle/' + u), P('hb/lab/record/' + u + '/est'),
      P('hb/leaderboardStd/' + u), P('hb/leaderboard/' + u), P('hb/leaderboardAuc/' + u), P('hb/leaderboardDbl/' + u),
      db.ref('hb/history/' + u).orderByChild('ts').limitToLast(12).once('value').then(function(s){ var o = []; s.forEach(function(c){ o.push(c.val()); }); return o.reverse(); }).catch(function(){ return []; }),
      window.pawniacAchievementsOf(u).catch(function(e){ console.error(e); return null; })]);
    return {u:u, usage:g(r[0]) || {}, days:g(r[1]) || {}, stats:g(r[2]) || {}, profile:g(r[3]) || {}, streak:g(r[4]) || {}, puzzle:g(r[5]) || {}, est:g(r[6]), rate:{Standard:g(r[7]), 'Hand & Brain':g(r[8]), Auction:g(r[9]), Double:g(r[10])}, hist:r[11] || [], ach:r[12]};
  }
  function player(P){
    var us = P.usage, h = '<div class="row"><button class="secondary" id="dpBack">Back</button><h2>' + esc(P.u) + '</h2></div>';
    h += '<div class="c"><div class="k">Activity on the site</div><div class="grid">' +
      '<div class="st"><b>' + esc(ago(us.last)) + '</b><span>last seen' + (us.last ? ', ' + esc(dt(us.last)) : '') + '</span></div>' +
      '<div class="st"><b>' + esc(mins(us.m)) + '</b><span>active time, total</span></div>' +
      '<div class="st"><b>' + num(us.days) + '</b><span>active days</span></div>' +
      '<div class="st"><b>' + num(us.an) + '</b><span>games analysed</span></div>' +
      '<div class="st"><b>' + esc(d0(P.profile.joined) || 'unknown') + '</b><span>joined</span></div></div>';
    var days = [], i; for(i = 13; i >= 0; i--){ days.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)); }
    var vals = days.map(function(k){ return num((P.days[k] || {}).m); }), mx = Math.max.apply(null, vals.concat([1]));
    h += '<div class="bars' + (vals.some(function(v){ return v; }) ? '' : ' z') + '" title="Active minutes, last 14 days">' + vals.map(function(v, j){ return '<i style="height:' + Math.max(3, Math.round(v / mx * 100)) + '%" title="' + esc(days[j]) + ': ' + v + ' min' + ((P.days[days[j]] || {}).a ? ', ' + P.days[days[j]].a + ' analysed' : '') + '"></i>'; }).join('') + '</div>' +
      '<p class="hint">Active minutes per day, last 14 days (UTC days, oldest on the left). Counted from the day tracking started' + (us.first ? ' (this player from ' + esc(d0(us.first)) + ')' : '') + '.</p></div>';
    var ratings = Object.keys(P.rate).filter(function(k){ return P.rate[k]; }).map(function(k){ return esc(k) + ' <b>' + Math.round(num(P.rate[k].rating)) + '</b> (' + num(P.rate[k].games) + ' games)'; });
    var rec = Object.keys(P.stats).map(function(k){ var o = P.stats[k] || {}; return esc({std:'Standard', hb:'Hand & Brain', team:'Team'}[k] || k) + ': ' + num(o.w) + ' W, ' + num(o.l) + ' L, ' + num(o.d) + ' D'; });
    h += '<div class="c"><div class="k">Ratings and records</div><p>' + (ratings.length ? ratings.join(' &middot; ') : '<span class="hint">No rated games.</span>') + '</p>' +
      '<p>' + (rec.length ? rec.join(' &middot; ') : '<span class="hint">No win/loss record.</span>') + '</p>' +
      '<p class="hint">Daily streak ' + num(P.streak.n) + ' (best ' + num(P.streak.best) + '), daily puzzle streak ' + num(P.puzzle.streak) + ' (best ' + num(P.puzzle.best) + ').</p></div>';
    h += '<div class="c"><div class="k">Recent games</div>' + (P.hist.length ? '<table><tbody>' + P.hist.map(function(x){
      return '<tr><td>' + esc(dt(x.ts)) + '</td><td>' + ({w:'Won', l:'Lost', d:'Draw'}[x.res] || esc(x.res)) + '</td><td>' + (x.opp ? 'vs <a data-u="' + esc(String(x.opp).split(' & ')[0]) + '">' + esc(x.opp) + '</a>' : '') + '</td><td>' + esc(x.v || '') + (x.sec ? ' ' + Math.round(x.sec / 60) + '+' + (x.inc || 0) : '') + '</td><td>' + (typeof x.d === 'number' ? (x.d > 0 ? '+' : '') + x.d : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="hint">No finished games on record.</p>') + '</div>';
    if(P.ach){
      var have = P.ach.list.filter(function(a){ return a.have; }).sort(function(a, b){ return b.at - a.at; });
      var near = P.ach.list.filter(function(a){ return !a.have && a.cur > a.base; }).sort(function(a, b){ return (b.cur - b.base) / (b.goal - b.base) - (a.cur - a.base) / (a.goal - a.base); }).slice(0, 6);
      h += '<div class="c"><div class="k">Achievements</div><p><b>' + have.length + ' of ' + P.ach.list.length + '</b> unlocked</p>' +
        (have.length ? '<div>' + have.map(function(a){ return '<span class="bg" title="' + esc(a.desc) + (a.at ? ' (' + esc(d0(a.at)) + ')' : '') + '">' + esc(a.name) + '</span>'; }).join('') + '</div>' : '') +
        (near.length ? '<p class="hint">Closest to unlocking: ' + near.map(function(a){ return esc(a.name) + ' ' + a.cur + '/' + a.goal; }).join(', ') + '.</p>' : '') + '</div>';
    } else h += '<div class="c"><div class="k">Achievements</div><p class="hint bad">Could not load this player\'s achievements.</p></div>';
    if(P.est){ h += '<div class="c"><div class="k">Improve Check-Up</div><div>' + Object.keys(P.est).map(function(k){ return '<span class="bg">' + esc(k) + ' ' + Math.round(num(P.est[k])) + '</span>'; }).join('') + '</div></div>'; }
    return h;
  }

  // ---- page ---------------------------------------------------------------------------------------------------------
  function frame(inner){
    scr.innerHTML = '<div class="dp"><div class="c"><h2>Dashboard</h2><p class="hint">Staff only. Read only.</p><div class="tabs"><button data-tab="players" class="' + (S.tab === 'players' ? 'on' : 'secondary') + '">Players</button><button data-tab="boards" class="' + (S.tab === 'boards' ? 'on' : 'secondary') + '">Leaderboards</button></div></div>' + inner + '</div>';
    scr.querySelectorAll('[data-tab]').forEach(function(b){ b.onclick = function(){ S.tab = b.getAttribute('data-tab'); S.who = null; draw(); }; });
    scr.querySelectorAll('[data-u]').forEach(function(a){ a.onclick = function(){ open(a.getAttribute('data-u')); }; });
  }
  async function open(u){
    S.tab = 'players'; frame('<div class="c"><p class="hint">Loading ' + esc(u) + '...</p></div>');
    try{ S.who = await loadPlayer(u); }catch(e){ console.error(e); S.who = null; frame('<div class="c"><p class="bad">Could not load that player.</p></div>'); return; }
    draw(); window.scrollTo(0, 0);
  }
  async function draw(){
    if(!admin()){ frame('<div class="c"><p>This page is only for staff.</p></div>'); return; }
    if(S.tab === 'boards'){
      frame('<div class="c"><p class="hint">Loading...</p></div>');
      try{ if(!S.usage || !S.stats) await loadBoards(); frame(boards()); }
      catch(e){ console.error(e); frame('<div class="c"><p class="bad">Could not load (' + esc(e.code || 'error') + '). Publish the latest Firebase rules and reload.</p></div>'); }
      return;
    }
    if(S.who){
      frame(player(S.who));
      var b = $('dpBack'); if(b) b.onclick = function(){ S.who = null; draw(); };
      return;
    }
    var names = []; try{ if(!S.usage) await loadBoards(); names = Object.keys(S.usage); }catch(e){ console.error(e); }
    frame('<div class="c"><div class="k">Look up a player</div><div class="row"><input type="text" id="dpName" list="dpList" placeholder="username" autocomplete="off" maxlength="40"><button id="dpGo">Look up</button></div>' +
      '<datalist id="dpList">' + names.map(function(n){ return '<option value="' + esc(n) + '">'; }).join('') + '</datalist><p class="hint">Type a username exactly as it is written on the site. Suggestions are players seen since tracking began.</p></div>');
    var inp = $('dpName'), go = function(){ var v = inp.value.trim(); if(v) open(v); };
    $('dpGo').onclick = go; inp.onkeydown = function(e){ if(e.key === 'Enter') go(); };
  }
  window.renderDashboard = function(){
    if(typeof stopPoll === 'function') stopPoll();
    showScreen(KEY);
    S.usage = null; S.stats = null; S.who = null; S.tab = 'players'; draw(); window.scrollTo(0, 0);
  };
  var prevShow = window.showScreen;
  window.showScreen = function(n){ prevShow(n); scr.style.display = (n === KEY) ? 'block' : 'none'; if(n !== KEY){ var a = document.querySelector('#navbar [data-nav="' + KEY + '"]'); if(a) a.classList.remove('active'); } else { document.querySelectorAll('#navbar [data-nav]').forEach(function(a){ a.classList.toggle('active', a.dataset.nav === KEY); }); } };

  // nav link, admins only
  function syncNav(){
    var nav = $('navbar'); if(!nav) return;
    var l = nav.querySelector('[data-nav="' + KEY + '"]');
    if(admin() && !l){
      l = document.createElement('a'); l.dataset.nav = KEY; l.textContent = 'Dashboard';
      var help = nav.querySelector('[data-nav="help"]'); nav.insertBefore(l, help || null);
      l.onclick = function(){ window.renderDashboard(); };
    } else if(!admin() && l){ l.remove(); }
  }
  setInterval(syncNav, 3000); setTimeout(syncNav, 800);
  var prevAfter = window.afterAuth;
  window.afterAuth = async function(){ var r = await prevAfter.apply(this, arguments); try{ syncNav(); }catch(e){ console.error(e); } return r; };
})();
