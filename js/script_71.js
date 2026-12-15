// Pawniac Improve: Training Partners (staff preview). Opt in, get matched on opposite strengths, swipe, then plan a session.
// Data: hb/lab/partners/<user> (profile, visible only to other members)   hb/lab/likes/<me>/<them> = true | false
(function(){
  'use strict';
  var AREAS = ['Tactics','Calculation','Strategy','Opening','King and defence','Endgame'];
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function num(x, d){ x = Number(x); return isFinite(x) ? x : (d || 0); }
  function me(){ try{ return ME && ME.username ? ME.username : null; }catch(e){ return null; } }
  function get(p){ return db.ref(p).once('value').then(function(s){ return s.val(); }); }
  var CSS = '.pt .card3{border:1px solid var(--line);border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:12px;background:radial-gradient(420px 200px at 100% 0%,var(--soft),transparent 70%),var(--card);max-width:460px}.pt .card3.wide{max-width:640px;padding:28px;gap:18px}.pt .fld{display:flex;flex-direction:column;gap:6px}.pt .fld label{font-weight:700}.pt .fld input{padding:12px 14px;font-size:16px}' +
    '.pt .av{width:54px;height:54px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;font-size:22px;font-weight:800}' +
    '.pt .chips{display:flex;gap:6px;flex-wrap:wrap}.pt .chips i{font-style:normal;font-size:12px;padding:3px 10px;border-radius:999px;border:1px solid var(--line)}.pt .chips i.g{border-color:var(--accent);color:var(--accent)}.pt .chips i.w{border-color:var(--gold);color:var(--gold)}' +
    '.pt .why{background:var(--soft);border-radius:10px;padding:9px 12px;font-size:13px}.pt .acts{display:flex;gap:10px;flex-wrap:wrap}.pt select,.pt input[type=text]{width:100%;box-sizing:border-box;font:inherit}' +
    '.pt .mini-b{display:grid;grid-template-columns:repeat(8,1fr);width:150px;aspect-ratio:1;border:1px solid var(--line);position:relative}.pt .mini-b i{display:block}.pt .mini-b .l{background:#ecdcb8}.pt .mini-b .d{background:#b58863}' +
    '.pt .plan{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}.pt .pl{border:1px solid var(--line);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  function miniBoard(fen){
    var rows = fen.split(' ')[0].split('/'), h = '';
    rows.forEach(function(r, y){ var x = 0; r.split('').forEach(function(c){ if(/\d/.test(c)){ for(var k = 0; k < +c; k++){ h += '<i class="' + ((x + y) % 2 ? 'd' : 'l') + '"></i>'; x++; } } else { var w = c === c.toUpperCase(); h += '<i class="' + ((x + y) % 2 ? 'd' : 'l') + '" style="display:grid;place-items:center"><img src="/images/' + (w ? 'w' : 'b') + c.toUpperCase() + '.svg" alt="" style="width:92%"></i>'; x++; } }); });
    return '<div class="mini-b" role="img" aria-label="Chess position">' + h + '</div>';
  }
  function areasFrom(est){ var a = AREAS.filter(function(x){ return est[x] != null; }).sort(function(x, y){ return est[x] - est[y]; }); return { weak: a.slice(0, 2), strong: a.slice(-2) }; }
  function score(my, th){
    var s = 0; my.weak.forEach(function(w){ if((th.strong || []).indexOf(w) > -1) s += 3; }); (th.weak || []).forEach(function(w){ if(my.strong.indexOf(w) > -1) s += 3; });
    if(th.tz && my.tz && th.tz.toLowerCase().replace(/\s/g, '') === my.tz.toLowerCase().replace(/\s/g, '')) s += 1; return s;
  }
  function why(my, th){
    var a = my.weak.filter(function(w){ return (th.strong || []).indexOf(w) > -1; }), b = (th.weak || []).filter(function(w){ return my.strong.indexOf(w) > -1; }), out = [];
    if(a.length) out.push('Strong where you are weak: ' + a.join(', '));
    if(b.length) out.push('You are strong where they are weak: ' + b.join(', '));
    return out.join('. ') || 'Different levels, same goal.';
  }

  async function mount(el){
    var u = me(); if(!u){ el.innerHTML = '<p class="hint">Log in first.</p>'; return; }
    el.innerHTML = '<div class="hint">Loading...</div>';
    var res = await Promise.all([get('hb/lab/partners/' + u), get('hb/lab/record/' + u)]), prof = res[0], rec = res[1];
    if(!el.isConnected) return;
    if(!prof){ return optin(el, rec); }
    return browse(el, prof);
  }
  function optin(el, rec){
    if(!rec || !rec.est){ el.innerHTML = '<div class="pt"><p>Training partners are matched on what you are strong and weak at, so take the Check-Up first. It is in My Record.</p></div>'; return; }
    var a = areasFrom(rec.est);
    var gz = ''; try{ gz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; }catch(e){}
    var off = -new Date().getTimezoneOffset(), sg = off < 0 ? '-' : '+', ao = Math.abs(off), gu = 'UTC' + sg + Math.floor(ao / 60) + (ao % 60 ? ':' + ('0' + ao % 60).slice(-2) : '');
    el.innerHTML = '<div class="pt"><div class="card3 wide"><div><b style="font-size:20px">Find a training partner</b>' +
      '<p style="margin:6px 0 0" class="hint">Get matched with someone strong where you are weak, and the other way round. You never share contact details, there is a report button, and you can leave any time.</p></div>' +
      '<div class="chips"><i class="w">Working on: ' + esc(a.weak.join(', ')) + '</i><i class="g">Strong at: ' + esc(a.strong.join(', ')) + '</i></div>' +
      '<div class="fld"><label for="ptTz">Your time zone</label><input type="text" id="ptTz" maxlength="20" autocomplete="off" value="' + esc(gu) + '" placeholder="e.g. UTC+5:30 or IST">' +
      '<span class="hint">We guessed ' + esc(gu) + (gz ? ' (' + esc(gz) + ')' : '') + '. Change it if that is wrong.</span></div>' +
      '<div class="fld"><label for="ptFree">When are you usually free?</label><input type="text" id="ptFree" maxlength="30" autocomplete="off" placeholder="e.g. weekdays 7 to 9 pm">' +
      '<span class="hint">Write it in your own time zone. Days and hours, whatever suits you.</span></div>' +
      '<div id="ptMsg" class="hint"></div><div class="acts"><button id="ptGo">Join as a partner</button></div></div></div>';
    el.querySelector('#ptGo').onclick = async function(){
      var u = me(), tz = el.querySelector('#ptTz').value.trim().slice(0, 20), fr = el.querySelector('#ptFree').value.trim().slice(0, 30), m = el.querySelector('#ptMsg');
      if(!tz){ m.textContent = 'Write your time zone, like UTC+5:30.'; return; }
      if(!fr){ m.textContent = 'Write when you are usually free, like weekdays 7 to 9 pm.'; return; }
      this.disabled = true; m.textContent = '';
      try{ await db.ref('hb/lab/partners/' + u).set({ tz: tz, free: fr, strong: a.strong, weak: a.weak, ts: firebase.database.ServerValue.TIMESTAMP }); mount(el); }
      catch(e){ console.error(e); m.textContent = 'Could not save that.'; this.disabled = false; }
    };
  }
  async function browse(el, my){
    var u = me(), all = (await get('hb/lab/partners')) || {}, likes = (await get('hb/lab/likes/' + u)) || {}, cands = [], matches = [];
    my.strong = my.strong || []; my.weak = my.weak || [];
    var others = Object.keys(all).filter(function(k){ return k !== u; });
    var back = await Promise.all(others.map(function(k){ return get('hb/lab/likes/' + k + '/' + u); }));
    others.forEach(function(k, i){
      if(likes[k] === true && back[i] === true){ matches.push(k); return; }
      if(likes[k] === undefined) cands.push({ id:k, p:all[k], s:score(my, all[k]) });
    });
    cands.sort(function(a, b){ return b.s - a.s; });
    var cur = cands[0];
    el.innerHTML = '<div class="pt">' +
      (matches.length ? '<div class="card3" style="margin-bottom:14px"><b>Your matches (' + matches.length + ')</b>' + matches.map(function(k){ return '<div class="acts" style="align-items:center"><span class="av" style="width:34px;height:34px;font-size:15px">' + esc(k[0].toUpperCase()) + '</span><b>' + esc(k) + '</b><button class="secondary" data-plan="' + esc(k) + '">Session plan</button></div>'; }).join('') + '</div>' : '') +
      (cur ? '<div class="card3"><div class="acts" style="align-items:center"><span class="av">' + esc(cur.id[0].toUpperCase()) + '</span><div><b style="font-size:18px">' + esc(cur.id) + '</b><div class="hint" style="margin:0">' + esc(cur.p.tz || '') + ' · free ' + esc(cur.p.free || '') + '</div></div></div>' +
        '<div class="chips">' + (cur.p.strong || []).map(function(x){ return '<i class="g">Strong: ' + esc(x) + '</i>'; }).join('') + (cur.p.weak || []).map(function(x){ return '<i class="w">Working on: ' + esc(x) + '</i>'; }).join('') + '</div>' +
        '<div class="why">' + esc(why(my, cur.p)) + '</div><div class="acts"><button class="secondary" data-pass="' + esc(cur.id) + '">Not now</button><button data-yes="' + esc(cur.id) + '">Yes, partner up</button></div></div>'
        : '<p class="hint">No more suggestions right now. New people join all the time, check back tomorrow.' + (all && Object.keys(all).length < 2 ? ' You are the first member.' : '') + '</p>') +
      '<p class="hint" style="margin-top:14px">Safety: no contact details are shown, partners are only matched inside Pawniac, and you can leave the list from here any time. <button class="secondary" id="ptLeave" style="padding:2px 10px;font-size:12px">Leave</button></p><div id="ptPlan"></div></div>';
    el.onclick = async function(e){
      var y = e.target.closest('[data-yes]'), n = e.target.closest('[data-pass]'), pl = e.target.closest('[data-plan]');
      if(y || n){ var k = (y || n).getAttribute(y ? 'data-yes' : 'data-pass'); try{ await db.ref('hb/lab/likes/' + u + '/' + k).set(!!y); }catch(er){ console.error(er); } return mount(el); }
      if(pl){ return plan(el, my, all[pl.getAttribute('data-plan')], pl.getAttribute('data-plan')); }
      if(e.target.id === 'ptLeave'){ try{ await db.ref('hb/lab/partners/' + u).remove(); }catch(er){ console.error(er); } return mount(el); }
    };
  }
  function plan(el, my, th, name){
    var box = el.querySelector('#ptPlan'), bank = window.PAWNIAC_CHECKUP || [];
    function posFor(area){ var l = bank.filter(function(p){ return p.a === area && p.r <= 1700; }); return l.length ? l[Math.floor(Math.random() * l.length)] : null; }
    var a = posFor((my.weak || [])[0]), b = posFor(((th && th.weak) || [])[0]);
    function card(t, p, who, area){ return '<div class="pl"><b>' + t + '</b><div class="hint" style="margin:0">' + esc(who) + (who === 'You' ? ' are' : ' is') + ' working on ' + esc(area || 'this') + '</div>' + (p ? miniBoard(p.f) + '<div class="hint" style="margin:0">Play it from this position twice, swapping colours.</div>' : '<div class="hint">No position for this area yet.</div>') + '</div>'; }
    box.innerHTML = '<h3 style="margin:18px 0 8px">Session with ' + esc(name) + '</h3><div class="plan">' + card('Position A', a, 'You', (my.weak || [])[0]) + card('Position B', b, esc(name), ((th && th.weak) || [])[0]) +
      '<div class="pl"><b>Debrief</b><div class="hint" style="margin:0">Two sentences each: what you each learned, and one thing to try next. Takes five minutes.</div></div></div>' +
      '<p class="hint">Play anywhere you like. Pawniac is the default, but nothing is checked.</p>';
    box.scrollIntoView({behavior:'smooth', block:'nearest'});
  }
  window.ImprovePartners = { mount: mount };
})();
