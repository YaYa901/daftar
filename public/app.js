// Small page behaviour: copy the ready-made reminder message.
const copyButton = document.getElementById('copy-reminder');
if (copyButton) {
  const reminder = document.getElementById('reminder');
  const status = document.getElementById('copy-status');

  copyButton.addEventListener('click', async () => {
    const text = reminder.value;
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'اتنسخت.';
    } catch {
      reminder.removeAttribute('readonly');
      reminder.select();
      const copied = document.execCommand?.('copy');
      reminder.setAttribute('readonly', '');
      status.textContent = copied ? 'اتنسخت.' : 'المتصفح رفض النسخ، حدد النص وانسخه يدوي.';
    }
  });
}
