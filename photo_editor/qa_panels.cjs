// Run against an isolated backend. No library fixtures or camera are required.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = process.env.DARKROOM_QA_URL || 'http://127.0.0.1:8766';

async function checkLayout(page, libraryOpen, inspectorOpen) {
  const panels = [
    ['#toggleLibrary', 'aside.library', libraryOpen],
    ['#toggleInspector', 'aside.controls', inspectorOpen],
  ];
  for (const [button, panel, open] of panels) {
    await page.locator(`${button}[aria-expanded="${open}"]`).waitFor({state: 'visible'});
    await page.locator(button).click({trial: true});
    assert.equal(await page.locator(panel).isVisible(), open, `${panel} visibility`);
  }
  const stage = await page.locator('.stage').boundingBox();
  const viewport = await page.locator('#viewport').boundingBox();
  assert.ok(stage.width > 0 && viewport.height > 0, 'The photo area must remain usable');
  assert.ok(Math.abs(viewport.width - stage.width) < 2, 'Viewport should follow the stage width');
  assert.ok(stage.x >= 0 && stage.x + stage.width <= page.viewportSize().width + 1);
  return stage.width;
}

async function checkWindow(browser, width, height) {
  const page = await browser.newPage({viewport: {width, height}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => state.config !== null);
  assert.equal(await page.locator('.formatTools').count(), 1, 'Only one set of format filters should be installed');
  assert.equal(await page.locator('#groupPairs').count(), 1, 'RAW + JPG grouping must not be duplicated');
  const original = await checkLayout(page, true, true);

  await page.click('#toggleLibrary');
  const leftHidden = await checkLayout(page, false, true);
  assert.ok(leftHidden > original, 'Closing the library should widen the stage');
  await page.reload();
  assert.equal(await checkLayout(page, false, true), leftHidden);

  await page.click('#toggleInspector');
  const bothHidden = await checkLayout(page, false, false);
  assert.ok(bothHidden > leftHidden, 'Closing the inspector should widen the stage');
  await page.reload();
  assert.equal(await checkLayout(page, false, false), bothHidden);

  await page.click('#toggleLibrary');
  const rightHidden = await checkLayout(page, true, false);
  assert.ok(original < rightHidden && rightHidden < bothHidden, 'Library should reopen independently');
  await page.reload();
  assert.equal(await checkLayout(page, true, false), rightHidden);

  await page.click('#toggleInspector');
  assert.equal(await checkLayout(page, true, true), original);
  const photo = await page.evaluate(() => state.current?.id);
  for (const [id, direction] of [['library', 1], ['inspector', -1]]) {
    const divider = page.locator('#' + id + 'Divider');
    const panel = page.locator('#' + id);
    const before = (await panel.boundingBox()).width;
    const box = await divider.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + direction * 40, y, {steps: 3});
    await page.mouse.up();
    await page.mouse.move(x + direction * 80, y);
    assert.equal((await panel.boundingBox()).width, before + 40);
    await divider.focus();
    await page.keyboard.press(direction === 1 ? 'ArrowRight' : 'ArrowLeft');
    assert.equal((await panel.boundingBox()).width, before + 50);
    assert.equal(await page.evaluate(() => !!window.photoNavigationHeld), false);
    assert.equal(await page.evaluate(() => state.current?.id), photo);
    await page.keyboard.press('Enter');
    assert.equal(await panel.isVisible(), false);
    await page.keyboard.press('Enter');
    assert.equal((await panel.boundingBox()).width, before + 50);
  }
  await page.reload();
  assert.equal(await checkLayout(page, true, true), original - 100);
  await page.setViewportSize({width: 800, height});
  await checkLayout(page, false, true);
  await page.click('#toggleLibrary');
  await checkLayout(page, true, false);
  await page.setViewportSize({width, height});
  assert.equal(await checkLayout(page, true, true), original - 100);
  await page.dblclick('#libraryDivider');
  await page.dblclick('#inspectorDivider');
  assert.equal(await checkLayout(page, true, true), original);
  assert.deepEqual(errors, []);
  await page.context().close();
  console.log(`Panels ${width}×${height} passed`, {original, leftHidden, rightHidden, bothHidden});
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--use-angle=metal'],
  });
  try {
    await checkWindow(browser, 1440, 900);
    await checkWindow(browser, 1100, 700);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
