// Volunteer applications. Signed-in players send one application (they can change it later).
// Data: hb/apply/<username> = {role, platform, discord, tz, hours, sample, why, ts}. Only staff can read the list.
(function(){
  'use strict';
  var ROLES = [
    ['mod', 'Discord moderator', 'Keep the server friendly, answer questions, handle spam and rule-breakers. Bans only after asking me.'],
    ['writer', 'Content writer', 'Blog guides, chess lessons and announcements. I approve everything before it goes out.'],
    ['editor', 'Video editor', 'Edit short chess reels and Shorts, plus trailers and promos for new features and variants, sized right for each platform. At times that means following a trend, like trending music or a trending video style. You are not expected to know it all, so do what you are good at. Add captions or subtitles wherever they are needed.'],
    ['growth', 'Growth manager', 'Reach out to chess creators, coaches and clubs about trying Pawniac or collaborating, track where new sign-ups come from, compare Pawniac with new and established chess sites to see which features they have and we don\'t, and suggest growth ideas.'],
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
      ['s1', 'Explain to a complete beginner, in 3 or 4 sentences, why you should not move the same piece many times in the opening.', 'long'],
      ['sample', 'A link to something you have written (optional)', 'link']
    ],
    editor: [
      ['ctype', 'What kind of videos can you edit?', 'select', CTYPES],
      ['vids', 'How many videos a week can you edit?', 'select', VIDS],
      ['portfolio', 'A link to a video/s you have edited. It can be anything, it does not have to be chess.', 'link']
    ],
    growth: [
      ['idea', 'Suggest one way to grow Pawniac. Any one idea is fine.', 'long'],
      ['s1', 'Scenario: you message the owner of a chess club about sharing Pawniac with their members, and the owner replies, "Why should I share this with my members? What\'s in it for me?" What do you say?', 'long']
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
  var SHORT = {
    mod:{exp:'Your moderation experience', active:'The hours you are online', s1:'Scenario 1', s2:'Scenario 2', s3:'Scenario 3', s4:'Scenario 4'},
    writer:{topics:'Topics you can write about', rating:'Your chess rating', knight:'How a knight moves'},
    editor:{ctype:'The kind of videos you edit', vids:'Videos you can edit a week', portfolio:'A link to videos you edited'},
    growth:{idea:'Your growth idea', s1:'The scenario'},
    smm:{known:'Platforms you know best', exp:'Your social media experience', s1:'Scenario 1', s2:'Scenario 2', s3:'Scenario 3'}
  };
  var REQ = {mod:['exp', 'active', 's1', 's2', 's3', 's4'], writer:['topics', 'rating', 'knight', 's1'], editor:['ctype', 'vids', 'portfolio'], smm:['known', 'exp', 's1', 's2', 's3'], growth:['idea', 's1']};
  var ICON = {
    mod: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>',
    writer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>',
    editor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/></svg>',
    growth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19l5-6 4 3 7-9"/><path d="M15 7h5v5"/></svg>',
    smm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13v-2l12-5v12z"/><path d="M7 14l1 5h3l-1-4.5"/><path d="M19 9.5a4 4 0 010 5"/></svg>'
  };
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function loggedIn(){ return typeof ME !== 'undefined' && !!ME && !!ME.username; }
  function isStaff(){ return typeof window.pawniacIsAdmin === 'function' && window.pawniacIsAdmin(); }
  function roleName(k){ for(var i = 0; i < ROLES.length; i++) if(ROLES[i][0] === k) return ROLES[i][1]; return k || '-'; }

  var css = '#screen-apply{--soft:#efe9db;--line:#ddd5c4;--muted:#5f5b52;--accent:#1f6f5c;--card:#fffdf8}[data-theme=dark] #screen-apply{--soft:#2c2a25;--line:#3f3b32;--muted:#a39d8e;--accent:#52c4a4;--card:#23211d}' +
    '#screen-apply .ap-wrap{max-width:760px;margin:0 auto}' +
    '#screen-apply .ap-hero{text-align:center;padding:10px 6px 22px}#screen-apply .ap-hero h2{margin:0 0 8px;font-size:30px;letter-spacing:-.01em}' +
    '#screen-apply .ap-hero p{color:var(--muted);margin:0 auto;max-width:560px;line-height:1.6;font-size:16px}' +
    '#screen-apply .ap-perks{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:16px 0 0}' +
    '#screen-apply .ap-perks span{background:var(--soft);border:1px solid var(--line);border-radius:999px;padding:5px 13px;font-size:13px;font-weight:600}' +
    '#screen-apply .ap-info{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:0 0 16px}#screen-apply .ap-info details{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 18px}#screen-apply .ap-info summary{cursor:pointer;font-weight:700;font-size:16px}#screen-apply .ap-info ul,#screen-apply .ap-info ol{margin:10px 0 2px;padding-left:20px;line-height:1.65;font-size:14.5px;color:var(--muted)}#screen-apply .ap-info li{margin-bottom:4px}' +
    '#screen-apply .ap-step{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px 22px;margin:0 0 16px}' +
    '#screen-apply .ap-step h3{margin:0 0 14px;font-size:17px;display:flex;align-items:center;gap:10px}' +
    '#screen-apply .ap-step h3 i{font-style:normal;width:26px;height:26px;border-radius:50%;background:var(--accent);color:#fff;font-size:14px;display:inline-flex;align-items:center;justify-content:center}' +
    '#screen-apply .ap-roles{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}' +
    '#screen-apply .ap-role{display:flex;gap:12px;align-items:flex-start;border:1.5px solid var(--line);border-radius:14px;padding:14px;cursor:pointer;background:transparent;text-align:left;font:inherit;color:inherit;transition:border-color .15s,transform .15s,box-shadow .15s}' +
    '#screen-apply .ap-role:hover{border-color:var(--accent);transform:translateY(-1px)}' +
    '#screen-apply .ap-role svg{flex:none;width:38px;height:38px;padding:8px;box-sizing:border-box;border-radius:10px;background:var(--soft);color:var(--accent)}' +
    '#screen-apply .ap-role b{display:block;margin-bottom:3px;font-size:15.5px}#screen-apply .ap-role small{color:var(--muted);line-height:1.45;display:block;font-size:13px}' +
    '#screen-apply .ap-role.on{border-color:var(--accent);background:var(--soft);box-shadow:0 0 0 3px rgba(31,111,92,.18)}#screen-apply .ap-role.on svg{background:var(--accent);color:#fff}' +
    '#screen-apply .ap-form{display:grid;gap:16px}#screen-apply .ap-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}#screen-apply .ap-wide{grid-column:1/-1}' +
    '#screen-apply label{display:block;font-size:14px;font-weight:600;margin-bottom:6px;line-height:1.45}' +
    '#screen-apply input:not([type=checkbox]),#screen-apply select,#screen-apply textarea{width:100%;box-sizing:border-box;font:inherit;font-size:15px;padding:11px 13px;border:1.5px solid var(--line);border-radius:10px;background:var(--card);color:inherit;outline:0;transition:border-color .15s,box-shadow .15s}' +
    '#screen-apply input:focus,#screen-apply select:focus,#screen-apply textarea:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(31,111,92,.18)}#screen-apply textarea{min-height:110px;resize:vertical;line-height:1.5}' +
    '#screen-apply .ap-checks{display:flex;flex-wrap:wrap;gap:8px}#screen-apply .ap-checks label{font-weight:500;margin:0;display:inline-flex;align-items:center;gap:7px;border:1.5px solid var(--line);border-radius:999px;padding:6px 13px;cursor:pointer;font-size:14px}' +
    '#screen-apply .ap-checks label:has(input:checked){border-color:var(--accent);background:var(--soft)}#screen-apply .ap-checks input{width:auto;margin:0;accent-color:var(--accent)}' +
    '#screen-apply [hidden]{display:none}#screen-apply .ap-pick{color:var(--muted);font-size:14px;margin:0}' +
    '#screen-apply .ap-send{display:flex;align-items:center;gap:14px;flex-wrap:wrap}#screen-apply .ap-send .btn{padding:12px 26px;font-size:16px}' +
    '#screen-apply .ap-msg{min-height:20px;font-size:14px;line-height:1.5}#screen-apply .ap-msg.ok{color:var(--accent);font-weight:600}#screen-apply .ap-msg.bad{color:#b3392f}' +
    '#screen-apply .ap-list{max-width:760px}' +
    '#screen-apply .ap-fl{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}#screen-apply .ap-fl button{border:1.5px solid var(--line);background:transparent;color:inherit;font:inherit;font-size:13px;font-weight:600;border-radius:999px;padding:5px 13px;cursor:pointer}#screen-apply .ap-fl button.on{border-color:var(--accent);background:var(--soft)}' +
    '#screen-apply .ap-card{border:1px solid var(--line);border-radius:14px;margin:0 0 12px;background:var(--card);overflow:hidden}#screen-apply .ap-card summary{list-style:none;cursor:pointer;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px 16px}#screen-apply .ap-card summary::-webkit-details-marker{display:none}' +
    '#screen-apply .ap-card summary b{font-size:16px}#screen-apply .ap-pill{background:var(--accent);color:#fff;border-radius:999px;padding:2px 11px;font-size:12px;font-weight:700}#screen-apply .ap-when{color:var(--muted);font-size:13px;margin-left:auto}' +
    '#screen-apply .ap-body{border-top:1px solid var(--line);padding:14px 16px;display:grid;gap:12px}#screen-apply .ap-meta{display:flex;flex-wrap:wrap;gap:8px}#screen-apply .ap-meta span{background:var(--soft);border-radius:8px;padding:4px 10px;font-size:13px}#screen-apply .ap-meta em{font-style:normal;color:var(--muted)}' +
    '#screen-apply .ap-qa{display:grid;gap:4px}#screen-apply .ap-qa small{color:var(--muted);font-size:12.5px;line-height:1.4}#screen-apply .ap-qa div{background:var(--soft);border-radius:10px;padding:9px 12px;font-size:14px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}' +
    '#screen-apply .ap-act{display:flex;justify-content:flex-end}#screen-apply .ap-del{border:1.5px solid #b3392f;color:#b3392f;background:transparent;border-radius:10px;padding:6px 16px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}#screen-apply .ap-del:hover{background:#b3392f;color:#fff}' +
    '#screen-apply .bad-in{border-color:#b3392f !important;box-shadow:0 0 0 3px rgba(179,57,47,.15) !important}#screen-apply .ap-msg ul{margin:4px 0 0;padding-left:20px}' +
    '#screen-apply .ap-later[hidden]{display:none !important}' +
    '@media(max-width:600px){#screen-apply .ap-info{grid-template-columns:1fr}#screen-apply .ap-roles,#screen-apply .ap-grid{grid-template-columns:1fr}#screen-apply .ap-step{padding:16px}#screen-apply .ap-hero h2{font-size:25px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var scr = document.createElement('div'); scr.id = 'screen-apply'; scr.style.display = 'none';
  document.querySelector('.wrap').insertBefore(scr, $('pnFooter') || null);
  var root = document.createElement('div'); scr.appendChild(root);
  var role = '';

  async function render(){
    var h = '<div class="ap-wrap"><div class="ap-hero"><h2>Join the Pawniac team</h2>' +
      '<p>Pawniac is growing, and I am looking for dedicated volunteers to grow it with me. These roles are unpaid and voluntary, and everything you create is reviewed and approved by me before it goes out. Choose the role that fits you and tell me about yourself.</p></div>' +
      '<div class="ap-info"><details open><summary>What you get</summary><ul>' +
      '<li>A badge on your Pawniac profile and a role in the Discord server.</li>' +
      '<li>After your trial period, your name is listed on the Pawniac credits page.</li>' +
      '<li>A certificate after one month of actual work.</li></ul></details>' +
      '<details open><summary>How it works</summary><ol>' +
      '<li>Send your application below.</li>' +
      '<li>I read it first. If it looks good, I will notify you about everything.</li>' +
      '<li>A two week trial period starts.</li>' +
      '<li>If you are selected, you join the team.</li></ol></details></div>';
    if(!loggedIn()){
      root.innerHTML = h + '<div class="ap-step"><p class="ap-pick">Please sign in to apply, so I know which player you are.</p></div></div>';
      return;
    }
    var mine = null;
    try{ mine = (await db.ref('hb/apply/' + ME.username).once('value')).val(); }catch(e){}
    if(mine && !role) role = mine.role || '';
    var v = mine || {};
    h += '<div class="ap-step"><h3><i>1</i>Choose a role</h3><div class="ap-roles">' + ROLES.map(function(r){
      return '<button type="button" class="ap-role' + (role === r[0] ? ' on' : '') + '" data-r="' + r[0] + '">' + ICON[r[0]] + '<span><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + '</small></span></button>';
    }).join('') + '</div></div>';
    h += '<div class="ap-later ap-step"' + (role ? '' : ' hidden') + '><h3><i>2</i>About you</h3><div class="ap-grid">' +
      '<div><label>Discord username</label><input id="apDisc" maxlength="40" value="' + esc(v.discord) + '" placeholder="for example name or name#1234"></div>' +
      '<div><label>Your time zone</label><input id="apTz" maxlength="40" value="' + esc(v.tz) + '" placeholder="for example IST, UTC+5:30"></div>' +
      '<div id="apPlatBox"' + (role === 'smm' ? '' : ' hidden') + '><label>Platform you would manage</label><select id="apPlat">' + PLATS.map(function(p){ return '<option' + (v.platform === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>' +
      '<div class="ap-wide"><label>How many hours a week can you give to this role? Please be honest. If you say more than you can give, I will remove you from the role.</label><select id="apHrs">' + HOURS.map(function(p){ return '<option' + (v.hours === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>' +
      '</div></div>';
    h += '<div class="ap-later ap-step"' + (role ? '' : ' hidden') + '><h3><i>3</i>Questions for the role</h3><p class="ap-pick" id="apNone"' + (role ? ' hidden' : '') + '>Choose a role above to see its questions.</p><div class="ap-form">' +
      ROLES.map(function(r){ return '<div class="ap-sec ap-form" data-sec="' + r[0] + '"' + (role === r[0] ? '' : ' hidden') + '>' + QS[r[0]].map(function(q){ return qHtml(r[0], q, v); }).join('') + '</div>'; }).join('') +
      '<div><label>Why do you want this role?</label><textarea id="apWhy" maxlength="600">' + esc(v.why) + '</textarea></div></div></div>';
    h += '<div class="ap-later ap-step ap-send"' + (role ? '' : ' hidden') + '><button class="btn" id="apSend">' + (mine ? 'Update my application' : 'Send application') + '</button><div class="ap-msg" id="apMsg"></div></div></div>';
    if(isStaff()){
      var all = {};
      try{ all = (await db.ref('hb/apply').once('value')).val() || {}; }catch(e){}
      var ks = Object.keys(all).sort(function(a, b){ return (all[b].ts || 0) - (all[a].ts || 0); });
      var refs = {}; try{ refs = (await db.ref('hb/referredBy').once('value')).val() || {}; }catch(e){}
      var byRef = {}; Object.keys(refs).forEach(function(u){ var b = refs[u] && refs[u].by; if(b){ (byRef[b] = byRef[b] || []).push({u:u, ts:refs[u].ts || 0}); } });
      var clk = {}; try{ var cv = (await db.ref('hb/refClicks').once('value')).val() || {}; Object.keys(cv).forEach(function(k){ clk[k] = Object.keys(cv[k] || {}).length; }); }catch(e){}
      Object.keys(clk).forEach(function(k){ if(!byRef[k]) byRef[k] = []; });
      var rk = Object.keys(byRef).sort(function(a, b){ return byRef[b].length - byRef[a].length || (clk[b] || 0) - (clk[a] || 0); });
      h += '<div class="ap-wrap ap-step ap-list"><h3><i>' + Object.keys(refs).length + '</i>Referrals</h3>' +
        '<div class="ap-qa"><small>Make a link for someone. Clicks count each browser once. Sign-ups count only new accounts.</small>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;background:none;padding:0"><input id="rfName" maxlength="20" placeholder="their Pawniac username" style="flex:1;min-width:160px"><button type="button" class="btn" id="rfMake">Make link</button></div>' +
        '<div id="rfOut" style="margin-top:6px"></div></div>' +
        (rk.length ? rk.map(function(b){
          var l = byRef[b].sort(function(x, y){ return y.ts - x.ts; });
          return '<details class="ap-card"><summary><b>' + esc(b) + '</b><span class="ap-pill">' + l.length + ' sign-up' + (l.length === 1 ? '' : 's') + '</span><span class="ap-when" style="margin-left:0">' + (clk[b] || 0) + ' unique click' + ((clk[b] || 0) === 1 ? '' : 's') + (clk[b] ? ' &middot; ' + Math.round(l.length * 100 / clk[b]) + '% signed up' : '') + '</span></summary><div class="ap-body">' +
            l.map(function(x){ return '<div class="ap-qa"><div><b class="user-link" data-user="' + esc(x.u) + '">' + esc(x.u) + '</b> <small>' + esc(x.ts ? new Date(x.ts).toLocaleDateString(undefined, {day:'numeric', month:'short', year:'numeric'}) : '') + '</small></div></div>'; }).join('') + '</div></details>';
        }).join('') : '<p class="ap-pick">No referred sign-ups yet.</p>') + '</div>';
      var cnt = {}; ks.forEach(function(k){ var r0 = all[k].role || '?'; cnt[r0] = (cnt[r0] || 0) + 1; });
      h += '<div class="ap-wrap ap-step ap-list"><h3 style="margin-bottom:12px"><i>' + ks.length + '</i>Applications</h3>' +
        '<div class="ap-fl"><button type="button" data-f="" class="on">All (' + ks.length + ')</button>' + ROLES.map(function(r){ return cnt[r[0]] ? '<button type="button" data-f="' + r[0] + '">' + esc(r[1]) + ' (' + cnt[r[0]] + ')</button>' : ''; }).join('') + '</div>' +
        (ks.length ? ks.map(function(k){
        var a = all[k], when = a.ts ? new Date(a.ts).toLocaleDateString(undefined, {day:'numeric', month:'short', year:'numeric'}) : '';
        var qs = (QS[a.role] || []).filter(function(q){ return a[q[0]]; }).map(function(q){ return '<div class="ap-qa"><small>' + esc(q[1]) + '</small><div>' + esc(a[q[0]]) + '</div></div>'; }).join('');
        return '<details class="ap-card" data-role="' + esc(a.role) + '"><summary><b class="user-link" data-user="' + esc(k) + '">' + esc(k) + '</b><span class="ap-pill">' + esc(roleName(a.role)) + (a.role === 'smm' && a.platform ? ' / ' + esc(a.platform) : '') + '</span><span class="ap-when">' + esc(when) + '</span></summary>' +
          '<div class="ap-body"><div class="ap-meta"><span><em>Discord</em> ' + esc(a.discord) + '</span><span><em>Time zone</em> ' + esc(a.tz) + '</span><span><em>Time</em> ' + esc(a.hours) + '</span></div>' + qs +
          '<div class="ap-qa"><small>Why they want this role</small><div>' + esc(a.why) + '</div></div>' +
          '<div class="ap-act"><button type="button" class="ap-del" data-u="' + esc(k) + '">Delete application</button></div></div></details>';
      }).join('') : '<p class="ap-pick">No applications yet.</p>') + '</div>';
    }
    root.innerHTML = h;
    var rm = $('rfMake');
    if(rm) rm.onclick = function(){
      var n = String($('rfName').value || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, ''), o = $('rfOut');
      if(n.length < 3){ o.textContent = 'Type their username (3 to 20 letters, numbers or underscores).'; return; }
      var link = 'https://pawniac.fun/?ref=' + n;
      o.innerHTML = '<b>' + esc(link) + '</b> <button type="button" class="ap-fl-copy" style="margin-left:8px">Copy</button>';
      o.querySelector('button').onclick = function(){ try{ navigator.clipboard.writeText(link); this.textContent = 'Copied'; }catch(e){ this.textContent = 'Select and copy it'; } };
    };
    root.querySelectorAll('.ap-fl button').forEach(function(b){
      b.onclick = function(){ root.querySelectorAll('.ap-fl button').forEach(function(x){ x.classList.toggle('on', x === b); }); root.querySelectorAll('.ap-card').forEach(function(c){ c.hidden = !!b.dataset.f && c.dataset.role !== b.dataset.f; }); };
    });
    root.querySelectorAll('.ap-del').forEach(function(b){
      b.onclick = async function(){
        if(!confirm('Delete the application from ' + b.dataset.u + '? This cannot be undone.')) return;
        try{ await db.ref('hb/apply/' + b.dataset.u).remove(); render(); }catch(e){ alert('Could not delete. Check that the latest database rules are published.'); }
      };
    });
    root.querySelectorAll('.ap-role').forEach(function(b){
      b.onclick = function(){ role = b.dataset.r; root.querySelectorAll('.ap-role').forEach(function(x){ x.classList.toggle('on', x === b); }); $('apPlatBox').hidden = role !== 'smm'; $('apNone').hidden = true; root.querySelectorAll('.ap-later').forEach(function(x){ x.hidden = false; }); root.querySelectorAll('.ap-sec').forEach(function(x){ x.hidden = x.dataset.sec !== role; }); };
    });
    $('apSend').onclick = async function(){
      var m = $('apMsg'); m.className = 'ap-msg';
      var d = {role:role, discord:$('apDisc').value.trim(), tz:$('apTz').value.trim(), hours:$('apHrs').value, why:$('apWhy').value.trim()};
      if(role) QS[role].forEach(function(q){ var x = qRead(role, q); if(x) d[q[0]] = x; });
      if(role === 'smm') d.platform = $('apPlat').value;
      root.querySelectorAll('.bad-in').forEach(function(x){ x.classList.remove('bad-in'); });
      var errs = [], firstEl = null;
      function bad(msg, el){ errs.push(msg); if(el){ el.classList.add('bad-in'); if(!firstEl) firstEl = el; } }
      if(!role){ m.textContent = 'Pick a role first (step 1).'; m.className = 'ap-msg bad'; return; }
      if(!d.discord) bad('Your Discord username is missing.', $('apDisc'));
      if(!d.tz) bad('Your time zone is missing (for example IST or UTC+5:30).', $('apTz'));
      REQ[role].forEach(function(k){
        if(d[k]) return;
        var q = QS[role].filter(function(x){ return x[0] === k; })[0], el = $('apq_' + role + '_' + k);
        bad((SHORT[role][k] || k) + ' is not answered.', q && q[2] === 'checks' ? el : el);
      });
      if(!d.why) bad('Tell me why you want this role.', $('apWhy'));
      else if(d.why.length < 20) bad('Your reason is too short. Please write at least 20 characters (you have ' + d.why.length + ').', $('apWhy'));
      if(errs.length){
        m.className = 'ap-msg bad'; m.innerHTML = 'Please fix this before sending:<ul>' + errs.map(function(e){ return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>';
        if(firstEl){ try{ firstEl.scrollIntoView({behavior:'smooth', block:'center'}); firstEl.focus && firstEl.focus(); }catch(e){} }
        return;
      }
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
  // One-time popup for signed-in players: the volunteer roles are open.
  // OK or Apply = never show again. Remind me later (or closing it) = show again the next time the site is opened after 2 hours.
  var POPKEY = 'pawniac-roles-popup-v1:', POPWAIT = 2 * 60 * 60 * 1000, popShown = false;
  function popState(){ try{ return JSON.parse(localStorage.getItem(POPKEY + ME.username) || 'null'); }catch(e){ return null; } }
  function popSave(st, t){ try{ localStorage.setItem(POPKEY + ME.username, JSON.stringify({s:st, t:t || Date.now()})); }catch(e){} }
  function popDue(){
    var st = popState();
    if(!st) return true;
    if(st.s === 'later') return Date.now() - (st.t || 0) >= POPWAIT;
    return false;
  }
  function showRolesPopup(){
    if(popShown || !loggedIn() || !popDue()) return;
    if(RT.test(PW.hash())) return;                    // already on the apply page
    var gs = $('screen-game'); if(gs && gs.style.display === 'block') return;   // never interrupt a game
    popShown = true;
    var st = document.createElement('style');
    st.textContent = '#rolesPop{position:fixed;inset:0;z-index:5000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}' +
      '#rolesPop .rp-box{background:#fffdf8;color:#2a2823;border-radius:18px;max-width:430px;width:100%;padding:24px 24px 20px;box-shadow:0 18px 60px rgba(0,0,0,.35)}' +
      '[data-theme=dark] #rolesPop .rp-box{background:#23211d;color:#f1ede4}' +
      '#rolesPop h3{margin:0 0 8px;font-size:21px;letter-spacing:-.01em}#rolesPop p{margin:0 0 10px;line-height:1.55;font-size:15px;color:inherit;opacity:.85}' +
      '#rolesPop ul{margin:0 0 14px;padding-left:20px;line-height:1.6;font-size:15px}' +
      '#rolesPop .rp-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}#rolesPop .rp-btns button{font:inherit;font-size:15px;padding:10px 18px;border-radius:10px;cursor:pointer;border:1.5px solid #cfc7b5;background:transparent;color:inherit}' +
      '#rolesPop .rp-btns .rp-go{background:#1f6f5c;border-color:#1f6f5c;color:#fff;font-weight:600}';
    var box = document.createElement('div'); box.id = 'rolesPop';
    box.innerHTML = '<div class="rp-box" role="dialog" aria-modal="true" aria-labelledby="rpT"><h3 id="rpT">Volunteer roles are open</h3>' +
      '<p>Pawniac is opening a few unpaid, voluntary roles. You can apply now:</p><ul>' +
      ROLES.map(function(r){ return '<li>' + esc(r[1]) + '</li>'; }).join('') + '</ul>' +
      '<p>You get a badge on your profile, a Discord role and your name on the credits page after the trial.</p>' +
      '<div class="rp-btns"><button class="rp-go" id="rpGo">Apply now</button><button id="rpOk">OK</button><button id="rpLater">Remind me later</button></div></div>';
    document.head.appendChild(st);
    function close(){ try{ box.remove(); st.remove(); document.removeEventListener('keydown', onKey); }catch(e){} }
    function later(){ popSave('later'); close(); }
    function onKey(e){ if(e.key === 'Escape') later(); }
    document.addEventListener('keydown', onKey);
    box.addEventListener('click', function(e){ if(e.target === box) later(); });
    document.body.appendChild(box);
    $('rpGo').onclick = function(){ popSave('done'); close(); window.renderApply(); };
    $('rpOk').onclick = function(){ popSave('done'); close(); };
    $('rpLater').onclick = later;
    $('rpGo').focus();
  }
  window.pawniacShowRolesPopup = showRolesPopup;

  var boot = true, prevAfter = window.afterAuth;
  if(typeof prevAfter === 'function') window.afterAuth = async function(){
    var h = boot ? PW.hash() : ''; boot = false;
    var r = await prevAfter.apply(this, arguments);
    try{ var gs = $('screen-game'); if(RT.test(h) && !(gs && gs.style.display === 'block')) window.renderApply(); }catch(e){ console.error(e); }
    try{ setTimeout(showRolesPopup, 2500); }catch(e){}
    return r;
  };
})();
