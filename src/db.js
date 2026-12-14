import { createClient } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    shop          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS customers (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    phone      TEXT NOT NULL DEFAULT '',
    note       TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS entries (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('debt', 'payment')),
    amount      INTEGER NOT NULL CHECK (amount > 0),
    note        TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_customers_user ON customers(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_entries_customer ON entries(customer_id)',
];

const now = () => new Date().toISOString();

export async function openDb({ url, authToken } = {}) {
  const target = url ?? process.env.TURSO_DATABASE_URL ?? 'file:data/daftar.db';
  if (target.startsWith('file:')) {
    const path = target.slice('file:'.length);
    if (path && !path.startsWith(':memory:')) mkdirSync(dirname(path), { recursive: true });
  }
  const client = createClient({ url: target, authToken: authToken ?? process.env.TURSO_AUTH_TOKEN });
  for (const statement of SCHEMA) await client.execute(statement);
  return client;
}

async function rows(client, sql, args = []) {
  const result = await client.execute({ sql, args });
  return result.rows.map((row) => ({ ...row }));
}

async function row(client, sql, args = []) {
  const [first] = await rows(client, sql, args);
  return first ?? null;
}

// Users and sessions ---------------------------------------------------

export async function createUser(client, { name, shop, email, passwordHash }) {
  const result = await client.execute({
    sql: 'INSERT INTO users (name, shop, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [name.trim(), shop.trim(), email.trim().toLowerCase(), passwordHash, now()],
  });
  return Number(result.lastInsertRowid);
}

export const findUserByEmail = (client, email) =>
  row(client, 'SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);

export const findUserById = (client, id) => row(client, 'SELECT * FROM users WHERE id = ?', [id]);

export async function createSession(client, userId, token, ttlDays = 30) {
  const expires = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
  await client.execute({
    sql: 'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    args: [token, userId, now(), expires],
  });
  return expires;
}

export const findSessionUser = (client, token) =>
  row(
    client,
    `SELECT users.* FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token = ? AND sessions.expires_at > ?`,
    [token, now()]
  );

export const deleteSession = (client, token) =>
  client.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });

export const deleteExpiredSessions = (client) =>
  client.execute({ sql: 'DELETE FROM sessions WHERE expires_at <= ?', args: [now()] });

export async function deleteUser(client, userId) {
  await client.execute({ sql: 'DELETE FROM entries WHERE user_id = ?', args: [userId] });
  await client.execute({ sql: 'DELETE FROM customers WHERE user_id = ?', args: [userId] });
  await client.execute({ sql: 'DELETE FROM sessions WHERE user_id = ?', args: [userId] });
  await client.execute({ sql: 'DELETE FROM users WHERE id = ?', args: [userId] });
}

// Customers and entries ------------------------------------------------

export async function createCustomer(client, userId, { name, phone = '', note = '' }) {
  const result = await client.execute({
    sql: 'INSERT INTO customers (user_id, name, phone, note, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [userId, name.trim(), phone.trim(), note.trim(), now()],
  });
  return Number(result.lastInsertRowid);
}

/** Every customer with their running balance, newest activity first. */
export async function listCustomersWithBalance(client, userId, query = '') {
  const like = `%${query.trim()}%`;
  return rows(
    client,
    `SELECT c.id,
            c.name,
            c.phone,
            c.note,
            c.created_at,
            COALESCE(SUM(CASE WHEN e.kind = 'debt' THEN e.amount ELSE 0 END), 0)
              - COALESCE(SUM(CASE WHEN e.kind = 'payment' THEN e.amount ELSE 0 END), 0) AS balance,
            COUNT(e.id) AS entries,
            MAX(e.created_at) AS last_entry_at
     FROM customers c
     LEFT JOIN entries e ON e.customer_id = c.id
     WHERE c.user_id = ? AND (? = '' OR c.name LIKE ? OR c.phone LIKE ?)
     GROUP BY c.id
     ORDER BY (last_entry_at IS NULL), last_entry_at DESC, c.created_at DESC`,
    [userId, query.trim(), like, like]
  );
}

export const getCustomer = (client, userId, id) =>
  row(client, 'SELECT * FROM customers WHERE id = ? AND user_id = ?', [id, userId]);

export const listEntries = (client, customerId) =>
  rows(client, 'SELECT * FROM entries WHERE customer_id = ? ORDER BY created_at DESC, id DESC', [
    customerId,
  ]);

export async function addEntry(client, userId, customerId, { kind, amount, note = '' }) {
  const result = await client.execute({
    sql: 'INSERT INTO entries (user_id, customer_id, kind, amount, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    args: [userId, customerId, kind, amount, note.trim(), now()],
  });
  return Number(result.lastInsertRowid);
}

export async function deleteEntry(client, userId, entryId) {
  const owned = await row(client, 'SELECT id FROM entries WHERE id = ? AND user_id = ?', [
    entryId,
    userId,
  ]);
  if (!owned) return false;
  await client.execute({ sql: 'DELETE FROM entries WHERE id = ?', args: [entryId] });
  return true;
}

export async function deleteCustomer(client, userId, customerId) {
  const owned = await row(client, 'SELECT id FROM customers WHERE id = ? AND user_id = ?', [
    customerId,
    userId,
  ]);
  if (!owned) return false;
  await client.execute({ sql: 'DELETE FROM entries WHERE customer_id = ?', args: [customerId] });
  await client.execute({ sql: 'DELETE FROM customers WHERE id = ?', args: [customerId] });
  return true;
}

/** Shop-level totals for the dashboard. */
export async function shopTotals(client, userId) {
  const totals = await row(
    client,
    `SELECT COALESCE(SUM(CASE WHEN kind = 'debt' THEN amount ELSE 0 END), 0)
              - COALESCE(SUM(CASE WHEN kind = 'payment' THEN amount ELSE 0 END), 0) AS owed,
            COUNT(*) AS entries,
            COALESCE(SUM(CASE WHEN kind = 'debt' THEN amount ELSE 0 END), 0) AS debts,
            COALESCE(SUM(CASE WHEN kind = 'payment' THEN amount ELSE 0 END), 0) AS payments
     FROM entries WHERE user_id = ?`,
    [userId]
  );
  const people = await row(
    client,
    'SELECT COUNT(*) AS total FROM customers WHERE user_id = ?',
    [userId]
  );
  const today = await row(
    client,
    'SELECT COUNT(*) AS total FROM entries WHERE user_id = ? AND substr(created_at, 1, 10) = ?',
    [userId, now().slice(0, 10)]
  );
  return {
    owed: Number(totals.owed),
    debts: Number(totals.debts),
    payments: Number(totals.payments),
    entries: Number(totals.entries),
    customers: Number(people.total),
    todayEntries: Number(today.total),
  };
}
