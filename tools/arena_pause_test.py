from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for case in ['match','delay','active','late','confirmed','normal','pause','spectator','expired','swiss','soon']:
  p=b.new_page()
  p.on('console',lambda m: print(m.text[:175]) if m.type=='error' else None)
  p.on('pageerror',lambda m:print(m))
  p.set_content('<div class="wrap"><div id="screen-game" style="display:block"></div></div>')
  p.add_script_tag(content="""let gameState={status:'finished',tour:{id:'abc'},seats:{white:'Me',black:'Other'},winner:'w'},currentGameId='xyz',ME={username:'Me'};
  let nowMs=Date.now(),calls=[],T={meta:{type:'arena',name:'Test',dur:1440,start:nowMs-1000,status:'open'},players:{Me:{at:1}},games:{old:{w:'Other',b:'Me',res:'d'}}};
  Date.now=()=>nowMs;
  window.setInterval=(fn,ms)=>{if(ms===500)window.tick=fn;if(ms===1000)window.loop=fn};
  function myRole(){return ME.username==='Me'} function clearLastGame(){} function stopPoll(){}
  function showScreen(){document.getElementById('screen-game').style.display='none'}
  function kget(){return new Promise(resolve=>window.release=resolve)}
  function enterGameScreen(code){calls.push('enter '+code)}
  function kset(){return true}
  function genCode(){return 'newgame'}
  function freshClock(){return {}}
  function Chess(){this.fen=()=>''}
  var db={ref:path=>({once:async()=>({exists:()=>false}),on:(e,f)=>{if(path.startsWith('hb/bannedPublic/')){f({exists:()=>false});return f}f({val:()=>T});return f},off(){},transaction:async fn=>{
    if(path.endsWith('/Other/gid')){
      if(!T.wait.Other || T.wait.Me) throw Error('invalid queue');
      T.wait.Other.gid=fn(null);return {committed:true};
    }
    if(window.hold) await new Promise(resolve=>window.ack=resolve);
    let row=T.wait?.Me, next=fn(row||null);
    if(next===null && T.wait) delete T.wait.Me;
    return {committed:next!==undefined,snapshot:{val:()=>row}};
  },update:async v=>calls.push('queue '+path),remove:async()=>calls.push('remove '+path),set:async v=>{calls.push('set '+path);T.games.xyz=v}})};""")
  p.add_script_tag(path='js/script_90.js')
  if case=='active':
   p.evaluate("gameState.status='active';tick();document.querySelector('#tbAuto').click();gameState.status='finished'")
  if case=='spectator':p.evaluate("ME.username='Guest'")
  if case=='expired':p.evaluate("T.meta.start-=86400000")
  if case=='swiss':p.evaluate("T.meta.type='swiss'")
  if case=='soon':p.evaluate("T.meta.start+=50000;renderTournaments('abc')")
  else:p.evaluate("tick()")
  if case=='pause':p.evaluate("document.getElementById('tbStop').click()")
  p.evaluate("nowMs+=1000;tick();nowMs+=1000;tick()")
  if case=='active':
   assert p.locator('#tbNow').count() and not p.locator('#tbStop').count()
  if case in ['late','confirmed']:
   p.evaluate("nowMs+=4000;T.wait={Me:{at:nowMs-2},Other:{at:nowMs}};loop()")
   if case=='confirmed': p.evaluate("T.wait.Me.gid='abc123'")
   p.locator('#tStop').click(timeout=1500)
   p.evaluate("release(null);nowMs+=9000;loop()")
   assert ('enter abc123' in p.evaluate('calls')) == (case=='confirmed')
   assert not any(c.startswith('enter') for c in p.evaluate('calls')) or case=='confirmed'
   if case=='late': assert not p.evaluate('T.wait.Me || false')
   continue
  if case=='match':
   p.evaluate("kget=async()=>null;nowMs+=4000;T.wait={Me:{at:nowMs-2},Other:{at:nowMs}};loop()")
   assert p.evaluate("calls.includes('enter newgame') && T.wait.Other.gid==='newgame'")
   p.close()
   continue
  if case=='delay':
   p.evaluate("window.hold=true;T.wait={Me:{at:nowMs}}")
   p.locator('#tStop').click(timeout=1500)
   assert 'Pausing' in p.inner_text('#tAct') and not p.locator('#tPlay').count()
   p.evaluate("nowMs+=9000;loop();ack()")
   assert 'Paused' in p.inner_text('#tAct') and not p.evaluate('T.wait.Me || false')
   p.evaluate("nowMs+=9000;loop()")
   assert sum(c.startswith('queue ') for c in p.evaluate('calls'))==1
   p.click('#tPlay')
   assert sum(c.startswith('queue ') for c in p.evaluate('calls'))==2
   p.close()
   continue
  if case=='normal':
   assert p.locator('#tStop').count() and not p.locator('#tLeave').count()
   assert p.locator('tbody tr').count()==2 and p.locator('tr.me b').inner_text()=='3'
   p.locator('#tStop').click(timeout=1500)
   assert p.locator('#tPlay').count()
  if case=='soon':assert p.locator('#tLeave').count()
  calls=p.evaluate('calls')
  print(case,calls)
  assert sum(x.startswith('queue ') for x in calls)==(case=='normal')
  assert not any('players/' in x for x in calls)
  p.close()
