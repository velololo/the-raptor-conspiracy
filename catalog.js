const games = [
  ['GandM', 'Garden & Market', 'Выращивай урожай, разводи животных и торгуй в собственном магазине.', 'M16 29V15Q16 3 29 4Q29 17 16 17M16 22Q3 22 3 10Q16 10 16 22M7 29H25'],
  ['PotatoST', 'Potato', 'Чисти картошку, копи крахмал и автоматизируй производство.', 'M4 23C1 15 13 3 20 3C32 3 31 16 25 23S7 32 4 23ZM11 18l1 1M20 10l1 1M19 22l1 -1'],
  ['BottleSortST', 'Bottle Sort', 'Переливай жидкости между колбами, пока в каждой не останется один цвет.', 'M3 4H14M5 4V24a3.5 3.5 0 0 0 7 0V4M5 15H12M5 21H12M18 4H29M20 4V24a3.5 3.5 0 0 0 7 0V4M20 11H27M20 19H27'],
  ['SudokuST', 'Судоку', 'Выбери сложность, настрой поле под себя и заполни клетки без повторов.', 'M4 4H28V28H4ZM12 4V28M20 4V28M4 12H28M4 20H28M7 8H9M23 16H25M15 24H17'],
  ['Raptor-s-Card-Club', 'Raptor’s Card Club', 'Сыграй против компьютера в дурака, покер, блэкджек или очко.', 'M11 5H28V28H11ZM8 25L3 7L9 5M19.5 10L24 16L19.5 22L15 16Z']
];

function saveControl(card) {
  const button = document.createElement('button');
  button.className = 'download';
  button.textContent = 'Скачать сохранение';
  const note = document.createElement('small');
  note.className = 'save-note';
  note.role = 'status';
  card.append(button, note);
  function refresh() {
    try {
      button.disabled = !localStorage.getItem('raptor.gandm.save');
      note.textContent = button.disabled ? 'В этом браузере пока нет сохранения фермы.' :
        'Последнее автосохранение сайта. В игре выбери «Ещё → Настройки» для импорта.';
    } catch {
      button.disabled = true;
      note.textContent = 'Браузер заблокировал доступ к сохранениям.';
    }
  }
  refresh();
  window.addEventListener('pageshow', refresh);
  window.addEventListener('storage', refresh);
  button.onclick = () => {
    refresh();
    if (button.disabled) return;
    const raw = localStorage.getItem('raptor.gandm.save');
    const url = URL.createObjectURL(new Blob([raw], {type:'application/json'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'GandM-' + new Date().toISOString().slice(0,10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
}

for (const [repo, name, description, icon] of games) {
  const card = document.createElement('article');
  card.className = 'game';
  card.innerHTML = `<h3><svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${icon}"/></svg>${name}</h3>
    <p>${description}</p>
    <div class="game-actions"><a class="btn">Играть</a><button class="btn secondary">Установить в ST</button></div>
    <small role="status"></small>`;
  card.querySelector('a').href = ['GandM','PotatoST'].includes(repo)
    ? 'games/' + repo + '/index.html' : 'play.html?game=' + repo;
  const status = card.querySelector('small');
  const url = 'https://github.com/velololo/' + repo + '.git';
  card.querySelector('button').onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = 'Ссылка скопирована. Вставь её в окно установки расширения SillyTavern.';
    } catch {
      status.textContent = 'Скопируй ссылку для SillyTavern вручную — ' + url;
    }
  };
  if (repo === 'GandM') saveControl(card);
  document.getElementById('gameList').append(card);
}

// A direct link back from the game should reveal the catalog.
if (location.hash === '#games') document.getElementById('games').open = true;
const section = document.getElementById('games');
section.addEventListener('toggle', () => {
  history.replaceState({...history.state, gamesOpen:section.open}, '');
});
if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward' && history.state?.gamesOpen) {
  section.open = true;
}
