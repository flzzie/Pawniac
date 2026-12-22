// Pawniac Improve: credits, review tickets, volunteers and the organizer view (staff preview for now).
// Data (all under hb/lab/):  credits/<user>/bal   tickets/<id>   mine/<user>/<id>   volunteers/<user>   reviewers/<user>
(function(){
  'use strict';
  var COST = 10, START_BAL = 10, CAP = 30, MAX_OPEN = 2, MIN_W = 150, MAX_W = 300;
  var TAGS = {'Tactics':['Missed threat','Missed tactic for me','Fork or double attack','Pin or skewer','Discovered attack','Back-rank weakness','Overloaded piece','Sacrifice not seen'],
    'Calculation':['Calculation too shallow','Skipped a candidate move','Forcing moves ignored','Wrong move order','Blundered when winning'],
    'Strategy':['Weak pawn structure','Bad piece placement','Ignored opponent\'s plan','Wrong trade','Passive play','Lost the initiative'],
    'Opening':['Broke opening principles','Early queen moves','Delayed development','King left in centre'],
    'King and defence':['King safety','Attacked without enough pieces','Missed a defensive resource'],
    'Endgame':['Basic endgame technique','Pawn endgames','Rook endgames','Converting an advantage'],
    'Practical':['Time management','Rushed under pressure']};
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function num(x, d){ x = Number(x); return isFinite(x) ? x : (d || 0); }
  function me(){ try{ return ME && ME.username ? ME.username : null; }catch(e){ return null; } }
  function admin(){ try{ return !!(window.pawniacIsAdmin && window.pawniacIsAdmin()); }catch(e){ return false; } }
  function words(s){ return String(s || '').trim().split(/\s+/).filter(Boolean).length; }
  function ago(ts){ var m = Math.max(0, Math.round((Date.now() - num(ts)) / 60000)); return m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' days'; }
  function newId(){ return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var DENIED = false;
  function get(p){ return db.ref(p).once('value').then(function(s){ return s.val(); }).catch(function(e){ console.error(e); DENIED = true; return null; }); }
  var CSS = '.hb-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.hb-body{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px;min-height:200px}' +
    '.hb .coins{display:flex;align-items:center;gap:7px;border:1px solid var(--line);background:var(--card);border-radius:999px;padding:6px 14px}.hb .coins b{font-size:18px}.hb .coins span{color:var(--muted);font-size:13px}' +
    '.hb .tabs{background:var(--soft);border-radius:12px;padding:4px;gap:2px}.hb .tabs button{border:0;background:transparent;border-radius:9px;color:var(--ink)}.hb .tabs button.on{box-shadow:0 2px 8px rgba(0,0,0,.18)}' +
    '.hb{display:flex;flex-direction:column;gap:14px}.hb .tabs{display:flex;gap:6px;flex-wrap:wrap}.hb .tabs button{padding:7px 14px}.hb .tabs button.on{background:var(--accent);color:#fff;border-color:var(--accent)}' +
    '.hb .it{border:1px solid var(--line);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:6px}.hb .it .r{display:flex;gap:10px;justify-content:space-between;align-items:center;flex-wrap:wrap}' +
    '.hb textarea,.hb input[type=text],.hb input[type=number]{width:100%;box-sizing:border-box;font:inherit;color:var(--ink);background:transparent;border:1px solid var(--line);border-radius:10px;padding:10px 12px}.hb textarea:focus,.hb input[type=text]:focus,.hb input[type=number]:focus{outline:0;border-color:var(--accent)}.hb textarea{min-height:90px}' +
    '.hb .tg{display:flex;gap:6px;flex-wrap:wrap}.hb .tg button{padding:3px 10px;font-size:12px;border-radius:999px;background:transparent;border:1px solid var(--line);color:var(--ink)}.hb .tg button.on{background:var(--accent);color:#fff;border-color:var(--accent)}' +
    '.hb .grp{font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;margin:8px 0 4px}.hb .ok{color:var(--accent);font-weight:600}.hb .bad{color:#b3261e}' +
    '.hb .kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}.hb .kpi div{border:1px solid var(--line);border-radius:10px;padding:10px}.hb .kpi b{display:block;font-size:22px}';
  CSS += '.hb .subtabs{display:flex;gap:18px;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:0 4px}.hb .subtabs button{background:none;border:0;border-bottom:2px solid transparent;border-radius:0;padding:8px 2px;color:var(--muted);font-weight:600;cursor:pointer}.hb .subtabs button.on{color:var(--ink);border-bottom-color:var(--accent)}';
  CSS += '.hb .dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#d32f2f;margin-left:7px;vertical-align:middle}.hb-body{padding:28px}.hb .frm{max-width:660px;margin:0 auto;display:flex;flex-direction:column;gap:20px}' +
    '.hb .frm h3{margin:0;font-size:24px;letter-spacing:-.01em}.hb .frm .lead{margin:6px 0 0;color:var(--muted);line-height:1.6}' +
    '.hb .fld{display:flex;flex-direction:column;gap:6px}.hb .fld label{font-weight:600;font-size:15px}.hb .fld .sub{color:var(--muted);font-size:13px;line-height:1.5}' +
    '.hb .fld textarea,.hb .fld input[type=text],.hb .fld input[type=number]{width:100%;box-sizing:border-box;font:inherit;font-size:15px;line-height:1.5;color:var(--ink);background:transparent;border:1px solid var(--line);border-radius:12px;padding:13px 15px;transition:border-color .15s,box-shadow .15s}' +
    '.hb .fld textarea{min-height:150px;resize:vertical}.hb .fld input[type=number]{max-width:200px}' +
    '.hb .fld textarea:focus,.hb .fld input:focus{outline:0;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 22%,transparent)}' +
    '.hb .fld .cnt{align-self:flex-end;font-size:12px;color:var(--muted)}.hb .fld .cnt.ok{color:var(--accent)}' +
    '.hb .frow{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;padding-top:4px}' +
    '.hb .frow button{padding:12px 26px;border-radius:12px;font-size:15px;font-weight:700}' +
    '.hb .cost{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:6px 14px;font-size:13px;color:var(--muted)}.hb .cost b{color:var(--ink)}' +
    '.hb .note{border:1px solid var(--line);border-radius:14px;padding:18px 20px;line-height:1.6;max-width:660px;margin:0 auto}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  var S = {tab:'record', role:null, bal:null, msg:'', gate:false, hasRec:true};
  async function loadBase(){
    var u = me();
    var res = await Promise.all([get('hb/lab/credits/' + u + '/bal'), get('hb/lab/reviewers/' + u), S.gate ? get('hb/lab/record/' + u + '/est') : null]);
    S.bal = res[0]; S.rev = res[1];
    try{ S.inv = window.ImprovePlay ? (await window.ImprovePlay.inbox()).length : 0; }catch(e){ S.inv = 0; }
    if(S.gate) S.hasRec = !!(res[2] && Object.keys(res[2]).length);
    if(S.bal === null || S.bal === undefined){ S.bal = START_BAL; try{ await db.ref('hb/lab/credits/' + u + '/bal').set(START_BAL); }catch(e){ console.error(e); } }
    S.bal = num(S.bal);
  }
  // Submit a unique claim with the balance. The rules check both atomically.
  async function addCredits(n, event, kind){
    var u = me(), ref = db.ref('hb/lab/credits/' + u);
    var current = (await ref.child('bal').once('value')).val();
    if(u !== me() || typeof current !== 'number') throw Error('Balance unavailable');
    var update = {bal:Math.min(CAP, current + n), event:event};
    update['claims/' + event] = firebase.database.ServerValue.TIMESTAMP;
    if(kind) update[kind] = firebase.database.ServerValue.TIMESTAMP;
    await ref.update(update);
    if(u === me()) S.bal = update.bal;
  }

  function mount(el, opts){
    S.gate = !!(opts && opts.checkupFirst); if(!S.gate) S.hasRec = true; S.tab = 'record';
    if(!me()){ el.innerHTML = '<p class="hint">Log in first.</p>'; return; }
    el.innerHTML = '<div class="hint">Loading...</div>';
    loadBase().then(function(){ shell(el); }).catch(function(e){ console.error(e); el.innerHTML = '<p class="hint bad">Could not load. Reload the page and try again.</p>'; });
  }
  function shell(el){
    if(S.gate && !S.hasRec){       // early-access players meet the Check-Up first; the rest opens after it
      el.innerHTML = '<div class="hb"><div id="hbBody" class="hb-body"></div></div>';
      tRecord(el.querySelector('#hbBody'));
      S.root = el; return;
    }
    S.root = el;
    try{ if(window.ImproveLichess && window.ImproveLichess.tabFlag()) S.tab = 'games'; }catch(e){}     // back from the Lichess login
    var GROUP = {record:'train', ask:'reviews', mine:'reviews', vol:'reviews', queue:'reviews', partners:'partners', games:'more', dash:'more'};
    var MAIN = [['train', 'Train', 'record'], ['reviews', 'Reviews', 'ask'], ['partners', 'Partners' + (S.inv ? '<i class="dot" title="You have an invitation"></i>' : ''), 'partners'], ['more', 'More', 'games']];
    var SUBS = {
      reviews: [['ask', 'Ask for a review'], ['mine', 'My tickets'], ['vol', S.rev ? 'Reviewer' : 'Volunteer']].concat((S.rev || admin()) ? [['queue', 'Queue']] : []),
      more: [['games', 'Game report']].concat(admin() ? [['dash', 'Organizer']] : [])
    };
    var grp = GROUP[S.tab] || 'train', subs = SUBS[grp] || [];
    var COIN = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="var(--gold)"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/></svg>';
    el.innerHTML = '<div class="hb"><div class="hb-top"><div class="tabs">' + MAIN.map(function(t){ return '<button class="secondary' + (grp === t[0] ? ' on' : '') + '" data-main="' + t[2] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="coins" title="A review costs ' + COST + ' credits. You can hold up to ' + CAP + '.">' + COIN + '<b>' + S.bal + '</b><span>credits</span></div></div>' +
      (DENIED ? '<p class="hint bad">Some data could not be read. The Firebase rules for the lab are probably not published yet.</p>' : '') + (subs.length > 1 ? '<div class="subtabs">' + subs.map(function(t){ return '<button class="' + (S.tab === t[0] ? 'on' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' : '') + '<div id="hbBody" class="hb-body"></div></div>';
    el.querySelector('.hb').onclick = function(e){ var b = e.target.closest('[data-main],[data-tab]'); if(!b || !el.querySelector('.hb').contains(b) || b.closest('#hbBody')) return; S.tab = b.getAttribute('data-main') || b.getAttribute('data-tab'); S.msg = ''; shell(el); };
    var body = el.querySelector('#hbBody');
    ({record: tRecord, ask: tAsk, mine: tMine, partners: tPartners, games: tGames, vol: tVol, queue: tQueue, dash: tDash})[S.tab](body, el);
  }
  function refresh(el){ loadBase().then(function(){ shell(el); }); }

  function tRecord(body){ if(window.ImproveLab) window.ImproveLab.mount(body); }
  function tGames(body){ if(window.ImproveGames) window.ImproveGames.mount(body); else if(window.ImproveLichess) window.ImproveLichess.mount(body); }
  function tPartners(body){ if(window.ImprovePartners) window.ImprovePartners.mount(body); }

  // ---- ask for a review -----------------------------------------------------------------------
  async function tAsk(body, root){
    var u = me(), mine = (await get('hb/lab/mine/' + u)) || {}, ids = Object.keys(mine), open = 0;
    var ts = await Promise.all(ids.map(function(id){ return get('hb/lab/tickets/' + id); }));
    ts.forEach(function(t){ if(t && t.status !== 'answered') open++; });
    if(open >= MAX_OPEN){ body.innerHTML = '<div class="note">You already have ' + open + ' open reviews. Wait for an answer first (most you can have open is ' + MAX_OPEN + ').</div>'; return; }
    if(S.bal < COST){ body.innerHTML = '<div class="note">A review costs ' + COST + ' credits and you have ' + S.bal + '. Train a few days to earn more.</div>'; return; }
    body.innerHTML = '<div class="frm"><div><h3>Ask for a review</h3><p class="lead">A stronger player will answer in writing. The more you say about your own thinking, the more useful the answer.</p></div>' +
      '<div class="fld"><label for="tkGame">The game or position</label><div class="sub">Paste the PGN or a FEN.</div><textarea id="tkGame" maxlength="3000"></textarea></div>' +
      '<div class="fld"><label for="tkMoment">What do you want from this review?</label><div class="sub">Write anything: a move, how to play the opening, how to build an attack, what your plan should have been. Up to 200 characters.</div><textarea id="tkMoment" maxlength="200" style="min-height:70px" placeholder="For example: How should I have built an attack here? Or: was move 14 a mistake?"></textarea></div>' +
      '<div class="fld"><label for="tkThink">What were you thinking?</label><div class="sub">At least 20 words. What was your plan, or what are you unsure about?</div><textarea id="tkThink" maxlength="1200"></textarea><span class="cnt" id="tkCnt">0 of 20 words</span></div>' +
      '<div id="tkMsg" class="hint" role="status"></div>' +
      '<div class="frow"><span class="cost">Costs <b>' + COST + '</b> credits</span><button id="tkGo">Send for review</button></div></div>';
    body.querySelector('#tkThink').oninput = function(){ var n = words(this.value), c = body.querySelector('#tkCnt'); c.textContent = n + ' of 20 words'; c.className = 'cnt' + (n >= 20 ? ' ok' : ''); };
    body.querySelector('#tkGo').onclick = async function(){
      var g = body.querySelector('#tkGame').value.trim(), m = body.querySelector('#tkMoment').value.trim(), t = body.querySelector('#tkThink').value.trim(), msg = body.querySelector('#tkMsg');
      if(g.length < 10 || !m || words(t) < 20){ msg.className = 'hint bad'; msg.textContent = 'Add the game, what you want from the review, and at least 20 words about what you were thinking (now ' + words(t) + ').'; return; }
      this.disabled = true;
      var rec = (await get('hb/lab/record/' + u)) || {}, est = rec.est || {}, weak = Object.keys(est).sort(function(a, b){ return est[a] - est[b]; }).slice(0, 2);
      var id = newId(), up = {};
      up['lab/tickets/' + id] = {by:u, ts:firebase.database.ServerValue.TIMESTAMP, game:g, moment:m, think:t, weak:weak, status:'open'};
      up['lab/mine/' + u + '/' + id] = true;
      up['lab/credits/' + u + '/bal'] = S.bal - COST;
      up['lab/credits/' + u + '/event'] = id;
      up['lab/credits/' + u + '/claims/pay_' + id] = firebase.database.ServerValue.TIMESTAMP;
      try{ await db.ref('hb').update(up); S.bal -= COST; S.tab = 'mine'; shell(root); }
      catch(e){ console.error(e); msg.className = 'hint bad'; msg.textContent = 'Could not send that. Try again.'; this.disabled = false; }
    };
  }

  // ---- my tickets -----------------------------------------------------------------------------
  async function tMine(body, root){
    var u = me(), mine = (await get('hb/lab/mine/' + u)) || {}, ids = Object.keys(mine).reverse();
    if(!ids.length){ body.innerHTML = '<p class="hint">No review requests yet.</p>'; return; }
    var ts = await Promise.all(ids.map(function(id){ return get('hb/lab/tickets/' + id).then(function(t){ return t ? Object.assign({id:id}, t) : null; }); }));
    body.innerHTML = ts.filter(Boolean).map(function(t){
      var a = t.answer;
      return '<div class="it"><div class="r"><b>' + esc(t.moment) + '</b><span class="hint" style="margin:0">' + esc(t.status === 'open' ? 'Waiting, ' + ago(t.ts) : t.status === 'claimed' ? 'A reviewer is on it' : 'Answered') + '</span></div>' +
        (a ? '<div><b>What you considered</b><p>' + esc(a.c) + '</p><b>What you missed</b><p>' + esc(a.m) + '</p><b>One rule to keep</b><p><b>' + esc(a.r) + '</b></p><div class="tg">' + (a.tags || []).map(function(x){ return '<button class="on" disabled>' + esc(x) + '</button>'; }).join('') + '</div></div>' +
          (t.rated ? '<div class="ok">Thanks for rating.</div>' : '<div><button data-rate="' + esc(t.id) + '">This helped (+2 credits)</button> <button class="secondary" data-rate0="' + esc(t.id) + '">Not clear</button></div>') : '') + '</div>';
    }).join('');
    body.onclick = async function(e){
      var b = e.target.closest('[data-rate],[data-rate0]'); if(!b) return; var good = b.hasAttribute('data-rate'), id = b.getAttribute(good ? 'data-rate' : 'data-rate0');
      b.disabled = true;
      try{ await db.ref('hb/lab/tickets/' + id + '/rated').set(good ? 1 : -1); if(good) await addCredits(2, id); }catch(er){ console.error(er); }
      shell(root);
    };
  }

  // ---- volunteer / reviewer -------------------------------------------------------------------
  async function tVol(body, root){
    var u = me();
    if(S.rev){ body.innerHTML = '<div class="note"><b>You are a Reviewer.</b><br>Answers sent: ' + num(S.rev.n) + '. Open the Queue tab to take a ticket.</div>'; return; }
    var v = await get('hb/lab/volunteers/' + u);
    if(v){ body.innerHTML = '<div class="note"><b class="ok">Thanks, you are on the list.</b><br><span class="hint">Status: ' + esc(v.status || 'pending') + '. You will be approved by hand.</span></div>'; return; }
    body.innerHTML = '<div class="frm"><div><h3>Become a reviewer</h3><p class="lead">Stronger players are what makes this work. The ask is small: about 10 minutes per answer, whenever you like, no meetings, and you can stop any time.</p></div>' +
      '<div class="fld"><label for="vRate">Your rating</label><div class="sub">About, on any site. Between 1000 and 3000.</div><input type="number" id="vRate" min="1000" max="3000"></div>' +
      '<div class="fld"><label for="vNote">What you are best at</label><div class="sub">One line, optional.</div><input type="text" id="vNote" maxlength="300"></div>' +
      '<div id="vMsg" class="hint"></div><div class="frow"><span></span><button id="vGo">I want to help</button></div></div>';
    body.querySelector('#vGo').onclick = async function(){
      var r = Math.round(num(body.querySelector('#vRate').value)), msg = body.querySelector('#vMsg');
      if(r < 1000 || r > 3000){ msg.className = 'hint bad'; msg.textContent = 'Enter a rating between 1000 and 3000.'; return; }
      try{ await db.ref('hb/lab/volunteers/' + u).set({rating:r, note:body.querySelector('#vNote').value.trim().slice(0, 300), ts:firebase.database.ServerValue.TIMESTAMP, status:'pending'}); shell(root); }
      catch(e){ console.error(e); msg.className = 'hint bad'; msg.textContent = 'Could not save that.'; }
    };
  }

  // ---- reviewer queue -------------------------------------------------------------------------
  var WORK = null;
  async function tQueue(body, root){
    var u = me();
    if(WORK){ return answerForm(body, root); }
    var all, now = Date.now(), list = [], hid = {own:0, other:0};
    try{ all = (await db.ref('hb/lab/tickets').once('value')).val() || {}; }
    catch(e){ console.error(e); body.innerHTML = '<p class="hint bad">Could not read the tickets (' + esc(e.code || 'error') + '). Your account is not allowed to read them: check that you are an approved Reviewer or an admin and that the lab rules are published.</p>'; return; }
    Object.keys(all).forEach(function(id){ var t = all[id]; if(!t) return; if(t.by === u){ if(t.status !== 'answered') hid.own++; return; }
      if(t.status === 'claimed' && t.claimedBy !== u && now - num(t.claimTs) <= 48 * 3600e3) hid.other++;
      if(t.status === 'open' || (t.status === 'claimed' && now - num(t.claimTs) > 48 * 3600e3) || (t.status === 'claimed' && t.claimedBy === u)) list.push(Object.assign({id:id}, t)); });
    list.sort(function(a, b){ return num(a.ts) - num(b.ts); });
    body.innerHTML = list.length ? '<p class="hint">Oldest first. Claiming holds a ticket for 48 hours, then it goes back by itself.</p>' + list.map(function(t){
      return '<div class="it"><div class="r"><b>' + esc(t.moment) + '</b><span class="hint" style="margin:0">' + esc(ago(t.ts)) + (t.claimedBy === u ? ', yours' : '') + '</span></div><div class="hint" style="margin:0">Weak areas in their Record: ' + esc((t.weak || []).join(', ') || 'unknown') + '</div>' +
        '<div><button data-claim="' + esc(t.id) + '">' + (t.claimedBy === u ? 'Continue' : 'Claim') + '</button></div></div>'; }).join('') : '<p class="hint">The queue is empty.</p>';
    var hn = (hid.own ? hid.own + ' of your own open ticket' + (hid.own === 1 ? ' is' : 's are') + ' not shown to you. ' : '') + (hid.other ? hid.other + ' ' + (hid.other === 1 ? 'is' : 'are') + ' being reviewed by someone else.' : '');
    if(hn) body.insertAdjacentHTML('beforeend', '<p class="hint">' + hn + '</p>');
    body.onclick = async function(e){
      var b = e.target.closest('[data-claim]'); if(!b) return; var id = b.getAttribute('data-claim'); b.disabled = true;
      var t = list.filter(function(x){ return x.id === id; })[0];
      try{
        if(t.claimedBy !== u) await db.ref('hb/lab/tickets/' + id).update({status:'claimed', claimedBy:u, claimTs:firebase.database.ServerValue.TIMESTAMP});
        WORK = t; S.tags = []; shell(root);
      }catch(er){ console.error(er); body.insertAdjacentHTML('afterbegin', '<p class="bad">Someone else just claimed it. Pick another.</p>'); b.disabled = false; }
    };
  }
  function answerForm(body, root){
    var t = WORK;
    body.innerHTML = '<div class="it"><b>' + esc(t.moment) + '</b><div class="hint" style="margin:0">They wrote:</div><p style="margin:0">' + esc(t.think) + '</p><div class="hint" style="margin:0">Game or position:</div><pre style="white-space:pre-wrap;margin:0;max-height:160px;overflow:auto">' + esc(t.game) + '</pre></div>' +
      '<p class="hint" style="margin:0">Three short parts, <b>' + MIN_W + ' to ' + MAX_W + ' words in total</b>. One idea, not an engine dump.</p>' +
      '<label>What you considered (what they were weighing)</label><textarea id="aC" maxlength="1200"></textarea>' +
      '<label>What you missed (the real issue)</label><textarea id="aM" maxlength="1200"></textarea>' +
      '<label>One rule to keep (one sentence)</label><input type="text" id="aR" maxlength="300">' +
      '<div id="aCnt" class="hint"></div>' +
      '<div><b>Pick 1 or 2 tags</b></div>' + Object.keys(TAGS).map(function(g){ return '<div class="grp">' + esc(g) + '</div><div class="tg">' + TAGS[g].map(function(x){ return '<button data-tag="' + esc(x) + '"' + (S.tags.indexOf(x) > -1 ? ' class="on"' : '') + '>' + esc(x) + '</button>'; }).join('') + '</div>'; }).join('') +
      '<div id="aMsg" class="hint"></div><div><button id="aGo">Send answer</button> <button class="secondary" id="aBack">Back to the queue</button></div>';
    function count(){ var n = words(body.querySelector('#aC').value) + words(body.querySelector('#aM').value) + words(body.querySelector('#aR').value), c = body.querySelector('#aCnt');
      c.className = 'hint ' + (n >= MIN_W && n <= MAX_W ? 'ok' : 'bad'); c.textContent = n + ' words (need ' + MIN_W + ' to ' + MAX_W + ')'; return n; }
    body.oninput = count; count();
    body.onclick = async function(e){
      var tb = e.target.closest('[data-tag]');
      if(tb){ var x = tb.getAttribute('data-tag'), i = S.tags.indexOf(x); if(i > -1) S.tags.splice(i, 1); else if(S.tags.length < 2) S.tags.push(x); tb.classList.toggle('on', S.tags.indexOf(x) > -1);
        body.querySelectorAll('[data-tag]').forEach(function(b){ b.classList.toggle('on', S.tags.indexOf(b.getAttribute('data-tag')) > -1); }); return; }
      if(e.target.id === 'aBack'){ WORK = null; shell(root); return; }
      if(e.target.id !== 'aGo') return;
      var n = count(), msg = body.querySelector('#aMsg');
      if(n < MIN_W || n > MAX_W || !S.tags.length){ msg.className = 'hint bad'; msg.textContent = (n < MIN_W || n > MAX_W ? 'The answer needs ' + MIN_W + ' to ' + MAX_W + ' words. ' : '') + (S.tags.length ? '' : 'Pick 1 or 2 tags.'); return; }
      e.target.disabled = true;
      var u = me(), ans = {c:body.querySelector('#aC').value.trim(), m:body.querySelector('#aM').value.trim(), r:body.querySelector('#aR').value.trim(), tags:S.tags.slice(), by:u, ts:firebase.database.ServerValue.TIMESTAMP};
      try{
        await db.ref('hb/lab/tickets/' + t.id).update({status:'answered', answer:ans});
        try{ if(window.pawniacNotify && t.by) window.pawniacNotify(t.by, 'rv_' + u, {t:'rv', x:'Your review is ready.', l:'improve'}); }catch(e){}
        if(S.rev){ await db.ref('hb/lab/reviewers/' + u + '/n').set(num(S.rev.n) + 1); S.rev.n = num(S.rev.n) + 1; }
        WORK = null; S.tab = 'queue'; shell(root);
      }catch(er){ console.error(er); msg.className = 'hint bad'; msg.textContent = 'Could not send. The ticket may have gone back to the queue.'; e.target.disabled = false; }
    };
  }

  // ---- organizer ------------------------------------------------------------------------------
  async function tDash(body, root){
    var res = await Promise.all([get('hb/lab/tickets'), get('hb/lab/volunteers'), get('hb/lab/reviewers'), get('hb/notify')]);
    var T = res[0] || {}, V = res[1] || {}, R = res[2] || {}, N = res[3] || {}, ids = Object.keys(T), c = {open:0, claimed:0, answered:0}, wait = 0, wn = 0, tag = {};
    ids.forEach(function(id){ var t = T[id]; c[t.status] = (c[t.status] || 0) + 1; if(t.status === 'open'){ wait += Date.now() - num(t.ts); wn++; } if(t.answer) (t.answer.tags || []).forEach(function(x){ tag[x] = (tag[x] || 0) + 1; }); });
    var rv = {}; ids.forEach(function(id){ var t = T[id], by = t && t.answer && t.answer.by; if(!by) return; var o = rv[by] || (rv[by] = {n:0, up:0, down:0}); o.n++; if(t.rated === 1) o.up++; else if(t.rated === -1) o.down++; });
    var rvk = Object.keys(rv).sort(function(a, b){ return rv[b].n - rv[a].n; });
    var pend = Object.keys(V).filter(function(k){ return !R[k]; });
    var top = Object.keys(tag).sort(function(a, b){ return tag[b] - tag[a]; }).slice(0, 5);
    body.innerHTML = '<div class="kpi"><div><b>' + c.open + '</b>tickets waiting</div><div><b>' + (wn ? ago(Date.now() - wait / wn) : 'none') + '</b>average wait</div><div><b>' + Object.keys(R).length + '</b>reviewers</div><div><b>' + c.answered + '</b>answers sent</div><div><b>' + Object.keys(N).length + '</b>email sign-ups</div></div>' +
      '<div class="it"><b>Volunteers waiting for approval (' + pend.length + ')</b>' + (pend.length ? pend.map(function(k){ var v = V[k]; return '<div class="r"><span>' + esc(k) + ', about ' + esc(v.rating) + (v.note ? ': ' + esc(v.note) : '') + '</span><button data-ok="' + esc(k) + '">Approve</button></div>'; }).join('') : '<div class="hint" style="margin:0">None.</div>') + '</div>' +
      '<div class="it"><b>Review quality by volunteer</b>' + (rvk.length ? rvk.map(function(k){ var o = rv[k], r = o.up + o.down; return '<div class="r"><span>' + esc(k) + ': ' + o.n + ' answered, ' + o.up + ' helpful, ' + o.down + ' not clear' + (r ? ' (' + Math.round(100 * o.up / r) + '% helpful)' : ', not rated yet') + '</span></div>'; }).join('') : '<div class="hint" style="margin:0">No answers yet.</div>') + '</div>' +
      '<div class="it"><b>Most common tags</b><div class="hint" style="margin:0">' + (top.length ? top.map(function(x){ return esc(x) + ' (' + tag[x] + ')'; }).join(', ') : 'No answers yet.') + '</div></div>';
    body.onclick = async function(e){
      var b = e.target.closest('[data-ok]'); if(!b) return; var k = b.getAttribute('data-ok'); b.disabled = true;
      var up = {}; up['lab/reviewers/' + k] = {ts:firebase.database.ServerValue.TIMESTAMP, n:0}; up['lab/volunteers/' + k + '/status'] = 'approved';
      try{ await db.ref('hb').update(up); }catch(er){ console.error(er); }
      shell(root);
    };
  }
  // earning: called by the Check-Up and Daily Training code (+5 for the first Check-Up, +1 for a day's training)
  window.ImproveCredits = { add: async function(n, event, kind){
    if(S.bal === null || S.bal === undefined) return;
    await addCredits(n, event, kind);
    var h = document.querySelector('.hb .coins b'); if(h) h.textContent = S.bal;
  } };
  window.addEventListener('improve-checkup-done', function(){
    if(S.gate && !S.hasRec && S.root && S.root.isConnected){ S.hasRec = true; shell(S.root); }
  });
  window.ImproveHub = { mount: mount };
})();
