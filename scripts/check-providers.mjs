// Asks each AI company whether a web page may call it directly. Needs no key and sends none.
// If this fails, own-key mode stops working in the browser.
const ORIGINS = ['http://localhost:5173', 'http://tauri.localhost', 'tauri://localhost'];
const ANTHROPIC = 'x-api-key,anthropic-version,anthropic-dangerous-direct-browser-access,content-type';
const TARGETS = [
  ['Claude', 'POST', 'https://api.anthropic.com/v1/messages', ANTHROPIC],
  ['Claude', 'GET', 'https://api.anthropic.com/v1/models', ANTHROPIC],
  ['OpenAI', 'POST', 'https://api.openai.com/v1/chat/completions', 'authorization,content-type'],
  ['OpenAI', 'GET', 'https://api.openai.com/v1/models', 'authorization'],
  ['Gemini', 'GET', 'https://generativelanguage.googleapis.com/v1beta/models', 'x-goog-api-key'],
];

let failed = false;
for (const [name, method, url, headers] of TARGETS) {
  for (const origin of ORIGINS) {
    const res = await fetch(url, {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': method, 'Access-Control-Request-Headers': headers },
    });
    const allowed = res.headers.get('access-control-allow-origin');
    const allowedHeaders = (res.headers.get('access-control-allow-headers') ?? '').toLowerCase();
    const headersOk = allowedHeaders === '*'
      ? !headers.includes('authorization')
      : headers.split(',').every((h) => allowedHeaders.includes(h));
    const ok = res.ok && (allowed === '*' || allowed === origin) && headersOk;
    failed ||= !ok;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${method} from ${origin}: ${res.status}, origin ${allowed}, headers ${allowedHeaders.slice(0, 120)}`);
  }
}
process.exit(failed ? 1 : 0);
