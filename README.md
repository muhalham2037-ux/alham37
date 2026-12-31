# 🐎 Pacu Kuda — Lintasan Nusantara

Game balap kuda **co-op multiplayer real-time** yang bisa langsung dimainkan bareng teman di browser — tanpa install aplikasi, cukup bagikan kode room. Bertema lintasan Nusantara dengan 4 tim, 8 kuda, dan satu garis finis.

> Satu Tim. Dua Kuda. Satu Garis Finis.

---

## ✨ Fitur

- **Co-op beneran** — 2 pemain dalam satu tim, masing-masing mengendarai satu kuda. Poin tim adalah jumlah posisi finis kedua kuda (poin terkecil jadi juara).
- **Mode single player** — klik **Main Sendiri vs Bot** untuk langsung masuk lintasan tanpa membuat room. Kamu bermain bersama partner bot dan melawan tiga tim bot; semua kontrol, Sinergi, Serangan Beregu, dan hasil akhir tetap tersedia.
- **Room pakai kode** — buat room, bagikan kode 4 huruf atau tautan undangan, teman langsung gabung dari HP maupun laptop.
- **2–8 pemain** — 4 tim (Kencana, Samudra, Rimba, Merapi). Slot kosong otomatis diisi bot saat balapan dimulai. Dua pemain pertama yang bergabung otomatis menjadi partner satu tim; tim bisa ditukar di lobby.
- **Serangan Beregu** — jaga jarak dengan partner (maks. 14 m) untuk mengisi meter Sinergi. Saat penuh, tekan `F` dan kedua kuda melesat bersama.
- **Kontrol responsif** — keyboard (`A`/`D` atau panah, tahan `Spasi`, `F`) dan tombol sentuh untuk HP.
- **Multiplayer real-time** — fisika balapan dihitung di server (30 Hz) dan diinterpolasi di klien, jadi semua pemain melihat balapan yang sama.
- **Host fleksibel** — host bisa mengatur kesulitan bot (Santai, Seimbang, Lincah), memulai balapan, dan kendali otomatis pindah ke pemain lain bila host keluar.
- **Tetap lancar** — pemain yang keluar/terputus di tengah balapan akan diteruskan bot sampai garis finis; setelah selesai siapa pun bisa **Main Lagi** (rematch) atau **Kembali ke Lobby**.
- **Visual & suara prosedural** — lintasan, kuda, joki, gunung, dan efek digambar dengan Canvas 2D; efek suara & musik latar dibuat dengan Web Audio API (tanpa file audio eksternal, bisa dibisukan).

---

## 🚀 Menjalankan

Prasyarat: **Node.js 18+** (disarankan 20+) dan npm.

```bash
npm install
npm start
```

