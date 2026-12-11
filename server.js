const http = require('http');
const fs = require('fs');
const path = require('path');
const { analyze } = require('./lib/ai');
const { checkEvidence, validDate } = require('./lib/validate');
const { makeCalendar } = require('./lib/ics');
const store = require('./lib/store');

const staticFiles = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };
function json(response, value, status = 200) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}
async function readBody(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 9e6) throw Error('파일이 너무 큽니다.');
  }
  return JSON.parse(body);
}

async function route(request, response) {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (request.method === 'GET' && staticFiles[pathname]) {
    const [file, mime] = staticFiles[pathname];
    response.writeHead(200, { 'Content-Type': mime + '; charset=utf-8' });
    return response.end(fs.readFileSync(path.join(__dirname, 'public', file)));
  }
  if (request.method === 'GET' && pathname === '/api/tasks') return json(response, store.load());
  if (request.method === 'GET' && pathname === '/calendar.ics') {
    response.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="household.ics"' });
    return response.end(makeCalendar(store.load()));
  }
  if (request.method === 'POST' && pathname === '/api/analyze') {
    const result = await analyze(await readBody(request));
    store.save([...store.load(), ...result.tasks]);
    return json(response, result);
  }
  if (request.method === 'POST' && pathname === '/api/correct') {
    const input = await readBody(request);
    const tasks = store.load();
    const task = tasks.find(item => item.id === input.id);
    if (!task || task.status !== 'review') throw Error('수정할 항목을 찾을 수 없습니다.');
    const date = String(input.date || '');
    if (date && !validDate(date)) throw Error('올바른 날짜를 입력하세요.');
    const changed = ['date', 'date_evidence', 'amount', 'amount_evidence'].some(field => String(input[field] || '') !== String(task[field] || ''));
    if (!changed) throw Error('원문을 확인한 뒤 잘못된 값을 수정해 주세요.');
    task.date = date;
    task.date_evidence = String(input.date_evidence || '');
    task.amount = String(input.amount || '');
    task.amount_evidence = String(input.amount_evidence || '');
    Object.assign(task, checkEvidence(task, task.source_text || ''));
    // 직접 확인한 값은 확정할 수 있지만, 근거 없는 날짜는 공유나 캘린더에서 제외한다.
    task.user_corrected = true;
    store.save(tasks);
    return json(response, task);
  }
  if (request.method === 'POST' && pathname === '/api/status') {
    const input = await readBody(request);
    const tasks = store.load();
    const task = tasks.find(item => item.id === input.id);
    if (!task || !['review', 'confirmed', 'done'].includes(input.status)) throw Error('항목을 찾을 수 없습니다.');
    if (input.status === 'confirmed' && !task.user_corrected && ((task.date && !task.date_verified) || (task.amount && !task.amount_verified))) {
      throw Error('확인되지 않은 값을 직접 수정해 주세요.');
    }
    task.status = input.status;
    store.save(tasks);
    return json(response, task);
  }
  response.writeHead(404); response.end('Not found');
}

const port = Number(process.env.PORT) || 8765;
http.createServer((request, response) => route(request, response).catch(error => json(response, { error: error.message }, 400)))
  .listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
