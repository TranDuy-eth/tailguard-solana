import { chromium } from 'playwright-core';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const APP_URL = process.env.DEMO_APP_URL || 'http://localhost:3000';
const ROOT_DIR = process.cwd();
const DEMO_DIR = path.join(ROOT_DIR, 'demo');
const TMP_DIR = path.join(DEMO_DIR, 'tmp');
const OUTPUT_MP4 = path.join(DEMO_DIR, 'tailguard-demo.mp4');

const SCENES = [
  {
    id: '01_intro',
    title: '01 · TailGuard Overview — Zero-Jargon Solana Safety',
    narration:
      'Welcome to TailGuard, a plain-language pre-swap safety companion for Solana powered by the CoinGecko Onchain API and Solana Mainnet RPC. Every day, everyday Solana traders lose funds to hidden freeze authorities, thin liquidity pools, and sudden insider sell-offs. TailGuard turns raw on-chain signals into an instant zero-to-one-hundred verdict before you swap.'
  },
  {
    id: '02_safe_jup',
    title: '02 · Live Audit: Jupiter (JUP) — Authority & Liquidity Check',
    narration:
      'Let us inspect Jupiter first. TailGuard queries Solana Mainnet RPC directly to verify Mint and Freeze authorities, while pulling live liquidity, pool age, holder spread, and hourly price candles from CoinGecko. JUP earns a Safe to Proceed score, confirming immutable revoked authorities, deep multi-million-dollar liquidity, balanced twenty-four-hour buy and sell pressure, and healthy multi-pool depth.'
  },
  {
    id: '03_trending_longtail',
    title: '03 · Live Trending Long-Tail Token & Swap Guardrail',
    narration:
      'Now let us click a live trending long-tail Solana token straight from CoinGecko Onchain trending pools. Within seconds, TailGuard flags any thinner liquidity, younger pool launch age, concentrated holder distribution, or heavy recent selling in plain English. When a token triggers High Risk, TailGuard blocks direct swaps behind a protective guardrail modal before routing to Jupiter.'
  },
  {
    id: '04_wallet_xray',
    title: '04 · Solana Wallet Risk X-Ray (Batched CoinGecko Enrichment)',
    narration:
      'Next, TailGuard Wallet Risk X-Ray scans any connected Phantom wallet or pasted Solana address across both SPL Token and Token-2022 accounts. Using a single batched CoinGecko multi-token API call alongside RPC authority checks, it computes a Wallet Health Score, highlights thin or risky positions, and lets users jump straight into a full audit.'
  },
  {
    id: '05_solana_blink',
    title: '05 · Native Solana Actions v2 / Blink Unfurler',
    narration:
      'TailGuard also exposes a live Solana Actions version two Blink endpoint. Sharing this Blink link on X or Dialect renders an interactive safety card where anyone can inspect a custom Solana mint address or sign a Solana Memo Program transaction to record a verifiable safety receipt directly on-chain.'
  },
  {
    id: '06_wrapup',
    title: '06 · CoinGecko API Integration & Open-Source Architecture',
    narration:
      'Built cleanly with Next.js, TypeScript, and strict server-side key isolation, TailGuard supports CoinGecko Analyst, Pro, Demo, and public Onchain endpoints out of the box. Clone the repository, run one command, and protect every Solana swap with TailGuard.'
  }
];

function ensureCleanTmp() {
  fs.mkdirSync(DEMO_DIR, { recursive: true });
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });
}

function generateSceneWav(scene) {
  const wavPath = path.join(TMP_DIR, `${scene.id}.wav`);
  const textEscaped = scene.narration.replace(/'/g, "''");
  const wavEscaped = wavPath.replace(/'/g, "''");

  const psScript = `
    Add-Type -AssemblyName System.Speech
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $voices = $synth.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name }
    if ($voices -contains 'Microsoft Zira Desktop') {
      $synth.SelectVoice('Microsoft Zira Desktop')
    } elseif ($voices -contains 'Microsoft David Desktop') {
      $synth.SelectVoice('Microsoft David Desktop')
    }
    $synth.Rate = 0
    $synth.Volume = 100
    $synth.SetOutputToWaveFile('${wavEscaped}')
    $synth.Speak('${textEscaped}')
    $synth.Dispose()
  `;

  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
  return wavPath;
}

function getDurationSeconds(filePath) {
  const out = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath
    ],
    { encoding: 'utf8' }
  ).trim();
  return parseFloat(out);
}

