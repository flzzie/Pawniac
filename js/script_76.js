// Volunteer applications. Signed-in players send one application (they can change it later).
// Data: hb/apply/<username> = {role, platform, discord, tz, hours, sample, why, ts}. Only staff can read the list.
(function(){
  'use strict';
  var ROLES = [
    ['mod', 'Discord moderator', 'Keep the server friendly, answer questions, handle spam and rule-breakers. Bans only after asking me.'],
    ['writer', 'Content writer', 'Blog guides, chess lessons and announcements. I approve everything before it goes out.'],
    ['editor', 'Video editor', 'Edit short chess reels and Shorts, sized right for each platform.'],
    ['smm', 'Social media manager', 'Post the reels, comment on chess reels and posts, and reply to viewers.']
  ];
  var PLATS = ['Instagram', 'YouTube', 'X'];
  var HOURS = ['1 to 2 hours a week', '3 to 5 hours a week', '6 to 10 hours a week', 'More than 10 hours a week'];

  var LEVELS = ['Beginner', 'Under 1000', '1000 to 1500', '1500 to 2000', 'Above 2000'];
  var CTYPES = ['Shorts and reels', 'Long form', 'Both'];
  var VIDS = ['1 to 2', '3 to 5', 'More than 5'];
  var TOPICS = ['Openings', 'Endgames', 'Tactics and puzzles', 'Chess history', 'Chess news', 'Beginner lessons'];
  // role-specific questions: [key, label, kind, extra]. kinds: text, long, link, select, checks
  var QS = {
    mod: [
      ['exp', 'Have you moderated a server before? Give the server name, how long you did it and how many members it had. (Write "none" if not.)', 'long'],
      ['active', 'Which hours of the day are you usually online, in your own local time? (for example 6 pm to 11 pm)', 'text'],
      ['s1', 'Scenario 1: a member keeps insulting others after you warned them once. What do you do?', 'long'],
      ['s2', 'Scenario 2: someone posts a link saying "free chess coaching, click here" in several channels. What do you do?', 'long'],
      ['s3', 'Scenario 3: two members argue about a game, it gets heated, and one of them tags you demanding the other be banned. What do you do?', 'long'],
      ['s4', 'Scenario 4: a friend of yours breaks a rule. What do you do?', 'long']
    ],
    writer: [
      ['topics', 'Which topics can you write about? Pick all that fit.', 'checks', TOPICS],
      ['rating', 'What is your chess rating, and where is it from? (an online site, FIDE or a national federation). Write "unrated" if you have none.', 'text'],
      ['knight', 'Describe how a knight moves.', 'long'],
      ['sample', 'A link to something you have written (optional)', 'link']
    ],
    editor: [
      ['ctype', 'What kind of videos can you edit?', 'select', CTYPES],
      ['vids', 'How many videos a week can you edit?', 'select', VIDS],
      ['portfolio', 'A link to a video or videos you edited. It can be anything, it does not have to be chess.', 'link']
    ],
    smm: [
      ['known', 'Which platforms do you know best?', 'text'],
      ['acct', 'A link to an account you run or ran now (optional)', 'link'],
      ['exp', 'Do you have experience managing social media? Tell me briefly (write "none" if not).', 'long'],
      ['s1', 'Scenario 1: a reel shows a YouTuber posting his best win. What do you comment from the Pawniac account?', 'long'],
      ['s2', 'Scenario 2: chess has a new world champion. What do you comment from the Pawniac account?', 'long'],
      ['s3', 'Scenario 3: a reel shows a player blundering their queen in a big tournament, and viewers are mocking them. What do you comment from the Pawniac account?', 'long']
    ]
  };
  function qHtml(r, q, v){
    var id = 'apq_' + r + '_' + q[0], val = v[q[0]] || '', h = '<div><label>' + esc(q[1]) + '</label>';
    if(q[2] === 'long') h += '<textarea id="' + id + '" maxlength="500">' + esc(val) + '</textarea>';
    else if(q[2] === 'select') h += '<select id="' + id + '">' + q[3].map(function(o){ return '<option' + (val === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
    else if(q[2] === 'checks'){ var have = String(val).split(', '); h += '<div class="ap-checks" id="' + id + '">' + q[3].map(function(o){ return '<label><input type="checkbox" value="' + esc(o) + '"' + (have.indexOf(o) > -1 ? ' checked' : '') + '> ' + esc(o) + '</label>'; }).join('') + '</div>'; }
    else h += '<input id="' + id + '" maxlength="' + (q[2] === 'link' ? 300 : 120) + '" value="' + esc(val) + '">';
    return h + '</div>';
  }
  function qRead(r, q){
    var el = $('apq_' + r + '_' + q[0]); if(!el) return '';
    if(q[2] === 'checks') return Array.prototype.map.call(el.querySelectorAll('input:checked'), function(i){ return i.value; }).join(', ');
    return el.value.trim();
  }
  var REQ = {mod:['exp', 'active', 's1', 's2', 's3', 's4'], writer:['topics', 'rating', 'knight'], editor:['ctype', 'vids', 'portfolio'], smm:['known', 'exp', 's1', 's2', 's3']};
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function loggedIn(){ return typeof ME !== 'undefined' && !!ME && !!ME.username; }
  function isStaff(){ return typeof window.pawniacIsAdmin === 'function' && window.pawniacIsAdmin(); }
  function roleName(k){ for(var i = 0; i < ROLES.length; i++) if(ROLES[i][0] === k) return ROLES[i][1]; return k || '-'; }

  var css = '#screen-apply{--soft:#efe9db;--line:#e4ddcf;--muted:#5f5b52;--accent:#1f6f5c}[data-theme=dark] #screen-apply{--soft:#2c2a25;--line:#3a372f;--muted:#a39d8e;--accent:#52c4a4}' +
    '#screen-apply .ap-wrap{max-width:720px;margin:0 auto}#screen-apply h2{margin:0 0 6px}#screen-apply .ap-sub{color:var(--muted);margin:0 0 18px;line-height:1.55}' +
    '#screen-apply .ap-roles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:0 0 18px}' +
    '#screen-apply .ap-role{border:1px solid var(--line);border-radius:12px;padding:12px 14px;cursor:pointer;background:transparent;text-align:left;font:inherit;color:inherit}' +
    '#screen-apply .ap-role b{display:block;margin-bottom:3px}#screen-apply .ap-role small{color:var(--muted);line-height:1.45;display:block}' +
    '#screen-apply .ap-role.on{border-color:var(--accent);box-shadow:inset 0 0 0 2px var(--accent)}' +
    '#screen-apply .ap-form{display:grid;gap:12px}#screen-apply label{display:block;font-size:13px;font-weight:600;margin-bottom:4px}' +
    '#screen-apply input,#screen-apply select,#screen-apply textarea{width:100%;box-sizing:border-box;font:inherit}#screen-apply textarea{min-height:110px;resize:vertical}' +
    '#screen-apply .ap-checks{display:flex;flex-wrap:wrap;gap:6px 14px}#screen-apply .ap-checks label{font-weight:500;margin:0}#screen-apply .ap-checks input{width:auto}#screen-apply [hidden]{display:none}#screen-apply .ap-msg{min-height:20px;font-size:14px}#screen-apply .ap-msg.ok{color:var(--accent);font-weight:600}#screen-apply .ap-msg.bad{color:#b3392f}' +
    '#screen-apply .ap-perks{background:var(--soft);border-radius:12px;padding:12px 14px;font-size:14px;line-height:1.6;margin:0 0 18px}' +
    '#screen-apply .ap-list .ap-it{border-top:1px solid var(--line);padding:12px 0;font-size:14px;line-height:1.55}#screen-apply .ap-it b{font-size:15px}#screen-apply .ap-it span{color:var(--muted)}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var scr = document.createElement('div'); scr.id = 'screen-apply'; scr.style.display = 'none';
  document.querySelector('.wrap').insertBefore(scr, $('pnFooter') || null);
  var root = document.createElement('div'); scr.appendChild(root);
  var role = '';

  async function render(){
    var h = '<div class="ap-wrap card"><h2>Help build Pawniac</h2>' +
      '<p class="ap-sub">I am opening a few unpaid, voluntary roles. Everything you make is approved by me before it goes out. Pick a role and tell me a little about yourself.</p>' +
      '<div class="ap-perks"><b>What you get:</b> a badge on your profile (Mod or Helper), a role in the Discord server, credit for your work, a certificate after your first month, and a reference letter if you did well. There is a two week trial first.</div>';
    if(!loggedIn()){
      root.innerHTML = h + '<p>Please sign in to apply, so I know which player you are.</p></div>';
      return;
    }
    var mine = null;
    try{ mine = (await db.ref('hb/apply/' + ME.username).once('value')).val(); }catch(e){}
    if(mine && !role) role = mine.role || '';
    h += '<div class="ap-roles">' + ROLES.map(function(r){
      return '<button type="button" class="ap-role' + (role === r[0] ? ' on' : '') + '" data-r="' + r[0] + '"><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + '</small></button>';
    }).join('') + '</div>';
    var v = mine || {};
    h += '<div class="ap-form">' +
      '<div id="apPlatBox"' + (role === 'smm' ? '' : ' hidden') + '><label>Platform you would manage</label><select id="apPlat">' + PLATS.map(function(p){ return '<option' + (v.platform === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>' +
      '<div><label>Discord username</label><input id="apDisc" maxlength="40" value="' + esc(v.discord) + '" placeholder="for example name or name#1234"></div>' +
      '<div><label>Your time zone</label><input id="apTz" maxlength="40" value="' + esc(v.tz) + '" placeholder="for example IST, UTC+5:30"></div>' +
      '<div><label>How many hours a week can you give to this role? Please be honest. If you say more than you can give, I will remove you from the role.</label><select id="apHrs">' + HOURS.map(function(p){ return '<option' + (v.hours === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>' +
      ROLES.map(function(r){ return '<div class="ap-sec" data-sec="' + r[0] + '"' + (role === r[0] ? '' : ' hidden') + '>' + QS[r[0]].map(function(q){ return qHtml(r[0], q, v); }).join('') + '</div>'; }).join('') +
      '<div><label>Why do you want this role?</label><textarea id="apWhy" maxlength="600">' + esc(v.why) + '</textarea></div>' +
      '<div><button class="btn" id="apSend">' + (mine ? 'Update my application' : 'Send application') + '</button></div><div class="ap-msg" id="apMsg"></div></div></div>';
    if(isStaff()){
      var all = {};
      try{ all = (await db.ref('hb/apply').once('value')).val() || {}; }catch(e){}
      var ks = Object.keys(all).sort(function(a, b){ return (all[b].ts || 0) - (all[a].ts || 0); });
      h += '<div class="ap-wrap card ap-list" style="margin-top:16px"><h2>Applications (' + ks.length + ')</h2>' + (ks.length ? ks.map(function(k){
        var a = all[k];
        var qs = (QS[a.role] || []).filter(function(q){ return a[q[0]]; }).map(function(q){ return '<span>' + esc(q[1]) + '</span><br>' + esc(a[q[0]]) + '<br>'; }).join('');
        return '<div class="ap-it"><b class="user-link" data-user="' + esc(k) + '">' + esc(k) + '</b> <span>' + esc(roleName(a.role)) + (a.role === 'smm' && a.platform ? ' (' + esc(a.platform) + ')' : '') + '</span><br>' +
          '<span>Discord:</span> ' + esc(a.discord) + ' &middot; <span>Time zone:</span> ' + esc(a.tz) + ' &middot; ' + esc(a.hours) + '<br>' + qs + '<span>Why this role:</span> ' + esc(a.why) + '</div>';
      }).join('') : '<p>No applications yet.</p>') + '</div>';
    }
    root.innerHTML = h;
    root.querySelectorAll('.ap-role').forEach(function(b){
      b.onclick = function(){ role = b.dataset.r; root.querySelectorAll('.ap-role').forEach(function(x){ x.classList.toggle('on', x === b); }); $('apPlatBox').hidden = role !== 'smm'; root.querySelectorAll('.ap-sec').forEach(function(x){ x.hidden = x.dataset.sec !== role; }); };
    });
    $('apSend').onclick = async function(){
      var m = $('apMsg'); m.className = 'ap-msg';
      var d = {role:role, discord:$('apDisc').value.trim(), tz:$('apTz').value.trim(), hours:$('apHrs').value, why:$('apWhy').value.trim()};
      if(role) QS[role].forEach(function(q){ var x = qRead(role, q); if(x) d[q[0]] = x; });
      if(role === 'smm') d.platform = $('apPlat').value;
      if(!role){ m.textContent = 'Pick a role first.'; m.className = 'ap-msg bad'; return; }
      if(!d.discord || !d.tz || d.why.length < 20){ m.textContent = 'Fill in your Discord name, time zone and a few words on why you want this role.'; m.className = 'ap-msg bad'; return; }
      var miss = REQ[role].filter(function(k){ return !d[k]; });
      if(miss.length){ m.textContent = 'Please answer all the questions for this role.'; m.className = 'ap-msg bad'; return; }
      d.ts = firebase.database.ServerValue.TIMESTAMP;
      try{ await db.ref('hb/apply/' + ME.username).set(d); m.textContent = 'Sent. I will message you on Discord. You can come back here to change it.'; m.className = 'ap-msg ok'; $('apSend').textContent = 'Update my application'; }
      catch(e){ m.textContent = 'Could not send. Please try again.'; m.className = 'ap-msg bad'; }
    };
  }

  window.renderApply = async function(){
    if(typeof stopPoll === 'function') stopPoll();
    showScreen('apply');
    try{ PW.replace('#/apply'); }catch(e){}
    await render();
    window.scrollTo(0, 0);
  };
  var prevShow = window.showScreen;
  window.showScreen = function(n){ prevShow(n); scr.style.display = (n === 'apply') ? 'block' : 'none'; };
  var RT = /^#\/apply\/?$/i;
  window.addEventListener('hashchange', function(){ if(RT.test(PW.hash()) && scr.style.display !== 'block') window.renderApply(); });
  var boot = true, prevAfter = window.afterAuth;
  if(typeof prevAfter === 'function') window.afterAuth = async function(){
    var h = boot ? PW.hash() : ''; boot = false;
    var r = await prevAfter.apply(this, arguments);
    try{ var gs = $('screen-game'); if(RT.test(h) && !(gs && gs.style.display === 'block')) window.renderApply(); }catch(e){ console.error(e); }
    return r;
  };
})();
