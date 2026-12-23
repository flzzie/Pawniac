"""Browser regression checks using a local, in-memory Firebase stand-in."""
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    page.set_content('<div class="wrap"></div>')
    script = Path('js/script_90.js').read_text()
    page.add_script_tag(content=script.replace('window.pawniacTournamentLogic = {',
        'window.pawniacTournamentLogic = {compute, forfeit, finalize, watchBans, S,'))
    page.evaluate("""async () => {
      const {compute, forfeit, finalize, watchBans, S} = pawniacTournamentLogic;
      const assert = (value,info) => { if(!value) throw Error(info) };
      const T = {meta:{type:'arena'},players:{Ann:true,Bob:true,Cal:true},
        games:{a:{w:'Ann',b:'Bob',res:'b'},b:{w:'Cal',b:'Ann',res:'b'},
               c:{w:'Ann',b:'Cal',res:'w'},d:{w:'Bob',b:'Ann',res:'d'}},
        gl:{a:{at:1},b:{at:2},c:{at:3},d:{at:4}}};
      const raw = JSON.stringify(T.games);
      window.ME = {username:'Ann'};
      let game = {tour:{id:'id'},seats:{white:'Bob',black:'Ann'},status:'active'};
      let saved, listeners = {};
      window.confirm = () => true;
      window.db = {ref:path=>({
        on:(event,f)=>listeners[path]=f,
        once:async()=>({val:()=>structuredClone(T),exists:()=>path.endsWith('/Bob')}),
        transaction:async fn=>{game=fn(game)||game},
        update:async patch=>{if(!path) saved=patch}
      })};
      const ctx = {T};
      watchBans(ctx,'id',T);
      listeners['hb/bannedPublic/Bob']({exists:()=>true});
      assert(ctx.banned.has('Bob'),'live ban subscription');
      T.dq = {Bob:true};
      assert(compute(T).table.Ann.pts===6,'ordinary ban preserves results');
      await forfeit(T,'wrong','g',game);
      assert(game.status==='active','wrong tournament');
      await forfeit(T,'id','g',game);
      assert(game.status==='finished' && game.winner==='b','opponent wins');
      game.winner='w';
      await forfeit(T,'id','g',game);
      assert(game.winner==='w','finished game protected');
      T.fairPlay={Bob:true};
      for(let i=0;i<2;i++){
        const C=compute(T);
        assert(!C.table.Bob && C.table.Ann.pts===10 && C.table.Ann.draw===1,'replay streak and draw');
        assert(JSON.stringify(T.games)===raw,'raw history preserved');
      }
      Object.assign(S,{T,id:'id',view:'one'});
      await finalize(T,compute(T));
      assert(saved['hb/tstats/Bob/id']===null && saved['hb/tstats/Ann/id'].rank===1,'awards');
      T.meta.type='swiss';
      T.rounds={1:{pairs:[{w:'Ann',b:'Bob',game:'a'}]},2:{pairs:[{w:'Bob',b:'Cal'}]}};
      const C=compute(T);
      assert(C.table.Ann.pts===1 && C.table.Cal.pts===1 && C.table.Ann.bh===0,'Swiss credit and forfeit');
    }""")
    browser.close()
