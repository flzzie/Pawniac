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
    '#screen-apply .ap-msg{min-height:20px;font-size:14px}#screen-apply .ap-msg.ok{color:var(--accent);font-weight:600}#screen-apply .ap-msg.bad{color:#b3392f}' +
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
      '<div id="apPlatBox"' + (role === 'smm' ? '' : ' hidden') + '><label>Platform</label><select id="apPlat">' + PLATS.map(function(p){ return '<option' + (v.platform === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>' +
      '<div><label>Discord username</label><input id="apDisc" maxlength="40" value="' + esc(v.discord) + '" placeholder="for example name or name#1234"></div>' +
      '<div><label>Time zone or country</label><input id="apTz" maxlength="40" value="' + esc(v.tz) + '" placeholder="for example India, UTC+5:30"></div>' +
      '<div><label>Time you can give</label><select id="apHrs">' + HOURS.map(function(p){ return '<option' + (v.hours === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>' +
      '<div><label>A sample of your work (a link, optional but helpful)</label><input id="apSample" maxlength="300" value="' + esc(v.sample) + '" placeholder="writing, a clip or a draft post"></div>' +
      '<div><label>Why do you want to help?</label><textarea id="apWhy" maxlength="600">' + esc(v.why) + '</textarea></div>' +
      '<div><button class="btn" id="apSend">' + (mine ? 'Update my application' : 'Send application') + '</button></div><div class="ap-msg" id="apMsg"></div></div></div>';
    if(isStaff()){
      var all = {};
      try{ all = (await db.ref('hb/apply').once('value')).val() || {}; }catch(e){}
      var ks = Object.keys(all).sort(function(a, b){ return (all[b].ts || 0) - (all[a].ts || 0); });
      h += '<div class="ap-wrap card ap-list" style="margin-top:16px"><h2>Applications (' + ks.length + ')</h2>' + (ks.length ? ks.map(function(k){
        var a = all[k];
        return '<div class="ap-it"><b class="user-link" data-user="' + esc(k) + '">' + esc(k) + '</b> <span>' + esc(roleName(a.role)) + (a.role === 'smm' && a.platform ? ' (' + esc(a.platform) + ')' : '') + '</span><br>' +
          '<span>Discord:</span> ' + esc(a.discord) + ' &middot; <span>Time zone:</span> ' + esc(a.tz) + ' &middot; ' + esc(a.hours) + '<br>' +
          (a.sample ? '<span>Sample:</span> ' + esc(a.sample) + '<br>' : '') + esc(a.why) + '</div>';
      }).join('') : '<p>No applications yet.</p>') + '</div>';
    }
    root.innerHTML = h;
    root.querySelectorAll('.ap-role').forEach(function(b){
      b.onclick = function(){ role = b.dataset.r; root.querySelectorAll('.ap-role').forEach(function(x){ x.classList.toggle('on', x === b); }); $('apPlatBox').hidden = role !== 'smm'; };
    });
    $('apSend').onclick = async function(){
      var m = $('apMsg'); m.className = 'ap-msg';
      var d = {role:role, discord:$('apDisc').value.trim(), tz:$('apTz').value.trim(), hours:$('apHrs').value, sample:$('apSample').value.trim(), why:$('apWhy').value.trim()};
      if(role === 'smm') d.platform = $('apPlat').value;
      if(!role){ m.textContent = 'Pick a role first.'; m.className = 'ap-msg bad'; return; }
      if(!d.discord || !d.tz || d.why.length < 20){ m.textContent = 'Fill in your Discord name, time zone and a few words on why you want to help.'; m.className = 'ap-msg bad'; return; }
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
