import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const APP_URL = process.env.DEMO_APP_URL || 'http://localhost:3000';
const OUT_DIR = path.join(process.cwd(), 'demo', 'tmp');

async function verifyEndpoints() {
  const checks = [
    { name: 'trending', url: '/api/trending', method: 'GET' },
    {
      name: 'token_jup',
      url: '/api/token/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
      method: 'GET'
    },
    { name: 'search_bonk', url: '/api/search?q=bonk', method: 'GET' },
    { name: 'actions_manifest', url: '/actions.json', method: 'GET' },
    {
      name: 'blink_get',
      url: '/api/actions/check?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
      method: 'GET'
    },
    {
      name: 'blink_post',
      url: '/api/actions/check?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
      method: 'POST',
      body: { account: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM' }
    },
    {
      name: 'wallet_scan',
      url: '/api/wallet/FkaLnX17cXZGyeu3kZGdHCNdFMJJzBrPPYVvd18B3MZp',
      method: 'GET'
    }
  ];

  for (const c of checks) {
    const res = await fetch(`${APP_URL}${c.url}`, {
      method: c.method,
      headers: c.body ? { 'Content-Type': 'application/json' } : undefined,
      body: c.body ? JSON.stringify(c.body) : undefined
    });
    const text = await res.text();
    let json = {};
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`${c.name} returned non-JSON (${res.status}): ${text.slice(0, 200)}`);
    }
    if (!res.ok) {
      throw new Error(`${c.name} failed with ${res.status}: ${text.slice(0, 200)}`);
    }
    if (c.name === 'trending') {
      console.log(`[PASS] trending: ${json.trending?.length} pools (${json.dataTier})`);
    } else if (c.name === 'token_jup') {
      console.log(
        `[PASS] token_jup: ${json.token?.symbol} score=${json.evaluation?.score} verdict=${json.evaluation?.verdict}`
      );
    } else if (c.name === 'search_bonk') {
      console.log(`[PASS] search_bonk: ${json.results?.length} matches`);
    } else if (c.name === 'actions_manifest') {
      console.log(`[PASS] actions_manifest: ${json.rules?.length} rules`);
    } else if (c.name === 'blink_get') {
      console.log(`[PASS] blink_get: title="${json.title}"`);
    } else if (c.name === 'blink_post') {
      if (!json.transaction) throw new Error('blink_post missing base64 transaction');
      console.log(`[PASS] blink_post: txBase64Len=${json.transaction.length}`);
    } else if (c.name === 'wallet_scan') {
      console.log(
        `[PASS] wallet_scan: sol=${json.solBalance?.toFixed(3)} tokens=${json.scannedCount} health=${json.healthScore}`
      );
    }
  }
}

async function verifyUiAndScreenshots() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const consoleErrors = [];
  const pageErrors = [];

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=SAFE TO PROCEED', { timeout: 25000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT_DIR, 'ui_checker.png'), fullPage: false });

  await page.click('[data-tab="wallet"]');
  await page.waitForSelector('text=Wallet Health Score', { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT_DIR, 'ui_wallet.png'), fullPage: false });

  await page.click('[data-tab="blink"]');
  await page.waitForSelector('text=Live Blink Preview', { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT_DIR, 'ui_blink.png'), fullPage: false });

  await browser.close();

  console.log(`Console errors: ${consoleErrors.length}`, consoleErrors);
  console.log(`Page errors: ${pageErrors.length}`, pageErrors);
  if (pageErrors.length > 0) {
    throw new Error(`Uncaught page errors: ${pageErrors.join('; ')}`);
  }
}

await verifyEndpoints();
await verifyUiAndScreenshots();
console.log('ALL VERIFICATION CHECKS PASSED');
