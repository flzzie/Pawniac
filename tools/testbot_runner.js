// TEMPORARY: runs the test bot (js/script_77.js) in a headless browser on GitHub Actions. Delete with the workflow after the test.
const { chromium } = require('playwright');
const { BOT_EMAIL, BOT_PASSWORD, RUN_MINUTES } = process.env;
const BOT_ALLOW = process.env.BOT_ALLOW || '';
if (!BOT_EMAIL || !BOT_PASSWORD) {
  console.error('Missing secrets BOT_EMAIL or BOT_PASSWORD');
  process.exit(1);
}

const target = (process.env.BOT_TOURNAMENT || '').trim();
const match = /^(?:https:\/\/pawniac\.fun\/(?:#\/)?tournaments\/)?([a-z0-9_-]{1,80})\/?(?:[?#].*)?$/i.exec(target);
if (target && !match) throw Error('Enter a Pawniac tournament link or ID.');
const tournament = target ? match[1] : '';
const end = Date.now() + (parseInt(RUN_MINUTES, 10) || 330) * 60000;

async function run() {
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext();
    const ch = {
      tournament,
      on: process.env.BOT_CHALLENGE === '1' ? '1' : '0',
      v: process.env.BOT_VARIANT || 'standard',
      tc: process.env.BOT_TC || '5+3',
      elo: process.env.BOT_ELO || ''
    };

    await ctx.addInitScript(([allow, config]) => {
      if (location.origin !== 'https://pawniac.fun' || window.top !== window) return;
      try {
        localStorage.setItem('pawniac-testbot-tournament', config.tournament);
        localStorage.setItem('pawniac-testbot-auto', '1');
        localStorage.setItem('pawniac-testbot-allow', allow);
        localStorage.setItem('pawniac-testbot-limit', '999');
        localStorage.setItem('pawniac-testbot-run', '1');
        localStorage.setItem('pawniac-testbot-ch', config.on);
        localStorage.setItem('pawniac-testbot-chv', config.v);
        localStorage.setItem('pawniac-testbot-cht', config.tc);
        if (config.elo) localStorage.setItem('pawniac-testbot-elo', config.elo);
      } catch (e) {}
    }, [BOT_ALLOW, ch]);

    const p = await ctx.newPage();
    p.on('dialog', d => d.accept().catch(() => {}));
    p.on('pageerror', e => console.log('[PAGE ERROR]', e.message));
    p.on('console', msg => {
      if (msg.type() === 'error') console.log('[BROWSER ERROR]', msg.text());
    });
    p.on('requestfailed', req => {
      console.log('[REQUEST FAILED]', req.url(), req.failure()?.errorText || '');
    });

    console.log('Opening Pawniac...');
    await p.goto('https://pawniac.fun/?testbot=1', { waitUntil: 'load', timeout: 60000 });

    // Wait for the app's auth code to load, not for a UI that Firebase must create.
    try {
      await p.waitForFunction(
        () => typeof doLogin === 'function' && typeof renderAuthScreen === 'function',
        null, { timeout: 30000 }
      );
    } catch (e) {
      const diagnostic = await p.evaluate(() => ({
        url: location.href,
        readyState: document.readyState,
        title: document.title,
        firebaseLoaded: typeof firebase !== 'undefined',
        authLoaded: typeof auth !== 'undefined',
        doLogin: typeof doLogin,
        renderAuthScreen: typeof renderAuthScreen,
        authScreenDisplay: document.querySelector('#screen-auth')?.style.display,
        scripts: Array.from(document.scripts).map(s => s.src).filter(Boolean).slice(-15),
        bodyText: (document.body?.innerText || '').replace(/\\s+/g, ' ').slice(0, 700)
      })).catch(err => ({ diagnosticError: err.message }));
      throw new Error('Pawniac auth scripts did not become available. Browser state: ' + JSON.stringify(diagnostic));
    }

    if (tournament) {
      const supported = await p.evaluate(id =>
        document.getElementById('tbPanel')?.dataset.tournament === id &&
        typeof window.testBotTournamentStep === 'function', tournament);
      if (!supported) throw Error('Tournament bot is not deployed yet. Refusing lobby fallback.');
      console.log('Target tournament:', tournament);
    }
    // An existing session may already be signing in. Give it a moment before showing login.
    await p.waitForTimeout(3000);
    const signedIn = await p.evaluate(() => typeof ME !== 'undefined' && !!ME && !!ME.username);
    if (!signedIn) {
      // The production UI normally does this from onAuthStateChanged. Rendering it here
      // makes the headless runner resilient if that callback has not rendered it yet.
      // Logged-out visitors now see a landing page; the login box is a popup opened from it.
      await p.evaluate(() => {
        if (window.PawniacHome && window.PawniacHome.openAuth) window.PawniacHome.openAuth('login');
        else renderAuthScreen();
      });
      await p.waitForSelector('#authEmail', { state: 'visible', timeout: 15000 });

      console.log('Submitting test-account login...');
      await p.fill('#authEmail', BOT_EMAIL);
      await p.fill('#authPassword', BOT_PASSWORD);
      await p.evaluate(() => doLogin());

    }

    try {
      await p.waitForFunction(
        () => typeof ME !== 'undefined' && !!ME && !!ME.username,
        null, { timeout: 90000 }
      );
    } catch (e) {
      const authText = await p.locator('#screen-auth').innerText().catch(() => '(auth screen unavailable)');
      const panelText = await p.locator('#tbStatus').innerText().catch(() => '(test-bot panel unavailable)');
      throw new Error(
        'Pawniac did not confirm a signed-in username within 90 seconds. ' +
        'Auth screen: ' + authText.replace(/\s+/g, ' ').slice(0, 500) +
        ' | Bot status: ' + panelText
      );
    }

    const username = await p.evaluate(() => ME.username);
    console.log('Login confirmed for Pawniac username:', username);
    await p.waitForSelector('#tbStatus', { timeout: 30000 });
    console.log('Test bot status:', await p.textContent('#tbStatus'));

    let lastMessage = '', lastLog = 0;
    while (Date.now() < end) {
      await p.waitForTimeout(tournament ? 5000 : 60000);
      // Give the current game the last 15 minutes of a full session to finish.
      if (tournament && !RUN_MINUTES && end - Date.now() < 15 * 60000) {
        await p.evaluate(() => { document.getElementById('tbPanel').dataset.handoff = '1'; });
      }
      const state = await p.evaluate(() => ({
        message: document.getElementById('tbStatus')?.textContent,
        result: document.getElementById('tbPanel')?.dataset.result,
        signedIn: typeof ME !== 'undefined' && !!ME,
        connected: navigator.onLine
      }));
      if (state.message !== lastMessage || Date.now() - lastLog >= 60000) {
        console.log(new Date().toISOString(), state.message);
        lastLog = Date.now();
        lastMessage = state.message;
      }
      if (state.result === 'finished' || state.result === 'ready') return;
      if (state.result) throw Error('Tournament unavailable: ' + state.result);
      if (tournament && (!state.message || !state.signedIn || !state.connected)) {
        throw Error('Tournament session disconnected');
      }
    }
  } finally {
    await b.close().catch(() => {});
  }
}

(async () => {
  for (let attempt = 1; Date.now() < end; attempt++) {
    try { await run(); return; }
    catch (e) {
      if (!tournament || attempt >= 4 || e.message.startsWith('Tournament unavailable:')) throw e;
      console.warn('Restarting tournament session:', e.message);
      await new Promise(resolve => setTimeout(resolve, 15000));
    }
  }
})().catch(e => {
  console.error('[TEST BOT FAILED]', e.message);
  process.exit(1);
});
