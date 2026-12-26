'use strict';
(() => {
const REPO='velololo/the-raptor-conspiracy', BRANCH='main', API='https://api.github.com/repos/'+REPO;
const $=id=>document.getElementById(id), demo=globalThis.RAPTOR_ADMIN_DEMO || null;
const WSTATUS=['Пополняется','В разработке','Скоро','Опубликован','Завершён'];
const CSTATUS={development:'В разработке',soon:'Скоро',released:'Опубликован'};
let data=null, baseline=null, head=null, selected=null, staged=new Map(), renderedImages=new Map(), busy=false, loading=false, imageJobs=0;
const clone=x=>JSON.parse(JSON.stringify(x));
function e(tag,txt,cls){const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;}
function btn(txt,fn,cls){let n=e('button',txt,cls);n.type='button';n.onclick=fn;return n;}
function status(txt,error=false){$('status').textContent=txt;$('status').classList.toggle('error',error);}
function dirty(){return !!data&&JSON.stringify(data)!==JSON.stringify(baseline);}
function sync(){const changed=dirty();$('draftStatus').textContent=demo?'Демонстрационный режим: можно редактировать и загружать изображения, публикация отключена.':changed?'Есть неопубликованные изменения. Не закрывай вкладку до публикации.':'Изменений нет. Данные загружены из GitHub.';$('openPublish').disabled=demo||!changed||busy||loading||imageJobs>0;$('reload').disabled=busy||loading||imageJobs>0;$('backup').disabled=!data||busy;$('newWorld').disabled=$('newCharacter').disabled=$('newGame').disabled=!data||busy||loading||imageJobs>0;$('remove').disabled=busy||loading||imageJobs>0;}
function current(){return selected&&data?.[selected.type]?.find(x=>x.id===selected.id);}
async function api(path,token='',method='GET',body){const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};if(token)headers.Authorization='Bearer '+token;if(body)headers['Content-Type']='application/json';const r=await fetch(path.startsWith('https://api.github.com/')?path:API+path,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});let j=await r.json().catch(()=>({}));if(!r.ok)throw Error('GitHub: HTTP '+r.status+' — '+(typeof j.message==='string'?j.message.slice(0,220):'запрос отклонён'));return j;}
const decode=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
async function readHead(token=''){return (await api('/git/ref/heads/'+BRANCH,token)).object.sha;}
async function load(){if(busy||loading||imageJobs)return;if(dirty()&&!confirm('Отменить все неопубликованные изменения?'))return;loading=true;sync();status('Загрузка актуального каталога…');try{let next,newHead=null;if(demo){next=clone(demo.data);next.games??=[];}else{newHead=await readHead();let fs=await Promise.all(['worlds','characters','games'].map(n=>api('/contents/data/'+n+'.json?ref='+newHead)));next={worlds:JSON.parse(decode(fs[0].content)),characters:JSON.parse(decode(fs[1].content)),games:JSON.parse(decode(fs[2].content))};}validate(next);data=next;head=newHead;baseline=clone(next);for(const v of renderedImages.values())URL.revokeObjectURL(v);renderedImages.clear();staged.clear();selected=null;refreshFilter();renderLists();renderEditor();status(demo?'Локальная демонстрация редактора · Сиф уже в каталоге.':'Каталог загружен из ветки main.');}catch(err){status(err.message,true);}finally{loading=false;sync();}}
function refreshFilter(){let old=$('filter').options.length?$('filter').value:'*';$('filter').replaceChildren();for(const [v,t] of [['*','Все'],['','Самостоятельные'],...data.worlds.map(w=>[w.id,w.name])]){let o=e('option',t);o.value=v;$('filter').append(o);}if([...$('filter').options].some(o=>o.value===old))$('filter').value=old;else $('filter').value='*';}
function renderLists(){if(!data)return;const filter=$('filter').value;for(const [type,container] of [['worlds','worldList'],['characters','characterList'],['games','gameList']]){$(container).replaceChildren();let items=[...data[type]].sort((a,b)=>(a.order??1000)-(b.order??1000));if(type==='characters'&&filter!=='*')items=items.filter(c=>(c.collectionId||'')===filter);for(const r of items){let b=btn(r.name||'Без имени',()=>{selected={type,id:r.id};renderLists();renderEditor();});b.append(e('small',(type==='games'?(r.sha?(r.launch==='none'?'Только ST':'На сайте · '+r.sha.slice(0,7)):'Не подключена'):type==='worlds'?r.status:CSTATUS[r.status])+(r.demo?' · демонстрационная':'')+(r.visible===false?' · скрыта':'')));b.setAttribute('aria-current',String(selected?.type===type&&selected.id===r.id));$(container).append(b);}}}
function changed(list=false){if(list){refreshFilter();renderLists();}renderPreview();sync();}
function field(parent,title,value,fn,opts={}){let l=e('label',title),n;if(opts.options){n=e('select');for(const [v,t] of opts.options){let o=e('option',t);o.value=v;n.append(o);}n.value=value??'';}else if(opts.multiline){n=e('textarea');if(opts.long)n.className='long';n.value=value??'';}else{n=e('input');n.type=opts.type||'text';n.value=value??'';if(opts.placeholder)n.placeholder=opts.placeholder;}n.addEventListener(opts.options?'change':'input',()=>{fn(n.value);changed(opts.list);});l.append(n);parent.append(l);return n;}
function check(parent,title,value,fn){let l=e('label',null,'check'),n=e('input');n.type='checkbox';n.checked=!!value;n.onchange=()=>{fn(n.checked);changed(true);};l.append(n,document.createTextNode(title));parent.append(l);}
function group(parent,title){let f=e('fieldset');f.append(e('legend',title));parent.append(f);return f;}
const imagePath=s=>typeof s==='string'&&/^images\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:webp|png|jpe?g|avif)$/i.test(s);
function srcFor(path){if(!imagePath(path))return '';return renderedImages.get(path)||demo?.images?.[path]||'../'+path;}
function photo(path,cls='',alt=''){let i=e('img');i.className=cls;i.alt=alt;i.src=srcFor(path);return i;}
async function prepareImage(file){if(!file||file.size>25*1024*1024)throw Error('Изображение должно быть не больше 25 МБ.');const buf=await file.arrayBuffer(),a=new Uint8Array(buf);const png=a[0]===137&&a[1]===80&&a[2]===78&&a[3]===71;const jpg=a[0]===255&&a[1]===216;const webp=String.fromCharCode(...a.slice(0,4))==='RIFF'&&String.fromCharCode(...a.slice(8,12))==='WEBP';if(!png&&!jpg&&!webp)throw Error('Поддерживаются PNG, JPEG и WebP.');let obj=URL.createObjectURL(new Blob([buf],{type:png?'image/png':jpg?'image/jpeg':'image/webp'}));try{let im=new Image();im.src=obj;await im.decode();if(im.naturalWidth*im.naturalHeight>50000000)throw Error('Слишком большое разрешение.');const scale=Math.min(1,2400/Math.max(im.naturalWidth,im.naturalHeight));let cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(im.naturalWidth*scale));cv.height=Math.max(1,Math.round(im.naturalHeight*scale));cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);let blob=await new Promise(resolve=>cv.toBlob(resolve,'image/webp',.88));if(!blob||blob.type!=='image/webp')throw Error('Браузер не поддерживает сохранение WebP.');return blob;}finally{URL.revokeObjectURL(obj);}}
function uploader(parent,label,dir,apply){let l=e('label',label),n=e('input');n.type='file';n.accept='.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';n.onchange=async()=>{if(!n.files[0]||busy)return;imageJobs++;sync();n.disabled=true;const record=current();try{let blob=await prepareImage(n.files[0]);let random=Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');let path='images/'+dir+'/'+record.id+'-'+random+'.webp';staged.set(path,blob);renderedImages.set(path,URL.createObjectURL(blob));apply(path);status('Изображение подготовлено: '+Math.round(blob.size/1024)+' КБ, WebP без исходных метаданных.');if(current()===record)renderEditor();else changed();}catch(err){status(err.message,true);}finally{imageJobs--;n.disabled=false;sync();}};l.append(n);parent.append(l);}
function imageSlot(parent,r,key,label,dir){let box=e('div',null,'image-slot');box.append(e('strong',label));if(r[key]){box.append(photo(r[key]),btn('Убрать изображение',()=>{r[key]=null;renderEditor();sync();}));}uploader(box,r[key]?'Заменить файл':'Загрузить файл',dir,p=>r[key]=p);let paths=new Set();for(const item of [...data.worlds,...data.characters]){for(const k of ['cover','banner','logo'])if(imagePath(item[k]))paths.add(item[k]);for(const g of item.gallery||[])if(imagePath(g.src))paths.add(g.src);}paths.delete(r[key]);if(paths.size){let l=e('label','Или использовать существующий арт'),sel=e('select');let first=e('option','Выбери изображение');first.value='';sel.append(first);for(const path of [...paths].sort()){let o=e('option',path.replace('images/',''));o.value=path;sel.append(o);}sel.onchange=()=>{if(sel.value){r[key]=sel.value;renderEditor();sync();}};l.append(sel);box.append(l);}parent.append(box);}
const ADAPTERS = {
  BottleSortST:'src/ui/game-view.js',
  SudokuST:'src/ui/app.js',
  'Raptor-s-Card-Club':'club.js'
};
const repoName = /^([A-Za-z0-9][A-Za-z0-9._-]{0,80})$/;
function parseGameRepo(value) {
  let n=value.trim();
  if (/^https:\/\//i.test(n)) {
    const u=new URL(n);
    const m=/^\/velololo\/([^/]+)\/?$/i.exec(u.pathname);
    if(u.hostname!=='github.com'||u.protocol!=='https:'||u.port||u.username||u.password||u.search||u.hash||!m)throw Error('Нужна ссылка на публичный репозиторий velololo на GitHub.');
    n=m[1].replace(/\.git$/i,'');
  }
  if(!repoName.test(n)||n.toLowerCase()===REPO.split('/')[1])throw Error('Укажи название игрового репозитория или полную ссылку на него.');
  return n;
}
async function connectGame(r, value, control) {
  if(busy||loading||imageJobs)return;
  imageJobs++;sync();control.disabled=true;
  try {
    const repo=parseGameRepo(value), base='https://api.github.com/repos/velololo/'+encodeURIComponent(repo);
    const meta=await api(base);
    if(meta.private||meta.owner?.login?.toLowerCase()!=='velololo'||!repoName.test(meta.name)||meta.name.toLowerCase()===REPO.split('/')[1])throw Error('Можно подключить только публичный игровой репозиторий velololo.');
    if(data.games.some(g=>g!==r&&g.repo.toLowerCase()===meta.name.toLowerCase()))throw Error('Этот репозиторий уже подключён.');
    const ref=await api(base+'/git/ref/heads/'+encodeURIComponent(meta.default_branch));
    const sha=ref.object.sha;
    const entries=await api(base+'/contents?ref='+sha);
    if(!Array.isArray(entries))throw Error('Не удалось прочитать файлы репозитория.');
    const isFile=entries.some(x=>x.type==='file'&&x.name==='index.html');
    const st=entries.some(x=>x.type==='file'&&x.name==='manifest.json');
    let launch=isFile?'index':'none';
    if(!isFile&&Object.hasOwn(ADAPTERS,meta.name)){
      const entry=await api(base+'/contents/'+ADAPTERS[meta.name]+'?ref='+sha);
      if(entry.type==='file')launch='adapter';
    }
    if(launch==='none'&&!st)throw Error('В репозитории нет корневого index.html или manifest.json. Добавь браузерную версию или расширение ST.');
    r.repo=meta.name;r.sha=sha;r.launch=launch;r.st=st;
    if(r.name==='Новая игра')r.name=meta.name;
    renderLists();
    if(current()===r)renderEditor();
    status(launch==='none'?'Репозиторий подключён. Пока доступна только установка в ST.':'Подключена версия '+sha.slice(0,7)+'. Опубликуй изменения, чтобы обновить игру на сайте.');
  }catch(err){status(err.message,true);}
  finally{imageJobs--;control.disabled=false;sync();}
}
function renderGameEditor(r,p){
  $('editorTitle').textContent='Редактирование игры';
  field(p,'Название',r.name,v=>r.name=v,{list:true});
  field(p,'Краткое описание',r.description,v=>r.description=v,{multiline:true});
  field(p,'Порядок (меньше = выше)',r.order??1000,v=>r.order=v===''?1000:Number(v),{type:'number',list:true});
  check(p,'Показывать в каталоге',r.visible!==false,v=>r.visible=v);
  let link=group(p,'Репозиторий GitHub');
  const label=e('label','Ссылка на свой игровой репозиторий'), input=e('input');
  input.value=r.repo?'https://github.com/velololo/'+r.repo:'';
  input.placeholder='https://github.com/velololo/Название';
  label.append(input);link.append(label);
  const connect=btn(r.sha?'Подключить / обновить версию':'Подключить репозиторий',()=>connectGame(r,input.value,connect),'primary');
  link.append(connect);
  if(r.sha)link.append(e('p','Подключено: '+r.repo+' · '+r.sha.slice(0,7), 'hint'));
  link.append(e('p','Для новой игры нужен самостоятельный index.html в корне репозитория. При наличии manifest.json появится кнопка установки в ST. Проверь игру после публикации.','hint'));
  if(r.launch==='none'&&r.sha)link.append(e('p','Браузерная версия пока отсутствует.','hint'));
}
function renderGamePreview(r,p){
  p.append(e('h2',r.name||'Новая игра'),e('p',r.description||'','description'));
  if(r.launch!=='none'&&r.sha)p.append(e('p','Играть','tag'));
  if(r.st&&r.sha)p.append(e('p','Установить в ST','tag'));
  if(r.visible===false)p.append(e('p','Скрыто в каталоге','tag'));
}
function validateGames(games){
  if(!Array.isArray(games))throw Error('Неверная структура каталога игр.');
  const ids=new Set(),repos=new Set();
  for(const g of games){
    if(typeof g.id!=='string'||!g.id||ids.has(g.id)||typeof g.name!=='string'||!g.name.trim()||typeof g.description!=='string'||!Number.isFinite(g.order))throw Error('Проверь название, описание и порядок игры.');
    if(typeof g.repo!=='string'||!repoName.test(g.repo)||g.repo.toLowerCase()===REPO.split('/')[1]||repos.has(g.repo.toLowerCase())||!(/^[a-f0-9]{40}$/.test(g.sha)))throw Error('Подключи игровой репозиторий: '+g.name);
    if(!['index','adapter','none'].includes(g.launch)||(g.launch==='adapter'&&!Object.hasOwn(ADAPTERS,g.repo))||typeof g.st!=='boolean'||(g.launch==='none'&&!g.st))throw Error('Проверка запуска игры не пройдена: '+g.name);
    ids.add(g.id);repos.add(g.repo.toLowerCase());
  }
}
function gameTreeChanges(){
  const before=new Map(baseline.games.map(g=>[g.repo,g.sha]));
  const after=new Map(data.games.map(g=>[g.repo,g.sha]));
  const tree=[];
  for(const [repo,sha] of after)
    if(before.get(repo)!==sha)tree.push({path:'games/'+repo,mode:'160000',type:'commit',sha});
  for(const repo of before.keys())
    if(!after.has(repo))tree.push({path:'games/'+repo,mode:'160000',type:'commit',sha:null});
  if([...after.keys()].sort().join('\n')!==[...before.keys()].sort().join('\n')){
    const content=[...after.keys()].sort().map(repo=>'[submodule "'+repo+'"]\n\tpath = games/'+repo+'\n\turl = https://github.com/velololo/'+repo+'.git\n').join('');
    tree.push({path:'.gitmodules',type:'blob',mode:'100644',content});
  }
  return tree;
}
function renderEditor(){let r=current(),p=$('fields');p.replaceChildren();$('remove').hidden=!r;if(!r){$('editorTitle').textContent='Выбери запись';p.append(e('p','Выбери мир, персонажа или игру либо создай новую запись.'));renderPreview();sync();return;}if(selected.type==='games'){renderGameEditor(r,p);renderPreview();sync();return;}let w=selected.type==='worlds';$('editorTitle').textContent=w?'Редактирование мира':'Редактирование персонажа';p.append(e('small','ID: '+r.id));field(p,'Название / имя',r.name,v=>r.name=v,{list:true});if(w){field(p,'Тип',r.kind,v=>r.kind=v,{options:[['world','Мир'],['series','Серия']]});field(p,'Статус',r.status,v=>r.status=v,{options:WSTATUS.map(v=>[v,v]),list:true});}else{field(p,'Мир / серия',r.collectionId,v=>r.collectionId=v||null,{options:[['','Самостоятельная работа'],...data.worlds.map(w=>[w.id,w.name])],list:true});field(p,'Статус',r.status,v=>r.status=v,{options:Object.entries(CSTATUS),list:true});check(p,'Демонстрационная карточка (ссылки выключены)',r.demo,v=>r.demo=v);}field(p,'Порядок (меньше = выше)',r.order??1000,v=>r.order=v===''?1000:Number(v),{type:'number',list:true});check(p,'Показывать в каталоге (это не приватность)',r.visible!==false,v=>r.visible=v);field(p,'Краткая аннотация',r.summary,v=>r.summary=v,{multiline:true});field(p,'Полное описание',r.description,v=>r.description=v,{multiline:true,long:true});let images=group(p,'Изображения');if(w){imageSlot(images,r,'logo','Эмблема','worlds');imageSlot(images,r,'banner','Баннер раздела','banners');}else{imageSlot(images,r,'cover','Обложка','covers');imageSlot(images,r,'banner','Баннер карточки (необязательно)','banners');let g=group(p,'Сюжетные иллюстрации');(r.gallery||[]).forEach((item,i)=>{let b=e('div',null,'gallery-item');b.append(photo(item.src,'',item.alt||''));field(b,'Альтернативный текст',item.alt,v=>item.alt=v);field(b,'Подпись',item.caption,v=>item.caption=v);let row=e('div',null,'row');if(i>0)row.append(btn('↑ Выше',()=>{[r.gallery[i-1],r.gallery[i]]=[r.gallery[i],r.gallery[i-1]];renderEditor();sync();}));if(i<r.gallery.length-1)row.append(btn('↓ Ниже',()=>{[r.gallery[i+1],r.gallery[i]]=[r.gallery[i],r.gallery[i+1]];renderEditor();sync();}));row.append(btn('Убрать',()=>{r.gallery.splice(i,1);renderEditor();sync();}));b.append(row);g.append(b);});uploader(g,'Добавить иллюстрацию','galleries',path=>{r.gallery??=[];r.gallery.push({src:path,alt:''});});let extra=group(p,'Сведения о персонаже');field(extra,'Ролевой опыт',r.experience,v=>r.experience=v,{multiline:true});const list=v=>Array.isArray(v)?v.join('\n'):v||'';const parse=v=>v.split('\n').map(s=>s.trim()).filter(Boolean);field(extra,'Теги (по одному на строку)',list(r.tags),v=>r.tags=parse(v),{multiline:true});check(extra,'18+',r.adult,v=>r.adult=v);field(extra,'Предупреждения (по одному на строку)',list(r.warnings),v=>r.warnings=parse(v),{multiline:true});let tech=group(p,'Технические сведения');for(const [key,title] of [['version','Версия'],['cardTokens','Токены карточки'],['recommendedContext','Рекомендуемый контекст'],['recommendedModels','Рекомендуемые модели'],['requirements','Требования'],['lorebook','Лорбук']])field(tech,title,list(r.technical?.[key])||String(r.technical?.[key]??''),v=>{r.technical??={};r.technical[key]=['recommendedModels','requirements'].includes(key)?parse(v):v;},{multiline:['recommendedModels','requirements'].includes(key)});let links=group(p,'Публикация');for(const [key,title] of [['post','Ссылка на пост Telegram'],['card','Ссылка на карточку Telegram']])field(links,title,r.links?.[key],v=>{r.links??={};r.links[key]=v.trim()||null;},{placeholder:'https://t.me/...'});}
renderPreview();sync();}
function renderPreview(){let p=$('preview'),r=current();p.replaceChildren();if(!r){p.append(e('p','Здесь будет предпросмотр выбранной записи.'));return;}if(selected.type==='games'){renderGamePreview(r,p);return;}let w=selected.type==='worlds';if(r.banner)p.append(photo(r.banner,'banner'));p.append(e('p',w?r.status:CSTATUS[r.status],'tag'),e('h2',r.name||'Имя пока не раскрыто'));if(w?r.logo:r.cover)p.append(photo(w?r.logo:r.cover,'cover'));if(r.summary)p.append(e('p',r.summary));if(r.description)p.append(e('p',r.description,'description'));if(r.experience)p.append(e('h3','Ролевой опыт'),e('p',r.experience,'description'));if(!w){for(const [title,value] of [['Предупреждения',[r.adult?'18+':null,...(Array.isArray(r.warnings)?r.warnings:[r.warnings])].filter(Boolean).join(' · ')],['Теги',Array.isArray(r.tags)?r.tags.join(' · '):r.tags],['Технические сведения',Object.entries(r.technical||{}).filter(([,v])=>v).map(([k,v])=>({version:'Версия',cardTokens:'Токены карточки',recommendedContext:'Контекст',recommendedModels:'Модели',requirements:'Требования',lorebook:'Лорбук'}[k]||k)+': '+v).join('\n')],['Ссылки',Object.values(r.links||{}).filter(Boolean).join('\n')]])if(value)p.append(e('h3',title),e('p',value,'description'));}if(!w&&r.gallery?.length){p.append(e('h3','Сюжетные иллюстрации'));let g=e('div',null,'gallery');for(const i of r.gallery){let b=e('div');b.append(photo(i.src,'',i.alt||''));if(i.caption)b.append(e('small',i.caption));g.append(b);}p.append(g);}if(r.visible===false)p.append(e('p','Скрыто в публичном каталоге (файлы доступны).','tag'));if(r.demo)p.append(e('p','Демонстрационная запись','tag'));}
function add(type){if(!data||busy)return;let id=(type==='games'?'game':type==='worlds'?'world':'character')+'-'+Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,'0')).join('');let record=type==='games'?{id,name:'Новая игра',repo:'',description:'',order:(Math.max(0,...data.games.map(g=>g.order??1000))+10),visible:true,sha:null,launch:'none',st:true}:type==='worlds'?{id,name:'Новый мир',kind:'world',status:'В разработке',summary:'',description:'',logo:null,banner:null,theme:'default',order:1000}:{id,name:'Новый персонаж',collectionId:$('filter').value==='*'?null:$('filter').value||null,status:'development',summary:'',description:'',cover:null,gallery:[],order:1000,demo:false,links:{post:null,card:null}};data[type].push(record);selected={type,id};refreshFilter();renderLists();renderEditor();}
function remove(){let r=current();if(!r)return;if(selected.type==='worlds'&&data.characters.some(c=>c.collectionId===r.id)){status('Сначала перемести персонажей из этого мира или удали их записи.',true);return;}if(!confirm('Удалить запись «'+r.name+'»? Файлы изображений останутся в репозитории.'))return;data[selected.type]=data[selected.type].filter(x=>x.id!==r.id);selected=null;refreshFilter();renderLists();renderEditor();}
function validTelegram(s){if(!s)return true;try{let u=new URL(s);return u.protocol==='https:'&&u.hostname==='t.me'&&!u.username&&!u.password&&!u.port&&!u.hash&&/^\/[A-Za-z0-9_]+\/[1-9]\d*\/?$/.test(u.pathname)&&(!u.search||/^\?comment=[1-9]\d*$/.test(u.search));}catch{return false;}}
function validate(d){validateGames(d.games);if(!Array.isArray(d.worlds)||!Array.isArray(d.characters))throw Error('Неверная структура каталога.');let ids=new Set(),ws=new Set(d.worlds.map(w=>w.id));for(let r of [...d.worlds,...d.characters]){if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.id)||ids.has(r.id))throw Error('Неверный или повторяющийся ID: '+r.id);ids.add(r.id);if(r.order!=null&&!Number.isFinite(r.order))throw Error('Неверный порядок: '+r.id);for(let key of ['cover','banner','logo'])if(r[key]&&!imagePath(r[key]))throw Error('Неверный путь к изображению: '+r.id);if(d.worlds.includes(r)){if(!r.name?.trim()||!WSTATUS.includes(r.status)||!['world','series'].includes(r.kind))throw Error('Проверь название и статус мира: '+r.id);}else{if(!Object.hasOwn(CSTATUS,r.status)||r.collectionId!==null&&!ws.has(r.collectionId))throw Error('Неверный статус или мир: '+r.id);if(r.gallery&&(!Array.isArray(r.gallery)||r.gallery.some(g=>!imagePath(g.src))))throw Error('Неверная галерея: '+r.id);if(!validTelegram(r.links?.post)||!validTelegram(r.links?.card))throw Error('Проверь ссылки Telegram: '+(r.name||r.id));}}}
function referenced(){let set=new Set();for(let r of [...data.worlds,...data.characters]){for(let k of ['cover','banner','logo'])if(r[k])set.add(r[k]);for(let g of r.gallery||[])set.add(g.src);}return [...staged].filter(([p])=>set.has(p));}
function backup(){let blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),u=URL.createObjectURL(blob),a=e('a');a.href=u;a.download='raptor-catalog-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);status('Резервная копия данных подготовлена. Новые изображения в неё не входят.');}
function openPublish(){try{validate(data);$('publishSummary').textContent='В публикацию войдут три файла каталога, подключения игр и '+referenced().length+' новых изображений, одним коммитом. Удалённые из карточек изображения не удаляются из истории GitHub.';$('publishStatus').textContent='';$('token').value='';$('publish').showModal();}catch(err){status(err.message,true);}}
async function base64(blob){let a=new Uint8Array(await blob.arrayBuffer()),s='';for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode(...a.subarray(i,i+0x8000));return btoa(s);}
async function publish(){if(demo||busy||imageJobs||!dirty())return;let token=$('token').value.trim();$('token').value='';if(!token.startsWith('github_pat_')){$('publishStatus').textContent='Нужен fine-grained ключ GitHub (github_pat_…).';return;}busy=true;sync();$('confirmPublish').disabled=$('cancelPublish').disabled=true;const ps=t=>$('publishStatus').textContent=t;try{validate(data);const user=await api('https://api.github.com/user',token);if(user.login.toLowerCase()!=='velololo')throw Error('Ключ принадлежит другому аккаунту.');if(await readHead(token)!==head)throw Error('Репозиторий изменился после загрузки. Сохрани резервную копию и загрузи каталог заново; текущие правки не опубликованы.');let parent=await api('/git/commits/'+head,token);let tree=['worlds','characters','games'].map(k=>({path:'data/'+k+'.json',mode:'100644',type:'blob',content:JSON.stringify(data[k],null,2)+'\n'}));tree.push(...gameTreeChanges());let assets=referenced();for(let i=0;i<assets.length;i++){ps('Подготовка изображения '+(i+1)+' из '+assets.length+'…');let [path,blob]=assets[i];let b=await api('/git/blobs',token,'POST',{encoding:'base64',content:await base64(blob)});tree.push({path,mode:'100644',type:'blob',sha:b.sha});}ps('Создание коммита…');let tr=await api('/git/trees',token,'POST',{base_tree:parent.tree.sha,tree});let c=await api('/git/commits',token,'POST',{message:'Update catalog via Raptor editor',tree:tr.sha,parents:[head]});if(await readHead(token)!==head)throw Error('Пока создавался коммит, ветка изменилась. Публикация отменена.');await api('/git/refs/heads/'+BRANCH,token,'PATCH',{sha:c.sha,force:false});head=c.sha;baseline=clone(data);staged.clear();$('publish').close();status('Изменения сохранены в GitHub. Коммит '+head.slice(0,7)+'. GitHub Pages обновит сайт после сборки.');}catch(err){ps(err.message+' Правки остались в редакторе. Если связь оборвалась на последнем шаге, проверь последний коммит на GitHub перед повтором.');}finally{token='';busy=false;$('confirmPublish').disabled=$('cancelPublish').disabled=false;sync();}}
$('reload').onclick=load;$('backup').onclick=backup;$('newWorld').onclick=()=>add('worlds');$('newCharacter').onclick=()=>add('characters');$('newGame').onclick=()=>add('games');$('filter').onchange=renderLists;$('remove').onclick=remove;$('openPublish').onclick=openPublish;$('cancelPublish').onclick=()=>{$('token').value='';$('publish').close();};$('confirmPublish').onclick=publish;$('publish').addEventListener('cancel',ev=>{if(busy)ev.preventDefault();else $('token').value='';});window.addEventListener('beforeunload',ev=>{if(dirty()||busy||imageJobs){ev.preventDefault();ev.returnValue='';}});sync();load();
})();
