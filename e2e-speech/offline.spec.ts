// A real voice, a real browser, the real model and no internet.
// Needs SPEECH_AUDIO: a folder made by scripts/speech/make-audio.py.
import { createReadStream, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer, Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium, expect, Page, test } from '@playwright/test';

const APP = 'http://localhost:4180';
const AUDIO = process.env.SPEECH_AUDIO!;
const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png' };
// The page runs under the desktop app's own security rules
const { csp, headers } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).app.security;

const servers: Server[] = [];
const heardByTeacher: string[] = [];

test.beforeAll(async () => {
  const app = createServer((request, response) => {
    const path = normalize(new URL(request.url!, APP).pathname);
    const file = join('dist', path === '/' ? 'index.html' : path);
    if (!existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { ...headers, 'Content-Security-Policy': csp, 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(response);
  });
  const ollama = createServer(async (request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Headers', '*');
    if (request.method === 'OPTIONS') return response.end();
    let body = '';
    for await (const chunk of request) body += chunk;
    if (request.url === '/api/tags') return response.end(JSON.stringify({ models: [{ name: 'test' }] }));
    heardByTeacher.push(JSON.parse(body).messages.at(-1).content);
    response.end(JSON.stringify({ message: { content: 'Danke. Und dann?' } }));
  });
  servers.push(app.listen(4180), ollama.listen(11434));
});

test.afterAll(() => servers.forEach((server) => server.close()));

async function open(profile: string, args: string[]) {
  const context = await chromium.launchPersistentContext(profile, {
    channel: process.env.PW_CHANNEL || 'chromium',
    permissions: ['microphone'],
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...args],
  });
  const hosts = new Set<string>();
  context.on('request', (request) => hosts.add(new URL(request.url()).hostname));
  await context.addInitScript(() => {
    localStorage.setItem('deutsch_lehrerin_visited', 'true');
    localStorage.setItem('deutsch_lehrerin_provider', 'OLLAMA');
  });
  const page = context.pages()[0];
  page.on('console', (message) => console.log(`[${message.type()}]`, message.text().slice(0, 300)));
  await page.goto(APP);
  return { context, page, hosts };
}

const outside = (hosts: Set<string>) => [...hosts].filter((host) => host && host !== 'localhost');
const started = (page: Page) => page.getByRole('button', { name: 'End Session' });

for (const model of (process.env.SPEECH_MODELS ?? 'Quick').split(',')) {
  test(`${model}: download once, then hold a lesson without internet`, async () => {
    const profile = mkdtempSync(join(tmpdir(), 'speech-'));

    const first = await open(profile, []);
    await first.page.getByRole('button', { name: new RegExp(model) }).click();
    await expect(first.page.getByText('✓ On this computer')).toBeVisible({ timeout: 5 * 60_000 });
    console.log('hosts used for the download:', outside(first.hosts));
    for (const host of outside(first.hosts)) expect(host).toMatch(/(^huggingface\.co|\.hf\.co)$/);
    console.log('several processor cores:', await first.page.evaluate(() => crossOriginIsolated));
    await first.context.close();

    // Restarted, with every address except this computer unreachable
    heardByTeacher.length = 0;
    const second = await open(profile, [
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
      `--use-file-for-fake-audio-capture=${AUDIO}/lesson.wav%noloop`,
    ]);
    expect(await second.page.evaluate(() => fetch('https://huggingface.co').then(() => 'online', () => 'offline'))).toBe('offline');
    second.hosts.clear();
    await second.page.getByRole('button', { name: /Start: Freies/ }).click();
    await expect(started(second.page)).toBeVisible({ timeout: 60_000 });
    const from = Date.now();
    await expect.poll(() => heardByTeacher.length, { timeout: 90_000 }).toBeGreaterThanOrEqual(2);
    console.log('the teacher received:', heardByTeacher, `after ${Date.now() - from} ms of lesson`);
    // The quick model writes "anmelsen" here, so only the larger one is held to the last word
    expect(heardByTeacher[0]).toContain(model === 'Careful' ? 'meine Wohnung anmelden' : 'meine Wohnung');
    // The mistake must survive, or the teacher has nothing to correct
    expect(heardByTeacher[1]).toContain('Ich habe gestern nach Hause gegangen');
    await expect(second.page.getByText('Ich habe gestern nach Hause gegangen')).toBeVisible();
    expect(outside(second.hosts)).toEqual([]);
    await second.context.close();
  });
}
