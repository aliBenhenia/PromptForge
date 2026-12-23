// Runs the whole API against a real MongoDB and a fake OpenRouter.
// Usage: MONGODB_URI=mongodb://127.0.0.1:27017 npm test
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.MONGODB_DB = 'promptforge_test';
process.env.OPENROUTER_API_KEY = 'fake';

let base, server, ai, aiMode = 'ok', aiCalls = 0, mongoose, totp;

const call = async (method, path, { body, token } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
};
const signUp = async (email) =>
  (await call('POST', '/api/auth/register', { body: { name: 'Test User', email, password: 'secret1' } })).data;

before(async () => {
  ai = http.createServer((req, res) => {
    aiCalls++;
    req.resume();
    if (aiMode === 'down' || (aiMode === 'flaky' && aiCalls === 1)) {
      res.statusCode = 429;
      return res.end(JSON.stringify({ error: { code: 429, message: 'busy' } }));
    }
    res.end(JSON.stringify({ choices: [{ message: { content: '## Fix\n**Use** this:\n```js\nconst my_var = a * b * c; // `x`\n# keep\n```' } }] }));
  }).listen(0);
  process.env.OPENROUTER_URL = `http://127.0.0.1:${ai.address().port}`;
  process.env.FREE_AI_URL = process.env.OPENROUTER_URL; // the free fallback goes to the same fake server
  mongoose = require('mongoose');
  totp = require('./utils/totp');
  await require('./db')();
  await mongoose.connection.dropDatabase();
  await require('./models/User').init();
  server = require('./app').listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
  ai.close();
});

test('health reports the database and AI', async () => {
  const r = await call('GET', '/health');
  assert.deepEqual([r.status, r.data.database, r.data.ai], [200, 'connected', 'configured']);
});

test('register, login and current user', async () => {
  const a = await signUp('Auth@Example.com');
  assert.ok(a.token);
  assert.equal(a.user.email, 'auth@example.com');
  assert.equal(a.user.password, undefined);
  assert.equal((await call('POST', '/api/auth/register', { body: { name: 'Xx', email: 'auth@example.com', password: 'secret1' } })).data.error, 'User already exists');
  assert.equal((await call('POST', '/api/auth/register', { body: { name: 'Xx', email: 'bad', password: 'secret1' } })).status, 400);
  assert.equal((await call('POST', '/api/auth/register')).status, 400);
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'auth@example.com', password: 'wrong12' } })).status, 400);
  assert.equal((await call('POST', '/api/auth/login', { body: { email: { $ne: '' }, password: { $ne: '' } } })).status, 400);
  const l = await call('POST', '/api/auth/login', { body: { email: 'AUTH@example.com', password: 'secret1' } });
  assert.equal((await call('GET', '/api/auth/me', { token: l.data.token })).data.name, 'Test User');
  assert.equal((await call('GET', '/api/auth/me')).status, 401);
  assert.equal((await call('GET', '/api/auth/me', { token: 'junk' })).status, 401);
});

test('every tool answers, and history and stats belong to the user', async () => {
  const a = await signUp('tools@example.com');
  const b = await signUp('other@example.com');
  const { data: tools } = await call('GET', '/api/tools', { token: a.token });
  assert.equal(tools.length, 12);
  await mongoose.model('User').updateOne({ email: 'tools@example.com' }, { requestLimit: 13 });
  for (const t of tools) {
    const r = await call('POST', `/api/tools/${t.id}/prompt`, { token: a.token, body: { prompt: t.placeholderPrompt } });
    assert.equal(r.status, 200, t.id);
    assert.equal(r.data.response, 'Fix\nUse this:\n\nconst my_var = a * b * c; // `x`\n# keep');
  }
  assert.equal((await call('POST', '/api/tools/nope/prompt', { token: a.token, body: { prompt: 'x' } })).status, 404);
  assert.equal((await call('POST', '/api/tools/fix-bug/prompt', { token: a.token, body: { prompt: '  ' } })).status, 400);
  const h = await call('GET', '/api/tools/history', { token: a.token });
  assert.equal(h.data.length, 12);
  assert.ok(h.data[0].id);
  assert.equal((await call('GET', '/api/tools/history?email=tools@example.com', { token: b.token })).data.length, 0);
  const s = (await call('GET', '/api/stats/usage', { token: a.token })).data;
  assert.deepEqual([s.totalRequests, s.requestsToday, s.dailyUsage.length, s.dailyUsage[6].count], [12, 12, 7, 12]);
});

