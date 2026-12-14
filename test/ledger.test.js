import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, formatMoney, balanceOf, reminderText, toLatinDigits } from '../src/ledger.js';

test('reads whole pounds', () => {
  assert.equal(parseAmount('240'), 24000);
});

test('reads pounds and piastres', () => {
  assert.equal(parseAmount('240.5'), 24050);
  assert.equal(parseAmount('240.50'), 24050);
});

test('reads Arabic-Indic digits', () => {
  assert.equal(parseAmount('١٢٠'), 12000);
  assert.equal(toLatinDigits('١٢٣'), '123');
});

test('ignores thousands separators and spaces', () => {
  assert.equal(parseAmount('1,250.75'), 125075);
  assert.equal(parseAmount(' 75 '), 7500);
});

test('rejects anything that is not a positive amount', () => {
  for (const bad of ['', '0', '-5', 'abc', '12.345', '١٢.٣٤٥', '1.2.3', null, undefined]) {
    assert.equal(parseAmount(bad), null, `expected null for ${bad}`);
  }
});

test('formats piastres as pounds', () => {
  assert.match(formatMoney(24000), /240\.00/);
  assert.match(formatMoney(5), /0\.05/);
});

test('balance is debts minus payments', () => {
  const entries = [
    { kind: 'debt', amount: 30000 },
    { kind: 'payment', amount: 6000 },
  ];
  assert.equal(balanceOf(entries), 24000);
  assert.equal(balanceOf([]), 0);
});

test('balance can go negative when the customer paid ahead', () => {
  assert.equal(balanceOf([{ kind: 'payment', amount: 5000 }]), -5000);
});

test('reminder names the amount and the shop', () => {
  const text = reminderText({ customerName: 'أحمد', shopName: 'بقالة النور', balance: 24000 });
  assert.match(text, /أحمد/);
  assert.match(text, /بقالة النور/);
  assert.match(text, /240\.00/);
});

test('reminder says settled when nothing is owed', () => {
  const text = reminderText({ customerName: 'أحمد', shopName: 'بقالة النور', balance: 0 });
  assert.match(text, /متسدد/);
});
