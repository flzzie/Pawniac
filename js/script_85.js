// Admin Dashboard (staff only): look up any player, and leaderboards of time on the site, games analysed, active days and games played.
// Analytics and community awards. Data: hb/usage, hb/usageDay (script_84.js, counts from the day it shipped) plus what already exists (stats, history, ratings, achievements).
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

  var S = {tab:'ov', range:30, ov:null, who:null, usage:null, stats:null, err:null, ins:null};

  // ---- leaderboards -------------------------------------------------------------------------------------------------
  async function loadBoards(){
    var r = await Promise.all([val('hb/usage'), val('hb/stats')]);
    S.usage = r[0] || {}; S.stats = r[1] || {};
  }
  function table(title, rows, fmt, note, key){
    var C = window.PawniacCharts;
    if(C && key && rows.length) return '<div class="c"><div class="k">' + esc(title) + '</div>' + C.hbars(rows.map(function(x){ return {name:x.u, v:x[key], label:fmt(x)}; }), {link:true, color:C.PAL[title.length % C.PAL.length]}) + (note ? '<p class="hint">' + esc(note) + '</p>' : '') + '</div>';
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
    h += table('Most active time', top(rows, 'm'), function(x){ return mins(x.m); }, null, 'm');
    h += table('Most games analysed', top(rows, 'an'), function(x){ return x.an + ' games'; }, null, 'an');
    h += table('Most active days', top(rows, 'days'), function(x){ return x.days + ' days'; }, null, 'days');
    h += table('Most games played (all history)', top(games, 'n'), function(x){ return x.n + ' games'; }, 'From the win, loss and draw records. Bot games are not included.', 'n');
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
    h += (window.PawniacCharts ? window.PawniacCharts.line({labels:days.map(function(d){ return d.slice(5); }), full:days, h:130, unit:' min', series:[{name:'Active minutes', vals:vals}]}) : '') + (window.PawniacCharts ? '' : '<div class="bars' + (vals.some(function(v){ return v; }) ? '' : ' z') + '" title="Active minutes, last 14 days">' + vals.map(function(v, j){ return '<i style="height:' + Math.max(3, Math.round(v / mx * 100)) + '%" title="' + esc(days[j]) + ': ' + v + ' min' + ((P.days[days[j]] || {}).a ? ', ' + P.days[days[j]].a + ' analysed' : '') + '"></i>'; }).join('') + '</div>') +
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


  // ---- insights: funnel, retention, sources, players who stopped, feature use, Improve funnel, lobby wait ------------------
  var DAY = 86400000;
  async function loadIns(){
    var r = await Promise.all([val('hb/usage'), val('hb/stats'), val('hb/profile'), val('hb/featDay'), val('hb/waitDay'), val('hb/lab/invite'), val('hb/lab/record'), val('hb/lab/tickets'), val('hb/envStat').catch(function(){ return null; }), fetch('https://home.pawniac-support.workers.dev/stats').then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; })]);
    S.ins = {usage:r[0] || {}, stats:r[1] || {}, profile:r[2] || {}, feat:r[3] || {}, wait:r[4] || {}, inv:r[5] || {}, rec:r[6] || {}, tick:r[7] || {}, env:r[8] || {}, envOk:r[8] !== null, site:r[9]};
  }
  function pct(a, b){ return b ? Math.round(100 * a / b) + '%' : '-'; }
  function bar(a, b){ return '<div style="height:6px;border-radius:3px;background:var(--line);margin-top:4px"><div style="height:6px;border-radius:3px;background:var(--accent);width:' + (b ? Math.round(100 * a / b) : 0) + '%"></div></div>'; }
  function played(stats, u){ var v = stats[u] || {}, n = 0; Object.keys(v).forEach(function(k){ var o = v[k] || {}; n += num(o.w) + num(o.l) + num(o.d); }); return n; }
  function joinedOf(I, u){ var p = I.profile[u]; return p && typeof p.joined === 'number' ? p.joined : 0; }
  function insights(I){
    var now = Date.now(), U = I.usage, names = Object.keys(U);
    var firsts = names.map(function(u){ return num(U[u].first); }).filter(Boolean), since = firsts.length ? Math.min.apply(null, firsts) : 0;
    var h = '<div class="c"><p class="hint">' + (since ? 'Tracking started ' + d0(since) + '. Player groups below only include players who joined after that day, because older players have no first-game or source marker.' : 'No tracking data yet.') + '</p></div>';
    var cohort = Object.keys(I.profile).filter(function(u){ var j = joinedOf(I, u); return j && j >= since && since; });

    // 1. signup funnel, last 30 days
    var c30 = cohort.filter(function(u){ return now - joinedOf(I, u) <= 30 * DAY; });
    var f1 = c30.filter(function(u){ return U[u] && U[u].g1; }).length, f2 = c30.filter(function(u){ return played(I.stats, u) > 0; }).length, f3 = c30.filter(function(u){ return U[u] && num(U[u].days) >= 2; }).length;
    var fun = [['Registered', c30.length], ['Started a first game', f1], ['Finished a game', f2], ['Came back on another day', f3]];
    h += '<div class="c"><div class="k">Signup funnel, joined in the last 30 days</div>' + (window.PawniacCharts ? window.PawniacCharts.hbars(fun.map(function(x){ return {name:x[0], v:x[1], label:x[1] + ' (' + pct(x[1], c30.length) + ')'}; })) : fun.map(function(x){ return '<div><div class="row" style="justify-content:space-between"><span>' + x[0] + '</span><b>' + x[1] + ' <span class="hint">' + pct(x[1], c30.length) + '</span></b></div>' + bar(x[1], c30.length) + '</div>'; }).join('')) + '</div>';

    // 2. weekly retention
    var rows = [];
    for(var w = 0; w < 8; w++){
      var a = now - (w + 1) * 7 * DAY, b = now - w * 7 * DAY;
      var g = cohort.filter(function(u){ var j = joinedOf(I, u); return j > a && j <= b; });
      var cell = function(n){ var el = g.filter(function(u){ return joinedOf(I, u) + n * DAY <= now; }); if(!el.length) return '<td>-</td>'; var k = el.filter(function(u){ return U[u] && num(U[u].last) >= joinedOf(I, u) + n * DAY; }).length; return '<td style="background:rgba(62,207,142,' + (0.08 + 0.6 * k / el.length).toFixed(2) + ');text-align:center">' + pct(k, el.length) + '</td>'; };
      rows.push('<tr><td>' + esc(d0(a + 1)) + '</td><td>' + g.length + '</td>' + cell(1) + cell(7) + cell(30) + '</tr>');
    }
    h += '<div class="c"><div class="k">Retention by week joined</div><table><thead><tr><th>Week from</th><th>Joined</th><th>Day 1</th><th>Day 7</th><th>Day 30</th></tr></thead><tbody>' + rows.join('') + '</tbody></table><p class="hint">Share of the week\'s new players seen again at least 1, 7 or 30 days after joining. A dash means too early or nobody.</p></div>';

    // 3. sources
    var src = {}, camp = {}, nsrc = 0;
    names.forEach(function(u){ var x = U[u].src; if(!x || !x.r) return; nsrc++; src[x.r] = (src[x.r] || 0) + 1; if(x.u) camp[x.u] = (camp[x.u] || 0) + 1; });
    var lst = function(o){ return Object.keys(o).sort(function(a, b){ return o[b] - o[a]; }).slice(0, 15).map(function(k){ return '<tr><td>' + esc(k) + '</td><td>' + o[k] + '</td><td>' + pct(o[k], nsrc) + '</td></tr>'; }).join(''); };
    h += '<div class="c"><div class="k">Where new players came from</div>' + (nsrc ? '<table><thead><tr><th>Site</th><th>Players</th><th></th></tr></thead><tbody>' + lst(src) + '</tbody></table>' + (Object.keys(camp).length ? '<table><thead><tr><th>Campaign tag</th><th>Players</th><th></th></tr></thead><tbody>' + lst(camp) + '</tbody></table>' : '') : '<p class="hint">Nothing yet. A player is counted once, on the first visit before they sign up. "direct" means no referring site.</p>') + '</div>';

    // 4. stopped
    var st7 = names.filter(function(u){ return num(U[u].last) && now - num(U[u].last) > 7 * DAY && num(U[u].days) >= 3; }).sort(function(a, b){ return num(U[b].last) - num(U[a].last); });
    h += '<div class="c"><div class="k">Players who stopped</div><p class="hint">Not seen for 7 days after at least 3 active days: ' + st7.length + '</p>' + (st7.length ? '<table><thead><tr><th></th><th>Player</th><th>Active days</th><th>Last seen</th></tr></thead><tbody>' + st7.slice(0, 30).map(function(u, i){ return '<tr><td>' + (i + 1) + '</td><td><a data-u="' + esc(u) + '">' + esc(u) + '</a></td><td>' + num(U[u].days) + '</td><td>' + esc(ago(num(U[u].last))) + '</td></tr>'; }).join('') + '</tbody></table>' : '') + '</div>';

    // 5. feature use
    var NAMES = {lobby:'Find a game page', leaderboard:'Leaderboard', bot:'Play a bot page', watch:'Watch', quiz:'Quiz', puzzle:'Puzzles', predict:'Predict', minigames:'Mini games', analyze:'Analyze', achievements:'Achievements', improve:'Improve', g_standard:'Games started: standard', g_hb:'Games started: Hand and Brain', g_auction:'Games started: Auction', g_double:'Games started: Double', g_team:'Games started: Team', g_bot:'Games started: against a bot'};
    var days = Object.keys(I.feat).sort(), t0 = new Date(now).toISOString().slice(0, 10);
    var sum = function(k, n){ var c = new Date(now - n * DAY).toISOString().slice(0, 10), t = 0; days.forEach(function(d){ if(d > c) t += num((I.feat[d] || {})[k]); }); return t; };
    var fr = Object.keys(NAMES).map(function(k){ return {k:k, d:sum(k, 1), w:sum(k, 7), m:sum(k, 30)}; }).sort(function(a, b){ return b.w - a.w; });
    h += '<div class="c"><div class="k">Feature use</div><table><thead><tr><th></th><th>24 h</th><th>7 days</th><th>30 days</th></tr></thead><tbody>' + fr.map(function(x){ return '<tr><td>' + esc(NAMES[x.k]) + '</td><td>' + x.d + '</td><td>' + x.w + '</td><td>' + x.m + '</td></tr>'; }).join('') + '</tbody></table><p class="hint">Times a page was opened or a game started, all players together. Today is ' + t0 + ' (UTC).</p></div>';

    // 6. Improve funnel
    var recs = Object.keys(I.rec), tk = Object.keys(I.tick).map(function(k){ return I.tick[k] || {}; });
    var imp = [['Invited', Object.keys(I.inv).length], ['Started the Check-Up', names.filter(function(u){ return U[u].cs; }).length], ['Finished the Check-Up', recs.length], ['Trained on 3 or more days', recs.filter(function(u){ return Object.keys((I.rec[u] || {}).hist || {}).length >= 3; }).length], ['Finished a Sprint', recs.filter(function(u){ return Object.keys((I.rec[u] || {}).sprints || {}).length > 0; }).length], ['Asked for a review', tk.length], ['Reviews answered', tk.filter(function(t){ return t.status === 'answered'; }).length]];
    h += '<div class="c"><div class="k">Improve funnel</div>' + (window.PawniacCharts ? window.PawniacCharts.hbars(imp.map(function(x){ return {name:x[0], v:x[1]}; }), {color:window.PawniacCharts.PAL[4]}) : imp.map(function(x, i){ return '<div class="row" style="justify-content:space-between"><span>' + x[0] + '</span><b>' + x[1] + '</b></div>'; }).join('')) + '<p class="hint">"Started the Check-Up" is counted from the day tracking began. The rest is all time. Reviews are counts of tickets, not players.</p></div>';

    // 7. lobby wait
    var byTc = {}, byHr = {};
    Object.keys(I.wait).forEach(function(d){ if(d <= new Date(now - 30 * DAY).toISOString().slice(0, 10)) return; var D = I.wait[d] || {}; Object.keys(D).forEach(function(tc){ Object.keys(D[tc] || {}).forEach(function(hr){ var x = D[tc][hr] || {}, n = num(x.n), sec = num(x.s); (byTc[tc] = byTc[tc] || {n:0, s:0}).n += n; byTc[tc].s += sec; (byHr[hr] = byHr[hr] || {n:0, s:0}).n += n; byHr[hr].s += sec; }); }); });
    var tcs = Object.keys(byTc).sort(function(a, b){ return byTc[b].n - byTc[a].n; });
    var hrs = []; for(var q = 0; q < 24; q++) hrs.push(byHr[q] || {n:0, s:0});
    var maxN = Math.max.apply(null, hrs.map(function(x){ return x.n; }).concat([1]));
    h += '<div class="c"><div class="k">Lobby wait, last 30 days</div>' + (tcs.length ? '<table><thead><tr><th>Time control</th><th>Matches</th><th>Average wait</th></tr></thead><tbody>' + tcs.map(function(t){ return '<tr><td>' + esc(t) + '</td><td>' + byTc[t].n + '</td><td>' + Math.round(byTc[t].s / byTc[t].n) + ' s</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="hint">Matches by hour (UTC), 0 to 23</div>' + (window.PawniacCharts ? window.PawniacCharts.line({labels:hrs.map(function(x, q){ return String(q); }), full:hrs.map(function(x, q){ return q + ':00 UTC'; }), h:130, series:[{name:'Matches', vals:hrs.map(function(x){ return x.n; })}]}) : '') : '<p class="hint">Nothing yet. A match is counted when someone searching is paired. Cancelled searches are not counted.</p>') + '</div>';

    // 8. devices, browsers and places
    var E = I.env || {}, eu = Object.keys(E), nd = {}, nb = {}, no = {}, nct = {}, nc = {}, rows8 = 0;
    eu.forEach(function(u){ var P = E[u] || {}; Object.keys(P).forEach(function(d){ var x = P[d] || {}; rows8++; nd[d] = (nd[d] || 0) + 1; if(x.b) nb[x.b] = (nb[x.b] || 0) + 1; if(x.o) no[x.o] = (no[x.o] || 0) + 1; if(x.ct) nct[x.ct] = (nct[x.ct] || 0) + 1; if(x.c) nc[x.c] = (nc[x.c] || 0) + 1; }); });
    var viz = function(o, title, lim, fmt){ var C = window.PawniacCharts, ks = Object.keys(o || {}).sort(function(a, b){ return o[b] - o[a]; }), items = ks.slice(0, lim).map(function(k){ return {name:fmt ? fmt(k) : k, v:o[k]}; });
      if(ks.length > lim && lim <= 8){ var t = 0; ks.slice(lim - 1).forEach(function(k){ t += o[k]; }); items = items.slice(0, lim - 1).concat([{name:'Others', v:t}]); }
      var bars = title === 'Country' || title === 'Came from';
      return '<div><h3>' + esc(title) + '</h3>' + (!C ? '' : bars ? C.hbars(items, {pct:true}) : C.donut(items, {label:'total'})) + '</div>'; };
    var tbl = viz;
    var cname = function(k){ try{ return (new Intl.DisplayNames(['en'], {type:'region'})).of(k) || k; }catch(e){ return k; } };
    var W = I.site, wsum = function(o){ var t = 0; Object.keys(o || {}).forEach(function(k){ t += o[k]; }); return t; };
    var wtbl = viz;
    var cn2 = function(k){ if(k === '??') return 'Unknown'; try{ return (new Intl.DisplayNames(['en'], {type:'region'})).of(k) || k; }catch(e){ return k; } };
    h += '<div class="c"><div class="k">All visitors, signed in or not</div>' + (W && W.n ? '<p class="hint">' + W.n + ' different visitors since ' + d0(Date.parse(W.since) || now) + '. Each visitor is counted once. Bots and servers are left out. Updates by itself.</p>' + '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">' + wtbl(W.dev, 'Device', 5, function(k){ return k === 'desktop' ? 'Computer' : k === 'mobile' ? 'Mobile' : k === 'tablet' ? 'Tablet' : k; }) + wtbl(W.br, 'Browser', 8) + wtbl(W.os, 'System', 8) + wtbl(W.ct, 'Continent', 8) + '</div>' + wtbl(W.c, 'Country', 15, cn2) + wtbl(W.ref, 'Came from', 10) + '<p class="hint">Tablets are a guess for iPads, which look like Macs to websites.</p>' : '<p class="hint">Could not read the visitor counter. Check that the worker is updated and the VISIT_STATS storage is connected.</p>') + '</div>';
    h += '<div class="c"><div class="k">Devices, browsers and places</div>' + (rows8 ? '<p class="hint">' + eu.length + ' players, ' + rows8 + ' devices. A player on a phone and a laptop counts once on each.</p>' + '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">' + tbl(nd, 'Device', 5, function(k){ return k === 'desktop' ? 'Computer' : k === 'mobile' ? 'Mobile' : k === 'tablet' ? 'Tablet' : k; }) + tbl(nb, 'Browser', 8) + tbl(no, 'System', 8) + tbl(nct, 'Continent', 8) + '</div>' + tbl(nc, 'Country', 15, cname) + '<p class="hint">Only signed in players who opened the site after this shipped. Place comes from the browser language and time zone, so it is a good guess, not exact.</p>' : (I.envOk ? '<p class="hint">Nothing yet. Each player is counted the next time they open the site.</p>' : '<p class="bad">Could not read it. Publish the latest Firebase rules (the envStat block) and reload.</p>')) + '</div>';
    return h;
  }

  // ---- overview: charts over time ---------------------------------------------------------------------------------------
  async function loadOv(){
    var P = function(p){ return val(p).catch(function(){ return null; }); };
    var r = await Promise.all([P('hb/usageDay'), P('hb/featDay'), P('hb/profile'), P('hb/usage'), fetch('https://home.pawniac-support.workers.dev/stats').then(function(x){ return x.ok ? x.json() : null; }).catch(function(){ return null; }), P('hb/envStat')]);
    S.ov = {ud:r[0] || {}, feat:r[1] || {}, prof:r[2] || {}, usage:r[3] || {}, site:r[4], env:r[5] || {}, at:Date.now()};
  }
  function dayKeys(n){ var o = []; for(var i = n - 1; i >= 0; i--) o.push(new Date(Date.now() - i * DAY).toISOString().slice(0, 10)); return o; }
  var GNAME = {g_standard:'Standard games', g_hb:'Hand and Brain games', g_auction:'Auction games', g_double:'Double games', g_team:'Team games', g_bot:'Bot games'};
  var FNAME = {lobby:'Find a game', leaderboard:'Leaderboard', bot:'Play a bot', watch:'Watch', quiz:'Quiz', puzzle:'Puzzles', predict:'Predict', minigames:'Mini games', analyze:'Analyze', achievements:'Achievements', improve:'Improve'};
  function overview(O){
    var C = window.PawniacCharts; if(!C) return '<div class="c"><p class="bad">Charts did not load. Reload the page.</p></div>';
    var n = S.range, days = dayKeys(n), lab = days.map(function(d){ return d.slice(5); });
    var act = days.map(function(d){ var c = 0; Object.keys(O.ud).forEach(function(u){ var x = (O.ud[u] || {})[d]; if(x && (num(x.m) > 0 || num(x.a) > 0)) c++; }); return c; });
    var minu = days.map(function(d){ var t = 0; Object.keys(O.ud).forEach(function(u){ var x = (O.ud[u] || {})[d]; if(x) t += num(x.m); }); return t; });
    var ana = days.map(function(d){ var t = 0; Object.keys(O.ud).forEach(function(u){ var x = (O.ud[u] || {})[d]; if(x) t += num(x.a); }); return t; });
    var sign = days.map(function(d){ var t = 0; Object.keys(O.prof).forEach(function(u){ var j = (O.prof[u] || {}).joined; if(typeof j === 'number' && new Date(j).toISOString().slice(0, 10) === d) t++; }); return t; });
    var gs = days.map(function(d){ var t = 0, f = O.feat[d] || {}; Object.keys(GNAME).forEach(function(k){ t += num(f[k]); }); return t; });
    var h = '<div class="c"><div class="row" style="justify-content:space-between"><div class="prange">' + [7, 30, 90].map(function(r){ return '<button data-range="' + r + '" class="' + (S.range === r ? 'on' : '') + '">Last ' + r + ' days</button>'; }).join('') + '</div><div class="row"><span class="hint">Updated ' + esc(ago(O.at)) + '</span><button class="secondary" id="ovRefresh">Refresh</button></div></div>' +
      '<div class="grid" style="margin-top:6px">' +
      C.kpi('New players', sign) + C.kpi('Active players per day', act, {avg:true, fmt:function(v){ return Math.round(v * 10) / 10; }}) +
      C.kpi('Active hours', minu.map(function(m){ return m / 60; }), {fmt:function(v){ return Math.round(v * 10) / 10; }}) + C.kpi('Games started', gs) + C.kpi('Games analysed', ana) + '</div></div>';
    h += '<div class="c"><div class="k">Players per day</div>' + C.line({labels:lab, full:days, series:[{name:'Active players', vals:act}, {name:'New players', vals:sign}]}) + '<p class="hint">Hover for exact numbers. Click a name to hide or show a line. Days are UTC. Activity is counted from the day tracking began.</p></div>';
    h += '<div class="c"><div class="k">Games and analysis per day</div>' + C.line({labels:lab, full:days, series:[{name:'Games started', vals:gs}, {name:'Games analysed', vals:ana}]}) + '</div>';
    var ft = {}; days.forEach(function(d){ var f = O.feat[d] || {}; Object.keys(f).forEach(function(k){ if(FNAME[k]) ft[k] = (ft[k] || 0) + num(f[k]); }); });
    var top = Object.keys(ft).sort(function(a, b){ return ft[b] - ft[a]; });
    h += '<div class="c"><div class="k">What players open</div>' + (top.length ? C.line({labels:lab, full:days, h:200, series:top.slice(0, 6).map(function(k, i){ return {name:FNAME[k], vals:days.map(function(d){ return num((O.feat[d] || {})[k]); }), area:false, on:i < 4}; })}) + '<div style="margin-top:8px">' + C.hbars(top.map(function(k){ return {name:FNAME[k], v:ft[k]}; })) + '</div><p class="hint">Page opens in the last ' + n + ' days, all players together.</p>' : '<p class="hint">Nothing yet.</p>') + '</div>';
    var W = O.site;
    if(W && W.n){
      var L = function(o, ren){ return Object.keys(o || {}).sort(function(a, b){ return o[b] - o[a]; }).map(function(k){ return {name:ren ? ren(k) : k, v:o[k]}; }); };
      var cn = function(k){ if(k === '??') return 'Unknown'; try{ return (new Intl.DisplayNames(['en'], {type:'region'})).of(k) || k; }catch(e){ return k; } };
      var dv = function(k){ return k === 'desktop' ? 'Computer' : k === 'mobile' ? 'Mobile' : k === 'tablet' ? 'Tablet' : k; };
      var top8 = function(a){ if(a.length <= 8) return a; var t = a.slice(7).reduce(function(x, y){ return x + y.v; }, 0); return a.slice(0, 7).concat([{name:'Others', v:t}]); };
      h += '<div class="c"><div class="k">Who visits, all visitors</div><p class="hint" style="margin:0">' + W.n + ' different visitors since ' + esc(d0(Date.parse(W.since) || O.at)) + ', each counted once.</p>' +
        '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-top:6px"><div><h3>Device</h3>' + C.donut(L(W.dev, dv), {label:'visitors'}) + '</div><div><h3>Browser</h3>' + C.donut(top8(L(W.br)), {label:'visitors'}) + '</div><div><h3>Continent</h3>' + C.donut(L(W.ct), {label:'visitors'}) + '</div><div><h3>System</h3>' + C.donut(top8(L(W.os)), {label:'visitors'}) + '</div></div>' +
        '<h3 style="margin-top:10px">Top countries</h3>' + C.hbars(L(W.c, cn).slice(0, 12), {pct:true}) + '<h3 style="margin-top:10px">Where they came from</h3>' + C.hbars(L(W.ref).slice(0, 8), {pct:true, color:C.PAL[2]}) + '</div>';
    } else h += '<div class="c"><div class="k">Who visits</div><p class="hint">Could not read the visitor counter. Check that the worker is updated and VISIT_STATS is connected.</p></div>';
    var cnt = {}, nd = 0; Object.keys(O.env).forEach(function(u){ Object.keys(O.env[u] || {}).forEach(function(d){ cnt[d] = (cnt[d] || 0) + 1; nd++; }); });
    if(nd) h += '<div class="c"><div class="k">Signed in players, devices</div>' + C.donut(Object.keys(cnt).sort(function(a, b){ return cnt[b] - cnt[a]; }).map(function(k){ return {name:k === 'desktop' ? 'Computer' : k === 'mobile' ? 'Mobile' : 'Tablet', v:cnt[k]}; }), {label:'devices'}) + '</div>';
    var tp = Object.keys(O.usage).map(function(u){ return {u:u, m:num(O.usage[u].m)}; }).filter(function(x){ return x.m > 0; }).sort(function(a, b){ return b.m - a.m; }).slice(0, 8);
    h += '<div class="c"><div class="k">Most active players, total time</div>' + C.hbars(tp.map(function(x){ return {name:x.u, v:Math.round(x.m / 6) / 10}; }), {color:C.PAL[1]}) + '<p class="hint">Hours on the site. Click Leaderboards for the full list.</p></div>';
    return h;
  }
  function wireOv(){
    scr.querySelectorAll('[data-range]').forEach(function(b){ b.onclick = function(){ S.range = +b.getAttribute('data-range'); frame(overview(S.ov)); wireOv(); }; });
    var rf = $('ovRefresh'); if(rf) rf.onclick = function(){ S.ov = null; draw(); };
  }

  // ---- page ---------------------------------------------------------------------------------------------------------
  function frame(inner){
    scr.innerHTML = '<div class="dp"><div class="c"><h2>Dashboard</h2><p class="hint">Staff only.</p><div class="tabs"><button data-tab="ov" class="' + (S.tab === 'ov' ? 'on' : 'secondary') + '">Overview</button><button data-tab="players" class="' + (S.tab === 'players' ? 'on' : 'secondary') + '">Players</button><button data-tab="boards" class="' + (S.tab === 'boards' ? 'on' : 'secondary') + '">Leaderboards</button><button data-tab="ins" class="' + (S.tab === 'ins' ? 'on' : 'secondary') + '">Insights</button><button data-tab="awards" class="' + (S.tab === 'awards' ? 'on' : 'secondary') + '">Award achievements</button></div></div>' + inner + '</div>';
    scr.querySelectorAll('[data-tab]').forEach(function(b){ b.onclick = function(){ S.tab = b.getAttribute('data-tab'); S.who = null; draw(); }; });
    scr.querySelectorAll('[data-u]').forEach(function(a){ a.onclick = function(){ open(a.getAttribute('data-u')); }; });
    if(window.PawniacCharts){ window.PawniacCharts.wire(scr); window.PawniacCharts.fit(scr); }
  }
  var NAMES = null;
  async function allNames(){
    if(!NAMES){ var p = await val('hb/profile').catch(function(){ return null; }); NAMES = Object.keys(p || {}); }
    return NAMES;
  }
  async function open(u){
    try{
      var list = await allNames(), low = String(u).trim().toLowerCase(), hit = list.indexOf(u) >= 0 ? u : list.filter(function(n){ return n.toLowerCase() === low; })[0];
      if(hit) u = hit;
      else if(list.length && !(S.usage && S.usage[u])){ S.tab = 'players'; S.who = null; frame('<div class="c"><p class="bad">No player named "' + esc(u) + '". Check the spelling.</p><button class="secondary" id="dpBack">Back</button></div>'); var bb = $('dpBack'); if(bb) bb.onclick = function(){ draw(); }; return; }
    }catch(e){ console.error(e); }
    S.tab = 'players'; frame('<div class="c"><p class="hint">Loading ' + esc(u) + '...</p></div>');
    try{ S.who = await loadPlayer(u); }catch(e){ console.error(e); S.who = null; frame('<div class="c"><p class="bad">Could not load that player.</p></div>'); return; }
    draw(); window.scrollTo(0, 0);
  }
  async function draw(){
    if(!admin()){ frame('<div class="c"><p>This page is only for staff.</p></div>'); return; }
    if(S.tab === 'awards'){
      frame('<div class="c" id="dpAwards"></div>');
      communityAwards.admin($('dpAwards'));
      return;
    }
    if(S.tab === 'ov'){
      frame('<div class="c"><p class="hint">Loading the charts...</p></div>');
      try{ if(!S.ov) await loadOv(); if(S.tab !== 'ov') return; frame(overview(S.ov)); wireOv(); }
      catch(e){ if(S.tab === 'awards') return; console.error(e); frame('<div class="c"><p class="bad">Could not load (' + esc(e.code || 'error') + '). Publish the latest Firebase rules and reload.</p></div>'); }
      return;
    }
    if(S.tab === 'ins'){
      frame('<div class="c"><p class="hint">Loading...</p></div>');
      try{ if(!S.ins) await loadIns(); if(S.tab !== 'ins') return; frame(insights(S.ins)); }
      catch(e){ if(S.tab === 'awards') return; console.error(e); frame('<div class="c"><p class="bad">Could not load (' + esc(e.code || 'error') + '). Publish the latest Firebase rules and reload.</p></div>'); }
      return;
    }
    if(S.tab === 'boards'){
      frame('<div class="c"><p class="hint">Loading...</p></div>');
      try{ if(!S.usage || !S.stats) await loadBoards(); if(S.tab !== 'boards') return; frame(boards()); }
      catch(e){ if(S.tab === 'awards') return; console.error(e); frame('<div class="c"><p class="bad">Could not load (' + esc(e.code || 'error') + '). Publish the latest Firebase rules and reload.</p></div>'); }
      return;
    }
    if(S.who){
      frame(player(S.who));
      var b = $('dpBack'); if(b) b.onclick = function(){ S.who = null; draw(); };
      return;
    }
    var names = []; try{ if(!S.usage) await loadBoards(); names = Object.keys(S.usage); var more = await allNames(); more.forEach(function(n){ if(names.indexOf(n) < 0) names.push(n); }); }catch(e){ console.error(e); }
    if(S.tab === 'awards') return;
    frame('<div class="c"><div class="k">Look up a player</div><div class="row"><input type="text" id="dpName" list="dpList" placeholder="username" autocomplete="off" maxlength="40"><button id="dpGo">Look up</button></div>' +
      '<datalist id="dpList">' + names.map(function(n){ return '<option value="' + esc(n) + '">'; }).join('') + '</datalist><p class="hint">Type a username exactly as it is written on the site. Capital letters do not matter.</p></div>');
    var inp = $('dpName'), go = function(){ var v = inp.value.trim(); if(v) open(v); };
    $('dpGo').onclick = go; inp.onkeydown = function(e){ if(e.key === 'Enter') go(); };
  }
  window.renderDashboard = function(){
    if(typeof stopPoll === 'function') stopPoll();
    showScreen(KEY);
    S.usage = null; S.stats = null; S.ins = null; S.ov = null; S.who = null; S.tab = 'ov'; draw(); window.scrollTo(0, 0);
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
