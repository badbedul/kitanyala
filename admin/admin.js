"use strict";
const API = String(window.KITA_NYALA_API_BASE_URL || "").replace(/\/+$/, "");
const TOKEN_KEY = "kn_admin_token";
let token = sessionStorage.getItem(TOKEN_KEY) || "";
let activeTheme = null;
let activeModule = "programs";
let editingId = null;
let resourceCache = [];
const $ = (id) => document.getElementById(id);
const modules = {
  programs:{title:"Program",path:"programs",columns:["title","category","location","status"],fields:[["title","Judul program","text",true],["slug","Slug URL","text",true],["description","Deskripsi","textarea",true],["category","Kategori","text"],["location","Lokasi","text"],["beneficiary","Penerima manfaat","textarea"],["start_date","Tanggal mulai","date"],["end_date","Tanggal selesai","date"],["cover_image_url","URL gambar cover","url"]]},
  campaigns:{title:"Kampanye donasi",path:"campaigns",columns:["title","target_amount","status"],fields:[["program_id","ID program","text",true],["title","Judul kampanye","text",true],["slug","Slug URL","text",true],["description","Deskripsi","textarea",true],["target_amount","Target dana","number",true],["start_date","Tanggal mulai","date"],["end_date","Tanggal selesai","date"]]},
  activities:{title:"Aktivitas relawan",path:"activities",columns:["title","location","start_at","status"],fields:[["program_id","ID program","text",true],["title","Judul aktivitas","text",true],["description","Deskripsi","textarea",true],["location","Lokasi","text"],["start_at","Waktu mulai","datetime-local",true],["end_at","Waktu selesai","datetime-local",true],["quota","Kuota (kosong = tanpa batas)","number"]]},
  articles:{title:"Artikel & cerita",path:"articles",columns:["title","category","status"],fields:[["title","Judul artikel","text",true],["slug","Slug URL","text",true],["excerpt","Ringkasan","textarea"],["content","Isi artikel","textarea",true],["cover_image_url","URL cover","url"],["category","Kategori","text"],["program_id","ID program (opsional)","text"]]},
  donations:{title:"Donasi",path:"donations",columns:["donor_name","amount","payment.method","payment.status","status","payment.proof_url"],fields:[]},
  applications:{title:"Pendaftaran relawan",path:"applications",columns:["volunteer.user.name","volunteer.user.phone","activity.title","status","applied_at"],fields:[]},
  users:{title:"Pengguna",path:"users",columns:["name","email","role","status"],fields:[]},
  audit:{title:"Log aktivitas",path:"audit-logs",columns:["action","entity_type","created_at"],fields:[]}
};
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}
function showNotice(message, error) {
  const el=$("notice"); el.textContent=message; el.classList.remove("hidden","error");
  if(error) el.classList.add("error");
  window.scrollTo({top:0,behavior:"smooth"});
}
async function api(path, options) {
  options=options||{};
  if(!API) throw new Error("Alamat API belum dikonfigurasi. Database Kita Nyala belum aktif.");
  const headers={"Accept":"application/json"};
  if(token) headers.Authorization="Bearer "+token;
  if(options.body) headers["Content-Type"]="application/json";
  const response=await fetch(API+path,Object.assign({},options,{headers,cache:"no-store"}));
  const payload=await response.json().catch(()=>null);
  if(!response.ok||!payload||!payload.success) throw new Error(payload?.error?.message||"Permintaan backend gagal.");
  return payload.data;
}
function showLogin(message) {
  $("appShell").classList.add("hidden"); $("loginScreen").classList.remove("hidden");
  $("loginMessage").textContent=message||"Gunakan akun dengan role ADMIN.";
}
function showApp(user) {
  $("loginScreen").classList.add("hidden"); $("appShell").classList.remove("hidden");
  $("adminName").textContent=user.name||"Administrator"; $("welcomeName").textContent=user.name||"Admin"; $("adminEmail").textContent=user.email||"";
  loadOverview();
}
async function boot() {
  if(!API) return showLogin("URL backend belum dipasang. Setelah database aktif, konfigurasi API akan diisi.");
  if(!token) return showLogin();
  try {
    const result=await api("/api/auth/me");
    if(!result.user||result.user.role!=="ADMIN") throw new Error("Akun tidak memiliki hak admin.");
    showApp(result.user);
  } catch(error) { token="";sessionStorage.removeItem(TOKEN_KEY);showLogin("Sesi berakhir. Silakan masuk kembali."); }
}
$("loginForm").addEventListener("submit",async(event)=>{
  event.preventDefault();$("loginMessage").textContent="Memeriksa akun…";
  try {
    const result=await api("/api/auth/login",{method:"POST",body:JSON.stringify({email:$("loginEmail").value,password:$("loginPassword").value})});
    if(!result.user||result.user.role!=="ADMIN") throw new Error("Akun ini belum memiliki hak admin.");
    token=result.access_token;sessionStorage.setItem(TOKEN_KEY,token);showApp(result.user);
  } catch(error) {$("loginMessage").textContent=error.message;}
});
$("logoutBtn").addEventListener("click",async()=>{
  try{await api("/api/auth/logout",{method:"POST",body:"{}"});}catch{}
  token="";sessionStorage.removeItem(TOKEN_KEY);showLogin("Kamu sudah keluar dari dashboard.");
});
function activateView(name) {
  if(!modules[name]&&!["overview","appearance","pages"].includes(name)) name="overview";
  document.querySelectorAll(".nav-item").forEach((button)=>button.classList.toggle("active",button.dataset.view===name));
  document.querySelectorAll(".view").forEach((view)=>view.classList.remove("active"));
  const titles={overview:"Ikhtisar",appearance:"Tampilan website",pages:"Konten halaman"};
  $("viewTitle").textContent=modules[name]?.title||titles[name]||"Ikhtisar";
  if(["overview","appearance","pages"].includes(name)) $("view-"+name).classList.add("active");
  else {$("view-resource").classList.add("active");activeModule=name;loadResource();}
  if(name==="appearance") loadTheme();
  if(name==="pages") loadPages();
}
document.querySelectorAll("[data-view]").forEach((button)=>button.addEventListener("click",()=>activateView(button.dataset.view)));
async function loadOverview() {
  try {
    const data=await api("/api/admin/overview");
    const stats=[["Total pengguna",data.users],["Relawan terdaftar",data.volunteers],["Program",data.programs],["Kampanye",data.campaigns],["Aktivitas",data.activities],["Donasi masuk",data.donations],["Menunggu verifikasi",data.pendingDonations],["Pendaftaran menunggu",data.pendingApplications]];
    $("statsGrid").innerHTML=stats.map((row)=>'<div class="stat-card"><small>'+escapeHtml(row[0])+'</small><b>'+Number(row[1]||0).toLocaleString("id-ID")+'</b></div>').join("");
  } catch(error) {showNotice(error.message,true);}
}
function themeForm() {
  return {
    brand:{site_name:$("brandName").value.trim(),logo_url:$("logoUrl").value.trim()},
    colors:{primary:$("primaryColor").value,dark:$("darkColor").value,surface:$("surfaceColor").value,text:$("textColor").value,pale:"#e4eadf",muted:"#68746b"},
    typography:{heading:$("headingFont").value.trim(),body:$("bodyFont").value.trim()},
    layout:{content_width:Number($("contentWidth").value),header_height:Number($("headerHeight").value),mobile_header_height:Number($("mobileHeaderHeight").value)},
    navigation:{
      program:{label:$("navProgram").value.trim(),href:"#/program"},
      activities:{label:$("navActivities").value.trim(),href:"#/aktivitas"},
      donation:{label:$("navDonation").value.trim(),href:"#/donasi"},
      about:{label:$("navAbout").value.trim(),href:"#/tentang"}
    },
    footer:{instagram:$("instagramUrl").value.trim(),tiktok:$("tiktokUrl").value.trim(),whatsapp:$("whatsappUrl").value.trim(),email:$("csEmail").value.trim(),email_label:"Email CS"}
  };
}
function fillTheme(settings,theme) {
  settings=settings||{};const brand=settings.brand||{},colors=settings.colors||{},fonts=settings.typography||{},footer=settings.footer||{};
  $("brandName").value=brand.site_name||"Kita Nyala";$("logoUrl").value=brand.logo_url||"assets/kita-nyala-logo.webp";
  $("primaryColor").value=colors.primary||"#127c2a";$("darkColor").value=colors.dark||"#123f2a";
  $("surfaceColor").value=colors.surface||"#fbfaf6";$("textColor").value=colors.text||"#1e3026";
  $("headingFont").value=fonts.heading||"DM Serif Display";$("bodyFont").value=fonts.body||"Manrope";
  const layout=settings.layout||{},navigation=settings.navigation||{};
  $("contentWidth").value=layout.content_width||1180;$("headerHeight").value=layout.header_height||104;$("mobileHeaderHeight").value=layout.mobile_header_height||90;
  $("navProgram").value=navigation.program?.label||"Program";$("navActivities").value=navigation.activities?.label||"Aktivitas";
  $("navDonation").value=navigation.donation?.label||"Donasi";$("navAbout").value=navigation.about?.label||"Tentang kami";
  $("instagramUrl").value=footer.instagram||"https://www.instagram.com/kita.nyala/";
  $("tiktokUrl").value=footer.tiktok||"https://www.tiktok.com/@kita.nyala";
  $("whatsappUrl").value=footer.whatsapp||"https://wa.me/6281333007584";
  $("csEmail").value=footer.email||"halo@kitanyala.id";
  $("themeStatus").textContent=theme?"Versi "+theme.version+" · "+theme.status:"Belum ada tema";
}
async function loadTheme() {
  try {
    const list=await api("/api/admin/themes");
    activeTheme=list.find((row)=>row.status==="DRAFT")||list.find((row)=>row.status==="PUBLISHED")||null;
    if(!activeTheme) {activeTheme=await api("/api/admin/themes",{method:"POST",body:JSON.stringify({name:"Kita Nyala"})});fillTheme({},activeTheme);return;}
    const theme=await api("/api/admin/themes/"+activeTheme.id);activeTheme=theme;fillTheme(theme.settings,theme);
  } catch(error) {showNotice(error.message,true);}
}
async function saveTheme(publish) {
  try {
    if(!activeTheme) await loadTheme();
    if(!activeTheme) throw new Error("Draft tema belum tersedia.");
    await api("/api/admin/themes/"+activeTheme.id+"/settings",{method:"PUT",body:JSON.stringify({settings:themeForm()})});
    if(publish) await api("/api/admin/themes/"+activeTheme.id+"/publish",{method:"POST",body:"{}"});
    showNotice(publish?"Tampilan baru dipublikasikan.":"Draft tampilan berhasil disimpan.",false);
    await loadTheme();
  } catch(error) {showNotice(error.message,true);}
}
$("saveTheme").addEventListener("click",()=>saveTheme(false));
$("publishTheme").addEventListener("click",()=>saveTheme(true));
let pageRows=[];
async function loadPages() {
  try {pageRows=await api("/api/admin/page-settings");showPageEditor();}
  catch(error) {showNotice(error.message,true);}
}
function showPageEditor() {
  const key=$("pageKey").value;const row=pageRows.find((item)=>item.page_key===key);
  const fallback=key==="homepage"?{hero:{eyebrow:"",title:"",lead:""},intro:{eyebrow:"",statement:""},closing:{title:"",lead:""}}:{};
  $("pageJson").value=JSON.stringify(row?row.settings:fallback,null,2);
}
$("loadPage").addEventListener("click",showPageEditor);
$("pageKey").addEventListener("change",showPageEditor);
$("savePage").addEventListener("click",async()=>{
  try {
    const value=JSON.parse($("pageJson").value);
    await api("/api/admin/page-settings/"+encodeURIComponent($("pageKey").value),{method:"PUT",body:JSON.stringify({settings:value})});
    showNotice("Konten berhasil disimpan. Website akan membaca konfigurasi terbaru.");
    await loadPages();
  } catch(error) {showNotice(error instanceof SyntaxError?"JSON tidak valid. Periksa tanda kurung dan koma.":error.message,true);}
});
function formatCell(row, field) {
  const value = field.split(".").reduce((current,key)=>current&&current[key]!==undefined?current[key]:null,row);
  if(value===null||value===undefined||value==="") return "—";
  if(typeof value==="object") return JSON.stringify(value);
  if(String(value).length>120) return String(value).slice(0,117)+"…";
  return String(value);
}
async function loadResource() {
  const cfg=modules[activeModule];if(!cfg)return;
  $("resourceHeading").textContent=cfg.title;
  $("resourceDescription").textContent=activeModule==="users"||activeModule==="audit"?"Daftar baca saja.":"Kelola data dan status dari backend.";
  $("addResource").classList.toggle("hidden",!cfg.fields.length);
  $("resourceHead").innerHTML=cfg.columns.map((column)=>"<th>"+escapeHtml(column.replaceAll("_"," "))+"</th>").join("")+"<th>Aksi</th>";
  $("resourceRows").innerHTML='<tr><td colspan="8">Memuat data…</td></tr>';
  try {
    const path=activeModule==="audit"?"audit-logs":cfg.path;
    const result=await api("/api/admin/"+path+"?limit=50");
    resourceCache=Array.isArray(result)?result:(result.data||[]);
    $("resourceRows").innerHTML=resourceCache.length?resourceCache.map((row)=>{
      const cells=cfg.columns.map((col)=>"<td>"+escapeHtml(formatCell(row,col))+"</td>").join("");
      return "<tr>"+cells+"<td><div class=\"row-actions\">"+rowActions(row)+"</div></td></tr>";
    }).join(""):'<tr><td colspan="8" class="empty-state">Belum ada data.</td></tr>';
  } catch(error) {$("resourceRows").innerHTML='<tr><td colspan="8" class="empty-state">'+escapeHtml(error.message)+'</td></tr>';}
}
function rowActions(row) {
  const buttons=[];
  if(["programs","campaigns","activities","articles"].includes(activeModule)) {
    if(row.status==="DRAFT") buttons.push(["publish","Publikasikan",""]);
    else if(row.status==="PUBLISHED") buttons.push([activeModule==="articles"?"archive":"activate",activeModule==="articles"?"Arsipkan":"Aktifkan",""]);
    else if(row.status==="ACTIVE"&&activeModule!=="activities") buttons.push(["complete","Tandai selesai",""]);
    if(["programs","campaigns","activities"].includes(activeModule)&&["PUBLISHED","ACTIVE","FULL"].includes(row.status)) buttons.push(["close","Tutup","danger"]);
    buttons.push(["edit","Edit",""]);
  } else if(activeModule==="donations"&&row.status==="PAYMENT_SUBMITTED") {
    buttons.push(["verify","Verifikasi",""],["reject","Tolak","danger"]);
  } else if(activeModule==="applications"&&row.status==="PENDING") {
    buttons.push(["approve","Terima",""],["reject","Tolak","danger"]);
  } else if(activeModule==="applications"&&row.status==="APPROVED") {
    buttons.push(["attendance","Catat hadir",""]);
  } else if(activeModule==="applications"&&row.status==="ATTENDED") {
    buttons.push(["complete","Selesaikan",""]);
  }
  return buttons.map((item)=>'<button class="row-action '+item[2]+'" data-action="'+item[0]+'" data-id="'+escapeHtml(row.id)+'">'+item[1]+'</button>').join("");
}
const fieldType = (name) => name.endsWith("_date")?"date":name.endsWith("_at")?"datetime-local":name==="target_amount"||name==="quota"?"number":name==="description"||name==="content"||name==="excerpt"||name==="beneficiary"?"textarea":name.endsWith("_url")?"url":"text";
function openEditor(row) {
  editingId=row?row.id:null;const cfg=modules[activeModule];
  $("editorTitle").textContent=(row?"Edit ":"Tambah ")+cfg.title.toLowerCase();
  $("editorFields").innerHTML=cfg.fields.map((field)=>{
    const name=field[0],label=field[1],type=field[2]||fieldType(name),required=field.length>3&&field[3],value=row?row[name]??"": "";
    const content=type==="textarea"
      ?'<textarea id="field_'+name+'" '+(required?"required":"")+'>'+escapeHtml(value)+'</textarea>'
      :'<input id="field_'+name+'" type="'+type+'" value="'+escapeHtml(value)+'" '+(required?"required":"")+' '+(type==="number"?"min=\"0\" step=\"any\"":"")+'>';
    return '<label class="'+(type==="textarea"?"full":"")+'">'+escapeHtml(label)+content+'</label>';
  }).join("");
  $("editorDialog").showModal();
}
$("addResource").addEventListener("click",()=>openEditor(null));
$("saveResource").addEventListener("click",async()=>{
  try {
    const cfg=modules[activeModule],payload={};
    for(const field of cfg.fields) {
      const name=field[0],element=$("field_"+name);if(!element)continue;
      let value=element.value.trim();
      if(!value) {if(element.required) throw new Error(field[1]+" wajib diisi.");continue;}
      if(element.type==="number") value=Number(value);
      if(element.type==="datetime-local") value=new Date(value).toISOString();
      payload[name]=value;
    }
    const path="/api/admin/"+cfg.path+(editingId?"/"+encodeURIComponent(editingId):"");
    await api(path,{method:editingId?"PATCH":"POST",body:JSON.stringify(payload)});
    $("editorDialog").close();showNotice("Data berhasil disimpan.");await loadResource();
  } catch(error) {showNotice(error.message,true);}
});
$("resourceRows").addEventListener("click",async(event)=>{
  const button=event.target.closest("button[data-action]");if(!button)return;
  const action=button.dataset.action,id=button.dataset.id,row=resourceCache.find((item)=>item.id===id);
  try {
    if(action==="edit") return openEditor(row);
    const prefix="/api/admin/"+(activeModule==="audit"?"audit-logs":modules[activeModule].path);
    const path=prefix+"/"+encodeURIComponent(id)+"/"+action;
    let body={};
    if(action==="reject") {const reason=window.prompt("Alasan penolakan:");if(!reason)return;body={reason,notes:reason};}
    if(action==="attendance") body={status:"PRESENT",check_in_at:new Date().toISOString()};
    await api(path,{method:"POST",body:JSON.stringify(body)});
    showNotice("Tindakan berhasil diproses.");await loadResource();await loadOverview();
  } catch(error) {showNotice(error.message,true);}
});
$("refreshOverview").addEventListener("click",loadOverview);
$("refreshResource").addEventListener("click",loadResource);
boot();
