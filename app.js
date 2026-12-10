const programs=[
{id:1,category:"Pendidikan",title:"Ruang Belajar untuk Semua",place:"Bekasi, Jawa Barat",date:"18 Jan 2027",desc:"Bantu anak-anak mendapatkan ruang belajar yang nyaman dan pendampingan yang mereka butuhkan.",progress:68,raised:"Rp 6.800.000",goal:"Rp 10.000.000",image:"https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=900&q=80"},
{id:2,category:"Lingkungan",title:"Satu Aksi, Seribu Pohon",place:"Bogor, Jawa Barat",date:"25 Jan 2027",desc:"Pulihkan ruang hijau melalui penanaman pohon dan perawatan lingkungan bersama warga.",progress:42,raised:"Rp 4.200.000",goal:"Rp 10.000.000",image:"https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=900&q=80"},
{id:3,category:"Kemanusiaan",title:"Paket Hangat untuk Sesama",place:"Cianjur, Jawa Barat",date:"02 Feb 2027",desc:"Salurkan kebutuhan pokok dan dukungan bagi keluarga yang membutuhkan.",progress:83,raised:"Rp 8.300.000",goal:"Rp 10.000.000",image:"https://images.unsplash.com/photo-1469571486292-0ba58a3f068b?auto=format&fit=crop&w=900&q=80"}
];

const app=document.getElementById("app");
const homeMarkup=app.innerHTML;
const toastEl=document.getElementById("toast");
let toastTimer;

function toast(message){
  if(!toastEl)return;
  toastEl.textContent=message;
  toastEl.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer=window.setTimeout(()=>toastEl.classList.remove("show"),2800);
}

function card(program){
  return `<article class="program-card">
    <div class="program-image" style="background-image:url('${program.image}')">
      <span class="category-tag">${program.category}</span>
    </div>
    <div class="program-body">
      <div class="program-meta"><span>⌖ ${program.place}</span><span>◷ ${program.date}</span></div>
      <h3>${program.title}</h3><p>${program.desc}</p>
      <div class="progress-track"><span style="width:${program.progress}%"></span></div>
      <div class="progress-info"><span>${program.progress}% tercapai</span><span>Target ${program.goal}</span></div>
      <div class="card-bottom"><strong>${program.raised}</strong><a href="#/program/${program.id}">Lihat program →</a></div>
    </div>
  </article>`;
}

function renderCards(targetId,filter="Semua"){
  const target=document.getElementById(targetId);
  if(!target)return;
  const filtered=filter==="Semua"?programs:programs.filter(item=>item.category===filter);
  target.innerHTML=filtered.length?filtered.map(card).join():'<p>Belum ada program dalam kategori ini.</p>';
}

function bindFilters(){
  document.querySelectorAll("[data-filter]").forEach(button=>{
    button.addEventListener("click",()=>{
      document.querySelectorAll("[data-filter]").forEach(item=>item.classList.remove("active"));
      button.classList.add("active");
      renderCards("programGrid",button.dataset.filter||"Semua");
    });
  });
}

function pageShell(kicker,title,lead,body=""){
  return `<section class="page-view">
    <div class="eyebrow">${kicker}</div><h1>${title}</h1>
    <p class="page-lead">${lead}</p>${body}
  </section>`;
}

function accountForm(kind){
  const registering=kind==="register";
  return `<form class="form-card" id="accountForm">
    <h3>${registering?"Buat akun Kita Nyala":"Selamat datang kembali"}</h3>
    <p class="page-lead">${registering?"Mulai perjalananmu untuk berbuat baik.":"Masuk untuk melanjutkan kontribusimu."}</p>
    ${registering?'<label for="fullName">Nama lengkap</label><input id="fullName" name="name" required autocomplete="name" placeholder="Nama sesuai identitas">':""}
    <label for="email">Email</label><input id="email" name="email" required type="email" autocomplete="email" placeholder="nama@email.com">
    <label for="password">Kata sandi</label><input id="password" name="password" required type="password" minlength="8" autocomplete="${registering?"new-password":"current-password"}" placeholder="Minimal 8 karakter">
    ${registering?'<label for="role">Peran yang diminati</label><select id="role" name="role"><option>Relawan</option><option>Donatur</option><option>Keduanya</option></select>':""}
    <button class="button button-primary" type="submit">${registering?"Daftar sekarang":"Masuk"} <span>→</span></button>
    <p class="page-lead" style="font-size:10px;margin-top:15px">Demo frontend: autentikasi belum terhubung ke backend.</p>
  </form>`;
}

