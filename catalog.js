const icons = {
  "GandM": "M16 29V15Q16 3 29 4Q29 17 16 17M16 22Q3 22 3 10Q16 10 16 22M7 29H25",
  "PotatoST": "M4 23C1 15 13 3 20 3C32 3 31 16 25 23S7 32 4 23ZM11 18l1 1M20 10l1 1M19 22l1 -1",
  "BottleSortST": "M3 4H14M5 4V24a3.5 3.5 0 0 0 7 0V4M5 15H12M5 21H12M18 4H29M20 4V24a3.5 3.5 0 0 0 7 0V4M20 11H27M20 19H27",
  "SudokuST": "M4 4H28V28H4ZM12 4V28M20 4V28M4 12H28M4 20H28M7 8H9M23 16H25M15 24H17",
  "Raptor-s-Card-Club": "M11 5H28V28H11ZM8 25L3 7L9 5M19.5 10L24 16L19.5 22L15 16Z"
};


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

async function renderGames() {
  const list = document.getElementById('gameList');
  try {
    const url = new URL('data/games.json', document.baseURI);
    url.searchParams.set('v', Date.now().toString());
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw Error('HTTP '+response.status);
    const games = await response.json();
    if (!Array.isArray(games)) throw Error('Invalid game catalog');
    for (const {repo, name, description, visible, launch, st} of games.sort((a,b)=>(a.order??1000)-(b.order??1000))) {
      if (visible === false || typeof repo !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(repo)) continue;
      const icon = Object.hasOwn(icons,repo) ? icons[repo] : 'M11 5H21M5 11H27V24H5ZM9 17H15M12 14V20M21 16H23M23 20H25';
  const card = document.createElement('article');
  card.className = 'game';
  card.innerHTML = `<h3><svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${icon}"/></svg><span></span></h3>
    <p></p>
    <div class="game-actions"><a class="btn">Играть</a><button class="btn secondary">Установить в ST</button></div>
    <small role="status"></small>`;
  card.querySelector('h3 span').textContent = name || repo;
  card.querySelector('p').textContent = description || '';
  const play = card.querySelector('a');
  if (launch === 'index') play.href = 'games/' + repo + '/index.html';
  else if (launch === 'adapter' && ['BottleSortST','SudokuST','Raptor-s-Card-Club'].includes(repo)) play.href = 'play.html?game=' + repo;
  else play.remove();
  const status = card.querySelector('small');
  const url = 'https://github.com/velololo/' + repo + '.git';
  const install = card.querySelector('button');
  if (st === false) install.remove();
  install.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = 'Ссылка скопирована. Вставь её в окно установки расширения SillyTavern.';
    } catch {
      status.textContent = 'Скопируй ссылку для SillyTavern вручную — ' + url;
    }
  };
  if (repo === 'GandM' && launch === 'index') saveControl(card);
  list.append(card);
    }
    if (!list.children.length) list.textContent = 'Игры скоро появятся.';
  } catch (error) {
    console.error(error);
    list.textContent = 'Не удалось загрузить каталог игр. Попробуй обновить страницу.';
  }
}
renderGames();

// A direct link back from the game should reveal the catalog.
if (location.hash === '#games') document.getElementById('games').open = true;
const section = document.getElementById('games');
section.addEventListener('toggle', () => {
  history.replaceState({...history.state, gamesOpen:section.open}, '');
});
if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward' && history.state?.gamesOpen) {
  section.open = true;
}
