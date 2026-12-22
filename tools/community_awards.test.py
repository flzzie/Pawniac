"""Local UI smoke test. Run from repo root with Playwright and Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    p = browser.new_page(viewport={'width': 375, 'height': 760})
    p.on('dialog', lambda dialog: dialog.accept())
    p.set_content('<main></main><aside></aside>')
    p.add_script_tag(path=str(Path('js/community_awards.js')))
    p.evaluate("""() => {
      window.serverNow = Date.now;
      window.firebase = {database:{ServerValue:{TIMESTAMP:1}}};
      const data = {'hb/accountLower/alice':'123','hb/usernameByUid/123':'Alice'};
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
          await communityAwards.display(host,'Alice',false);
        }""")
        return p.inner_text('aside')
    assert 'Insta OG' in display() and 'YouTube' not in display()
    p.fill('input[type=datetime-local]', '2025-01-01T10:00')
    p.click('.awardSetup button')
    assert 'Closed' in p.inner_text('.awardSetup')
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
    browser.close()
