// Вставь URL и публичный publishable key своего проекта Supabase в две строки ниже.
const SUPABASE_URL = "https://lverfebrcfqdmtdxfhdt.supabase.co";
const SUPABASE_KEY = "sb_publishable_WuNJVH2DXN784S5g7tZHdA_6Nt4_9bQ";
const ready = SUPABASE_URL.startsWith("https://") && !SUPABASE_KEY.startsWith("ВСТАВЬ");
const db = ready ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
let currentUser = null, allListings = [], favoritesOnly = false;
const $ = id => document.getElementById(id);
function say(id, text){ $(id).textContent = text; }
function money(v){return v===null||v===undefined||v===""?"Цена договорная":`${Number(v).toLocaleString("ru-RU")} BYN`;}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function start(){
 if(!ready){$("grid").innerHTML='<div class="empty">Нужно указать URL и публичный ключ Supabase в файле app.js. Инструкция находится в README.</div>';return;}
 const {data:{session}}=await db.auth.getSession(); currentUser=session?.user||null;
 db.auth.onAuthStateChange((_e,s)=>{currentUser=s?.user||null;updateAuth();});
 updateAuth(); await loadListings();
}
function updateAuth(){$("authBtn").textContent=currentUser?"Мой аккаунт":"Войти";}
async function loadListings(){
 $("grid").innerHTML='<div class="empty">Загружаем объявления…</div>';
 const {data,error}=await db.from("listings").select("*").order("created_at",{ascending:false}).limit(100);
 if(error){$("grid").innerHTML=`<div class="empty">Не удалось загрузить объявления: ${esc(error.message)}</div>`;return;}
 allListings=data||[];
 const cities=[...new Set(allListings.map(x=>x.city).filter(Boolean))].sort();
 $("cityFilter").innerHTML='<option value="">Все города</option>'+cities.map(c=>`<option>${esc(c)}</option>`).join("");
 render();
}
async function render(){
 let rows=[...allListings], term=$("searchInput").value.trim().toLowerCase(), city=$("cityFilter").value;
 if(term)rows=rows.filter(x=>`${x.title||""} ${x.description||""} ${x.category||""}`.toLowerCase().includes(term));
 if(city)rows=rows.filter(x=>x.city===city);
 if(favoritesOnly){
  if(!currentUser){$("grid").innerHTML='<div class="empty">Войди, чтобы открыть избранное.</div>';return;}
  const {data}=await db.from("favorites").select("*").eq("user_id",currentUser.id);
  const ids=new Set((data||[]).map(x=>x.listing_id)); rows=rows.filter(x=>ids.has(x.id));
 }
 if(!rows.length){$("grid").innerHTML='<div class="empty">Пока объявлений нет. Будь первым!</div>';return;}
 $("grid").innerHTML=rows.map(x=>`<article class="item">${x.image_url?`<img src="${esc(x.image_url)}" alt="">`:`<div style="height:175px;display:grid;place-items:center;background:#e9efeb;color:#84958b">Нет фото</div>`}<div class="body"><h3>${esc(x.title)}</h3><div class="price">${money(x.price)}</div><p>${esc((x.description||"").slice(0,100))}</p><div class="meta">${esc(x.city||"Беларусь")} · ${esc(x.category||"Без категории")}</div><p><button class="ghost" onclick="toggleFav('${esc(x.id)}')">♡ В избранное</button></p></div></article>`).join("");
}
async function toggleFav(id){
 if(!currentUser){$("authDialog").showModal();return;}
 const {data}=await db.from("favorites").select("id").eq("user_id",currentUser.id).eq("listing_id",id).maybeSingle();
 if(data)await db.from("favorites").delete().eq("id",data.id);
 else {const {error}=await db.from("favorites").insert({user_id:currentUser.id,listing_id:id});if(error)alert(error.message);}
 await render();
}
$("authBtn").onclick=()=>currentUser?alert("Ты вошёл как "+currentUser.email):$("authDialog").showModal();
$("addBtn").onclick=()=>currentUser?$("listingDialog").showModal():$("authDialog").showModal();
$("favBtn").onclick=()=>{favoritesOnly=!favoritesOnly;$("listTitle").textContent=favoritesOnly?"Избранное":"Свежие объявления";render();};
$("searchBtn").onclick=render;$("searchInput").addEventListener("keydown",e=>{if(e.key==="Enter")render();});$("cityFilter").onchange=render;
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$("authForm").onsubmit=async e=>{e.preventDefault();const {error}=await db.auth.signInWithOtp({email:$("email").value,options:{emailRedirectTo:location.href}});say("authMessage",error?error.message:"Проверь почту. Там будет ссылка для входа.");};
$("listingForm").onsubmit=async e=>{
 e.preventDefault();if(!currentUser){say("listingMessage","Сначала войди в аккаунт.");return;}
 say("listingMessage","Публикуем…");
 let image_url=null, file=$("photo").files[0];
 if(file){
  const path=`${currentUser.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
  const up=await db.storage.from("listing-images").upload(path,file,{upsert:false});
  if(up.error){say("listingMessage","Ошибка загрузки фото: "+up.error.message);return;}
  image_url=db.storage.from("listing-images").getPublicUrl(path).data.publicUrl;
 }
 const payload={user_id:currentUser.id,title:$("title").value.trim(),description:$("description").value.trim(),price:Number($("price").value),city:$("city").value.trim(),category:$("category").value.trim()||null,image_url,status:"active"};
 const {error}=await db.from("listings").insert(payload);
 if(error){say("listingMessage","Не удалось опубликовать: "+error.message);return;}
 $("listingForm").reset();$("listingDialog").close();await loadListings();alert("Объявление опубликовано!");
};
start();