function buildSilenceWav(durationSec, outPath) {
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      `anullsrc=r=22050:cl=mono`,
      '-t',
      durationSec.toFixed(3),
      '-acodec',
      'pcm_s16le',
      outPath
    ],
    { stdio: 'pipe' }
  );
}

function concatAudioWithPauses(wavInfos) {
  const pauseSec = 0.65;
  const pausePath = path.join(TMP_DIR, 'pause.wav');
  buildSilenceWav(pauseSec, pausePath);

  const listPath = path.join(TMP_DIR, 'audio_list.txt');
  const lines = [];
  let cursor = 0;
  const timeline = [];

  wavInfos.forEach((info, idx) => {
    const start = cursor;
    lines.push(`file '${info.wavPath.replace(/\\/g, '/')}'`);
    cursor += info.duration;
    if (idx < wavInfos.length - 1) {
      lines.push(`file '${pausePath.replace(/\\/g, '/')}'`);
      cursor += pauseSec;
    }
    timeline.push({
      ...info,
      startSec: start,
      endSec: cursor
    });
  });

  fs.writeFileSync(listPath, lines.join('\n'), 'utf8');
  const masterWav = path.join(TMP_DIR, 'narration.wav');
  execFileSync(
    'ffmpeg',
    ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', masterWav],
    { stdio: 'pipe' }
  );

  return { masterWav, timeline, totalDuration: cursor };
}

function writeSrtFile(timeline) {
  const srtPath = path.join(TMP_DIR, 'chapters.srt');
  const formatTime = (sec) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.round((sec - Math.floor(sec)) * 1000);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };

  const blocks = timeline.map(
    (item, idx) =>
      `${idx + 1}\n${formatTime(item.startSec)} --> ${formatTime(item.endSec)}\n${item.title}\n`
  );
  fs.writeFileSync(srtPath, blocks.join('\n'), 'utf8');
  return srtPath;
}

async function prewarmEndpoints() {
  console.log('Pre-warming API cache before recording...');
  const endpoints = [
    '/api/trending',
    '/api/token/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    '/api/wallet/FkaLnX17cXZGyeu3kZGdHCNdFMJJzBrPPYVvd18B3MZp',
    '/api/actions/check?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
  ];
  await Promise.all(
    endpoints.map((ep) => fetch(`${APP_URL}${ep}`).catch(() => null))
  );
}

