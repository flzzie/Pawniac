"""Exercise the workflow bot and real tournament UI without connecting to Firebase."""
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for recover in [False, True]:
        p = b.new_page()
        p.route('**/*', lambda r: r.fulfill(content_type='text/html',body='''
        <div class="wrap"><div id="screen-game" style="display:none">
        <button class="sq" data-sq="e2"></button><button class="sq" data-sq="e4"></button></div></div>
        <button data-iacc onclick="calls.push('challenge')"></button>'''))
        p.goto('https://example.test/?testbot=1')
        p.evaluate("""() => {
          localStorage.setItem('pawniac-testbot-tournament','demo');
          localStorage.setItem('pawniac-testbot-run','1');
          localStorage.setItem('pawniac-testbot-limit','1');
          window.nowMs=Date.now(); Date.now=()=>nowMs;
          window.setInterval=(f,n)=>{if(n===300)window.bot=f};
          window.calls=[];window.ME={username:'Bot'};
          window.myRole=()=>({side:'w'}); window.currentGameId=null;window.gameState=null;
          window.Chess=function(){this.moves=()=>[{from:'e2',to:'e4',san:'e4'}]};
          window.showScreen=n=>document.querySelector('#screen-game').style.display=n==='game'?'block':'none';
          window.clearLastGame=window.stopPoll=window.kset=()=>{};
          window.active={status:'active',fen:'start',announced:'std',turn:'w',tour:{id:'demo',next:'arena'},seats:{white:'Bot',black:'Other'}};
          window.enterGameScreen=id=>{currentGameId=id;gameState=active;showScreen('game')};
          document.querySelectorAll('.sq').forEach(el=>el.onclick=()=>calls.push(el.dataset.sq));
          window.T={meta:{type:'arena',name:'Test',start:nowMs-10,dur:60,status:'open'},players:{},games:{}};
          window.db={ref:path=>({
            on:(e,f)=>{if(path.startsWith('hb/bannedPublic/')){f({exists:()=>false});return f}window.draw=()=>f({val:()=>T});draw();return f},off(){},
            once:async()=>({val:()=>active}),
            set:async v=>{calls.push(path);if(path.endsWith('/players/Bot')){T.players.Bot=v;draw()}},
            transaction:async fn=>({committed:fn({at:nowMs})===null}),update:async()=>calls.push('queue'),remove:async()=>{}
          })};
        }""")
        if recover:
            p.evaluate("T.players.Bot={at:1};T.gl={g:{w:'Bot',b:'Other',at:1}}")
        for n in [77,90]:
            p.add_script_tag(path=f'js/script_{n}.js')
        def tick():
            p.evaluate('async()=>{nowMs+=2000;await bot()}')
            assert 'Error:' not in p.inner_text('#tbStatus'), p.inner_text('#tbStatus')
        tick()
        tick()
        if not recover:
            tick()
            assert p.evaluate("calls.includes('hb/tour/demo/players/Bot') && calls.includes('queue')")
            p.evaluate("enterGameScreen('g')")
        assert p.evaluate("currentGameId==='g'")
        tick()
        assert p.evaluate("calls.slice(-2).join('')==='e2e4'")
        p.evaluate("gameState.status='finished';gameState.winner='w'")
        tick()
        assert p.evaluate("calls.includes('hb/tour/demo/games/g') && calls.at(-1)==='queue'")
        if recover:
            p.evaluate("document.querySelector('#tbPanel').dataset.handoff='1'")
            tick()
            tick()
            assert p.get_attribute('#tbPanel','data-result')=='ready'
            p.close()
            continue
        p.evaluate("T.meta.status='finished';draw()")
        tick()
        assert p.get_attribute('#tbPanel','data-result')=='finished'
        assert 'challenge' not in p.evaluate('calls')
        p.close()
    b.close()
