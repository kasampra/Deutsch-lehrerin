// The learner journeys that must work before every release.
import { expect, Page, test } from '@playwright/test';

const report = {
  grammar: { score: 6, strengths: ['Wortstellung'], areasForImprovement: ['Perfekt'], actionableTips: ['Perfekt mit sein'] },
  vocabulary: { score: 7, strengths: [], areasForImprovement: [], actionableTips: [] },
  generalSummary: 'Gute Arbeit!',
};

/** Opens the app as a returning learner with a stand-in microphone. Returns requests that left the computer. */
async function open(page: Page, provider = 'OLLAMA') {
  const external: string[] = [];
  await page.route(/^https?:\/\/(?!localhost)/, (route) => {
    external.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript((p) => {
    if (!localStorage.getItem('deutsch_lehrerin_visited')) {
      localStorage.setItem('deutsch_lehrerin_visited', 'true');
      localStorage.setItem('deutsch_lehrerin_provider', p);
    }
    const w = window as any;
    w.SpeechRecognition = w.webkitSpeechRecognition = class {
      constructor() { w.mic = this; }
      start() {}
      stop() {}
    };
    w.say = (text: string) =>
      w.mic.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] });
    speechSynthesis.speak = (u: any) => { u.onstart?.(); u.onend?.(); };
  }, provider);
  await page.goto('/');
  return external;
}

async function ollama(page: Page) {
  await page.route('http://localhost:11434/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/api/tags')) return route.fulfill({ json: { models: [{ name: 'qwen2.5:7b' }] } });
    if (url.endsWith('/api/generate')) return route.fulfill({ json: { response: JSON.stringify(report) } });
    const system = route.request().postDataJSON().messages[0].content;
    const content = system.includes('exercise generator')
      ? '[{"german":"Ich bin gegangen.","english":"I went.","focus":"Perfekt"}]'
      : '[Korrektur: "Ich habe gegangen" -> "Ich bin gegangen" | Perfekt mit sein] Wohin?';
    return route.fulfill({ json: { message: { content } } });
  });
}

test('a new learner can start in a small window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 560 });
  await page.goto('/');
  await page.getByRole('button', { name: "Let's Get Started" }).click({ timeout: 3000 });
  await expect(page.getByText('Scenario Lab')).toBeVisible();
});

test('looks right without internet and contacts no outside server', async ({ page }) => {
  const external = await open(page);
  await expect(page.getByRole('button', { name: /^🚀 ?Start/ })).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await page.waitForLoadState('networkidle');
  expect(external).toEqual([]);
});

test('speak, get corrected, read the report, train, and find the mistake in review after a restart', async ({ page }) => {
  await ollama(page);
  const external = await open(page);
  await page.getByRole('button', { name: /Start: Freies/ }).click();
  await page.evaluate(() => (window as any).say('Ich habe gegangen'));
  await expect(page.getByText('Wohin?')).toBeVisible();
  await page.getByRole('button', { name: 'End Session' }).click();
  await expect(page.getByText('Gute Arbeit!')).toBeVisible();
  await page.getByRole('button', { name: 'Practise your weak points' }).click();
  await page.getByRole('button', { name: 'Finish Training' }).click();
  await page.reload();
  // The first starter card is due before the learner's own mistake
  await expect(page.getByText('Card 1 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Show Answer' }).click();
  await page.getByRole('button', { name: 'Good' }).click();
  await expect(page.getByText('Ich habe gegangen')).toBeVisible();
  await page.getByRole('button', { name: 'Show Answer' }).click();
  await expect(page.getByText('Ich bin gegangen')).toBeVisible();
  expect(external).toEqual([]);
});

test('says so when the AI is not running', async ({ page }) => {
  await page.route('http://localhost:11434/**', (route) => route.abort());
  await open(page);
  await page.getByRole('button', { name: /Start: Freies/ }).click();
  await page.evaluate(() => (window as any).say('Hallo'));
  await expect(page.getByRole('alert')).toContainText('Check that Ollama is running');
});

test('gives no letter explanation without an AI', async ({ page }) => {
  await open(page, 'GEMINI');
  await page.getByRole('button', { name: /Briefkasten/ }).click();
  await page.getByRole('button', { name: /Explain This Letter/ }).click();
  await expect(page.getByRole('alert')).toContainText('No AI is connected');
  await expect(page.getByText('What You Must Do')).toHaveCount(0);
});

test('backs up progress and restores it on a new device', async ({ page, browser }) => {
  await ollama(page);
  await open(page);
  await page.getByRole('button', { name: /Start: Freies/ }).click();
  await page.evaluate(() => (window as any).say('Ich habe gegangen'));
  await expect(page.getByText('Wohin?')).toBeVisible();
  await page.getByRole('button', { name: 'End Session' }).click();
  await page.getByRole('button', { name: 'Start New Session' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export/ }).click();
  const file = await (await download).path();

  const other = await browser.newPage();
  await open(other);
  await other.locator('input[type=file]').setInputFiles(file);
  await expect(other.getByText('Successfully imported 1 sessions and 1 flashcards!')).toBeVisible();
  await other.close();
});

test('checks a Claude key, holds a lesson, and forgets the key with the tab', async ({ page, context }) => {
  await open(page, 'ANTHROPIC');
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const sent: string[] = [];
  await page.route('https://api.anthropic.com/**', (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    sent.push(request.headers()['x-api-key']);
    if (request.url().includes('/models')) return route.fulfill({ headers, json: { data: [{ id: 'claude-haiku-5-5' }] } });
    return route.fulfill({ headers, json: { content: [{ type: 'text', text: 'Schön, dich zu hören!' }] } });
  });
  await page.getByLabel('Claude API key').fill('sk-example');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Your Claude key is ready')).toBeVisible();
  await page.getByRole('button', { name: /Start: Freies/ }).click();
  await page.evaluate(() => (window as any).say('Guten Tag'));
  await expect(page.getByText('Schön, dich zu hören!')).toBeVisible();
  expect(new Set(sent)).toEqual(new Set(['sk-example']));

  const newTab = await context.newPage();
  await open(newTab, 'ANTHROPIC');
  await expect(newTab.getByLabel('Claude API key')).toBeVisible();
});
