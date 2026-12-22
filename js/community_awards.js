// Limited editions are separate from self-reported achievement progress.
window.communityAwards = (function(){
  'use strict';
  const events = {
    insta: {name:'Insta OG', post:'Instagram launch reel'},
    youtube: {name:'YouTube OG', post:'YouTube launch video'}
  };
  const base = 'hb/communityAwards/', duration = 72 * 3600000;
  const read = async path => (await db.ref(path).once('value')).val();
  const date = ms => new Date(ms).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'});
  function deadline(id, start){
    const end = start + duration;
    if(id !== 'insta') return end;
    // Keep the original cutoff's calendar date in India, regardless of viewer timezone.
    const indiaDate = new Date(end + 330 * 60000).toISOString().slice(0, 10);
    return Date.parse(indiaDate+'T22:00:00+05:30');
  }
  function period(id, start){
    const end = deadline(id, start);
    const now = serverNow();
    return (now < start ? 'Opens ' + date(start) : now < end ?
      'Closes ' + date(end) : 'Closed ' + date(end));
  }

  const badges = Object.create(null);
  for(const [id,event] of Object.entries(events)){
    const symbol = id === 'insta'
      ? '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="white" stroke="none"/>'
      : '<path fill="white" stroke="none" d="M7 5L19 12L7 19Z"/>';
    badges['og_'+id] = {
      name:event.name, desc:'Liked and commented on Pawniac’s '+event.post+(id === 'insta' ? ' before the deadline.' : ' within 72 hours.'),
      html:'<span class="og-medal og-'+id+'" aria-hidden="true"><img src="/images/favicon.svg" alt=""><svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">'+symbol+'</svg></span>'
    };
  }
  async function grantsFor(user){
    try{ return await read(base+'grants/'+user) || {}; }
    catch(e){ console.warn('Cannot verify community awards', e.code); return null; }
  }
  async function display(host, user, grants, pins = [], toggle){
    const box = document.createElement('section');
    host.prepend(box);
    try{
      if(grants === undefined) grants = await grantsFor(user);
      if(!grants) return;
      const starts = await read(base+'starts');
      if(!box.isConnected) return;
      for(const [id, event] of Object.entries(events)){
        const owned = !!grants?.[id], start = starts?.[id];
        if(!owned && !start && id === 'youtube') continue;
        const item = document.createElement('div');
        const key = 'og_'+id;
        item.className = 'card og-award';
        item.innerHTML = badges[key].html;
        item.style.cssText = 'border:1px solid #c69c46;margin:10px 0;padding:14px';
        const title = document.createElement('strong');
        title.textContent = event.name+' · Limited Edition';
        const detail = document.createElement('div');
        detail.className = 'hint';
        detail.textContent = owned ? 'Earned for supporting Pawniac’s '+event.post+(id === 'insta' ? ' before the deadline.' : ' in its first 72 hours.') :
          (start ? period(id, start) : 'Coming soon')+' · Like and comment on Pawniac’s '+event.post+
          ' with your Pawniac username '+(id === 'insta' ? 'before the deadline.' : 'within 72 hours of publication.')+' Awards are verified manually.';
        const body = document.createElement('div');
        body.append(title, detail);
        item.append(body);
        if(owned && toggle){
          const button = document.createElement('button');
          button.className = 'secondary';
          const pinned = pins.includes(key);
          button.textContent = pinned ? 'Unpin' : 'Pin';
          button.disabled = !pinned && pins.length >= 3;
          if(button.disabled) button.title = 'Unpin another achievement first (3 maximum)';
          button.onclick = () => toggle(key);
          item.append(button);
        }
        box.append(item);
      }
    }catch(e){ console.warn('Community awards unavailable', e.code); }
  }

  function admin(host){
    host.innerHTML = `
      <h3>Award achievements</h3>
      <label>Limited edition <select><option value="insta">Insta OG</option><option value="youtube">YouTube OG</option></select></label>
      <div class="awardSetup" style="margin:14px 0"></div>
      <form hidden>
        <p>Check the likes and comments on the original post. Include only players who participated before the displayed deadline. You can award them later.</p>
        <label>Pawniac usernames<textarea required rows="5" style="display:block;width:100%;box-sizing:border-box" placeholder="One per line or separated by commas"></textarea></label>
        <p><label><input required type="checkbox"> I verified these players and the displayed deadline.</label></p>
        <button>Award</button>
      </form>
      <p role="status" style="white-space:pre-wrap;overflow-wrap:anywhere"></p>`;
    const select = host.querySelector('select'), setup = host.querySelector('.awardSetup');
    const form = host.querySelector('form'), status = host.querySelector('[role=status]');
    const input = form.querySelector('textarea');
    async function load(){
      select.disabled = true;
      const id = select.value, ref = db.ref(base+'starts/'+id);
      form.hidden = true;
      form.reset();
      setup.textContent = 'Loading…';
      status.textContent = '';
      try{
        const start = (await ref.once('value')).val();
        if(start){
          setup.textContent = 'Published '+date(start)+' · '+period(id, start)+' · Local time';
          form.hidden = false;
        }else{
          setup.innerHTML = '<label>Original publication time (local) <input type="datetime-local" step="1"></label> <button>Set award window</button>';
          const field = setup.querySelector('input');
          setup.querySelector('button').onclick = async function(){
            const ms = field.valueAsNumber;
            const start = new Date(field.value).getTime();
            if(!Number.isFinite(ms) || start <= 0 || start > serverNow()){
              status.textContent = 'Enter the time of an already published post.'; return;
            }
            if(!confirm(events[id].name+' · '+date(start)+' to '+date(deadline(id, start))+'\nThis publishes the window permanently. Continue?')) return;
            this.disabled = select.disabled = true;
            try{ await ref.set(start); await load(); }
            catch(e){ status.textContent = 'Could not save. Check admin permissions and refresh.'; this.disabled = select.disabled = false; }
          };
        }
      }catch(e){ setup.textContent = 'Unable to load. Check the community awards Firebase rules.'; }
      finally{ select.disabled = false; }
    }
    select.onchange = load;
    load();

    form.onsubmit = async e => {
      e.preventDefault();
      const id = select.value, event = events[id];
      const names = [...new Set(input.value.split(/[\s,;]+/).filter(Boolean).map(n=>n.replace(/^@/,'').toLowerCase()))];
      if(!names.length) return;
      const controls = [select,...form.elements];
      controls.forEach(x=>x.disabled=true);
      const pending = [], existing = [], unknown = [], failed = [], awarded = [];
      function summary(){
        status.textContent = [['Awarded',awarded],['Already owned',existing],['Unknown or invalid',unknown],['Failed, retry',failed]]
          .filter(row=>row[1].length).map(([label,list])=>label+' ('+list.length+') · '+list.join(', ')).join('\n');
      }
      try{
        for(const name of names){
          status.textContent = 'Checking '+name+'…';
          if(!/^[a-z0-9_]{3,20}$/.test(name)){ unknown.push(name); continue; }
          try{
            const uid = await read('hb/accountLower/'+name);
            const user = uid && await read('hb/usernameByUid/'+uid);
            if(!user || user.toLowerCase() !== name){ unknown.push(name); continue; }
            if(await read(base+'grants/'+user+'/'+id)) existing.push(user);
            else pending.push(user);
          }catch(e){ failed.push(name); }
        }
        summary();
        if(!pending.length || !confirm('Award '+event.name+' permanently and notify '+pending.length+' players?\n'+pending.join(', '))) return;
        for(const user of pending){
          const ts = firebase.database.ServerValue.TIMESTAMP;
          const updates = {};
          updates['communityAwards/grants/'+user+'/'+id] = ts;
          updates['notif/'+user+'/zz_og_'+id] = {t:'award', x:'You earned '+event.name+' · Limited Edition!', l:'achievements', ts};
          try{ await db.ref('hb').update(updates); awarded.push(user); }
          catch(e){ failed.push(user); }
          summary();
        }
        form.reset();
        input.value = failed.join('\n');
      }finally{ controls.forEach(x=>x.disabled=false); }
    };
  }
  return {admin, display, badges, grantsFor};
})();
