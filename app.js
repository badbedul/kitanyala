const programs = [
  {id:1, category:"Pendidikan", title:"Ruang Belajar untuk Semua", place:"Bekasi, Jawa Barat", date:"18 Jan 2027", desc:"Membantu anak-anak mendapatkan ruang belajar yang nyaman dan pendampingan.", progress:68, raised:"Rp 6.800.000", goal:"Rp 10.000.000", image:"https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=900&q=80"},
  {id:2, category:"Lingkungan", title:"Satu Aksi, Seribu Pohon", place:"Bogor, Jawa Barat", date:"25 Jan 2027", desc:"Merawat ruang hijau bersama warga melalui penanaman dan perawatan pohon.", progress:42, raised:"Rp 4.200.000", goal:"Rp 10.000.000", image:"https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=900&q=80"},
  {id:3, category:"Kemanusiaan", title:"Paket Hangat untuk Sesama", place:"Cianjur, Jawa Barat", date:"02 Feb 2027", desc:"Menyiapkan kebutuhan pokok dan dukungan bagi keluarga yang membutuhkan.", progress:83, raised:"Rp 8.300.000", goal:"Rp 10.000.000", image:"https://images.unsplash.com/photo-1469571486292-0ba58a3f068b?auto=format&fit=crop&w=900&q=80"}
];

const app = document.getElementById("app");
const homeMarkup = app.innerHTML;
const toastEl = document.getElementById("toast");
let toastTimer;

function toast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 2800);
}

function card(program) {
  return `<article class="program-card">
    <div class="program-image" style="background-image:url('${program.image}')">
      <span class="category-tag">${program.category}</span>
    </div>
    <div class="program-body">
      <div class="program-meta"><span>${program.place}</span><span>${program.date}</span></div>
      <h3>${program.title}</h3>
      <p>${program.desc}</p>
      <div class="progress-track" aria-label="Contoh progres ${program.progress}%"><span style="width:${program.progress}%"></span></div>
      <div class="progress-info"><span>Contoh progres ${program.progress}%</span><span>Target ${program.goal}</span></div>
      <div class="card-bottom"><strong>${program.raised}</strong><a href="#/program/${program.id}">Lihat contoh <span aria-hidden="true">↗</span></a></div>
    </div>
  </article>`;
}

function renderCards(targetId, filter = "Semua") {
  const target = document.getElementById(targetId);
  if (!target) return;
  const filtered = filter === "Semua" ? programs : programs.filter(item => item.category === filter);
  target.innerHTML = filtered.length ? filtered.map(card).join("") : "<p>Belum ada program dalam kategori ini.</p>";
}

function bindFilters() {
  document.querySelectorAll("[data-filter]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-filter]").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      renderCards("programGrid", button.dataset.filter || "Semua");
    });
  });
}

function pageShell(kicker, title, lead, body = "") {
  return `<section class="page-view">
    <div class="eyebrow"><span class="eyebrow-line"></span>${kicker}</div>
    <h1>${title}</h1>
    <p class="page-lead">${lead}</p>${body}
  </section>`;
}

function accountForm(kind) {
  const registering = kind === "register";
  return `<form class="form-card" id="accountForm">
    <h3>${registering ? "Buat akun Kita Nyala" : "Selamat datang kembali"}</h3>
    <p class="page-lead">${registering ? "Mulai perjalananmu untuk ikut bergerak." : "Masuk untuk melanjutkan kontribusimu."}</p>
    ${registering ? '<label for="fullName">Nama lengkap</label><input id="fullName" name="name" required autocomplete="name" placeholder="Nama lengkap">' : ""}
    <label for="email">Email</label><input id="email" name="email" required type="email" autocomplete="email" placeholder="nama@email.com">
    <label for="password">Kata sandi</label><input id="password" name="password" required type="password" minlength="8" autocomplete="${registering ? "new-password" : "current-password"}" placeholder="Minimal 8 karakter">
    ${registering ? '<label for="role">Peran yang diminati</label><select id="role" name="role"><option>Relawan</option><option>Donatur</option><option>Keduanya</option></select>' : ""}
    <button class="button button-primary" type="submit">${registering ? "Daftar sekarang" : "Masuk"} <span aria-hidden="true">↗</span></button>
    <p class="page-lead" style="font-size:10px;margin-top:15px">Ini masih demo tampilan. Pendaftaran dan login belum terhubung ke server.</p>
  </form>`;
}

