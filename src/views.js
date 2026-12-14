import { formatMoney } from './ledger.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);

const dateLabel = (iso) =>
  new Date(iso).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' });

// Amounts are always rendered positive: the column or the label already says
// whether the money came in or went out, which also keeps Arabic word order
// intact around the number.
const money = (piastres) => `<bdi>${formatMoney(Math.abs(piastres))}</bdi>`;

function layout({ title, body, user, active = '' }) {
  const nav = user
    ? `<nav class="nav">
        <a class="nav-link${active === 'dashboard' ? ' is-active' : ''}" href="/dashboard">الدفتر</a>
        <a class="nav-link${active === 'new' ? ' is-active' : ''}" href="/customers/new">عميل جديد</a>
        <a class="nav-link" href="/privacy">الخصوصية</a>
        <form method="post" action="/signout" class="inline"><button class="link-button" type="submit">خروج</button></form>
      </nav>`
    : `<nav class="nav"><a class="nav-link" href="/signin">دخول</a><a class="button small" href="/signup">حساب جديد</a></nav>`;

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · دفتر</title>
<meta name="description" content="دفتر إلكتروني صغير لأصحاب المحلات: سجّل اللي على كل عميل، وسجّل اللي دفعه، واعرف الفاضل في لحظة.">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="${user ? '/dashboard' : '/'}">
      <span class="brand-mark">دفتر</span>
      <span class="brand-note">${user ? esc(user.shop) : 'حساب المحل'}</span>
    </a>
    ${nav}
  </div>
</header>
<main>${body}</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <p>دفتر · الكود متاح للمشاهدة على <a href="https://github.com/YaYa901">GitHub</a></p>
    <p class="muted small">مفيش أرقام دخلت دفترك بتظهر لأي حد تاني.</p>
  </div>
</footer>
<script src="/app.js" defer></script>
</body>
</html>`;
}

export function landingPage() {
  return layout({
    title: 'دفتر المحل',
    body: `<section class="hero">
      <div class="wrap hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">للمحلات الصغيرة</p>
          <h1>اللي على الناس<br>مش لازم يبقى في دماغك.</h1>
          <p class="lead">
            سجّل كل عميل، وكل مرة ياخد بضاعة أو يدفع، والدفتر يحسب الفاضل لوحده.
            وفي الآخر تطلع رسالة تذكير جاهزة تبعتها له زي ما هي.
          </p>
          <div class="hero-actions">
            <a class="button" href="/signup">افتح دفترك</a>
            <a class="button ghost" href="/signin">عندي حساب</a>
          </div>
        </div>
        <div class="hero-card" aria-hidden="true">
          <div class="hero-card-head">
            <span>عميل · أحمد</span>
            <span class="badge debt">عليه <bdi>240.00 ج.م</bdi></span>
          </div>
          <table class="mini-table">
            <tr><td>بضاعة</td><td><bdi>300.00</bdi></td></tr>
            <tr><td>دفع</td><td class="pay"><bdi>60.00</bdi></td></tr>
          </table>
          <p class="hero-card-foot">الفاضل بيتحسب لوحده مع كل حركة.</p>
        </div>
      </div>
    </section>

    <section class="wrap section three">
      <article>
        <h2>سجّل في ثانية</h2>
        <p>اسم العميل، والمبلغ، ونوع الحركة: بضاعة أو دفع. مفيش حقول زيادة.</p>
      </article>
      <article>
        <h2>الفاضل واضح</h2>
        <p>كل عميل جنبه الفاضل عليه، وفوق كل ده إجمالي المحل في يوم واحد.</p>
      </article>
      <article>
        <h2>تذكير مؤدب</h2>
        <p>رسالة جاهزة فيها المبلغ واسم المحل، تبعتها واتساب من غير ما تكتب حاجة.</p>
      </article>
    </section>

    <section class="wrap section note">
      <h2>الدفتر ده مش بديل عن المحاسبة</h2>
      <p class="muted">ده دفتر متابعة سريع للتعامل اليومي مع العملاء. الأرقام بتتخزن بالقرش، ومفيش أي ربط بحسابات بنكية.</p>
    </section>`,
  });
}

export function authPage({ mode, user, error = '', values = {} }) {
  const isSignup = mode === 'signup';
  return layout({
    title: isSignup ? 'حساب جديد' : 'دخول',
    user,
    body: `<section class="wrap section narrow">
      <h1 class="page-title">${isSignup ? 'افتح دفترك' : 'دخول'}</h1>
      ${error ? `<p class="alert" role="alert">${esc(error)}</p>` : ''}
      <form method="post" action="${isSignup ? '/signup' : '/signin'}" class="stack">
        ${isSignup ? `<label for="name">اسمك</label>
        <input id="name" name="name" type="text" required value="${esc(values.name ?? '')}">
        <label for="shop">اسم المحل أو النشاط</label>
        <input id="shop" name="shop" type="text" required placeholder="مثال: بقالة النور" value="${esc(values.shop ?? '')}">` : ''}
        <label for="email">البريد الإلكتروني</label>
        <input id="email" name="email" type="email" required value="${esc(values.email ?? '')}">
        <label for="password">كلمة المرور</label>
        <input id="password" name="password" type="password" required minlength="8">
        <button class="button" type="submit">${isSignup ? 'افتح الدفتر' : 'ادخل'}</button>
      </form>
      <p class="muted small">
        ${isSignup ? 'عندك حساب؟ <a href="/signin">ادخل</a>' : 'مفيش حساب؟ <a href="/signup">افتح واحد</a>'}
      </p>
      <p class="muted small">مفيش استعادة لكلمة المرور في النسخة دي، فاحفظها في مكان آمن.</p>
    </section>`,
  });
}

const balanceBadge = (balance) => {
  if (balance > 0) return `<span class="badge debt">عليه ${money(balance)}</span>`;
  if (balance < 0) return `<span class="badge credit">دفع زيادة ${money(-balance)}</span>`;
  return '<span class="badge settled">مسدد</span>';
};

export function dashboardPage({ user, customers, totals, query = '', notice = '', error = '' }) {
  const rows = customers.length
    ? customers
        .map(
          (customer) => `<a class="customer-row" href="/customers/${customer.id}">
            <div class="customer-main">
              <span class="customer-name">${esc(customer.name)}</span>
              ${customer.phone ? `<span class="customer-phone">${esc(customer.phone)}</span>` : ''}
              ${customer.note ? `<span class="customer-note">${esc(customer.note)}</span>` : ''}
            </div>
            <div class="customer-side">
              ${balanceBadge(Number(customer.balance))}
              <span class="customer-meta">${Number(customer.entries)} حركة${
                customer.last_entry_at ? ` · آخر حركة ${dateLabel(customer.last_entry_at)}` : ''
              }</span>
            </div>
          </a>`
        )
        .join('')
    : `<div class="empty">
        <p>${query ? 'مفيش عميل بالاسم ده.' : 'الدفتر فاضي لسه. ابدأ بأول عميل.'}</p>
        <a class="button" href="/customers/new">عميل جديد</a>
      </div>`;

  const noticeText = notice === 'customer-deleted' ? 'اتمسح العميل وكل حركاته.' : '';

  return layout({
    title: 'الدفتر',
    user,
    active: 'dashboard',
    body: `<section class="wrap section">
      <div class="section-head">
        <h1 class="page-title">الدفتر</h1>
        <a class="button" href="/customers/new">عميل جديد</a>
      </div>
      ${noticeText ? `<p class="alert ok">${esc(noticeText)}</p>` : ''}
      ${error ? `<p class="alert" role="alert">${esc(error)}</p>` : ''}

      <div class="stats">
        <div class="stat">
          <span class="stat-label">إجمالي الفاضل على العملاء</span>
          <strong class="stat-value">${money(totals.owed)}</strong>
        </div>
        <div class="stat">
          <span class="stat-label">عدد العملاء</span>
          <strong class="stat-value">${totals.customers}</strong>
        </div>
        <div class="stat">
          <span class="stat-label">حركات النهارده</span>
          <strong class="stat-value">${totals.todayEntries}</strong>
        </div>
      </div>

      <form class="search" method="get" action="/dashboard">
        <label for="q" class="sr-only">ابحث عن عميل</label>
        <input id="q" name="q" type="search" placeholder="ابحث بالاسم أو التليفون" value="${esc(query)}">
        <button class="button ghost" type="submit">ابحث</button>
      </form>

      <div class="customer-list">${rows}</div>

      <div class="danger-zone">
        <h2>حذف الحساب</h2>
        <p class="muted small">بيمسح حسابك وكل العملاء والحركات نهائيًا.</p>
        <form method="post" action="/account/delete" class="inline-row">
          <label for="delete-password" class="sr-only">كلمة المرور للتأكيد</label>
          <input id="delete-password" name="password" type="password" required placeholder="كلمة المرور للتأكيد">
          <button class="button danger" type="submit">امسح حسابي</button>
        </form>
      </div>
    </section>`,
  });
}

export function newCustomerPage({ user, error = '', values = {} }) {
  return layout({
    title: 'عميل جديد',
    user,
    active: 'new',
    body: `<section class="wrap section narrow">
      <h1 class="page-title">عميل جديد</h1>
      ${error ? `<p class="alert" role="alert">${esc(error)}</p>` : ''}
      <form method="post" action="/customers" class="stack">
        <label for="name">اسم العميل</label>
        <input id="name" name="name" type="text" required value="${esc(values.name ?? '')}">
        <label for="phone">التليفون (اختياري)</label>
        <input id="phone" name="phone" type="tel" inputmode="tel" value="${esc(values.phone ?? '')}">
        <label for="note">ملاحظة (اختياري)</label>
        <input id="note" name="note" type="text" maxlength="120" value="${esc(values.note ?? '')}">
        <button class="button" type="submit">أضف العميل</button>
      </form>
    </section>`,
  });
}

export function customerPage({ user, customer, entries, balance, reminder, error = '', values = {} }) {
  const rows = entries.length
    ? entries
        .map(
          (entry) => `<tr>
            <td class="muted">${dateLabel(entry.created_at)}</td>
            <td>${entry.kind === 'debt' ? 'بضاعة' : 'دفع'}</td>
            <td class="num ${entry.kind === 'debt' ? 'debt-text' : 'pay'}">${money(entry.amount)}</td>
            <td class="muted">${esc(entry.note)}</td>
            <td>
              <form method="post" action="/entries/${entry.id}/delete" class="inline">
                <input type="hidden" name="customer_id" value="${customer.id}">
                <button class="link-button" type="submit">امسح</button>
              </form>
            </td>
          </tr>`
        )
        .join('')
    : `<tr><td colspan="5" class="muted">مفيش حركات لسه.</td></tr>`;

  return layout({
    title: customer.name,
    user,
    active: 'dashboard',
    body: `<section class="wrap section">
      <p class="crumb"><a href="/dashboard">الدفتر</a> / ${esc(customer.name)}</p>

      <div class="customer-head">
        <div>
          <h1 class="page-title">${esc(customer.name)}</h1>
          <p class="muted">${customer.phone ? esc(customer.phone) : 'مفيش رقم تليفون'}${
            customer.note ? ` · ${esc(customer.note)}` : ''
          }</p>
        </div>
        <div class="balance-box">
          <span class="stat-label">${balance < 0 ? 'دفع زيادة' : 'الفاضل عليه'}</span>
          <strong class="balance-value ${balance > 0 ? 'debt-text' : balance < 0 ? 'pay' : ''}">${money(
            balance
          )}</strong>
        </div>
      </div>

      ${error ? `<p class="alert" role="alert">${esc(error)}</p>` : ''}

      <div class="grid-two">
        <div class="panel">
          <h2>حركة جديدة</h2>
          <form method="post" action="/customers/${customer.id}/entries" class="stack">
            <div class="segmented">
              <label><input type="radio" name="kind" value="debt" ${
                (values.kind ?? 'debt') === 'debt' ? 'checked' : ''
              }> بضاعة (زاد اللي عليه)</label>
              <label><input type="radio" name="kind" value="payment" ${
                values.kind === 'payment' ? 'checked' : ''
              }> دفع (قلّل اللي عليه)</label>
            </div>
            <label for="amount">المبلغ بالجنيه</label>
            <input id="amount" name="amount" inputmode="decimal" required placeholder="مثال: 240 أو 240.50" value="${esc(
              values.amount ?? ''
            )}">
            <label for="note">ملاحظة (اختياري)</label>
            <input id="note" name="note" type="text" maxlength="120" value="${esc(values.note ?? '')}">
            <button class="button" type="submit">سجّل الحركة</button>
          </form>
        </div>

        <div class="panel">
          <h2>رسالة تذكير</h2>
          <p class="muted small">جاهزة للنسخ واللصق في واتساب.</p>
          <textarea id="reminder" class="reminder" rows="4" readonly dir="auto">${esc(reminder)}</textarea>
          <button class="button ghost" type="button" id="copy-reminder">انسخ الرسالة</button>
          <span id="copy-status" class="status" role="status" aria-live="polite"></span>
        </div>
      </div>

      <h2 class="table-title">الحركات</h2>
      <table class="table">
        <thead><tr><th>التاريخ</th><th>النوع</th><th>المبلغ</th><th>ملاحظة</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>

      <div class="danger-zone">
        <h2>حذف العميل</h2>
        <p class="muted small">بيمسح العميل وكل حركاته من دفترك.</p>
        <form method="post" action="/customers/${customer.id}/delete" class="inline">
          <button class="button danger" type="submit">امسح ${esc(customer.name)}</button>
        </form>
      </div>
    </section>`,
  });
}

export function privacyPage({ user }) {
  return layout({
    title: 'الخصوصية',
    user,
    body: `<section class="wrap section narrow-wide privacy">
      <h1 class="page-title">الخصوصية وحذف البيانات</h1>
      <p class="lead small">الصفحة دي بتوصف الموقع ده زي ما هو مكتوب في الكود، مش وعد عن أي نسخة تانية منه.</p>

      <h2>إيه اللي بيتخزن</h2>
      <ul>
        <li>حسابك: اسمك، اسم المحل، بريدك، وكلمة المرور محفوظة كـ hash بـ scrypt مع salt لكل مستخدم.</li>
        <li>دفترك: أسماء العملاء وأرقام تليفوناتهم لو كتبتها، والحركات (بضاعة أو دفع) والمبالغ والملاحظات.</li>
        <li>جلسة الدخول: كوكي واحد HttpOnly، وبيتقفل لما تعمل خروج.</li>
      </ul>

      <h2>مين بيشوف الدفتر</h2>
      <p>دفتر كل حساب منفصل تمامًا: أي حساب تاني مش بيقدر يفتح عملاءك ولا حركاتك، حتى لو عرف الرابط.</p>

      <h2>حذف بياناتك</h2>
      <p>من صفحة الدفتر تقدر تمسح أي عميل بكل حركاته، أو تمسح حسابك كله بكلمة المرور.</p>

      <h2>حاجات بره الكود</h2>
      <p>أي استضافة أو reverse proxy بيشغّل الموقع ممكن يسجّل الطلبات على مستوى السيرفر، وده بره الكود ده.</p>
    </section>`,
  });
}

export function notFoundPage({ user }) {
  return layout({
    title: 'مش موجود',
    user,
    body: `<section class="wrap section narrow">
      <h1 class="page-title">الصفحة مش موجودة</h1>
      <p class="muted">يمكن الرابط قديم أو العميل اتمسح. <a href="/dashboard">ارجع للدفتر</a>.</p>
    </section>`,
  });
}
