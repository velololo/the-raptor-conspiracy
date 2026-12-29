'use strict';

// UI strings and reusable assets, independent of the catalog records.
const statuses = Object.freeze({ released: 'Опубликован', soon: 'Скоро', development: 'В разработке' });
const mascots = Object.freeze({ released: 'images/mascots/released.webp', soon: 'images/mascots/soon.webp', development: 'images/mascots/development.webp', empty: 'images/mascots/empty.webp' });
const $ = selector => document.querySelector(selector);
const modal = $('#modal');
const modalBody = $('#modalBody');
let worlds = [], characters = [], homeScroll = 0, homeTile = null, returnFocus = null, galleryFocus = null;

// Dynamic values are text nodes, not HTML. Only local image paths and approved URLs are used.
function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = text;
  return node;
}
function append(parent, ...children) { parent.append(...children.filter(Boolean)); return parent; }
function button(className, text, callback) {
  const node = el('button', className, text); node.type = 'button'; node.addEventListener('click', callback); return node;
}
function imagePath(value) {
  return typeof value === 'string' && /^images\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g|avif)$/i.test(value) ? value : null;
}
function telegramUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.hostname !== 't.me' || u.username || u.password || u.port || !/^\/[A-Za-z0-9_]+\/[1-9]\d*\/?$/.test(u.pathname) || u.hash) return null;
    if (u.search && !/^\?comment=[1-9]\d*$/.test(u.search)) return null;
    return u.href;
  } catch { return null; }
}
function link(text, href, className = 'btn secondary') {
  const a = el('a', className, text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
}
function image(src, alt = '', className = '', fallback = mascots.development) {
  const img = el('img', className); img.alt = alt;
  let triedFallback = false;
  img.addEventListener('error', () => {
    if (!triedFallback && fallback && img.getAttribute('src') !== fallback) { triedFallback = true; img.src = fallback; }
    else { img.removeAttribute('src'); img.hidden = true; if (img.parentElement && !img.parentElement.querySelector('.image-error')) img.after(el('span', 'image-error notice', 'Изображение недоступно')); }
  });
  img.src = imagePath(src) || fallback || '';
  return img;
}
function text(value) { return typeof value === 'string' ? value.trim() : ''; }
function name(record) { return text(record.name) || 'Имя пока не раскрыто'; }
function sorted(records) { return [...records].sort((a,b) => (a.order ?? 1000) - (b.order ?? 1000)); }
function visible(record) { return record.visible !== false; }

// Validate at load time. Structural errors stop catalog rendering; optional invalid links never become buttons.
function validate(collections, entries) {
  if (!Array.isArray(collections) || !Array.isArray(entries)) throw new Error('В обоих файлах данных ожидается массив записей.');
  const ids = new Set(), collectionIds = new Set();
  function common(record, type) {
    if (!record || typeof record !== 'object' || Array.isArray(record) || typeof record.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.id)) throw new Error(`${type}: неверный или отсутствующий ID.`);
    if (ids.has(record.id)) throw new Error(`Повторяющийся ID: ${record.id}`);
    ids.add(record.id);
    if (record.visible !== undefined && typeof record.visible !== 'boolean') throw new Error(`${record.id}: visible должен быть true или false.`);
    if (record.order !== undefined && !Number.isFinite(record.order)) throw new Error(`${record.id}: order должен быть числом.`);
    for (const field of ['name','summary','description','placeholder','experience']) if (record[field] != null && typeof record[field] !== 'string') throw new Error(`${record.id}: ${field} должен быть текстом.`);
    for (const field of ['logo','banner','cover','detailCover']) if (record[field] != null && !imagePath(record[field])) console.warn(`${record.id}: неверный путь ${field}, используется заглушка.`);
  }
  for (const w of collections) {
    common(w, 'Коллекция'); collectionIds.add(w.id);
    if (!['world','series'].includes(w.kind) || !text(w.name) || !['Пополняется','В разработке','Скоро','Опубликован','Завершён'].includes(w.status)) throw new Error(`${w.id}: проверьте kind, name и статус коллекции.`);
  }
  for (const c of entries) {
    common(c, 'Персонаж');
    if (!Object.hasOwn(statuses,c.status)) throw new Error(`${c.id}: неизвестный статус.`);
    if (c.collectionId !== null && !collectionIds.has(c.collectionId)) throw new Error(`${c.id}: неизвестная коллекция ${c.collectionId}.`);
    if (c.gallery != null && (!Array.isArray(c.gallery) || c.gallery.some(g => !g || typeof g !== 'object' || !imagePath(g.src)))) throw new Error(`${c.id}: неверный формат галереи или путь изображения.`);
    if (c.links != null && (typeof c.links !== 'object' || Array.isArray(c.links))) throw new Error(`${c.id}: links должен быть объектом.`);
    for (const field of ['post','card']) if (c.links?.[field] != null && !telegramUrl(c.links[field])) console.warn(`${c.id}: ссылка ${field} проигнорирована.`);
  }
}
async function readJson(path) {
  const url = new URL(path, document.baseURI);
  url.searchParams.set('v', Date.now().toString());
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  try { return await response.json(); } catch { throw new Error(`${path}: ошибка синтаксиса JSON.`); }
}
function emptyState(message) { return append(el('div','empty'),image(mascots.empty,'Лежащий раптор','',null),el('p','',message)); }
function reportLoadError(error) {
  const target = $('#worldTiles');
  const errorBox = el('div','notice'); errorBox.setAttribute('role','alert');
  append(errorBox,el('h3','','Каталог не загрузился'),el('p','','Проверьте файлы данных и откройте сайт через локальный HTTP-сервер.'),el('p','error-detail',error.message),button('btn secondary','Повторить',loadCatalog));
  target.replaceChildren(errorBox);
}
async function loadCatalog() {
  try {
    const [collections,entries] = await Promise.all([readJson('data/worlds.json'),readJson('data/characters.json')]);
    validate(collections,entries); worlds = collections; characters = entries; renderHome();
  } catch (error) { reportLoadError(error); }
}

