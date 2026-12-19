// Базарок.by — публичный ключ Supabase. Никогда не используйте service_role в браузере.
const SUPABASE_URL = 'https://lverfebrcfqdmtdxfhdt.supabase.co';
const SUPABASE_KEY = 'sb_publishable_WuNJVH2DXN784S5g7tZHdA_6Nt4_9bQ';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storage: window.localStorage }
});
const CITIES = ['Минск','Гомель','Могилёв','Витебск','Гродно','Брест','Барановичи','Бобруйск','Борисов','Пинск','Орша','Мозырь','Новополоцк','Солигорск','Лида','Молодечно','Полоцк','Жлобин','Речица','Светлогорск','Жодино','Слуцк','Кобрин','Волковыск','Калинковичи','Сморгонь','Рогачёв','Осиповичи','Горки','Новогрудок','Берёза','Ивацевичи','Пружаны','Столин','Лунинец','Марьина Горка','Несвиж','Кричев','Шклов','Чаусы','Мстиславль','Быхов','Костюковичи','Климовичи','Чериков','Дзержинск','Вилейка','Мядель','Ошмяны','Островец','Слоним','Щучин','Мосты','Зельва','Свислочь','Ганцевичи','Дрогичин','Иваново','Малорита','Жабинка','Каменец','Ляховичи','Браслав','Глубокое','Лепель','Чашники','Толочин','Сенно','Докшицы','Поставы','Шарковщина','Миоры','Бешенковичи','Ушачи','Дубровно','Городок','Новолукомль','Барань','Круглое','Белыничи','Кличев','Кировск','Дрибин','Краснополье','Славгород','Хотимск','Ельск','Наровля','Петриков','Хойники','Брагин','Лельчицы','Лоев','Добруш','Ветка','Буда-Кошелёво','Чечерск','Корма','Октябрьский'];
const CATEGORIES = {
 'Транспорт':['Автомобили','Мотоциклы и мототехника','Запчасти и аксессуары','Грузовики и спецтехника','Водный транспорт','Прицепы'],
 'Недвижимость':['Квартиры','Дома и дачи','Комнаты','Аренда квартир','Коммерческая недвижимость','Земельные участки','Гаражи и парковки'],
 'Электроника и техника':['Телефоны','Компьютеры и ноутбуки','Телевизоры и аудио','Бытовая техника','Фото и видео','Игры и приставки','Аксессуары'],
 'Дом и сад':['Мебель','Интерьер и декор','Посуда','Сад и огород','Инструменты','Товары для дома'],
 'Одежда и обувь':['Мужская одежда','Женская одежда','Детская одежда','Обувь','Аксессуары'],
 'Детские товары':['Коляски','Автокресла','Игрушки','Детская мебель','Товары для школы'],
 'Работа и услуги':['Вакансии','Резюме','Ремонт и строительство','Перевозки','Красота и здоровье','Обучение','Другие услуги'],
 'Животные':['Собаки','Кошки','Птицы','Грызуны','Другие животные','Товары для животных'],
 'Хобби и спорт':['Спорттовары','Музыка и инструменты','Коллекционирование','Рыбалка и охота','Туризм','Книги'],
 'Строительство и ремонт':['Стройматериалы','Сантехника','Электрика','Окна и двери','Отделочные материалы'],
 'Другое':['Прочее']
};
let currentUser = null, listings = [], favorites = new Set(), showFavorites = false, isAdmin = false, adminView = 'reports';
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = v => v == null || v === '' ? 'Цена договорная' : `${Number(v).toLocaleString('ru-RU')} BYN`;
function options(el, values, placeholder) { el.innerHTML = `<option value="">${esc(placeholder)}</option>` + values.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join(''); }
function initForm() {
  options($('cityFilter'), CITIES, 'Вся Беларусь'); options($('city'), CITIES, 'Выбери город');
  options($('mainCategory'), Object.keys(CATEGORIES), 'Выбери раздел');
  options($('categoryFilter'), Object.keys(CATEGORIES), 'Все категории');
  $('mainCategory').addEventListener('change', () => { const subs=CATEGORIES[$('mainCategory').value]||[]; options($('subCategory'),subs,'Выбери категорию'); $('subCategory').disabled=!subs.length; });
  $('subCategory').disabled = true;
}
function authUI() { $('authBtn').textContent = currentUser ? 'Мой аккаунт' : 'Войти'; $('addBtn').disabled = !currentUser; $('adminBtn').hidden = !isAdmin; }
async function refreshSession() {
  const {data,error} = await db.auth.getSession();
  if (error) console.error('Ошибка чтения сессии:', error.message);
  currentUser = data?.session?.user || null;
  isAdmin = false;
  if (currentUser) { const profile = await db.from('profiles').select('is_admin').eq('id', currentUser.id).maybeSingle(); isAdmin = !!profile.data?.is_admin; }
  authUI();
  return currentUser;
}
async function loadFavorites() {
  favorites.clear(); if (!currentUser) return;
  const {data,error} = await db.from('favorites').select('listing_id').eq('user_id', currentUser.id);
  if (!error) (data||[]).forEach(x=>favorites.add(String(x.listing_id)));
}
async function loadListings() {
  $('grid').innerHTML='<div class="empty">Загружаем объявления…</div>';
  const {data,error}=await db.from('listings').select('*').eq('status','active').order('created_at',{ascending:false}).limit(200);
  if(error){$('grid').innerHTML=`<div class="empty">Ошибка загрузки: ${esc(error.message)}<br>Проверь таблицу listings и политики доступа.</div>`;return;}
  listings=data||[]; await loadFavorites(); render();
}
function render() {
  const term=$('searchInput').value.trim().toLocaleLowerCase('ru'), city=$('cityFilter').value, cat=$('categoryFilter').value;
  let rows=listings.filter(x=>(!city||x.city===city)&&(!cat||String(x.category||'').startsWith(cat))&&(!term||`${x.title||''} ${x.description||''} ${x.category||''}`.toLocaleLowerCase('ru').includes(term)));
  if(showFavorites) rows=rows.filter(x=>favorites.has(String(x.id)));
  $('listTitle').textContent=showFavorites?'Избранное':'Свежие объявления';
  $('grid').innerHTML=rows.length?rows.map(x=>`<article class="item"><div class="photo">${x.image_url?`<img loading="lazy" src="${esc(x.image_url)}" alt="${esc(x.title)}">`:'<div class="no-photo">Нет фото</div>'}</div><div class="body"><h3>${esc(x.title)}</h3><div class="price">${money(x.price)}</div><p>${esc((x.description||'').slice(0,140))}</p><div class="meta">${esc(x.city||'Беларусь')} · ${esc(x.category||'Без категории')}</div><div class="card-actions"><button class="ghost" data-fav="${esc(x.id)}">${favorites.has(String(x.id))?'♥ В избранном':'♡ В избранное'}</button>${x.seller_phone?`<a class="ghost" href="tel:${esc(x.seller_phone)}">Позвонить</a>`:''}${currentUser && x.seller_id!==currentUser.id?`<button class="ghost" data-report="${esc(x.id)}">Пожаловаться</button>`:''}</div></div></article>`).join(''):'<div class="empty">Объявлений пока нет. Измени фильтр или размести первое!</div>';
  $('grid').querySelectorAll('[data-fav]').forEach(b=>b.addEventListener('click',()=>toggleFavorite(b.dataset.fav)));
  $('grid').querySelectorAll('[data-report]').forEach(b=>b.addEventListener('click',()=>openReport(b.dataset.report)));
}
async function toggleFavorite(id) {
  if(!currentUser){$('authDialog').showModal();return;}
  const existing=favorites.has(String(id));
  if(existing){const {error}=await db.from('favorites').delete().eq('user_id',currentUser.id).eq('listing_id',id);if(error){alert(error.message);return;}favorites.delete(String(id));}
  else {const {error}=await db.from('favorites').insert({user_id:currentUser.id,listing_id:id});if(error){alert(error.message);return;}favorites.add(String(id));}
  render();
}
function openReport(id) {
  if (!currentUser) { $('authDialog').showModal(); return; }
  $('reportForm').reset(); $('reportListingId').value=id; $('reportMessage').textContent=''; $('reportDialog').showModal();
}
$('reportForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!currentUser) { $('reportDialog').close(); $('authDialog').showModal(); return; }
  $('reportMessage').textContent='Отправляем жалобу…';
  const {error}=await db.from('reports').insert({listing_id:$('reportListingId').value, reporter_id:currentUser.id, reason:$('reportReason').value, details:$('reportDetails').value.trim()||null, status:'new'});
  $('reportMessage').textContent=error?`Не удалось отправить: ${error.message}`:'Жалоба отправлена. Спасибо, мы проверим объявление.';
  if(!error) setTimeout(()=>$('reportDialog').close(),1200);
});
async function loadAdmin(view=adminView) {
  if(!isAdmin){$('adminContent').textContent='Нет доступа.';return;}
  adminView=view; $('adminContent').textContent='Загружаем…';
  if(view==='reports') {
    const {data,error}=await db.from('reports').select('id,reason,details,status,created_at,listing_id,reporter_id,listings(title,city,status)').order('created_at',{ascending:false}).limit(100);
    if(error){$('adminContent').textContent='Ошибка загрузки жалоб: '+error.message;return;}
    $('adminContent').innerHTML=(data||[]).length?(data||[]).map(r=>`<div class="moderation-row"><div><strong>${esc(r.reason)}</strong><p>${esc(r.details||'Без дополнительных подробностей')}</p><small>Объявление: ${esc(r.listings?.title||r.listing_id)} · ${esc(r.listings?.city||'')} · Статус жалобы: ${esc(r.status)}</small></div><div class="moderation-actions"><button class="primary" data-report-done="${esc(r.id)}">Закрыть жалобу</button><button class="danger" data-hide-listing="${esc(r.listing_id)}">Скрыть объявление</button></div></div>`).join(''):'<p class="muted">Новых жалоб нет.</p>';
    $('adminContent').querySelectorAll('[data-report-done]').forEach(b=>b.onclick=()=>resolveReport(b.dataset.reportDone));
    $('adminContent').querySelectorAll('[data-hide-listing]').forEach(b=>b.onclick=()=>moderateListing(b.dataset.hideListing,'hidden'));
  } else {
    const {data,error}=await db.from('listings').select('id,title,city,category,status,created_at').order('created_at',{ascending:false}).limit(150);
    if(error){$('adminContent').textContent='Ошибка загрузки объявлений: '+error.message;return;}
    $('adminContent').innerHTML=(data||[]).length?(data||[]).map(x=>`<div class="moderation-row"><div><strong>${esc(x.title)}</strong><p>${esc(x.city||'')} · ${esc(x.category||'')}</p><small>Статус: ${esc(x.status||'active')}</small></div><div class="moderation-actions"><button class="primary" data-approve="${esc(x.id)}">Одобрить</button><button class="danger" data-hide="${esc(x.id)}">Скрыть</button><button class="ghost" data-delete="${esc(x.id)}">Удалить</button></div></div>`).join(''):'<p class="muted">Объявлений пока нет.</p>';
    $('adminContent').querySelectorAll('[data-approve]').forEach(b=>b.onclick=()=>moderateListing(b.dataset.approve,'active'));
    $('adminContent').querySelectorAll('[data-hide]').forEach(b=>b.onclick=()=>moderateListing(b.dataset.hide,'hidden'));
    $('adminContent').querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>deleteListing(b.dataset.delete));
  }
}
async function resolveReport(id){const {error}=await db.from('reports').update({status:'resolved',resolved_at:new Date().toISOString(),resolved_by:currentUser.id}).eq('id',id);if(error)alert(error.message);else loadAdmin('reports');}
async function moderateListing(id,status){const {error}=await db.from('listings').update({status}).eq('id',id);if(error)alert(error.message);else{await loadListings();await loadAdmin('listings');}}
async function deleteListing(id){if(!confirm('Удалить объявление без возможности восстановления?'))return;const {error}=await db.from('listings').delete().eq('id',id);if(error)alert(error.message);else{await loadListings();await loadAdmin('listings');}}
$('adminBtn').addEventListener('click',()=>{if(!isAdmin)return;$('adminDialog').showModal();loadAdmin('reports');});
$('reportsTab').addEventListener('click',()=>loadAdmin('reports')); $('listingsTab').addEventListener('click',()=>loadAdmin('listings'));
$('authBtn').addEventListener('click',()=>{if(currentUser){$('accountEmail').textContent=currentUser.email||'Вход выполнен';$('accountDialog').showModal();}else $('authDialog').showModal();});
$('signOutBtn').addEventListener('click',async()=>{const {error}=await db.auth.signOut();if(error)alert(error.message);else{$('accountDialog').close();showFavorites=false;await refreshSession();await loadListings();}});
$('favBtn').addEventListener('click',async()=>{if(!currentUser){$('authDialog').showModal();return;}showFavorites=!showFavorites;render();});
$('addBtn').addEventListener('click',()=>currentUser?$('listingDialog').showModal():$('authDialog').showModal());
$('searchBtn').addEventListener('click',render);$('searchInput').addEventListener('keydown',e=>{if(e.key==='Enter')render();});$('cityFilter').addEventListener('change',render);$('categoryFilter').addEventListener('change',render);
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
$('authForm').addEventListener('submit',async e=>{e.preventDefault();$('authMessage').textContent='Отправляем ссылку…';const {error}=await db.auth.signInWithOtp({email:$('email').value.trim(),options:{emailRedirectTo:location.origin+'/'}});$('authMessage').textContent=error?`Ошибка: ${error.message}`:'Письмо отправлено. Открой ссылку из письма. После возврата подожди несколько секунд.';});
$('listingForm').addEventListener('submit',async e=>{
 e.preventDefault(); if(!currentUser){$('authMessage').textContent='Войди в аккаунт.';$('authDialog').showModal();return;}
 $('listingMessage').textContent='Публикуем объявление…'; let image_url=null; const file=$('photo').files[0];
 if(file){if(!file.type.startsWith('image/')){$('listingMessage').textContent='Выбери файл изображения.';return;}if(file.size>8*1024*1024){$('listingMessage').textContent='Фото должно быть меньше 8 МБ.';return;}const path=`${currentUser.id}/${Date.now()}-${file.name.replace(/[^\w.-]/g,'_')}`;const up=await db.storage.from('listing-images').upload(path,file,{upsert:false});if(up.error){$('listingMessage').textContent='Ошибка фото: '+up.error.message;return;}image_url=db.storage.from('listing-images').getPublicUrl(path).data.publicUrl;}
 const category=$('mainCategory').value+( $('subCategory').value ? ' / '+$('subCategory').value : '');
 const payload={seller_id:currentUser.id,title:$('title').value.trim(),description:$('description').value.trim(),price:$('price').value?Number($('price').value):null,city:$('city').value,category,image_url,status:'active'};
 const {error}=await db.from('listings').insert(payload);if(error){$('listingMessage').textContent='Не удалось опубликовать: '+error.message;return;}
 $('listingForm').reset();$('subCategory').disabled=true;$('listingDialog').close();await loadListings();alert('Объявление опубликовано!');
});
async function boot(){initForm();await refreshSession();db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_IN'||event==='SIGNED_OUT'||event==='TOKEN_REFRESHED'||event==='INITIAL_SESSION'){setTimeout(async()=>{await refreshSession();await loadListings();},0);}});await loadListings();}
boot().catch(e=>{console.error(e);$('grid').innerHTML=`<div class="empty">Ошибка запуска: ${esc(e.message)}</div>`;});
