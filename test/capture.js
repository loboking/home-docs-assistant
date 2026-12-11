// 가상 검증 데이터를 넣고 실제 화면을 촬영한 뒤 기존 데이터를 복원한다.
const fs = require('fs');
const { spawn } = require('child_process');
const path = require('path');
const root = path.resolve(__dirname, '..');
const db = path.join(root, 'data.json');
const backup = fs.existsSync(db) ? fs.readFileSync(db) : null;
const profile = path.join(root, '.capture-profile');
const source = '납부 기한은 2026년 12월 17일입니다. 납부 금액은 128,400원입니다.';
const good = { id: 'demo-good', title: '관리비 납부', date: '2026-12-17', date_evidence: '납부 기한은 2026년 12월 17일입니다.', date_verified: true, amount: '128,400원', amount_evidence: '납부 금액은 128,400원입니다.', amount_verified: true, preparation: '납부 고지서', source_text: source, status: 'review' };
const bad = { id: 'demo-bad', title: '가상 오류 예시: 날짜 확인', date: '2026-12-18', date_evidence: '납부 기한은 2026년 12월 18일입니다.', date_verified: false, amount: '', amount_evidence: '', amount_verified: false, preparation: '', source_text: source, status: 'review' };
let chrome;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function main() {
  fs.writeFileSync(db, '[]');
  chrome = spawn('google-chrome', ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=49201', '--remote-allow-origins=*', `--user-data-dir=${profile}`, '--window-size=1440,900', 'http://127.0.0.1:49193/'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 40; i++) {
    try { const pages = await (await fetch('http://127.0.0.1:49201/json')).json(); target = pages.find(page => page.type === 'page'); if (target) break; } catch {}
    await delay(250);
  }
  if (!target) throw Error('Chrome 연결 실패');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0; const pending = new Map();
  socket.onmessage = event => { const message = JSON.parse(event.data); if (message.id && pending.has(message.id)) { const { resolve, reject } = pending.get(message.id); pending.delete(message.id); message.error ? reject(Error(message.error.message)) : resolve(message.result); } };
  const call = (method, params = {}) => new Promise((resolve, reject) => { const next = ++id; pending.set(next, { resolve, reject }); socket.send(JSON.stringify({ id: next, method, params })); });
  const evaluate = expression => call('Runtime.evaluate', { expression, awaitPromise: true });
  const capture = async name => { await delay(350); const result = await call('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(root, 'screens', name), Buffer.from(result.data, 'base64')); };
  await call('Page.enable'); await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await call('Page.navigate', { url: 'http://127.0.0.1:49193/' }); await delay(600);
  await capture('2-01-start.png');
  fs.writeFileSync(db, JSON.stringify([good, bad]));
  await call('Page.reload'); await delay(600);
  await evaluate("document.querySelector('#tasks').scrollIntoView({block:'start'})");
  await capture('2-02-evidence.png');
  await fetch('http://127.0.0.1:49193/api/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: good.id, status: 'confirmed' }) });
  await call('Page.reload'); await delay(600);
  await capture('2-03-week.png');
  await evaluate("document.querySelector('[data-id=demo-good] [data-action=parent]').click()"); await delay(500);
  await capture('2-04-parent.png');
  const speak = await evaluate("window.__spoken = ''; speechSynthesis.speak = u => window.__spoken = u.text; document.querySelector('[data-id=demo-good] [data-action=speak]').click(); window.__spoken");
  if (!speak.result.value.includes('2026-12-17')) throw Error('읽기 버튼 검증 실패');
  const blocked = await fetch('http://127.0.0.1:49193/api/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: bad.id, status: 'confirmed' }) });
  if (blocked.status !== 400) throw Error('거짓 근거가 확정됨');
  const corrected = await fetch('http://127.0.0.1:49193/api/correct', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: bad.id, date: '2026-12-19', date_evidence: '', amount: '', amount_evidence: '' }) });
  if (!corrected.ok) throw Error('직접 수정 실패');
  const confirmed = await fetch('http://127.0.0.1:49193/api/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: bad.id, status: 'confirmed' }) });
  if (!confirmed.ok) throw Error('직접 수정 후 확정 실패');
  const calendar = await (await fetch('http://127.0.0.1:49193/calendar.ics')).text();
  if (calendar.includes('20261219')) throw Error('근거 없는 날짜가 캘린더에 포함됨');
  await call('Page.reload'); await delay(600);
  const parent = await evaluate("document.querySelector('[data-id=demo-bad] [data-action=parent]').click(); document.querySelector('#parent-text').textContent");
  if (parent.result.value.includes('2026-12-19')) throw Error('근거 없는 날짜가 부모님 문자에 포함됨');
  console.log('거짓 근거 차단, 직접 수정·확정, 날짜 제외, 음성 호출 확인');
  socket.close();
}
main().then(() => console.log('화면 4장 저장')).catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  if (backup) fs.writeFileSync(db, backup); else fs.rmSync(db, { force: true });
  if (chrome) chrome.kill();
  fs.rmSync(profile, { recursive: true, force: true });
});
