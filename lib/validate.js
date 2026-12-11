const crypto = require('crypto');

const compact = value => String(value || '').replace(/\s+/g, '');
const digits = value => String(value || '').replace(/\D/g, '');

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function checkEvidence(task, source) {
  const has = value => !!compact(value) && compact(source).includes(compact(value));
  const parts = String(task.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dateMatch = parts && new RegExp(`${+parts[1]}\\D+0?${+parts[2]}\\D+0?${+parts[3]}(?!\\d)`).test(task.date_evidence || '');
  const amountInEvidence = String(task.amount_evidence || '').match(/[\d,]+\s*원/)?.[0] || '';
  return {
    date_verified: !!(validDate(task.date || '') && has(task.date_evidence) && dateMatch),
    amount_verified: !!(digits(task.amount) && has(task.amount_evidence) && digits(task.amount) === digits(amountInEvidence)),
  };
}

function validate(result, original = '') {
  if (!result || !Array.isArray(result.tasks)) throw Error('AI 결과 형식이 올바르지 않습니다.');
  const source = original || String(result.source_text || '');
  const tasks = result.tasks.slice(0, 20).map(item => {
    const task = {
      id: crypto.randomUUID(), title: String(item.title || '내용 확인'),
      date: String(item.date || ''), date_evidence: String(item.date_evidence || ''),
      amount: String(item.amount || ''), amount_evidence: String(item.amount_evidence || ''),
      preparation: String(item.preparation || ''), draft: String(item.draft || ''),
      source_text: source, status: 'review',
    };
    return { ...task, ...checkEvidence(task, source) };
  });
  return { type: String(result.type || '서류'), source_text: source, tasks };
}

module.exports = { validate, checkEvidence, validDate };
