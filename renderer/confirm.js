const $ = (id) => document.getElementById(id);
const { title, detail } = await window.deskling.confirmGet();
$('title').textContent = title;
$('detail').textContent = detail;
$('no').onclick = () => window.deskling.confirmAnswer(false);
$('yes').onclick = () => window.deskling.confirmAnswer(true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') $('no').click(); });
// The window can pop up while you type or click elsewhere, so Allow wakes up a moment later.
$('yes').disabled = true;
setTimeout(() => { $('yes').disabled = false; }, 900);
