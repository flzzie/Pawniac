"""Local UI smoke test. Run from repo root with Playwright and Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    p = browser.new_page(timezone_id="Asia/Kolkata", locale="en-US", has_touch=True, viewport={'width': 375, 'height': 760})
    p.on('dialog', lambda dialog: dialog.accept())
    p.set_content('<main></main><aside></aside>')
    p.add_script_tag(path=str(Path('js/community_awards.js')))
    p.evaluate("""() => {
      window.serverNow = Date.now;
      window.firebase = {database:{ServerValue:{TIMESTAMP:1}}};
      const data = window.awardData = {'hb/accountLower/alice':'123','hb/usernameByUid/123':'Alice'};
      window.updates = [];
      window.db = {ref: key => ({
        once: async () => ({val:()=>data[key]}),
        set: async v => {data[key]=v},
        update: async changes => {
          updates.push(changes);
          for(const [k,v] of Object.entries(changes)) data[key+'/'+k]=v;
          data['hb/communityAwards/grants/Alice']={insta:1};
        }
      })};
      communityAwards.admin(document.querySelector('main'));
    }""")
    def display():
        p.evaluate("""async () => {
          const host=document.querySelector('aside');
          host.replaceChildren();
          await communityAwards.display(host,'Alice');
        }""")
        return p.inner_text('aside')
    assert 'Insta OG' in display() and 'YouTube' not in display()
    p.fill('input[type=datetime-local]', '2025-01-01T10:00')
    p.click('.awardSetup button')
    assert 'Closed' in p.inner_text('.awardSetup')
    p.evaluate("""() => {
      const saved=Date.parse('2025-01-01T20:40:00+05:30');
      awardData['hb/communityAwards/starts']={insta:saved, youtube:saved};
      awardData['hb/communityAwards/starts/insta']=saved;
      window.serverNow=()=>Date.parse('2025-01-04T21:59:59+05:30');
    }""")
    assert 'Closes Jan 4, 2025, 10:00 PM' in display()
    assert 'Closed Jan 4, 2025, 8:40 PM' in display()
    p.evaluate("serverNow=()=>Date.parse('2025-01-04T22:00:00+05:30')")
    assert 'Closed Jan 4, 2025, 10:00 PM' in display()
    p.select_option('select','youtube')
    p.select_option('select','insta')
    assert 'Jan 1, 2025, 8:40 PM' in p.inner_text('.awardSetup')
    assert 'Jan 4, 2025, 10:00 PM' in p.inner_text('.awardSetup')
    for _ in range(2):
        p.fill('textarea','@alice, ALICE\nmissing\nbad/name')
        p.check('input[type=checkbox]')
        p.click('form button')
        assert 'missing' in p.inner_text('[role=status]')
    assert 'Already owned' in p.inner_text('[role=status]')
    assert len(p.evaluate('updates')) == 1
    assert set(p.evaluate('updates[0]')) == {'communityAwards/grants/Alice/insta','notif/Alice/zz_og_insta'}
    assert 'Earned' in display()
    p.select_option('select','youtube')
    assert p.is_visible('.awardSetup button') and p.is_hidden('form')
    # Use the real Achievements screen and its saved pins, including a forged unlock.
    p.set_default_timeout(3500)
    p.route("https://example.test/images/favicon.svg", lambda r: r.fulfill(path="images/favicon.svg"))
    p.set_content('<base href="https://example.test/"><nav id="navbar"></nav><div class="wrap"></div>')
    p.add_style_tag(path="css/style_34.css")
    p.evaluate("""() => {
      window.ME={username:'Alice'};
      window.showScreen=window.stopPoll=()=>{};
      window.record={u:{g1:1,og_youtube:1},pin:['g1','og_youtube']};
      window.grants={insta:1};
      window.db={ref:path=>({
        once:async()=>{
          const v=({'hb/achievements/Alice':record,'hb/communityAwards/grants/Alice':grants})[path];
          return {val:()=>v,exists:()=>!!v};
        },
        set:async pins=>{if(path!=='hb/achievements/Alice/pin')throw Error(path); record.pin=pins}
      })};
    }""")
    p.evaluate("""() => {window.openProfile=async()=>{document.body.insertAdjacentHTML("beforeend",'<div id="screen-profile" style="display:block"><div class="card"><div class="pf-name">Alice</div></div></div>')}}""")
    p.add_script_tag(path="js/script_48.js")
    nav = '#navbar [data-nav=achievements]'
    p.click(nav)
    p.click('.og-award button')
    assert p.evaluate("record.pin") == ['g1','og_insta']
    assert p.locator('.ac-chip .og-insta').count() == 1
    assert p.locator('.og-youtube').count() == 0
    p.evaluate('grants.youtube=1')
    p.click(nav)
    p.locator('.og-award button').nth(1).click()
    assert p.evaluate('record.pin') == ['g1','og_insta','og_youtube']
    p.click(nav)
    assert p.locator('.ac-chip').count() == 3
    p.evaluate("async () => {ME.username='Viewer';await openProfile('Alice');ME.username='Alice'}")
    assert p.locator("#pfAch .ac-chip .og-medal").count() == 2
    assert p.locator("#pfAch .og-award").count() == 0
    chip = p.locator('#pfAch .ac-chip').filter(has_text='Insta OG')
    tip = chip.locator('[role=tooltip]')
    assert tip.is_hidden()
    chip.hover()
    assert tip.is_visible() and 'Instagram launch reel' in tip.inner_text()
    p.mouse.move(0, 0)
    chip.tap()
    assert tip.is_visible()
    chip.press('Escape')
    assert tip.is_hidden()
    p.locator('#pfAch .ac-chip').last.focus()
    assert 'YouTube launch video' in p.inner_text('#pfAch [role=tooltip]:visible')
    p.locator('.og-award button').first.click()
    assert p.evaluate('record.pin') == ['g1','og_youtube']
    browser.close()