async function smoothScroll(page, targetY, durationMs = 1200) {
  await page.evaluate(
    async ({ y, ms }) => {
      const startY = window.scrollY;
      const diff = y - startY;
      const startTime = performance.now();
      await new Promise((resolve) => {
        function step(now) {
          const p = Math.min(1, (now - startTime) / ms);
          const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          window.scrollTo(0, startY + diff * eased);
          if (p < 1) requestAnimationFrame(step);
          else resolve();
        }
        requestAnimationFrame(step);
      });
    },
    { y: targetY, ms: durationMs }
  );
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function holdUntil(recordingStartMs, targetEndSec) {
  const elapsedSec = (Date.now() - recordingStartMs) / 1000;
  const remainingMs = Math.max(0, (targetEndSec - elapsedSec) * 1000);
  if (remainingMs > 0) await sleep(remainingMs);
}

async function main() {
  ensureCleanTmp();
  await prewarmEndpoints();

  console.log('Generating TTS narration audio clips...');
  const wavInfos = SCENES.map((scene) => {
    const wavPath = generateSceneWav(scene);
    const duration = getDurationSeconds(wavPath);
    console.log(`  - ${scene.id}: ${duration.toFixed(2)}s`);
    return { ...scene, wavPath, duration };
  });

  const { masterWav, timeline, totalDuration } = concatAudioWithPauses(wavInfos);
  console.log(`Total narration duration: ${totalDuration.toFixed(2)}s`);
  if (totalDuration >= 178) {
    throw new Error(`Narration too long (${totalDuration.toFixed(2)}s >= 178s limit). Trim text.`);
  }

  const srtPath = writeSrtFile(timeline);

  console.log('Launching Playwright Chrome (1920x1080) to record demo...');
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: {
      dir: TMP_DIR,
      size: { width: 1920, height: 1080 }
    }
  });

  const page = await context.newPage();
  const video = page.video();

  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-preset="JUP"]', { timeout: 20000 });
  await page.waitForSelector('text=SAFE TO PROCEED', { timeout: 25000 }).catch(() => {});
  await sleep(1200);

  const recordingStartMs = Date.now();

  // Scene 1: Intro & live trending strip
  await smoothScroll(page, 180, 1200);
  await holdUntil(recordingStartMs, timeline[0].endSec);

  // Scene 2: Safe Blue-Chip Audit (JUP)
  await smoothScroll(page, 0, 700);
  await page.click('[data-preset="JUP"]');
  await sleep(1200);
  await smoothScroll(page, 620, 1800);
  await sleep(4500);
  await smoothScroll(page, 1250, 1800);
  await sleep(4500);
  await smoothScroll(page, 260, 1200);
  await holdUntil(recordingStartMs, timeline[1].endSec);

  // Scene 3: Trending Long-Tail Token & Guardrail
  await smoothScroll(page, 0, 700);
  const trendingBtn = page.locator('[data-trending-idx]').first();
  if ((await trendingBtn.count()) > 0) {
    await trendingBtn.click();
    await sleep(3000);
    await smoothScroll(page, 540, 1600);
    await sleep(4000);
    await smoothScroll(page, 0, 1000);
    const guardrailBtn = page.locator('[data-jupiter-guardrail="true"]');
    if ((await guardrailBtn.count()) > 0) {
      await guardrailBtn.click();
      await sleep(3500);
      await page.keyboard.press('Escape').catch(() => {});
      const staySafeBtn = page.getByRole('button', { name: /Stay Safe/i });
      if ((await staySafeBtn.count()) > 0) await staySafeBtn.click();
    }
  }
  await holdUntil(recordingStartMs, timeline[2].endSec);

  // Scene 4: Wallet Risk X-Ray
  await page.click('[data-tab="wallet"]');
  await sleep(3500);
  await smoothScroll(page, 450, 1800);
  await sleep(3500);
  await smoothScroll(page, 0, 1000);
  await holdUntil(recordingStartMs, timeline[3].endSec);

  // Scene 5: Solana Blink
  await page.click('[data-tab="blink"]');
  await sleep(2500);
  const jsonBtn = page.getByRole('button', { name: /Inspect Actions JSON/i });
  if ((await jsonBtn.count()) > 0) {
    await jsonBtn.click();
  }
  await smoothScroll(page, 240, 1500);
  await holdUntil(recordingStartMs, timeline[4].endSec);

  // Scene 6: Wrap-up
  await page.click('[data-tab="checker"]');
  await smoothScroll(page, 0, 600);
  await page.click('[data-preset="JUP"]');
  await holdUntil(recordingStartMs, timeline[5].endSec + 1.2);

  await context.close();
  const rawWebm = await video.path();
  await browser.close();

  console.log(`Raw video recorded: ${rawWebm}`);
  const videoDuration = getDurationSeconds(rawWebm);
  console.log(`Raw video duration: ${videoDuration.toFixed(2)}s`);

  // Compose final 1080p MP4 with normalized narration + subtle chapter bar
  const escapedSrt = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
  const subtitleFilter = `subtitles='${escapedSrt}':force_style='FontName=Arial,FontSize=15,PrimaryColour=&H00F1F5F9,BackColour=&H99070B12,BorderStyle=3,Outline=1,Shadow=0,MarginV=22,Alignment=2'`;

  const ffmpegArgs = [
    '-y',
    '-i',
    rawWebm,
    '-i',
    masterWav,
    '-filter_complex',
    `[0:v]scale=1920:1080:flags=lanczos,${subtitleFilter}[v];[1:a]loudnorm=I=-16:TP=-1.5:LRA=11[a]`,
    '-map',
    '[v]',
    '-map',
    '[a]',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '30',
    '-crf',
    '20',
    '-preset',
    'medium',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-shortest',
    '-movflags',
    '+faststart',
    OUTPUT_MP4
  ];

  console.log('Encoding final 1080p MP4 with ffmpeg...');
  const res = spawnSync('ffmpeg', ffmpegArgs, { stdio: 'inherit' });
  if (res.status !== 0) {
    throw new Error(`ffmpeg failed with status ${res.status}`);
  }

  const finalDuration = getDurationSeconds(OUTPUT_MP4);
  console.log(`DONE! Final video saved to ${OUTPUT_MP4} (${finalDuration.toFixed(2)}s)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
