import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as store from './src/db.js';
import { parseAmount, balanceOf, reminderText } from './src/ledger.js';
import {
  hashPassword,
  verifyPassword,
  newToken,
  parseCookies,
  sessionCookie,
  clearCookie,
  validateSignup,
} from './src/auth.js';
import {
  landingPage,
  authPage,
  dashboardPage,
  newCustomerPage,
  customerPage,
  privacyPage,
  notFoundPage,
} from './src/views.js';

const here = dirname(fileURLToPath(import.meta.url));

function limiter({ limit = 60, windowMs = 60_000 } = {}) {
  const buckets = new Map();
  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const stamp = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || stamp - bucket.start > windowMs) {
      buckets.set(key, { start: stamp, count: 1 });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      res.status(429).type('text').send('حاول تاني بعد شوية.');
      return;
    }
    next();
  };
}

export async function createApp(options = {}) {
  const db = await store.openDb({ url: options.dbUrl, authToken: options.dbToken });
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(express.static(join(here, 'public'), { maxAge: '1h' }));

  app.use(async (req, res, next) => {
    try {
      const cookies = parseCookies(req.headers.cookie || '');
      req.sessionToken = cookies.sid;
      req.user = cookies.sid ? await store.findSessionUser(db, cookies.sid) : null;
      next();
    } catch (error) {
      next(error);
    }
  });

  const requireUser = (req, res, next) => {
    if (!req.user) {
      res.redirect('/signin');
      return;
    }
    next();
  };

  const startSession = async (req, res, userId) => {
    const token = newToken();
    await store.createSession(db, userId, token);
    res.setHeader('Set-Cookie', sessionCookie(token, { secure: req.secure }));
  };

  // Public pages --------------------------------------------------------

  app.get('/', async (req, res) => {
    if (req.user) {
      res.redirect('/dashboard');
      return;
    }
    res.type('html').send(landingPage());
  });

  app.get('/privacy', (req, res) => {
    res.type('html').send(privacyPage({ user: req.user }));
  });

  app.get('/healthz', async (req, res) => {
    try {
      const totals = await store.shopTotals(db, req.user?.id ?? 0);
      res.json({ ok: true, customers: totals.customers });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  // Auth ----------------------------------------------------------------

  const authLimiter = limiter({ limit: 20, windowMs: 10 * 60_000 });

  app.get('/signup', (req, res) => {
    res.type('html').send(authPage({ mode: 'signup', user: req.user }));
  });

  app.get('/signin', (req, res) => {
    res.type('html').send(authPage({ mode: 'signin', user: req.user }));
  });

  app.post('/signup', authLimiter, async (req, res) => {
    const { name = '', shop = '', email = '', password = '' } = req.body ?? {};
    const errors = validateSignup({ name, email, password });
    if (!shop.trim() || shop.trim().length < 2) errors.push('اسم المحل أو النشاط مطلوب.');
    if (errors.length) {
      res.status(400).type('html').send(
        authPage({
          mode: 'signup',
          user: req.user,
          error: errors.join(' '),
          values: { name, shop, email },
        })
      );
      return;
    }
    if (await store.findUserByEmail(db, email)) {
      res.status(409).type('html').send(
        authPage({
          mode: 'signup',
          user: req.user,
          error: 'البريد ده عليه حساب بالفعل.',
          values: { name, shop, email },
        })
      );
      return;
    }
    const userId = await store.createUser(db, {
      name,
      shop,
      email,
      passwordHash: hashPassword(password),
    });
    await startSession(req, res, userId);
    res.redirect('/dashboard');
  });

  app.post('/signin', authLimiter, async (req, res) => {
    const { email = '', password = '' } = req.body ?? {};
    const user = await store.findUserByEmail(db, email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).type('html').send(
        authPage({
          mode: 'signin',
          user: req.user,
          error: 'البريد أو كلمة المرور مش صح.',
          values: { email },
        })
      );
      return;
    }
    await startSession(req, res, user.id);
    res.redirect('/dashboard');
  });

  app.post('/signout', async (req, res) => {
    if (req.sessionToken) await store.deleteSession(db, req.sessionToken);
    res.setHeader('Set-Cookie', clearCookie());
    res.redirect('/');
  });

  // Ledger --------------------------------------------------------------

  app.get('/dashboard', requireUser, async (req, res) => {
    const query = String(req.query.q ?? '');
    const [customers, totals] = await Promise.all([
      store.listCustomersWithBalance(db, req.user.id, query),
      store.shopTotals(db, req.user.id),
    ]);
    res.type('html').send(
      dashboardPage({ user: req.user, customers, totals, query, notice: req.query.done ?? '' })
    );
  });

  app.get('/customers/new', requireUser, (req, res) => {
    res.type('html').send(newCustomerPage({ user: req.user }));
  });

  app.post('/customers', requireUser, async (req, res) => {
    const { name = '', phone = '', note = '' } = req.body ?? {};
    if (name.trim().length < 2) {
      res.status(400).type('html').send(
        newCustomerPage({
          user: req.user,
          error: 'اكتب اسم العميل (حرفين على الأقل).',
          values: { name, phone, note },
        })
      );
      return;
    }
    const id = await store.createCustomer(db, req.user.id, { name, phone, note });
    res.redirect(`/customers/${id}`);
  });

  app.get('/customers/:id', requireUser, async (req, res) => {
    const customer = await store.getCustomer(db, req.user.id, Number(req.params.id));
    if (!customer) {
      res.status(404).type('html').send(notFoundPage({ user: req.user }));
      return;
    }
    const entries = await store.listEntries(db, customer.id);
    const balance = balanceOf(entries);
    res.type('html').send(
      customerPage({
        user: req.user,
        customer,
        entries,
        balance,
        reminder: reminderText({
          customerName: customer.name,
          shopName: req.user.shop,
          balance,
        }),
      })
    );
  });

  app.post('/customers/:id/entries', requireUser, async (req, res) => {
    const customer = await store.getCustomer(db, req.user.id, Number(req.params.id));
    if (!customer) {
      res.status(404).type('html').send(notFoundPage({ user: req.user }));
      return;
    }
    const { kind = '', amount = '', note = '' } = req.body ?? {};
    const piastres = parseAmount(amount);
    const entries = await store.listEntries(db, customer.id);
    const balance = balanceOf(entries);

    if (!['debt', 'payment'].includes(kind) || piastres === null) {
      res.status(400).type('html').send(
        customerPage({
          user: req.user,
          customer,
          entries,
          balance,
          reminder: reminderText({
            customerName: customer.name,
            shopName: req.user.shop,
            balance,
          }),
          error: 'اكتب مبلغ صحيح أكبر من صفر، واختار نوع الحركة.',
          values: { kind, amount, note },
        })
      );
      return;
    }

    await store.addEntry(db, req.user.id, customer.id, { kind, amount: piastres, note });
    res.redirect(`/customers/${customer.id}`);
  });

  app.post('/entries/:id/delete', requireUser, async (req, res) => {
    const back = String(req.body?.customer_id ?? '');
    await store.deleteEntry(db, req.user.id, Number(req.params.id));
    res.redirect(back ? `/customers/${Number(back)}` : '/dashboard');
  });

  app.post('/customers/:id/delete', requireUser, async (req, res) => {
    await store.deleteCustomer(db, req.user.id, Number(req.params.id));
    res.redirect('/dashboard?done=customer-deleted');
  });

  app.post('/account/delete', requireUser, async (req, res) => {
    const { password = '' } = req.body ?? {};
    if (!verifyPassword(password, req.user.password_hash)) {
      const [customers, totals] = await Promise.all([
        store.listCustomersWithBalance(db, req.user.id, ''),
        store.shopTotals(db, req.user.id),
      ]);
      res.status(401).type('html').send(
        dashboardPage({
          user: req.user,
          customers,
          totals,
          query: '',
          error: 'كلمة المرور مش صح، فممسحناش حاجة.',
        })
      );
      return;
    }
    await store.deleteUser(db, req.user.id);
    res.setHeader('Set-Cookie', clearCookie());
    res.redirect('/');
  });

  app.use((req, res) => {
    res.status(404).type('html').send(notFoundPage({ user: req.user }));
  });

  app.use((error, req, res, next) => {
    console.error(error);
    if (res.headersSent) return next(error);
    res.status(500).type('text').send('حصل خطأ عندنا. جرّب تاني.');
  });

  return { app, db };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const { app, db } = await createApp();
  await store.deleteExpiredSessions(db);
  app.listen(port, () => {
    console.log(`دفتر شغال على http://localhost:${port}`);
  });
}
