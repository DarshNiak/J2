// Plays the built game in Chromium: npm run build && npm run e2e. Screenshots go to test-results/.
const { chromium, devices } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert');
const fs = require('node:fs');
const URL_ = 'http://localhost:4179/';

const sizes = {
  phone: devices['iPhone 13'],
  landscape: devices['iPhone 13 landscape'],
  small: { viewport: { width: 320, height: 568 }, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 } },
};

(async () => {
  fs.mkdirSync('test-results', { recursive: true });
  const srv = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', '4179', '--strictPort'], { stdio: 'ignore' });
  const browser = await chromium.launch();
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(URL_); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
    // every screen size has its own browser context, so they run side by side
    const results = await Promise.allSettled(Object.entries(sizes).map(async ([name, opt]) => {
      const { defaultBrowserType: _, ...rest } = opt;
      const ctx = await browser.newContext(rest);
      ctx.setDefaultTimeout(8000);
      const p = await ctx.newPage();
      const errors = [];
      p.on('pageerror', e => errors.push(String(e)));
      p.on('console', m => m.type() === 'error' && errors.push(m.text()));
      const btn = (n, exact = true) => p.getByRole('button', { name: n, exact });
      const shot = async s => {
        await p.waitForTimeout(350);
        await p.screenshot({ path: `test-results/${name}-${s}.png` });
        const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert(over <= 0, `${name} ${s}: page is ${over}px too wide`);
      };
      const scores = () => p.locator('.scores .sum').allTextContents();

      await p.goto(URL_); await shot('1-home');

      // write a game
      await btn('Make a new game').click(); await shot('1b-choose');
      await btn('Write my own', false).click();
      await p.getByLabel('Game name').fill('Our <b>family</b> quiz');
      await p.getByLabel('Category name').fill('Pets');
      await p.getByLabel('Question').first().fill('Our first dog');
      await p.getByLabel('Answer').first().fill('Who is Biscuit?');
      await shot('2-edit');
      await btn('Final').click();
      await p.getByLabel('Category').fill('Grandma');
      await p.getByLabel('Question').fill('Her home town');
      await p.getByLabel('Answer').fill('What is Pune?');
      await p.getByRole('link', { name: 'Done' }).click();
      await p.reload();
      await p.getByText('1 question and a final').waitFor();
      await p.getByRole('heading', { name: 'Our <b>family</b> quiz' }).waitFor();

      // play it to the end
      await btn('Play').first().click();
      await btn('Add a team or player').click();
      await shot('3-setup');
      await p.getByLabel('Hide the Daily Doubles').uncheck();
      await btn('Start game').click();
      await btn('Pets, $200').click();
      await btn('Team 1 is wrong', false).click();
      await btn('Team 2 is right', false).click();
      await p.getByText('Who is Biscuit?').waitFor();
      await btn('Save and go back').click();
      assert.deepEqual(await scores(), ['-$200', '$200', '$0']);
      await btn('Go to the final').click();
      await p.getByLabel('Team 2, up to $200').fill('500');
      await btn('Show question').click();
      await p.getByText('can bet up to $200').waitFor();
      await p.getByLabel('Team 2, up to $200').fill('150');
      await shot('4-final');
      await btn('Show question').click();
      await btn('Show answer').click();
      await btn('Team 2 is right', false).click();
      await btn('See the results').click();
      await p.getByText('Team 2 wins').waitFor();
      await shot('5-results');
      assert.equal((await p.locator('.rank .sum').allTextContents())[0], '$350');

      // the full sample board, with a timer, a Daily Double, undo and a reload half way
      await p.getByRole('link', { name: 'Home' }).click();
      await btn('Play').nth(1).click();
      await btn('15 sec').click();
      await btn('Start game').click();
      await shot('6-board');
      const foot = await p.locator('.play footer').boundingBox();
      assert(foot.y + foot.height <= p.viewportSize().height + 1, `${name}: scores are off the screen`);
      if (name !== 'small') assert(await p.locator('.board').evaluate(e => e.scrollHeight <= e.clientHeight + 1), `${name}: board needs scrolling`);
      await btn('World capitals, $1,000').click();
      await btn('Team 3 is wrong', false).click();
      await shot('7-question');
      await btn('Show answer').click();
      await shot('8-answer');
      await p.reload();
      await p.getByText('What is La Paz?').waitFor();
      await btn('Save and go back').click();
      assert.deepEqual(await scores(), ['$0', '$0', '-$1,000']);
      await btn('Undo').click();
      await btn('Team 3 is wrong', false).click();
      await btn('Nobody got it').click();
      assert.deepEqual(await scores(), ['$0', '$0', '$0']);
      await btn('Space, $800').click();
      await shot('9-double');
      await p.getByLabel('Bet between $5 and $1,000').fill('900');
      await btn('Show question').click();
      await btn('Team 1 is right', false).click();
      await btn('Save and go back').click();
      assert.deepEqual(await scores(), ['$900', '$0', '$0']);

      // new game from the default questions: the sample, until another game is made the default
      await p.getByRole('link', { name: 'Home' }).click();
      await btn('Make a new game').click();
      await btn('Use the default questions General knowledge, 30', false).click();
      assert.equal(await p.getByLabel('Category name').inputValue(), 'World capitals');
      await p.getByRole('link', { name: 'Done' }).click();
      await btn('More for Our', false).click();
      await btn('Use as default questions').click();
      await p.getByText('1 question and a final. Default').waitFor();
      await p.reload();
      await btn('Make a new game').click();
      await btn('Use the default questions Our', false).click();
      assert.equal(await p.getByLabel('Question').first().inputValue(), 'Our first dog');
      await p.getByRole('link', { name: 'Done' }).click();
      await btn('Resume', false).or(p.getByRole('link', { name: 'Resume' })).click();

      // a shared link opens on another device
      if (name === 'desktop') {
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        await p.getByRole('link', { name: 'Home' }).click();
        await btn('More for Our', false).first().click();
        await btn('Share link').click();
        await p.getByText('Link copied').waitFor();
        const link = await p.evaluate(() => navigator.clipboard.readText());
        const other = await (await browser.newContext()).newPage();
        await other.goto(link);
        await other.getByRole('button', { name: 'Add game' }).click();
        await other.getByText('1 question and a final').waitFor();
      }
      assert.deepEqual(errors, []);
      console.log('ok', name);
      await ctx.close();
    }));
    const failed = results.filter(r => r.status === 'rejected');
    failed.forEach(r => console.error(r.reason));
    if (failed.length) process.exitCode = 1;
  } finally { await browser.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
