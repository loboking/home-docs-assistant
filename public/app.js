const $ = selector => document.querySelector(selector);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
let tasks = [];

function highlight(evidence, kind) {
  const pattern = kind === 'date' ? /(\d{4}\s*[년.\/-]\s*\d{1,2}\s*[월.\/-]\s*\d{1,2}\s*일?)/ : /([\d,]+\s*원)/;
  return String(evidence || '없음').split(pattern).map((part, index) => index % 2 ? `<strong>${escapeHtml(part)}</strong>` : escapeHtml(part)).join('');
}
function uncertain(task) {
  return !!((task.date && !task.date_verified) || (task.amount && !task.amount_verified));
}
function card(task) {
  const warning = uncertain(task);
  const canConfirm = !warning || task.user_corrected;
  return `<article class="card" data-id="${escapeHtml(task.id)}">
    <span class="tag">${task.status === 'review' ? '확인 대기' : task.status === 'confirmed' ? '확정' : '완료'}</span>
    ${warning ? '<span class="tag warn">확인 필요</span>' : ''}
    <h3>${escapeHtml(task.title)}</h3>
    <p>마감: ${escapeHtml(task.date || '없음')}　 금액: ${escapeHtml(task.amount || '없음')}</p>
    ${task.date ? `<div class="evidence">날짜 근거: ${highlight(task.date_evidence, 'date')}</div>` : ''}
    ${task.amount ? `<div class="evidence">금액 근거: ${highlight(task.amount_evidence, 'amount')}</div>` : ''}
    <p>준비물: ${escapeHtml(task.preparation || '없음')}</p>
    ${task.source_text ? `<details><summary>이 서류의 읽은 원문</summary><p class="source">${escapeHtml(task.source_text)}</p></details>` : ''}
    ${task.draft ? `<details><summary>문의 초안</summary><p>${escapeHtml(task.draft)}</p></details>` : ''}
    ${warning && task.status === 'review' ? `<details class="edit"><summary>직접 확인하고 수정하기</summary>
      <p>원문을 보고 날짜와 금액을 수정하세요. 근거를 찾지 못한 날짜는 공유·캘린더에 넣지 않습니다.</p>
      <label>날짜 <input type="date" name="date" value="${escapeHtml(task.date)}"></label>
      <label>날짜 근거 문장 <input type="text" name="date_evidence" value="${escapeHtml(task.date_evidence)}"></label>
      <label>금액 <input type="text" name="amount" value="${escapeHtml(task.amount)}"></label>
      <label>금액 근거 문장 <input type="text" name="amount_evidence" value="${escapeHtml(task.amount_evidence)}"></label>
      <button data-action="correct">직접 확인한 값 저장</button></details>` : ''}
    <div class="actions">
      ${task.status === 'review' ? `<button data-action="confirm" ${canConfirm ? '' : 'disabled'}>확인 후 확정</button>` : ''}
      ${task.status === 'confirmed' ? '<button data-action="parent">부모님께 보내기</button><button class="secondary" data-action="done">완료하기</button>' : ''}
      <button class="secondary" data-action="speak">읽어 주기</button>
    </div></article>`;
}
function render() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const end = new Date(today); end.setDate(end.getDate() + 7);
  const week = tasks.filter(task => task.status === 'confirmed' && task.date_verified && new Date(task.date + 'T00:00:00') >= today && new Date(task.date + 'T00:00:00') < end)
    .sort((a, b) => a.date.localeCompare(b.date));
  $('#week').innerHTML = week.length ? week.map(task => `<p><b>${escapeHtml(task.date)}</b> · ${escapeHtml(task.title)}</p>`).join('') : '<p class="muted">이번 주 확정된 일정이 없습니다.</p>';
  $('#tasks').innerHTML = tasks.length ? tasks.slice().reverse().map(card).join('') : '<div class="box muted">아직 정리한 서류가 없습니다.</div>';
}
async function refresh() { tasks = await (await fetch('/api/tasks')).json(); render(); }
async function post(url, data) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
function simpleMessage(task) {
  const date = task.date_verified ? `${task.date}까지 ` : '';
  const preparation = task.preparation ? `\n준비할 것: ${task.preparation}` : '';
  return `안녕하세요.\n${date}${task.title} 부탁드려요.${preparation}`;
}
$('#tasks').addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const container = button.closest('.card');
  const task = tasks.find(item => item.id === container.dataset.id);
  if (!task) return;
  try {
    if (button.dataset.action === 'confirm' || button.dataset.action === 'done') {
      await post('/api/status', { id: task.id, status: button.dataset.action === 'confirm' ? 'confirmed' : 'done' });
      await refresh();
    } else if (button.dataset.action === 'correct') {
      const data = { id: task.id };
      for (const field of ['date', 'date_evidence', 'amount', 'amount_evidence']) data[field] = container.querySelector(`[name="${field}"]`).value;
      await post('/api/correct', data); await refresh();
    } else if (button.dataset.action === 'parent') {
      $('#parent-text').textContent = simpleMessage(task); $('#parent').hidden = false;
      $('#copy-status').textContent = ''; $('#parent').scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (button.dataset.action === 'speak') {
      if (!('speechSynthesis' in window)) throw Error('이 브라우저는 음성 읽기를 지원하지 않습니다.');
      const utterance = new SpeechSynthesisUtterance(simpleMessage(task));
      utterance.lang = 'ko-KR'; window.speechSynthesis.cancel(); window.speechSynthesis.speak(utterance);
    }
  } catch (error) { alert(error.message); }
});
$('#close-parent').onclick = () => { $('#parent').hidden = true; };
$('#copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('#parent-text').textContent); $('#copy-status').textContent = '문자를 복사했습니다.'; }
  catch { $('#copy-status').textContent = '복사하지 못했습니다. 문자를 직접 선택해 복사해 주세요.'; }
};
$('#analyze').onclick = async () => {
  const text = $('#text').value.trim(); const file = $('#file').files[0];
  if (!text && !file) { $('#message').textContent = '텍스트나 사진을 넣어 주세요.'; return; }
  let image = '';
  if (file) image = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
  $('#analyze').disabled = true; $('#message').textContent = '서류를 읽고 근거를 확인하고 있습니다…';
  try {
    const result = await post('/api/analyze', { text, image });
    $('#source').textContent = result.source_text;
    $('#message').textContent = `${result.type}에서 ${result.tasks.length}개 항목을 찾았습니다.`;
    await refresh();
  } catch (error) { $('#message').textContent = '분석 실패: ' + error.message; }
  finally { $('#analyze').disabled = false; }
};
refresh();