function renderRoute(){
  const parts=location.hash.replace(/^#\/?/,"").split("/").filter(Boolean);
  const route=parts[0]||"";
  if(!route){
    app.innerHTML=homeMarkup;
    renderCards("programGrid");
    bindFilters();
    return;
  }

  if(route==="program"&&!parts[1]){
    app.innerHTML=pageShell("TEMUKAN GERAKANMU","Program yang menggerakkan perubahan.","Pilih program yang ingin kamu dukung. Setiap kontribusi membantu menghadirkan dampak yang lebih luas.",
      '<div class="filter-row"><button class="chip active" data-filter="Semua">Semua</button><button class="chip" data-filter="Pendidikan">Pendidikan</button><button class="chip" data-filter="Lingkungan">Lingkungan</button><button class="chip" data-filter="Kemanusiaan">Kemanusiaan</button></div><div class="program-grid page-grid" id="programGrid"></div>');
    renderCards("programGrid");bindFilters();return;
  }

  if(route==="program"&&parts[1]){
    const selected=programs.find(item=>item.id===Number(parts[1]));
    if(selected){
      app.innerHTML=pageShell(selected.category.toUpperCase(),selected.title,selected.desc,
        `<div class="empty-panel"><p><b>${selected.place}</b> · ${selected.date}</p><p>Penggalangan dana demo: ${selected.raised} dari ${selected.goal}.</p><div class="progress-track"><span style="width:${selected.progress}%"></span></div><p style="font-size:11px;color:#68756b">Data ini hanya contoh tampilan dan belum berasal dari database.</p><a class="button button-primary" href="#/donasi">Dukung program →</a></div>`);
      return;
    }
  }

  if(route==="donasi"){
    app.innerHTML=pageShell("SALURKAN KEBAIKAN","Kepedulianmu punya arti.","Dukung program pilihanmu melalui donasi. Sistem V1 menggunakan pembayaran manual dengan verifikasi admin.",
      '<div class="empty-panel"><h3>Pilih program untuk didukung</h3><p class="page-lead">Pilih program untuk melihat informasi dan melanjutkan dukungan. Konfirmasi pembayaran akan dikelola admin.</p><div class="program-grid page-grid" id="programGrid"></div></div>');
    renderCards("programGrid");return;
  }

  if(route==="relawan"||route==="aktivitas"){
    app.innerHTML=pageShell("JADI BAGIAN DARI PERUBAHAN","Waktumu bisa berarti.","Temukan aktivitas yang sesuai dengan minat dan ketersediaan waktumu.",
      '<div class="empty-panel"><h3>Alur relawan Kita Nyala</h3><p class="page-lead">Daftar → Lengkapi Profil → Cari Aktivitas → Daftar → Verifikasi Admin → Diterima → Hadir → Selesai → Riwayat → Sertifikat.</p><a class="button button-primary" href="#/register">Daftar sebagai relawan →</a></div>');
    return;
  }

  if(route==="register"||route==="login"){
    app.innerHTML=pageShell("AKUN KITA NYALA",route==="register"?"Mulai dari satu langkah baik.":"Senang melihatmu kembali.","Akunmu akan menjadi ruang untuk mengelola aktivitas dan kontribusimu.",accountForm(route));
    document.getElementById("accountForm").addEventListener("submit",event=>{
      event.preventDefault();
      toast("Form demo siap dihubungkan ke API autentikasi.");
    });
    return;
  }

  if(route==="dashboard"){
    app.innerHTML=pageShell("RUANG KONTRIBUSIMU","Halo, pejuang kebaikan.","Dashboard relawan akan menampilkan aktivitas, status pendaftaran, riwayat, dan sertifikat.",
      '<div class="dashboard-grid"><div class="dash-tile"><b>0</b><span>Aktivitas diikuti</span></div><div class="dash-tile"><b>0</b><span>Pendaftaran menunggu</span></div><div class="dash-tile"><b>0</b><span>Sertifikat tersedia</span></div></div><div class="empty-panel"><h3>Aktivitasmu akan muncul di sini.</h3><a class="text-link" href="#/aktivitas">Jelajahi aktivitas →</a></div>');
    return;
  }

  const pages={
    tentang:["TENTANG KITA NYALA","Kebaikan tumbuh saat kita bergerak bersama.","Kita Nyala adalah ruang kolaborasi untuk relawan, donatur, dan program sosial agar kepedulian dapat berubah menjadi aksi nyata."],
    cerita:["CERITA KITA","Setiap aksi punya cerita.","Kisah, pembelajaran, dan dampak dari orang-orang yang memilih untuk terlibat akan hadir di sini."]
  };
  if(pages[route]){
    const page=pages[route];
    app.innerHTML=pageShell(page[0],page[1],page[2],'<div class="empty-panel"><h3>Ruang cerita Kita Nyala</h3><p class="page-lead">Konten akan dikelola melalui dashboard admin.</p></div>');
    return;
  }

  app.innerHTML=pageShell("HALAMAN","Halaman belum tersedia","Kembali ke beranda untuk menjelajahi program Kita Nyala.",'<a class="button button-primary" href="#/">Kembali ke Beranda</a>');
}

const mobileMenu=document.getElementById("mobileMenu");
if(mobileMenu){
  mobileMenu.addEventListener("click",()=>{
    const nav=document.getElementById("mainNav");
    const isOpen=nav.classList.toggle("open");
    mobileMenu.setAttribute("aria-expanded",String(isOpen));
  });
}
window.addEventListener("hashchange",()=>{
  renderRoute();
  const nav=document.getElementById("mainNav");
  if(nav)nav.classList.remove("open");
  if(mobileMenu)mobileMenu.setAttribute("aria-expanded","false");
});
renderRoute();
