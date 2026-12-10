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
  let markup = '<form class="form-card" id="accountForm">';
  markup += '<h3>' + (registering ? 'Buat akun Kita Nyala' : 'Selamat datang kembali') + '</h3>';
  markup += '<p class="page-lead">' + (registering ? 'Mulai perjalananmu untuk ikut bergerak.' : 'Masuk untuk melanjutkan kontribusimu.') + '</p>';
  if (registering) {
    markup += '<label for="fullName">Nama lengkap</label><input id="fullName" name="name" required autocomplete="name" placeholder="Nama lengkap">';
    markup += '<label for="phone">Nomor WhatsApp (opsional)</label><input id="phone" name="phone" type="tel" autocomplete="tel" placeholder="08xxxxxxxxxx">';
  }
  markup += '<label for="email">Email</label><input id="email" name="email" required type="email" autocomplete="email" placeholder="nama@email.com">';
  markup += '<label for="password">Kata sandi</label><input id="password" name="password" required type="password" minlength="10" autocomplete="' + (registering ? 'new-password' : 'current-password') + '" placeholder="Minimal 10 karakter">';
  if (registering) {
    markup += '<label for="passwordConfirmation">Ulangi kata sandi</label><input id="passwordConfirmation" name="password_confirmation" required type="password" minlength="10" autocomplete="new-password" placeholder="Ulangi kata sandi">';
    markup += '<label class="terms-row"><input id="termsAccepted" name="terms_accepted" type="checkbox" required><span>Saya menyetujui ketentuan layanan dan kebijakan privasi Kita Nyala.</span></label>';
  }
  markup += '<button class="button button-primary" type="submit">' + (registering ? 'Daftar sekarang' : 'Masuk') + ' <span aria-hidden="true">↗</span></button>';
  markup += '<p id="accountMessage" class="page-lead" style="font-size:10px;margin-top:15px">Akun terhubung ke sistem Kita Nyala setelah backend diaktifkan.</p>';
  markup += '</form>';
  return markup;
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
    document.getElementById("accountForm").addEventListener("submit", async event => {
      event.preventDefault();
      const message = document.getElementById("accountMessage");
      const apiBase = String(window.KITA_NYALA_API_BASE_URL || "").replace(/\/+$/, "");
      if (!apiBase) {
        message.textContent = "Pendaftaran dan login belum dapat digunakan. Backend Kita Nyala sedang disiapkan.";
        return;
      }
      const values = new FormData(event.currentTarget);
      const registering = route === "register";
      const payload = {
        email: String(values.get("email") || "").trim(),
        password: String(values.get("password") || "")
      };
      if (registering) {
        payload.name = String(values.get("name") || "").trim();
        payload.phone = String(values.get("phone") || "").trim();
        payload.password_confirmation = String(values.get("password_confirmation") || "");
        payload.terms_accepted = document.getElementById("termsAccepted").checked;
        payload.terms_version = "V1";
        payload.privacy_version = "V1";
      }
      message.textContent = registering ? "Membuat akun…" : "Memeriksa akun…";
      try {
        const response = await fetch(apiBase + (registering ? "/api/auth/register" : "/api/auth/login"), {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(payload),
          cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result?.error?.message || "Permintaan tidak berhasil.");
        sessionStorage.setItem("kn_user_token", result.data.access_token);
        message.textContent = registering ? "Akun berhasil dibuat. Membuka dashboard…" : "Berhasil masuk. Membuka dashboard…";
        location.hash = "#/dashboard";
      } catch (error) {
        message.textContent = error.message || "Terjadi kesalahan. Coba lagi.";
      }
    });
    return;
  }

  if (route === "dashboard") {
    app.innerHTML = pageShell("RUANG KONTRIBUSIMU", "Semua perjalanan dimulai dari sini.", "Pantau aktivitas, status pendaftaran, dan kontribusimu.",
      '<div id="memberDashboard" class="empty-panel"><p class="page-lead">Memuat data akun…</p></div>');
    const token = sessionStorage.getItem("kn_user_token") || "";
    const target = document.getElementById("memberDashboard");
    if (!token) {
      target.innerHTML = '<h3>Masuk untuk membuka dashboard.</h3><a class="button button-primary" href="#/login">Masuk ke akun</a>';
      return;
    }
    const apiBase = String(window.KITA_NYALA_API_BASE_URL || "").replace(/\/+$/, "");
    if (!apiBase) {
      target.innerHTML = '<h3>Backend belum aktif.</h3><p class="page-lead">Dashboard akan tersedia setelah sistem backend dihubungkan.</p>';
      return;
    }
    const headers = { "Authorization": "Bearer " + token, "Accept": "application/json" };
    const loadDashboard = async () => {
      const paths = ["/api/auth/me","/api/me/applications","/api/me/donations","/api/me/volunteer-profile"];
      const responses = await Promise.all(paths.map(path => fetch(apiBase + path, { headers, cache: "no-store" })));
      const parsed = await Promise.all(responses.map(response => response.json()));
      if (responses.some((response,index) => !response.ok || !parsed[index].success)) throw new Error("Sesi tidak berlaku. Silakan masuk kembali.");
      const user = parsed[0].data.user;
      const applications = Array.isArray(parsed[1].data) ? parsed[1].data : [];
      const donations = Array.isArray(parsed[2].data) ? parsed[2].data : [];
      const profile = parsed[3].data;
      const clean = value => String(value || "").replace(/[<>&"]/g, "");
      const profileSection = profile
        ? '<div class="empty-panel"><h3>Profil relawan</h3><p class="page-lead">Status: <b>' + clean(profile.status) + '</b></p>' +
          '<button class="button button-paper" id="editVolunteerProfile" type="button">Lengkapi / ubah profil</button></div>'
        : '<div class="empty-panel"><h3>Mulai sebagai relawan</h3><p class="page-lead">Lengkapi profil relawan untuk mendaftar kegiatan.</p><button class="button button-primary" id="createVolunteerProfile" type="button">Buat profil relawan</button></div>';
      target.innerHTML =
        '<h3>Halo, ' + clean(user.name || "Teman Kita Nyala") + '.</h3>' +
        '<div class="dashboard-grid"><div class="dash-tile"><b>' + applications.length + '</b><span>Pendaftaran aktivitas</span></div>' +
        '<div class="dash-tile"><b>' + donations.length + '</b><span>Riwayat donasi</span></div>' +
        '<div class="dash-tile"><b>' + applications.filter(item => item.status === "COMPLETED").length + '</b><span>Aktivitas selesai</span></div></div>' +
        profileSection +
        '<div class="empty-panel"><h3>Perjalanan kontribusimu</h3><p class="page-lead">Status pendaftaran dan riwayat donasimu diperbarui dari backend.</p><a class="text-link" href="#/aktivitas">Jelajahi kegiatan <span aria-hidden="true">↗</span></a></div>' +
        '<div id="volunteerProfileEditor"></div>';
      const openProfile = () => {
        const editor = document.getElementById("volunteerProfileEditor");
        const saved = profile || {};
        editor.innerHTML = '<form class="form-card" id="volunteerProfileForm"><h3>Profil relawan</h3>' +
          '<label for="vpBio">Ceritakan sedikit tentang dirimu (min. 20 karakter)</label><textarea id="vpBio" name="bio" required minlength="20" rows="4">' + clean(saved.bio) + '</textarea>' +
          '<label for="vpCity">Kota domisili</label><input id="vpCity" name="city" required value="' + clean(saved.city) + '">' +
          '<label for="vpBirthDate">Tanggal lahir</label><input id="vpBirthDate" name="birth_date" type="date" required value="' + clean(saved.birth_date) + '">' +
          '<label for="vpAvailability">Ketersediaan waktu</label><input id="vpAvailability" name="availability" required placeholder="Contoh: Akhir pekan" value="' + clean(saved.availability) + '">' +
          '<label for="vpGender">Jenis kelamin (opsional)</label><select id="vpGender" name="gender"><option value="">Tidak diisi</option><option value="Laki-laki">Laki-laki</option><option value="Perempuan">Perempuan</option></select>' +
          '<button class="button button-primary" type="submit">Simpan profil</button><p id="vpMessage" class="page-lead" style="font-size:10px;margin-top:12px"></p></form>';
        const gender = document.getElementById("vpGender");
        if (gender && saved.gender) gender.value = saved.gender;
        document.getElementById("volunteerProfileForm").addEventListener("submit", async event => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const payload = {
            bio:String(form.get("bio") || "").trim(),
            city:String(form.get("city") || "").trim(),
            birth_date:String(form.get("birth_date") || ""),
            availability:String(form.get("availability") || "").trim(),
            gender:String(form.get("gender") || "")
          };
          const message = document.getElementById("vpMessage");
          message.textContent = "Menyimpan profil…";
          try {
            const path = "/api/me/volunteer-profile";
            const response = await fetch(apiBase + path, {
              method:profile ? "PATCH" : "POST", headers:Object.assign({},headers,{"Content-Type":"application/json"}),
              body:JSON.stringify(payload), cache:"no-store"
            });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result?.error?.message || "Profil belum dapat disimpan.");
            toast(result.message || "Profil relawan berhasil disimpan.");
            await loadDashboard();
          } catch (error) { message.textContent = error.message; }
        });
      };
      const createButton = document.getElementById("createVolunteerProfile");
      const editButton = document.getElementById("editVolunteerProfile");
      if (createButton) createButton.addEventListener("click",openProfile);
      if (editButton) editButton.addEventListener("click",openProfile);
      if (!profile) openProfile();
    };
    loadDashboard().catch(error => {
      sessionStorage.removeItem("kn_user_token");
      target.innerHTML = '<h3>' + String(error.message).replace(/[<>&"]/g, "") + '</h3><a class="button button-primary" href="#/login">Masuk kembali</a>';
    });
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
