# NusaChat

Klien komunikasi real-time bergaya Nimbuzz, mig33, dan mIRC: kontak, ruang publik, obrolan pribadi, berkas P2P, dan ruang suara/video.
Proyek terpisah dari Zevrigo; nanti berkaitan (masuk dengan alamat ZVRG, ruang komunitas). Rencana: `ai_advisory_hub/RENCANA_NUSACHAT.md`.

| Folder | Isi |
|---|---|
| `frontend/` | Antarmuka (React 19, Vite 8, Tailwind 4), awalnya dibuat dengan Google AI Studio |
| `server/` | `nusachat-server` (Rust): menyajikan antarmuka dan WebSocket `/ws`, data SQLite |
| `docs/protokol-v0.1.md` | Protokol klien-server v0.1 |

## Menjalankan di PC (lokal)

```bash
cd frontend && npm install && npm run build && cd ..
cd server && cargo build --release && cd ..
server/target/release/nusachat-server        # http://127.0.0.1:28900/
```

Opsi: `--bind 0.0.0.0` (perangkat lain di jaringan rumah), `--port`, `--data` (folder database, bawaan `data/`), `--web`.
Uji protokol: `node server/uji/protokol_v01.mjs tahap1` terhadap server dengan database kosong.

Status v0.1 (Q202b): akun, masuk, tamu, sesi, detak, batas laju. Antarmuka masih memakai data tiruan sampai Q202c.
Pesan disimpan di server dan **tidak terenkripsi ujung-ke-ujung** (keputusan NK4).
