# Buzz

Klien komunikasi real-time bergaya Nimbuzz, mig33, dan mIRC: kontak, ruang publik, obrolan pribadi, berkas P2P, dan ruang suara/video.
Proyek terpisah dari Zevrigo; nanti berkaitan (masuk dengan alamat ZVRG, ruang komunitas). Rencana: `ai_advisory_hub/RENCANA_BUZZ.md`.

| Folder | Isi |
|---|---|
| `frontend/` | Antarmuka (React 19, Vite 8, Tailwind 4), awalnya dibuat dengan Google AI Studio |
| `server/` | `buzz-server` (Rust): menyajikan antarmuka dan WebSocket `/ws`, data SQLite |
| `docs/protokol-v0.1.md` | Protokol klien-server v0.1 |

## Menjalankan di PC (lokal)

```bash
cd frontend && npm install && npm run build && cd ..
cd server && cargo build --release && cd ..
server/target/release/buzz-server        # http://127.0.0.1:28900/
```

Pengembangan antarmuka: jalankan buzz-server, lalu `cd frontend && npm run dev` (http://localhost:3000; `/ws` dan `/api`
diteruskan ke port 28900). Tambahkan `?demo` di alamat untuk tampilan dengan data tiruan tanpa server.

Opsi: `--bind 0.0.0.0` (perangkat lain di jaringan rumah), `--port`, `--data` (folder database, bawaan `data/`), `--web`.
Uji protokol: `node server/uji/protokol_v01.mjs tahap1` terhadap server dengan database kosong.

Status v0.1: server lengkap untuk fitur teks (akun, tamu, kontak, kehadiran, blokir, ruang dan moderasi, pesan, riwayat, reaksi,
colek, notifikasi). Antarmuka tersambung ke server untuk semua fitur teks (Q202c3a-b): masuk, ruang, pesan ruang dan pribadi, reaksi, colek,
kontak dan permintaan pertemanan, status dan profil, blokir dan abaikan, notifikasi, whois, dan perintah slash termasuk moderasi
ruang (ketik `/help` di kotak pesan; setiap perintah memberi konfirmasi ✓ atau keterangan ⚠). Panggilan dan berkas P2P
menyusul (Q202d-e).
Pesan disimpan di server dan **tidak terenkripsi ujung-ke-ujung** (keputusan NK4).
