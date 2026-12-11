const test = require('node:test');
const assert = require('node:assert/strict');
const { validate, checkEvidence, validDate } = require('../lib/validate');
const { makeCalendar } = require('../lib/ics');

test('원문의 날짜와 금액만 근거로 인정', () => {
  const source = '납부 기한은 2026년 12월 17일입니다. 납부 금액은 128,400원입니다.';
  const task = { date: '2026-12-17', date_evidence: '납부 기한은 2026년 12월 17일입니다.', amount: '128,400원', amount_evidence: '납부 금액은 128,400원입니다.' };
  assert.deepEqual(checkEvidence(task, source), { date_verified: true, amount_verified: true });
  assert.equal(validate({ tasks: [task] }, source).tasks[0].date_verified, true);
});
test('원문에 없는 거짓 날짜 근거는 확인 필요', () => {
  const task = { date: '2026-12-18', date_evidence: '기한은 2026년 12월 18일입니다.' };
  assert.equal(checkEvidence(task, '기한은 2026년 12월 17일입니다.').date_verified, false);
  assert.equal(checkEvidence({ ...task, date: '2026-12-17' }, task.date_evidence).date_verified, false);
  assert.equal(validDate('2026-02-30'), false);
});
test('확정되고 근거가 있는 일정만 캘린더에 포함', () => {
  const base = { id: 'a', title: '관리비, 납부', date: '2026-12-17', date_evidence: '2026년 12월 17일', date_verified: true };
  const output = makeCalendar([{ ...base, status: 'confirmed' }, { ...base, id: 'b', status: 'review' }, { ...base, id: 'c', status: 'confirmed', date_verified: false }]);
  assert.match(output, /DTSTART;VALUE=DATE:20261217/);
  assert.match(output, /SUMMARY:관리비\\, 납부/);
  assert.equal((output.match(/BEGIN:VEVENT/g) || []).length, 1);
});
