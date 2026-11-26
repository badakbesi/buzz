# Protokol NusaChat v0.1 (draf Quick, 26 Nov 2026 20.10 — dibaca pencipta sebelum kode)

Satu server (`nusachat-server`, Rust) menyajikan antarmuka web dan satu WebSocket. Keputusan pencipta: server Rust (NK1), semua fitur
sekaligus (NK2), lokal dulu (NK3), **server menyimpan semua riwayat** (NK4, 26 Nov 20.00).

## 1. Sambungan
- Alamat: `https://<ip-pc>:28900/` (antarmuka) dan `wss://<ip-pc>:28900/ws` (protokol). HTTPS lokal dengan sertifikat buatan server
  (dibuat sekali, disimpan di `data/`), karena kamera/mikrofon/berbagi layar hanya diizinkan browser di HTTPS atau `localhost`.
  `http://localhost:28900` juga dibuka untuk uji di PC yang sama.
- Satu pesan WebSocket = satu objek JSON teks, paling besar 64 KiB. Bentuk:
  - dari klien: `{"id": <nomor permintaan>, "op": "<perintah>", ...data}`
  - jawaban server: `{"re": <id>, "ok": true, ...data}` atau `{"re": <id>, "ok": false, "galat": "<kode>", "pesan": "<teks>"}`
  - peristiwa server: `{"ev": "<peristiwa>", ...data}` (tanpa `re`)
- Kode galat tetap (contoh): `belum_masuk`, `handle_dipakai`, `sandi_salah`, `tidak_ada`, `dilarang`, `terkunci`, `penuh`, `diblokir`,
  `terlalu_cepat`, `tidak_sah`.
- Batas laju per sambungan: 10 pesan/detik, ledakan 30; pesan obrolan 3/detik. Lewat batas: galat `terlalu_cepat`; terus-menerus:
  sambungan ditutup.
- Detak: server mengirim ping WebSocket tiap 20 detik; tanpa jawaban 60 detik = sambungan putus, status kehadiran menjadi `offline`
  sesudah 30 detik (memberi waktu sambung ulang).

## 2. Akun dan sesi
| op | Data | Jawaban / catatan |
|---|---|---|
| `daftar` | `handle`, `sandi`, `nama`, `kota`, `minat`, `warna` | `token`, `profil`. Handle 2–24 karakter `[A-Za-z0-9_-]`, unik tanpa beda huruf besar/kecil. Sandi minimal 8 karakter, disimpan Argon2id |
| `masuk` | `handle`, `sandi`, `ingat` | `token`, `profil`, keadaan awal (bagian 3) |
| `tamu` | `nick`, `status` (`online`/`invisible`) | `token` sesi saja; nick diberi akhiran bila bentrok dengan handle terdaftar; tanpa kontak, tidak bisa membuat ruang, riwayat pribadi hilang saat keluar |
| `lanjut` | `token` | sambung ulang tanpa sandi; token sesi 30 hari bila `ingat` (bawaan), selain itu 24 jam. Tamu tidak bisa `lanjut`: nick dilepas saat sambungan putus |
| `saya` | — | profil sendiri |
| `ping` | — | `waktu` server (milidetik) |
| `keluar` | — | token dicabut (tamu: nick dilepas) |
| `profil_ubah` | `nama`, `pesan_status`, `kota`, `minat`, `warna`, `catatan` | peristiwa `profil` ke kontak |
| `sandi_ubah` | `lama`, `baru` | semua token lain dicabut |

Pelaksanaan server v0.1 (Q202b): `daftar`, `masuk`, `tamu`, `lanjut`, `keluar`, `saya`, `ping`. Jawaban `daftar`/`masuk` memuat
`token`, `profil`, `umur_sesi` (detik). Database menyimpan sidik SHA-256 token, bukan tokennya. Op lain: `tidak_dikenal` sampai Q202c.

## 3. Keadaan awal sesudah masuk
Jawaban `masuk`/`lanjut` memuat: profil sendiri, kontak (dengan grup, catatan, status kehadiran), permintaan pertemanan masuk/keluar,
daftar blokir/abaikan, ruang yang sedang diikuti, tab terakhir, notifikasi belum dibaca (paling banyak 100), dan pengaturan (bahasa,
tema, tampilan bubble/IRC). Riwayat pesan tidak ikut; diambil per tab dengan `riwayat`.

## 4. Kehadiran
- `status` (`online`, `away`, `busy`, `invisible`, `offline`) + `pesan_status`. `invisible` terlihat `offline` bagi orang lain.
- Idle otomatis: tanpa aktivitas 10 menit = `idle` di daftar penghuni ruang (status tetap).
- Peristiwa `hadir` (`user`, `status`, `pesan_status`, `idle_menit`) dikirim ke kontak dan ke penghuni ruang yang sama.

