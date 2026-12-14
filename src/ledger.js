// Money handling for the ledger. Amounts are stored as whole piastres so no
// float rounding ever touches a balance.

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toLatinDigits(value) {
  return String(value ?? '').replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
}

/**
 * Read an amount the way a shopkeeper types it: "120", "120.5", "١٢٠",
 * "1,250.75". Returns whole piastres, or null when it is not a positive amount.
 */
export function parseAmount(input) {
  const cleaned = toLatinDigits(input).replace(/[,\s]/g, '').replace(/٫/g, '.');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [pounds, fraction = ''] = cleaned.split('.');
  const piastres = Number(pounds) * 100 + Number((fraction + '00').slice(0, 2));
  if (!Number.isSafeInteger(piastres) || piastres <= 0) return null;
  return piastres;
}

const money = new Intl.NumberFormat('ar-EG-u-nu-latn', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(piastres) {
  const value = Number(piastres) / 100;
  const sign = value < 0 ? '−' : '';
  return `${sign}${money.format(Math.abs(value))} ج.م`;
}

/** Signed balance: positive means the customer owes the shop. */
export function balanceOf(entries) {
  return entries.reduce(
    (total, entry) => total + (entry.kind === 'debt' ? Number(entry.amount) : -Number(entry.amount)),
    0
  );
}

/**
 * The reminder message a shopkeeper can send as-is. Kept plain and short, and
 * it never claims anything beyond the numbers in the ledger.
 */
export function reminderText({ customerName, shopName, balance }) {
  if (balance <= 0) {
    return `أهلاً ${customerName}، حسابك عند ${shopName} متسدد بالكامل. شكرًا ليك.`;
  }
  return `أهلاً ${customerName}، فاضل في حسابك عند ${shopName} مبلغ ${formatMoney(
    balance
  )}. لو في أي فرق في الأرقام قولّي وأنا أراجعه.`;
}
