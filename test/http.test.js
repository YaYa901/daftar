import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';

let counter = 0;

async function startServer() {
  const dbUrl = `file:/tmp/daftar-test-${process.pid}-${++counter}.db`;
  const { app, db } = await createApp({ dbUrl });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    db,
    base: `http://127.0.0.1:${port}`,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      try {
        const { unlinkSync } = await import('node:fs');
        unlinkSync(dbUrl.slice('file:'.length));
      } catch {
        /* already gone */
      }
    },
  };
}

const cookieFrom = (response) =>
  (response.headers.getSetCookie?.() ?? []).find((value) => value.startsWith('sid='))?.split(';')[0] ?? '';

async function signUp(base, email = 'shop@example.com') {
  const response = await fetch(`${base}/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      name: 'صاحب المحل',
      shop: 'بقالة النور',
      email,
      password: 'password123',
    }),
    redirect: 'manual',
  });
  return { response, cookie: cookieFrom(response) };
}

async function addCustomer(base, cookie, name = 'أحمد') {
  const response = await fetch(`${base}/customers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
    body: new URLSearchParams({ name, phone: '01000000000', note: '' }),
    redirect: 'manual',
  });
  return response.headers.get('location');
}

async function addEntry(base, cookie, customerPath, kind, amount) {
  return fetch(`${base}${customerPath}/entries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
    body: new URLSearchParams({ kind, amount, note: '' }),
    redirect: 'manual',
  });
}

test('landing page loads', async () => {
  const server = await startServer();
  try {
    const response = await fetch(`${server.base}/`);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, /دفتر/);
    assert.match(html, /افتح دفترك/);
  } finally {
    await server.close();
  }
});

test('signup opens the ledger', async () => {
  const server = await startServer();
  try {
    const { response, cookie } = await signUp(server.base);
    assert.equal(response.status, 302);
    assert.ok(cookie.startsWith('sid='));
    const dashboard = await fetch(`${server.base}/dashboard`, { headers: { cookie } });
    assert.equal(dashboard.status, 200);
    assert.match(await dashboard.text(), /الدفتر فاضي/);
  } finally {
    await server.close();
  }
});

test('a debt then a payment produce the right balance', async () => {
  const server = await startServer();
  try {
    const { cookie } = await signUp(server.base);
    const location = await addCustomer(server.base, cookie);
    assert.match(location, /^\/customers\/\d+$/);

    await addEntry(server.base, cookie, location, 'debt', '300');
    let page = await (await fetch(`${server.base}${location}`, { headers: { cookie } })).text();
    assert.match(page, /300\.00/);

    await addEntry(server.base, cookie, location, 'payment', '60.50');
    page = await (await fetch(`${server.base}${location}`, { headers: { cookie } })).text();
    assert.match(page, /239\.50/);
  } finally {
    await server.close();
  }
});

test('a bad amount is rejected and nothing is saved', async () => {
  const server = await startServer();
  try {
    const { cookie } = await signUp(server.base);
    const location = await addCustomer(server.base, cookie);
    const response = await addEntry(server.base, cookie, location, 'debt', 'abc');
    assert.equal(response.status, 400);
    const page = await (await fetch(`${server.base}${location}`, { headers: { cookie } })).text();
    assert.match(page, /مفيش حركات لسه/);
  } finally {
    await server.close();
  }
});

test('one shop cannot open another shop customer', async () => {
  const server = await startServer();
  try {
    const first = await signUp(server.base, 'one@example.com');
    const location = await addCustomer(server.base, first.cookie, 'عميل الأول');

    const second = await signUp(server.base, 'two@example.com');
    const response = await fetch(`${server.base}${location}`, { headers: { cookie: second.cookie } });
    assert.equal(response.status, 404);
  } finally {
    await server.close();
  }
});

test('deleting an entry removes it from the balance', async () => {
  const server = await startServer();
  try {
    const { cookie } = await signUp(server.base);
    const location = await addCustomer(server.base, cookie);
    await addEntry(server.base, cookie, location, 'debt', '100');

    const page = await (await fetch(`${server.base}${location}`, { headers: { cookie } })).text();
    const entryId = page.match(/\/entries\/(\d+)\/delete/)?.[1];
    assert.ok(entryId, 'entry id not found on the page');

    const customerId = location.split('/').pop();
    await fetch(`${server.base}/entries/${entryId}/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
      body: new URLSearchParams({ customer_id: customerId }),
      redirect: 'manual',
    });

    const after = await (await fetch(`${server.base}${location}`, { headers: { cookie } })).text();
    assert.match(after, /مفيش حركات لسه/);
  } finally {
    await server.close();
  }
});

test('deleting the account needs the password', async () => {
  const server = await startServer();
  try {
    const { cookie } = await signUp(server.base);
    const wrong = await fetch(`${server.base}/account/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
      body: new URLSearchParams({ password: 'nope' }),
      redirect: 'manual',
    });
    assert.equal(wrong.status, 401);

    const right = await fetch(`${server.base}/account/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
      body: new URLSearchParams({ password: 'password123' }),
      redirect: 'manual',
    });
    assert.equal(right.status, 302);

    const after = await fetch(`${server.base}/dashboard`, { headers: { cookie }, redirect: 'manual' });
    assert.equal(after.status, 302);
  } finally {
    await server.close();
  }
});

test('privacy page explains storage and deletion', async () => {
  const server = await startServer();
  try {
    const response = await fetch(`${server.base}/privacy`);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, /حذف بياناتك/);
  } finally {
    await server.close();
  }
});

test('unknown pages return 404', async () => {
  const server = await startServer();
  try {
    const response = await fetch(`${server.base}/nope`);
    assert.equal(response.status, 404);
  } finally {
    await server.close();
  }
});