## 5. Kontak
| op | Catatan |
|---|---|
| `teman_minta` (`handle`, `salam`, `grup`) | peristiwa `teman_permintaan` ke tujuan |
| `teman_terima` / `teman_tolak` (`dari`, `grup`) | peristiwa `teman_baru` ke kedua pihak |
| `teman_hapus`, `teman_grup` (pindah grup), `teman_catatan` | grup: `Keluarga`, `Rekan Kerja`, `Teman Nongkrong` |
| `abaikan` / `abaikan_batal` | pesan dan suara dari orang itu tidak ditampilkan (masih diterima server) |
| `blokir` / `blokir_batal` | tidak bisa mengirim pesan pribadi, buzz, panggilan, berkas, atau permintaan; tidak melihat kehadiran |
| `cari` (`kata`) | handle/nama/kota/minat, paling banyak 20 |

### Pelaksanaan server (Q202c1)
- Jawaban `daftar`, `masuk`, `lanjut` memuat `keadaan` = `{kontak, permintaan_masuk, permintaan_keluar, blokir, abaikan, grup}`; op `keadaan`
  mengambilnya lagi. Setiap kontak: `handle, nama, kota, minat, warna, pesan_status, status, idle_menit, bergabung, tamu, grup, catatan`.
  Profil sendiri memuat `status` (pilihan terakhir, disimpan) dan `dibuat`.
- `status` (`status`, `pesan_status` opsional): tamu hanya `online`/`invisible`. Peristiwa `hadir` (`user, status, pesan_status,
  idle_menit`) ke semua yang menyimpan orang itu sebagai kontak; bila orang itu memblokir penerima: `offline` dan `pesan_status` kosong.
  Sambungan terakhir putus: `offline` diumumkan sesudah tenggang (bawaan 30 detik, opsi server `--tenggang`); `keluar`: segera.
- Op tambahan: `teman_batal` (`handle`, batalkan permintaan sendiri; peristiwa `permintaan_batal` ke tujuan), `whois` (`handle`), `cari`
  (`kata` ≥ 2 karakter; hasil memuat `teman`). Meminta orang yang sudah meminta kita = langsung berteman (`teman: true`).
- Peristiwa: `teman_permintaan` (`dari`), `permintaan_terkirim` (`ke`, ke sesi lain sendiri), `teman_baru` (`kontak`), `teman_dihapus`
  (`user`), `permintaan_batal` (`dari`), `profil` (`user` + kolom profil), `sesi_dicabut` (sesudah `sandi_ubah`, ke sesi lain sendiri).
- Galat tambahan: `diblokir` (tujuan memblokir pengirim), `dilarang` untuk tamu pada op kontak.

## 6. Ruang publik
- Ruang: `id`, `nama` (`#Nama-Ruang`), `topik`, `motd`, `kategori` (`Kota & Daerah`, `Minat & Hobi`, `Teknologi & Kode`, `Ngobrol
  Santai`), `maks` (bawaan 50), `kunci` (sandi ruang, Argon2id), `sementara` (hilang saat kosong 10 menit), `pemilik`, `mod`.
- op: `ruang_daftar` (kategori, kata), `ruang_buat` (anggota terdaftar), `ruang_masuk` (`id`, `sandi`), `ruang_keluar`,
  `ruang_ubah` (topik, motd, kunci; pemilik/mod), `ruang_mod` (beri/cabut mod; pemilik), `ruang_kick` (`user`, `alasan`), `ruang_mute`
  (`user`, `menit`), `ruang_ban` (`user`, `menit` atau selamanya).
- Peristiwa: `ruang_penghuni` (daftar lengkap saat masuk), `ruang_gabung`, `ruang_pergi`, `ruang_berubah`, `ruang_dikick`.
- Ruang awal dibuat server bila kosong: `#Lobi-Nusantara` (dan contoh lain dari antarmuka) dengan pemilik akun admin pertama.

## 7. Pesan
- Tujuan: `{"ke": "ruang", "id": ...}` atau `{"ke": "pribadi", "user": ...}`.
- op `kirim`: `tujuan`, `teks` (≤ 4.000 karakter), `jenis` (`teks`, `aksi` untuk `/me`), `balas_ke` (id pesan). Jawaban: `id` pesan,
  `waktu` (server, milidetik UTC). Peristiwa `pesan` ke semua penerima; pengirim mendapat `terkirim` bila penerima pribadi sedang online,
  `terbaca` saat tab dibuka.