function renderRoute() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const route = parts[0] || "";

  if (!route) {
    app.innerHTML = homeMarkup;
    renderCards("programGrid");
    bindFilters();
    return;
  }

  if (route === "program" && !parts[1]) {
    app.innerHTML = pageShell("PROGRAM & GERAKAN", "Pilih isu yang ingin kamu dukung.", "Ruang ini akan menampilkan program yang sudah diverifikasi dan dibuka untuk partisipasi.", 
      '<p class="data-note">Data yang tampil saat ini masih berupa contoh untuk keperluan desain.</p><div class="filter-row"><button class="chip active" data-filter="Semua">Semua</button><button class="chip" data-filter="Pendidikan">Pendidikan</button><button class="chip" data-filter="Lingkungan">Lingkungan</button><button class="chip" data-filter="Kemanusiaan">Kemanusiaan</button></div><div class="program-grid page-grid" id="programGrid"></div>');
    renderCards("programGrid");
    bindFilters();
    return;
  }

  if (route === "program" && parts[1]) {
    const selected = programs.find(item => String(item.id) === String(parts[1]));
    if (selected) {
      app.innerHTML = pageShell(selected.category.toUpperCase(), selected.title, selected.desc,
        `<div class="empty-panel"><p><b>${selected.place}</b> · ${selected.date}</p><p>Contoh tampilan penggalangan: ${selected.raised} dari ${selected.goal}.</p><div class="progress-track"><span style="width:${selected.progress}%"></span></div><p class="page-lead">Data ini hanya contoh dan belum berasal dari program atau transaksi yang berjalan.</p><a class="button button-primary" href="#/donasi">Lihat informasi donasi <span aria-hidden="true">↗</span></a></div>`);
      return;
    }
  }

  if (route === "donasi") {
    app.innerHTML = pageShell("DONASI", "Dukungan yang diberikan dengan jelas.", "Informasi kampanye, tujuan penggunaan dana, dan laporan penyaluran akan ditampilkan di sini. Sistem V1 dirancang menggunakan pembayaran manual dengan verifikasi admin.",
      '<div class="empty-panel"><h3>Informasi donasi sedang disiapkan.</h3><p class="page-lead">Belum ada kampanye aktif yang dapat menerima pembayaran. Mohon kembali setelah informasi resmi dipublikasikan.</p></div>');
    return;
  }

  if (route === "relawan" || route === "aktivitas") {
    app.innerHTML = pageShell("KEGIATAN RELAWAN", "Ada tempat untuk ikut membantu.", "Pilih kegiatan sesuai minat dan waktu yang kamu punya. Informasi penyelenggara, lokasi, dan jadwal akan dicantumkan sebelum pendaftaran dibuka.",
      '<div class="empty-panel"><h3>Bagaimana prosesnya?</h3><p class="page-lead">Daftar → Lengkapi Profil → Cari Aktivitas → Daftar → Verifikasi Admin → Diterima → Hadir → Selesai → Riwayat → Sertifikat.</p><a class="button button-primary" href="#/register">Buat akun relawan <span aria-hidden="true">↗</span></a></div>');
    return;
  }

  if (route === "register" || route === "login") {
    app.innerHTML = pageShell("AKUN KITA NYALA", route === "register" ? "Mulai dari satu langkah baik." : "Selamat datang kembali.", "Akunmu nantinya menjadi ruang untuk mengelola aktivitas dan kontribusi.", accountForm(route));
    document.getElementById("accountForm").addEventListener("submit", event => {
      event.preventDefault();
      toast("Form demo. Fitur akun belum terhubung ke server.");
    });
    return;
  }

  if (route === "dashboard") {
    app.innerHTML = pageShell("RUANG KONTRIBUSIMU", "Semua perjalanan dimulai dari sini.", "Dashboard relawan akan memuat aktivitas, status pendaftaran, riwayat, dan sertifikat.",
      '<div class="dashboard-grid"><div class="dash-tile"><b>0</b><span>Aktivitas diikuti</span></div><div class="dash-tile"><b>0</b><span>Pendaftaran berjalan</span></div><div class="dash-tile"><b>0</b><span>Sertifikat tersedia</span></div></div><div class="empty-panel"><h3>Aktivitasmu akan muncul di sini.</h3><a class="text-link" href="#/aktivitas">Jelajahi kegiatan <span aria-hidden="true">↗</span></a></div>');
    return;
  }

  const pages = {
    tentang: ["TENTANG KAMI", "Kebaikan tumbuh ketika orang-orang bertemu dan bergerak.", "Kita Nyala adalah ruang kolaborasi untuk relawan, donatur, dan penyelenggara kegiatan sosial. Tujuannya sederhana: mempertemukan kepedulian dengan aksi yang bisa dilakukan bersama."],
    cerita: ["CERITA KEGIATAN", "Setiap langkah punya cerita.", "Catatan dari kegiatan, orang-orang yang terlibat, dan hal-hal yang kita pelajari bersama akan hadir di sini."]
  };
  if (pages[route]) {
    const page = pages[route];
    app.innerHTML = pageShell(page[0], page[1], page[2], '<div class="empty-panel"><h3>Ruang cerita Kita Nyala</h3><p class="page-lead">Cerita kegiatan akan ditambahkan setelah dokumentasi dan persetujuan tersedia.</p></div>');
    return;
  }

  app.innerHTML = pageShell("HALAMAN", "Halaman belum tersedia.", "Kembali ke beranda untuk melihat ruang gerak Kita Nyala.", '<a class="button button-primary" href="#/">Kembali ke beranda</a>');
}

const mobileMenu = document.getElementById("mobileMenu");
if (mobileMenu) {
  mobileMenu.addEventListener("click", () => {
    const nav = document.getElementById("mainNav");
    const isOpen = nav.classList.toggle("open");
    mobileMenu.setAttribute("aria-expanded", String(isOpen));
  });
}

window.KITA_NYALA_SET_PROGRAMS = function (rows) {
  if (!Array.isArray(rows) || !rows.length) return;
  programs.splice(0, programs.length, ...rows);
  renderRoute();
};

window.addEventListener("hashchange", () => {
  renderRoute();
  const nav = document.getElementById("mainNav");
  if (nav) nav.classList.remove("open");
  if (mobileMenu) mobileMenu.setAttribute("aria-expanded", "false");
});

renderRoute();
