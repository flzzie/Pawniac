// TEMPORARY: runs the test bot (js/script_77.js) in a headless browser on GitHub Actions. Delete with the workflow after the test.
const { chromium } = require('playwright');
const { BOT_EMAIL, BOT_PASSWORD, RUN_MINUTES } = process.env;
const BOT_ALLOW = process.env.BOT_ALLOW || ''; // optional: empty = accepts a challenge from anyone
if (!BOT_EMAIL || !BOT_PASSWORD ) { console.error('Missing secrets BOT_EMAIL or BOT_PASSWORD'); process.exit(1); }
const end = Date.now() + (parseInt(RUN_MINUTES, 10) || 330) * 60000;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();
  await ctx.addInitScript(a => {
    try { localStorage.setItem('pawniac-testbot-auto', '1'); localStorage.setItem('pawniac-testbot-allow', a);
      localStorage.setItem('pawniac-testbot-limit', '999'); localStorage.setItem('pawniac-testbot-run', '1'); } catch (e) {}
  }, BOT_ALLOW);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('page error:', e.message));
  await p.goto('https://pawniac.fun/?testbot=1', { waitUntil: 'load' });
  await p.waitForSelector('#authEmail', { timeout: 30000 }).catch(() => {});
  if (await p.$('#authEmail')) {
    await p.fill('#authEmail', BOT_EMAIL); await p.fill('#authPassword', BOT_PASSWORD);
    await p.evaluate(() => doLogin());
    await p.waitForTimeout(8000);
  }
  while (Date.now() < end) {
    await p.waitForTimeout(60000);
    console.log(new Date().toISOString(), await p.textContent('#tbStatus').catch(() => 'no panel'));
  }
  await b.close();
})();