- op `reaksi`: `pesan`, `kunci` (`like`, `laugh`, `heart`, `cool`, `fire`, `coffee`), `nyala` (benar/salah). Peristiwa `reaksi`.
- op `buzz` (pribadi): paling banyak 1 per 10 detik per tujuan. Peristiwa `buzz`.
- op `ubah` / `hapus` pesan sendiri: dalam 15 menit; mod boleh menghapus pesan di ruangnya. Riwayat menyimpan tanda "diubah"/"dihapus".
- Pesan sistem (gabung, pergi, kick, topik, panggilan) dibuat server dan ikut riwayat ruang.
- **Riwayat (NK4):** semua pesan ruang dan pribadi disimpan di SQLite server, tanpa batas waktu; `riwayat` (`tujuan`, `sebelum` id,
  `jumlah` ≤ 100) mengambil halaman ke belakang. Pesan pribadi tamu dihapus saat tamu keluar. Pesan disimpan **tidak terenkripsi
  ujung-ke-ujung**: pengelola server bisa membacanya (dicatat di layar masuk, menggantikan tulisan "Nol Penyimpanan Server").

## 8. Perintah slash (diurai klien, dikirim sebagai op biasa)
`/me <aksi>`, `/join #ruang [sandi]`, `/part`, `/msg @user <teks>`, `/away [pesan]`, `/back`, `/topic <teks>`, `/motd <teks>`,
`/kick @user [alasan]`, `/mute @user <menit>`, `/ban @user [menit]`, `/op @user`, `/deop @user`, `/ignore @user`, `/block @user`,
`/buzz @user`, `/whois @user`, `/clear` (lokal), `/help`.

## 9. Notifikasi
Server membuat notifikasi tersimpan untuk: sebutan `@handle`, pesan pribadi saat tab tertutup, buzz, reaksi atas pesan sendiri,
permintaan pertemanan, berkas selesai, panggilan tak terjawab. op `notif_daftar`, `notif_baca` (`id` atau `tujuan`). Peristiwa `notif`.

### Pelaksanaan server (Q202c2): ruang, pesan, notifikasi
- Kunci ruang di op adalah **`ruang`** (id angka atau nama, `#` boleh tidak ditulis), karena `id` dipakai nomor permintaan. Tujuan pesan:
  `tujuan: {"ke": "ruang", "id": <id ruang>}` atau `{"ke": "pribadi", "user": "<handle>"}`. Pesan ruang hanya untuk sambungan yang sudah
  `ruang_masuk`. **Tamu hanya bisa mengobrol di ruang**: tidak ada pesan pribadi, buzz, notifikasi, atau membuat ruang untuk tamu.
- Ruang awal (dibuat bila tabel ruang kosong): `#Lobi-Nusantara`, `#Ngopi-Malam`, `#Bandung-Raya`, `#Surabaya-Timur`, `#Bengkel-Rust`,
  `#Kopi-dan-Buku`, tanpa pemilik (admin server berperan pemilik). Ruang: `id, nama, topik, motd, kategori, maks, online, terkunci,
  sementara, pemilik`. Peran: `pemilik`/`admin` (peringkat 3), `mod` (2), `anggota`/`tamu` (1); moderasi hanya terhadap peringkat lebih rendah.
- `ruang_daftar` (`kategori`, `kata` opsional; urut penghuni terbanyak). `ruang_buat` (`nama`, `kategori`, `topik`, `maks` 2-500,
  `sandi` ≥ 4 karakter opsional, `sementara`); ruang sementara dihapus sesudah kosong selama `--sementara` detik (bawaan 600).
  `ruang_masuk` (`ruang`, `sandi`) menjawab `ruang, peran, penghuni, riwayat` (50 pesan terakhir); galat `terkunci`, `penuh`, `dilarang`
  (dilarang masuk). `ruang_keluar`. `ruang_ubah` (`topik`, `motd`: mod ke atas; `sandi` (kosong = buka), `maks`: pemilik/admin).
  `ruang_mod` (`user`, `nyala`), `ruang_kick` (`user`, `alasan`), `ruang_mute` (`user`, `menit` 0-1440, 0 = cabut; di memori),
  `ruang_ban` (`user`, `menit` 0-525600, 0 = selamanya; tamu tidak bisa dilarang), `ruang_ban_batal` (`user`).