Buka [http://localhost:3000](http://localhost:3000) di browser.

- Mode pengembangan dengan auto-restart: `npm run dev`
- Ganti port: set variabel lingkungan `PORT` (default `3000`), misalnya `PORT=8080 npm start` (PowerShell: `$env:PORT=8080; npm start`).
- Ingin main dengan teman di jaringan yang sama (Wi-Fi rumah)? Teman cukup membuka `http://<IP-komputer-host>:3000`. Untuk teman di luar jaringan, jalankan server di host publik / tunnel lalu bagikan tautannya.

Dependensi runtime hanya `express` dan `socket.io`. Semua aset (font, ikon, favicon, gambar) disajikan lokal dari folder `public/`.

---

## 🎮 Cara Bermain

### 1. Buat / gabung room

1. Buka beranda, isi **Nama Joki** (maks. 16 karakter).
2. Klik **Buat Room Baru** → masuk lobby dan dapatkan **kode room 4 huruf**.
3. Bagikan kode (tombol salin kode/tautan atau tombol bagikan) ke teman.
4. Teman membuka beranda, mengisi namanya, memasukkan kode room di kolom **KODE**, lalu klik **Gabung** — atau langsung buka tautan `http://localhost:3000/?room=KODE`.

### Mode single player

Isi nama joki, pilih kesulitan bot (Santai, Seimbang, atau Lincah), lalu klik **Main Sendiri vs Bot**. Balapan berjalan langsung di browser dan tidak membutuhkan room atau pemain lain. Tim kamu akan mendapat satu partner bot, sementara tiga tim lain juga diisi bot. Setelah finis, tombol **Main Lagi** memulai balapan solo baru.

### 2. Lobby

- Lihat 4 kartu tim. Tim kamu ditandai **TIM KAMU**; klik kartu tim lain yang masih punya slot kosong untuk pindah tim.
- **Host** (pemain pertama) bisa memilih tingkat kesulitan bot dan menekan **Mulai Balapan**. Pemain lain melihat catatan untuk menunggu host.
- Slot kosong akan diisi bot saat balapan dimulai.

### 3. Kontrol

| Aksi | Keyboard | Layar sentuh |
| --- | --- | --- |
| Boost ritme | Ketik kata yang muncul secepat mungkin | Kolom ketik di tengah layar |
| Sprint | Tahan `Spasi` | Tahan tombol **PACU** |
| Serangan Beregu | Otomatis saat Sinergi 100% | Otomatis saat Sinergi 100% |
| Jeda / keluar | `Esc` → konfirmasi keluar | Tombol **✕** di kanan atas |

### 4. Aturan balapan

- **Lari otomatis:** Kuda tetap berlari tanpa input. Selesaikan satu kata dengan benar untuk mendapat **Boost Ritme otomatis**. Kata yang lebih panjang memberi boost lebih besar.
- **Salah ketik:** Kata yang salah membuat kuda kehilangan sekitar 28% kecepatan, ritme terkunci setengah detik, dan input mendapat jeda singkat. Ketik dengan teliti agar tidak tertinggal.
- **Boost adaptif:** Besar Boost Ritme menyesuaikan kecepatan saat ini. Kuda yang tertinggal mendapat dorongan lebih besar dan durasi sedikit lebih panjang, sedangkan kuda yang sudah kencang mendapat dorongan lebih kecil agar permainan tetap seimbang.
- **Sprint:** Tahan `Spasi` / `PACU` untuk melesat lebih cepat. Sprint menguras stamina 20/detik; tanpa sprint stamina pulih 8,5/detik. Jika stamina habis, kuda **kehabisan napas** (tidak bisa sprint 1,5 detik) — lepas tombol lalu tekan lagi setelah pulih.
- **Sinergi Tim:** Saat kedua kuda satu tim berlari berdekatan (jarak ≤ 14 m), meter Sinergi naik 9/detik (dan turun perlahan bila berjauhan). Saat mencapai **100%**, pemain bisa menekan `F` / **SERANG**.
- **Serangan Beregu:** Aktif otomatis saat Sinergi mencapai 100%. Memberi kedua kuda satu tim lonjakan kecepatan instan +2,3 m/s, menambah stamina +12, dan menaikkan batas kecepatan tim sebesar 15% selama 3,6 detik. Sinergi kembali ke 0 setelah dipakai.
- **Garis finis:** Balapan sepanjang **900 meter**. Kuda yang belum finis 15 detik setelah kuda pertama finis (atau melewati batas waktu balapan) dicatat **DNF**.
- **Skor tim:** Jumlah posisi finis kedua kuda. Contoh: finis #1 dan #4 = 5 poin. **Poin terkecil menjadi juara.** Jika poin sama, posisi finis terbaik yang menentukan.
- **Kesulitan bot:**
  - **Santai** — bot lebih lambat & jarang sprint, cocok untuk pemanasan.
  - **Seimbang** — bot cukup lincah; andalkan kerja sama tim.
  - **Lincah** — bot cepat, sprint rapi, dan sigap memakai Serangan Beregu.

### 5. Setelah finis

Overlay hasil menampilkan klasemen akhir 4 tim beserta urutan finis tiap kuda. Semua pemain bisa:

- **Main Lagi** — langsung memulai balapan baru (rematch) dengan pengaturan yang sama.
- **Kembali ke Lobby** — mengubah tim atau kesulitan bot sebelum balapan berikutnya.
- **Salin Hasil** — menyalin ringkasan hasil ke clipboard untuk dibagikan.

---

## 🧠 Cara Kerja Singkat

- **Server authoritative.** `server.js` menyimpan daftar room di memori dan menjalankan simulasi fisika tiap balapan pada 30 Hz: langkah kuda, keseleo, sprint/stamina, Sinergi, Serangan Beregu, bot, garis finis, dan klasemen. Klien mengirim niat pemain (`race:stride`, `race:sprint`, `race:boost`) lalu menerima `race:snapshot` dan menggambar ulang lintasan dengan interpolasi + extrapolasi pendek agar gerakan halus.
- **Sinkronisasi jam.** Snapshot membawa `serverNow`; klien memperkirakan selisih jam dengan server dan menampilkan snapshot tertunda ±90 ms untuk interpolasi.
- **Bot.** Bot memakai ritme langkah dan logika sprint/boost sendiri sesuai tingkat kesulitan. Jika pemain keluar saat balapan, kudanya langsung berubah menjadi bot; jika host keluar, host dimigrasikan ke pemain berikutnya; room dihapus otomatis bila kosong.
- **Tanpa aset eksternal wajib.** Latar, kuda, joki, partikel, dan konfeti digambar prosedural di Canvas 2D (`public/js/render.js`, `public/js/art.js`); suara dan musik latar disintesis dengan Web Audio API (`public/js/audio.js`).
- **Font lokal.** Bebas Neue dan Plus Jakarta Sans di-vendor di `public/assets/fonts/` (lisensi SIL Open Font License).

---

## 📁 Struktur Proyek

```text
.
├── package.json
├── server.js                 # Express + Socket.IO: room, lobby, simulasi balapan 30 Hz
├── README.md
└── public/
    ├── index.html            # Beranda, lobby, layar balapan, overlay hasil, modal
    ├── assets/
    │   ├── favicon.svg
    │   └── fonts/            # Bebas Neue + Plus Jakarta Sans (woff2 lokal)
    ├── css/
    │   ├── styles.css        # Entri @import
    │   ├── base.css          # Variabel, reset, tombol, input, modal, toast
    │   ├── home.css          # Hero, nav, kartu mulai, ticker
    │   ├── content.css       # Fitur, cara bermain, footer
    │   ├── lobby.css         # Kartu tim, segmented kontrol, catatan tunggu
    │   ├── race.css          # HUD, papan klasemen, hitung mundur, dock kontrol
    │   └── results.css       # Overlay hasil, podium, konfeti
    └── js/
        ├── shared.js         # Konstanta & metadata bersama server–klien
        ├── app.js            # Logika klien: socket, layar, lobby, HUD, input, hasil
        ├── hero.js           # Demo balapan latar beranda
        ├── render.js         # Renderer lintasan & kuda (Canvas 2D)
        ├── art.js            # Helper warna, sprite kuda & joki, palem
        └── audio.js          # SFX & musik latar (Web Audio API)
    └── words/
        └── words.js          # Daftar kata yang tampil saat balapan
    └── customization/
        └── customization.js  # Preset warna kuda dan karakter
```

### Menambah kata untuk mekanik mengetik

Buka file `public/words/words.js`, lalu tambahkan kata baru di dalam array `WORD_BANK`:

```js
export const WORD_BANK = [
  'PACU',
  'KUDA',
  'KATA BARU',
];
```

Sebaiknya gunakan huruf kapital tanpa tanda baca. Setelah mengubah file, refresh browser. Kata baru akan langsung ikut muncul pada balapan berikutnya.

### Kustomisasi karakter dan kuda

Di beranda, buka **Kustomisasi kuda & karakter**, lalu pilih warna kuda, surai, dan baju joki. Pilihan tersimpan otomatis di browser. Preset warna bawaan dapat diedit di `public/customization/customization.js`.

### Event Socket.IO utama

| Arah | Event | Keterangan |
| --- | --- | --- |
| Klien → server | `room:create`, `room:join`, `room:switchTeam`, `room:settings`, `room:start`, `room:rematch`, `room:lobby`, `room:leave` | Semua memakai acknowledgement `{ ok, error? }`. |
| Klien → server | `race:stride { side }`, `race:sprint { active }`, `race:boost` | Input pemain selama balapan. |
| Server → klien | `room:state` | Komposisi room, host, pengaturan, daftar pemain per tim. |
| Server → klien | `race:starting`, `race:snapshot`, `race:event`, `race:finished` | Mulai balapan, snapshot 30 Hz, kejadian (keseleo, siap boost, Serangan Beregu, kehabisan napas, finis), dan hasil akhir. |

---

## 🛠️ Catatan Pengembangan

- Tidak ada build step: frontend memakai ES module native dan disajikan langsung oleh Express dari folder `public/`.
- Untuk pengujian manual cepat buka dua jendela browser (atau satu jendela + satu ponsel di jaringan yang sama): buat room di jendela pertama, gabung dengan kodenya di jendela kedua.
- Kesehatan server bisa dicek di `GET /healthz` → `{ "ok": true, "rooms": <jumlah room aktif> }`.
