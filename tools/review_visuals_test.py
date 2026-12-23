"""Run from repo root with a local copy of chess.js 0.10.3 as argument."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    page.set_default_timeout(2500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://test.invalid/**', lambda r: r.fulfill(path=r.request.url.split('invalid/')[1])
               if '/images/' in r.request.url else r.fulfill(body='<nav id="navbar"></nav><div class="wrap"></div>',content_type='text/html'))
    page.goto('https://test.invalid/')
    for n in ('01','16','17','23','39'):
        css = Path(f'css/style_{n}.css').read_text()
        page.add_style_tag(content='\n'.join(line for line in css.splitlines() if not line.startswith('@import')))
    page.add_style_tag(path='css/layout.css')
    page.add_script_tag(path=sys.argv[1])
    page.add_script_tag(content="""var PIECE_UNICODE={w:{},b:{}};
        function pieceImgUrl(c,t){return '/images/'+c+t.toUpperCase()+'.svg'}""")
    script = Path('js/script_17.js').read_text()
    page.add_script_tag(content=script.replace('window.__anCtx =', '''
        window.fixture = function(){
          var c=new Chess(), moves=[], fens=[c.fen()], ev=[];
          ['e4','e5','Nf3','Nc6','Bc4','Nf6','O-O'].forEach(function(san){
            var m=c.move(san); moves.push(m); fens.push(c.fen());
            ev.push({cp:0,best:m.from+m.to,pv:[m.from+m.to]});
          });
          ev.push({cp:0,best:'f8c5',pv:['f8c5']});
          ev[2].best='d2d4';
          A=build({fens,moves,hdr:{},clocks:[]},ev,'w',null);
          A.notMine=true; A.stats[2].label='book'; A.sel=2;
          screen.style.display='block'; screen.innerHTML='<div id="anRes"></div>';
          renderResults();
        };
        window.__anCtx ='''))
    page.add_script_tag(path='js/script_44.js')
    page.evaluate('fixture()')
    page.evaluate('anNext.click()')
    assert page.locator('#anBoard [data-sq="f3"] .an-grade[title="Book move"]').count()
    assert 'Black knight from b8 to c6' in page.inner_text('#anHintText')
    page.select_option('#anArrowMode','instead')
    assert 'White pawn from d2 to d4' in page.inner_text('#anHintText')
    page.click('#anFlip')
    assert page.get_attribute('#anBoard line', 'x1') == '4.5'
    page.select_option('#anArrowMode','off')
    page.uncheck('#anBadges')
    page.evaluate('fixture()')
    assert not page.locator('#anBoard .an-grade,#anBoard .an-arrows').count()
    def slides(clicks):
        return page.evaluate('() => { '+clicks+';return anBoard.querySelectorAll(".piece-img").length && anBoard.getAnimations({subtree:true}).filter(a=>a.effect.target.matches(".piece-img")).length}')
    assert slides('anLast.click();anPrev.click()') == 2
    assert slides('anNext.click()') == 2
    page.uncheck('#anMotion')
    assert slides('anPrev.click()') == 0
    page.check('#anMotion')
    page.emulate_media(reduced_motion='reduce')
    assert slides('anNext.click()') == 0
    # Exercise shared layouts using the rendered review board and representative panels.
    page.evaluate("""()=>{
      const board=anBoard.querySelector('.board').outerHTML;
      const clock='<div class="clock">Player <b>05:00</b></div>';
      const side='<div class="panel"><h2>White to move</h2><div class="game-actions"><button>Resign</button><button>New game</button></div></div>';
      for(const id of ['game','bot','watch','quiz','gamepage','puzzle']){
        const node=document.createElement('div');
        node.id='screen-'+id;
        node.innerHTML=id==='puzzle'?'<div class="dp-wrap"><div class="card"><div class="an-main"><div>'+board+'</div><div class="an-side">White to move</div></div></div><div class="dp-side">Streak</div></div>':
          '<div class="card"><div class="board-wrap">'+(id==='quiz'?board:'<div>'+clock+board+clock+'</div>')+side+'</div></div>';
        document.querySelector('.wrap').appendChild(node);
      }
    }""")
    for width,height in [(320,640),(375,812),(768,1024),(820,1080)]:
        page.set_viewport_size(dict(width=width,height=height))
        page.evaluate("(theme) => document.documentElement.dataset.theme=theme", "dark" if width in (375,820,1440) else "light")
        data=page.evaluate("""()=>{
          const rect=e=>e.getBoundingClientRect();
          return [...document.querySelectorAll('.board')].filter(b=>b.clientWidth).map(b=>{
            const wrap=b.closest('.board-wrap,.an-main'), rail=rect(wrap.lastElementChild), area=rect(b);
            return [b.closest('[id^=screen-]').id,Math.round(area.width),Math.round(area.height),Math.round(rail.width),Math.round(rail.top-area.top),Math.round(wrap.scrollWidth-wrap.clientWidth)]
          })
        }""")
        assert len(data) == 7, data
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        for name, board_w, board_h, rail, offset, overflow in data:
            assert board_w == board_h and overflow <= 1, (width, name, data)
            if width <= 820:
                assert board_w >= width * 0.81 and offset >= board_h, (width, name, data)
    # Desktop must not receive the mobile layout overrides.
    page.set_viewport_size(dict(width=1440,height=900))
    assert page.evaluate("getComputedStyle(document.body).getPropertyValue('--gutter').trim() === ''")
    assert not errors, errors
    browser.close()