- Peristiwa ruang: `ruang_gabung` (`ruang`, `penghuni`), `ruang_pergi` (`ruang`, `user`), `ruang_berubah` (`ruang`), `ruang_peran`
  (`ruang`, `user`, `peran`), `ruang_dikick` (`ruang`, `nama`, `oleh`, `alasan`, `ban`). Gabung, pergi, topik, mod, kick, bisu, dan
  larangan juga dicatat sebagai pesan jenis `gabung`, `pergi`, `sistem`.
- Pesan: `id, ruang (null = pribadi), dari, ke, jenis (teks/aksi/buzz/gabung/pergi/sistem), teks, balas_ke {id, dari, teks, dihapus},
  waktu (ms), diubah (ms, 0 = belum), dihapus, reaksi {kunci: [handle]}`. `kirim` menjawab `id, waktu, pesan` (+ `terkirim` untuk
  pribadi = penerima sedang tersambung); batas 3 pesan/detik, ledakan 10 (`terlalu_cepat`). `riwayat` (`tujuan`, `sebelum`, `jumlah`
  ≤ 100) menjawab `pesan, lagi` (+ `dibaca_sampai` untuk pribadi). `reaksi` (`pesan`, `kunci`, `nyala`), `ubah` (`pesan`, `teks`),
  `hapus` (`pesan`; sendiri 15 menit, mod ruang kapan saja), `buzz` (`user`, sekali per 10 detik per tujuan), `baca` (`user`;
  menandai pesan dan notifikasi pribadi dari orang itu).
- Peristiwa pesan: `pesan`, `pesan_ubah` (`pesan`), `pesan_hapus` (`pesan` id, `ruang`, `oleh`), `reaksi` (`pesan`, `ruang`, `kunci`, `user`,
  `nyala`), `terbaca` (`user`, `sampai`).
- Notifikasi (`jenis`: `mention`, `pm` (penerima offline saat dikirim), `buzz`, `reaksi`, `teman`): `id, jenis, judul, isi, tujuan_jenis,
  tujuan, dari, waktu, dibaca`; 500 terakhir per akun. `notif_daftar` (100 terbaru + `belum`), `notif_baca` (`notif` id, atau
  `tujuan_jenis` + `tujuan`, atau `semua: true`). Peristiwa `notif`. Keadaan awal memuat `notif_belum`.

## 10. Sinyal WebRTC (berkas, panggilan, ruang suara)
Server hanya meneruskan sinyal; isi berkas, suara, dan video berjalan langsung antarperangkat. Di jaringan lokal tanpa STUN/TURN
(NK3); `ice_servers` diumumkan server agar nanti bisa diisi STUN/TURN tanpa ubah klien.
- op `sinyal`: `ke` (user), `sesi` (id), `jenis` (`offer`, `answer`, `ice`, `tutup`), `data`. Diteruskan sebagai peristiwa `sinyal`
  hanya bila kedua pihak tidak saling blokir dan berada di sesi yang sama.
- **Berkas**: op `berkas_tawar` (`ke`, `nama`, `ukuran`, `tipe`, `sha256`); penerima `berkas_terima`/`berkas_tolak`; lalu sinyal dan
  DataChannel; kedua pihak melapor `berkas_selesai` (sha256 cocok) atau `berkas_batal`. Kartu transfer di riwayat dibuat server.
  Batas ukuran 2 GiB per berkas (di HP dibatasi memori browser).
- **Panggilan pribadi**: `panggil` (`ke`, `video`), `panggil_terima`, `panggil_tolak`, `panggil_tutup`; peristiwa `panggilan_masuk`,
  `panggilan_berubah`. Tak dijawab 45 detik = tak terjawab.
- **Ruang suara (lounge)**: `suara_masuk` (`ruang`), `suara_keluar`, `suara_keadaan` (`mic`, `kamera`, `layar`, `bicara`). Peristiwa
  `suara_peserta`. Mesh: setiap peserta membuat koneksi ke semua peserta lain; batas 6 peserta per ruang suara (NK2, lokal). PTT dan
  deteksi bicara di klien; `bicara` hanya untuk tampilan.

## 11. Penyimpanan (SQLite `data/nusachat.db`)
Tabel: `akun`, `sesi`, `kontak`, `permintaan`, `blokir`, `ruang`, `ruang_peran`, `ruang_ban`, `pesan`, `reaksi`, `baca`, `notif`,
`berkas_catatan`, `pengaturan`. Mode WAL, cadangan = salin berkas saat server berhenti. Admin pertama = akun pertama yang mendaftar
(bisa diganti lewat perintah server).

## 12. Di luar v0.1
Enkripsi ujung-ke-ujung, server banyak/federasi, SFU untuk ruang suara besar, TURN untuk internet (N4), aplikasi Tauri/Android (N6),
masuk dengan alamat ZVRG (N7).