// Catalog tiles. Collection and character identity comes from the data, not array positions.
function tileArt(record, collection) {
  const src = imagePath(collection ? record.logo : record.cover);
  if (src) return append(el('div','art'),image(src,'',collection?'logo':''));
  if (record.status === 'development') return append(el('div','art'),image(mascots.development,'Раптор рисует','dev-art'));
  const label = el('span'); append(label,document.createTextNode('✧'),el('br'),document.createTextNode(text(record.placeholder) || name(record)));
  return append(el('div','art placeholder'),label);
}
function makeTile(record, collection, home = false) {
  const tile = button('tile','',() => {
    if (home) homeTile = tile;
    collection ? preview(record) : showCharacter(record);
  });
  tile.dataset.id = record.id;
  append(tile,tileArt(record,collection),el('h3','',name(record)),el('p','',collection || home ? text(record.summary) || statuses[record.status] || record.status : (record.demo ? 'Демонстрационная карточка' : statuses[record.status])));
  return tile;
}
function renderHome() {
  const entries = sorted([...worlds.filter(visible), ...characters.filter(c => visible(c) && c.collectionId === null)]);
  $('#worldTiles').replaceChildren(...(entries.length ? entries.map(r => makeTile(r,Boolean(r.kind),true)) : [emptyState('Здесь пока пусто.')]));
}

