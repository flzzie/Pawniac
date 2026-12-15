// ================= "Something new is coming" popup =================
// Shown once to signed-in players. "I'm interested" puts a signed-in player on the
// list (hb/notify/u_<username>); 
// "Not now" asks again after 14 days, at most twice. Staff never see it (add ?popup=1 to test).
(function(){
  var KEY = 'pw-impop', WAIT = 14 * 24 * 3600 * 1000;
  function get(){ try{ return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; }catch(e){ return {}; } }
  function put(o){ try{ localStorage.setItem(KEY, JSON.stringify(o)); }catch(e){} }
  var force = /[?&]popup=1/.test(location.search);
  if(/^\/improve/.test(location.pathname)) return;
  var st = get();
  if(!force){
    if(st.done) return;
    if(st.n >= 2) return;
    if(st.t && Date.now() - st.t < WAIT) return;
  }
  var tries = 0, shown = false, checked = false;
  function visible(id){ var e = document.getElementById(id); return !!e && e.style.display !== 'none' && e.offsetParent !== null; }
  function busy(){
    if(visible('screen-game') || visible('screen-waiting')) return true;
    var a = document.activeElement; if(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
    return !!document.querySelector('.pwimp-ov');
  }
  function admin(){ try{ return !!(window.pawniacIsAdmin && window.pawniacIsAdmin()); }catch(e){ return false; } }
  function tick(){
    if(shown) return;
    if(++tries > 60) return;                       // stop trying after about five minutes
    if(!(typeof ME !== 'undefined' && ME && ME.username)){ setTimeout(tick, 5000); return; }   // signed-in players only, so first-time visitors and search traffic never meet a popup
    if(!force && admin()) { setTimeout(tick, 5000); return; }
    if(busy()){ setTimeout(tick, 5000); return; }
    if(!force && !checked){      // invited players already have Improve, so the "coming" popup is not for them
      checked = true;
      try{ db.ref('hb/lab/invite/' + ME.username).once('value').then(function(sn){ if(sn.val() === true) shown = true; else show(); }, function(){ show(); }); }catch(e){ show(); }
      return;
    }
    show();
  }
  setTimeout(tick, 6000);

  function css(){
    if(document.getElementById('pwimpCss')) return;
    var s = document.createElement('style'); s.id = 'pwimpCss';
    s.textContent =
      '.pwimp-ov{--ink:#22201b;--muted:#5f5b52;--card:#fffdf9;--line:#e4ddcf;--accent:#1f6f5c;--soft:#efe9db;position:fixed;inset:0;z-index:1300;background:rgba(20,18,14,.55);display:flex;align-items:center;justify-content:center;padding:20px;animation:pwimpIn .25s ease}' +
      '[data-theme=dark] .pwimp-ov{--ink:#e8e4d8;--muted:#a39d8e;--card:#252320;--line:#3a372f;--soft:#2c2a25}' +
      '.pwimp-card{position:relative;width:100%;max-width:420px;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:30px 28px 24px;box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:inherit}' +
      '.pwimp-tag{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);border:1px solid var(--accent);border-radius:999px;padding:3px 12px;margin-bottom:14px}' +
      '.pwimp-card h2{font-size:26px;line-height:1.15;letter-spacing:-.01em;margin:0 0 10px}' +
      '.pwimp-card p{font-size:15px;line-height:1.6;color:var(--muted);margin:0 0 20px}' +
      '.pwimp-row{display:flex;gap:10px;flex-wrap:wrap}' +
      '.pwimp-row button{flex:1 1 140px;min-height:44px;border-radius:9px;font-size:15px;font-weight:600;cursor:pointer;font-family:inherit;border:0}' +
      '.pwimp-yes{background:#1f6f5c;color:#fff}.pwimp-yes:hover{background:#18594a}' +
      '.pwimp-no{background:var(--soft);color:var(--ink)}' +
      '.pwimp-msg{min-height:20px;font-size:14px;margin-top:12px;color:var(--muted)}.pwimp-msg.ok{color:var(--accent);font-weight:600}.pwimp-msg.bad{color:#b3392f}' +
      '@keyframes pwimpIn{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion:reduce){.pwimp-ov{animation:none}}';
    document.head.appendChild(s);
  }

  function show(){
    shown = true; css();
    var prev = document.activeElement;
    var ov = document.createElement('div'); ov.className = 'pwimp-ov';
    ov.innerHTML =
      '<div class="pwimp-card" role="dialog" aria-modal="true" aria-labelledby="pwimpH">' +
      '<span class="pwimp-tag">Coming soon</span>' +
      '<h2 id="pwimpH">Something new is coming to Pawniac</h2>' +
      '<p>It will help you play better chess. It starts invite-only with a small group of players. Want to be one of the first?</p>' +
      '<div class="pwimp-row"><button type="button" class="pwimp-yes" id="pwimpYes">I\'m interested</button><button type="button" class="pwimp-no" id="pwimpNo">Not now</button></div>' +
      '<div class="pwimp-msg" id="pwimpMsg" role="status"></div></div>';
    document.body.appendChild(ov);
    var yes = ov.querySelector('#pwimpYes'), no = ov.querySelector('#pwimpNo'), msg = ov.querySelector('#pwimpMsg');
    yes.focus();
    function close(){ ov.remove(); document.removeEventListener('keydown', key, true); try{ if(prev && prev.focus) prev.focus(); }catch(e){} }
    function later(){ var o = get(); put({n:(o.n || 0) + 1, t:Date.now()}); close(); }
    function key(e){
      if(e.key === 'Escape'){ e.preventDefault(); later(); }
      else if(e.key === 'Tab'){ var f = [yes, no]; var i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + 2) % 2].focus(); }
    }
    document.addEventListener('keydown', key, true);
    no.onclick = later;
    ov.addEventListener('mousedown', function(e){ if(e.target === ov) later(); });
    yes.onclick = async function(){
      var me = (typeof ME !== 'undefined' && ME && ME.username) ? ME.username : '';
      if(!me){ close(); return; }
      yes.disabled = true;
      try{
        await db.ref('hb/notify/u_' + me.toLowerCase()).set({username:me, ts:firebase.database.ServerValue.TIMESTAMP});
        put({done:1}); msg.className = 'pwimp-msg ok'; msg.textContent = 'You are on the list, ' + me + '.';
        setTimeout(close, 1800);
      }catch(e){
        var dup = e && /permission/i.test(String(e.message || e));
        if(dup){ put({done:1}); msg.className = 'pwimp-msg ok'; msg.textContent = 'You are already on the list.'; setTimeout(close, 1800); }
        else { msg.className = 'pwimp-msg bad'; msg.textContent = 'Could not save that. Please try again later.'; yes.disabled = false; }
      }
    };
  }
})();
