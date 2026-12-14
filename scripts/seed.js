// Adds a demo shop with three customers so the screenshots and a local run have
// something real to show. Refuses to touch a production database or one that
// already holds real data.
import { openDb, createUser, findUserByEmail, createCustomer, addEntry } from '../src/db.js';
import { hashPassword } from '../src/auth.js';
import { parseAmount } from '../src/ledger.js';

if (process.env.NODE_ENV === 'production') {
  console.error('seed: refusing to run with NODE_ENV=production.');
  process.exit(1);
}

const db = await openDb();
const email = 'demo@daftar.local';

let user = await findUserByEmail(db, email);
if (!user) {
  await createUser(db, {
    name: 'حساب تجريبي',
    shop: 'بقالة النور',
    email,
    passwordHash: hashPassword('demo12345'),
  });
  user = await findUserByEmail(db, email);
  console.log('created demo user');
}

const existing = (await db.execute({ sql: 'SELECT COUNT(*) AS total FROM customers WHERE user_id = ?', args: [user.id] })).rows[0];
if (Number(existing.total) > 0) {
  console.log('customers already present, nothing to seed');
  process.exit(0);
}

const people = [
  { name: 'أحمد عبد الله', phone: '01012345678', note: 'جار المحل', entries: [['debt', '300', 'بضاعة الأسبوع'], ['payment', '60', 'دفع جزئي']] },
  { name: 'محمود سيد', phone: '01198765432', note: '', entries: [['debt', '120.50', 'سجائر ومناديل']] },
  { name: 'سيد إبراهيم', phone: '', note: 'بيدفع كل جمعة', entries: [['debt', '200', ''], ['payment', '200', 'سدد الحساب']] },
];

for (const person of people) {
  const customerId = await createCustomer(db, user.id, {
    name: person.name,
    phone: person.phone,
    note: person.note,
  });
  for (const [kind, amount, note] of person.entries) {
    await addEntry(db, user.id, customerId, { kind, amount: parseAmount(amount), note });
  }
}

console.log('seeded', people.length, 'customers');