test('daily limit, and AI failures do not count', async () => {
  const a = await signUp('limit@example.com');
  const ask = () => call('POST', '/api/tools/fix-bug/prompt', { token: a.token, body: { prompt: 'x' } });
  aiMode = 'down';
  assert.equal((await ask()).status, 503);
  aiMode = 'flaky'; aiCalls = 0;
  assert.equal((await ask()).status, 200);
  aiMode = 'ok';
  for (let i = 0; i < 9; i++) assert.equal((await ask()).status, 200);
  assert.equal((await ask()).status, 429);
  assert.equal((await call('GET', '/api/auth/me', { token: a.token })).data.requestsUsed, 10);
});

test('profile, password and signing out everywhere', async () => {
  const a = await signUp('profile@example.com');
  assert.equal((await call('PUT', '/api/user/profile', { token: a.token, body: { name: 'New Name', email: 'new@example.com' } })).data.email, 'new@example.com');
  assert.equal((await call('PUT', '/api/user/profile', { token: a.token, body: { name: 'New Name', email: 'auth@example.com' } })).data.error, 'Email already in use');
  assert.equal((await call('PUT', '/api/user/password', { token: a.token, body: { currentPassword: 'wrong12', newPassword: 'secret2' } })).status, 400);
  const p = await call('PUT', '/api/user/password', { token: a.token, body: { currentPassword: 'secret1', newPassword: 'secret2' } });
  assert.equal(p.status, 200);
  assert.equal((await call('GET', '/api/auth/me', { token: a.token })).status, 401);
  assert.equal((await call('GET', '/api/auth/me', { token: p.data.token })).status, 200);
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'new@example.com', password: 'secret2' } })).status, 200);
  await call('POST', '/api/auth/logout-all', { token: p.data.token });
  assert.equal((await call('GET', '/api/auth/me', { token: p.data.token })).status, 401);
});

test('authenticator codes match RFC 6238', () => {
  assert.equal(totp.codeAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', Math.floor(1111111109 / 30)), '081804');
});

test('two-factor sign-in', async () => {
  const a = await signUp('mfa@example.com');
  const users = mongoose.model('User');
  const login = () => call('POST', '/api/auth/login', { body: { email: 'mfa@example.com', password: 'secret1' } });
  const forget = () => users.updateOne({ email: 'mfa@example.com' }, { totpLastStep: 0 });
  assert.equal((await call('POST', '/api/auth/toggle-2fa', { token: a.token, body: { enable: true, code: '000000' } })).status, 400);
  const { data: setup } = await call('POST', '/api/auth/2fa/setup', { token: a.token });
  assert.match(setup.qrCode, /^data:image\/png/);
  const code = () => totp.codeAt(setup.secret, totp.currentStep());
  assert.equal((await call('POST', '/api/auth/toggle-2fa', { token: a.token, body: { enable: true, code: code() } })).data.is2FAEnabled, true);

  const wrongPassword = await call('POST', '/api/auth/login', { body: { email: 'mfa@example.com', password: 'nope123' } });
  assert.equal(wrongPassword.status, 400);
  const l = (await login()).data;
  assert.equal(l.requires2FA, true);
  assert.equal(l.token, undefined);
  assert.equal((await call('GET', '/api/auth/me', { token: l.tempToken })).status, 401);
  await forget();
  const used = code();
  const ok = await call('POST', '/api/auth/verify-2fa', { body: { tempToken: l.tempToken, code: used } });
  assert.equal((await call('GET', '/api/auth/me', { token: ok.data.token })).status, 200);
  assert.equal((await call('POST', '/api/auth/verify-2fa', { body: { tempToken: l.tempToken, code: used } })).status, 400, 'a code works once');
  await forget();
  for (let i = 0; i < 5; i++) await call('POST', '/api/auth/verify-2fa', { body: { tempToken: l.tempToken, code: 'abcdef' } });
  const locked = await call('POST', '/api/auth/verify-2fa', { body: { tempToken: l.tempToken, code: code() } });
  assert.match(locked.data.error, /Too many wrong codes/);
  await users.updateOne({ email: 'mfa@example.com' }, { codeLockedUntil: null });
  assert.equal((await call('POST', '/api/auth/toggle-2fa', { token: ok.data.token, body: { enable: false, code: code() } })).data.is2FAEnabled, false);
  assert.ok((await login()).data.token);
});