// Native dialog, with a geometrically centered SVG rather than a font-dependent ×.
function closeButton() {
  const b = button('close','',() => modal.close()); b.setAttribute('aria-label','Закрыть');
  const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS(ns,'path'); path.setAttribute('d','M6 6L18 18M18 6L6 18'); path.setAttribute('stroke','currentColor'); path.setAttribute('stroke-width','2.3'); path.setAttribute('stroke-linecap','round'); path.setAttribute('fill','none'); svg.append(path); b.append(svg); return b;
}
function showModal(...nodes) {
  returnFocus = document.activeElement; galleryFocus = null;
  const close = closeButton(); modalBody.replaceChildren(close,...nodes.filter(Boolean));
  if (!modal.open) modal.showModal(); document.body.style.overflow = 'hidden'; modal.scrollTop = 0; close.focus({preventScroll:true});
}
modal.addEventListener('close',() => {
  document.body.style.overflow = '';
  if (returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus({preventScroll:true});
});
modal.addEventListener('click',e => { if (e.target === modal) { const r=modal.getBoundingClientRect(); if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) modal.close(); } });
modal.addEventListener('cancel',e => { if ($('#large')?.classList.contains('on')) { e.preventDefault(); hideLarge(); } });
function detailTop(record, collection) {
  const src = collection ? imagePath(record.logo) : imagePath(record.detailCover) || imagePath(record.cover) || mascots.development;
  const title = el('h2','',name(record)); title.id = 'modalTitle';
  const info = append(el('div'),el('span','status',collection ? record.status : statuses[record.status]),title);
  const intro = !collection && (!record.demo || imagePath(record.banner)) && text(record.summary) ? record.summary : record.description;
  if (text(intro)) info.append(el('p','',intro));
  return append(el('div',`detail-top${src?'':' no-art'}`),src?image(src):null,info);
}
function preview(w) {
  const enter = button('btn','Перейти в раздел →',() => { modal.close(); openWorld(w); });
  showModal(detailTop(w,true),append(el('div','action'),enter));
}
function sectionTitle(label) { return append(el('div','section-title'),el('h2','',label)); }
function instantScroll(y) { window.scrollTo({top:y,left:0,behavior:'instant'}); }
function openWorld(w) {
  homeScroll = window.scrollY;
  const home = $('#home'), world = $('#world'); home.classList.add('hidden'); world.classList.remove('hidden');
  const back = button('back','',() => {
    world.classList.add('hidden'); home.classList.remove('hidden'); instantScroll(homeScroll); homeTile?.focus({preventScroll:true});
  }); back.id = 'back';
  const arrow = document.createElementNS('http://www.w3.org/2000/svg','svg');
  arrow.setAttribute('viewBox','0 0 24 24'); arrow.setAttribute('aria-hidden','true'); arrow.setAttribute('focusable','false');
  const line = document.createElementNS('http://www.w3.org/2000/svg','path');
  line.setAttribute('d','M20 12H4M10 6L4 12L10 18'); line.setAttribute('fill','none'); line.setAttribute('stroke','currentColor'); line.setAttribute('stroke-width','1.6'); line.setAttribute('stroke-linecap','round'); line.setAttribute('stroke-linejoin','round');
  arrow.append(line); back.append(arrow,el('span','','Все миры'));
  const heading = el('h1','',w.name);
  const top = append(el('div','world-top'),imagePath(w.banner || w.logo)?image(w.banner || w.logo,'','',null):null,append(el('div','wrap'),back,el('div','status',w.status),heading,text(w.description)?el('p','',w.description):null));
  const list = sorted(characters.filter(c=>visible(c)&&c.collectionId===w.id));
  const tiles = el('div','tiles'); tiles.id='charTiles';
  tiles.append(...(list.length?list.map(c=>makeTile(c,false)):[emptyState('В этом разделе пока нет персонажей.')]));
  const body = append(el('div','wrap world-body'),sectionTitle(w.kind==='series'?'Части проекта':'Персонажи'),list.some(c=>c.demo)?el('p','sample','В разделе есть демонстрационные карточки; их релизы не подтверждены.'):null,tiles,el('footer','','THE RAPTOR CONSPIRACY · Демонстрационная сборка v0.4.3'));
  world.replaceChildren(top,body); instantScroll(0); back.focus({preventScroll:true});
}
function action(c) {
  const messages = {released:['Получить карточку','Ссылка на файл в Telegram пока не добавлена.'],soon:['Скоро','Уже несу! Карточка готовится к релизу.'],development:['В разработке','Птица работает. Карточка пока недоступна.']};
  const [title,description] = messages[c.status];
  const card = c.status==='released' && !c.demo ? telegramUrl(c.links?.card) : null;
  const post = !c.demo ? telegramUrl(c.links?.post) : null;
  const info = append(el('div'),el('h3','',title),el('p','',card?'Карточка доступна в Telegram.':description));
  if (c.status==='released') {
    if (card) info.append(link('Получить файл ↗',card,'btn'));
    else { const b=el('button','btn secondary','Получить файл ↗'); b.type='button'; b.disabled=true; info.append(b); }
  }
  if (post) info.append(document.createTextNode(' '),link('Основной пост ↗',post));
  return append(el('div','action'),image(mascots[c.status]),info);
}
function optionalText(label,value) { if (!text(value)) return null; return append(el('section','detail-section'),el('h3','',label),el('p','',value)); }
function stringList(value) { return Array.isArray(value)?value.filter(v=>typeof v==='string'&&v.trim()).join(' · '):text(value); }
function technical(c) {
  const t=c.technical; if (!t || typeof t!=='object') return null;
  const fields=[['Версия',t.version],['Токены карточки',t.cardTokens],['Рекомендуемый контекст',t.recommendedContext],['Рекомендуемые модели',stringList(t.recommendedModels)],['Требования',stringList(t.requirements)],['Лорбук',t.lorebook]];
  const dl=el('dl'); for(const [label,value] of fields) if ((typeof value==='number'&&Number.isFinite(value))||text(value)) append(dl,el('dt','',label),el('dd','',String(value)));
  return dl.children.length?append(el('section','detail-section'),el('h3','','Технические сведения'),dl):null;
}
function hideLarge() { const large=$('#large'); if(large){large.classList.remove('on');galleryFocus?.focus({preventScroll:true});galleryFocus=null;} }
function gallery(c) {
  if (!c.gallery?.length) return null;
  const grid=el('div','gallery-grid'), large=el('div','large'); large.id='large';
  const zoom=el('img'); zoom.alt='Увеличенная иллюстрация';
  const unavailable=el('p','notice hidden','Изображение недоступно');
  zoom.addEventListener('error',()=>{zoom.classList.add('hidden');unavailable.classList.remove('hidden');});
  const close=button('back','Свернуть изображение ×',hideLarge); append(large,close,zoom,unavailable);
  for (const g of c.gallery) {
    const b=button('','',()=>{galleryFocus=b;zoom.classList.remove('hidden');unavailable.classList.add('hidden');zoom.src=g.src;zoom.alt=text(g.alt)||'Увеличенная иллюстрация';large.classList.add('on');close.focus({preventScroll:true});large.scrollIntoView({block:'nearest'});});
    b.setAttribute('aria-label',`Увеличить: ${text(g.alt)||'сюжетная иллюстрация'}`); b.append(image(g.src,text(g.alt)||'Сюжетная иллюстрация','',null));
    grid.append(append(el('figure'),b,text(g.caption)?el('figcaption','',g.caption):null));
  }
  return append(el('section','gallery'),el('h3','','Сюжетные иллюстрации'),grid,large);
}
function showCharacter(c) {
  const warning = [c.adult===true?'18+':null,stringList(c.warnings)].filter(Boolean).join(' · ');
  const banner = imagePath(c.banner) ? image(c.banner,'','character-banner',null) : null;
  const story = (!c.demo || banner) && text(c.summary) && text(c.description) ? optionalText('О персонаже',c.description) : null;
  showModal(banner,detailTop(c,false),story,optionalText('Особенности ролевого опыта',c.experience),optionalText('Предупреждения',warning),optionalText('Теги',stringList(c.tags)),technical(c),action(c),gallery(c),c.demo?el('p','sample','Демонстрационная запись. Реальный релиз не подтверждён.'):null);
}

loadCatalog();
