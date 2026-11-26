//! WebSocket `/ws` (protokol v0.1). Q202b: `ping`, `daftar`, `masuk`, `tamu`, `lanjut`, `keluar`, `saya`; detak 20 detik,
//! putus bila diam 60 detik; batas laju 10 pesan/detik (ledakan 30). Q202c1: kehadiran terdaftar per sambungan, keadaan awal
//! di jawaban `masuk`/`lanjut`/`daftar`, op kontak/profil (modul `kontak`). Q202c2: ruang (modul `ruang`) dan pesan (modul `pesan`).

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::extract::State;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::response::Response;
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use tokio::sync::mpsc;

use crate::Aplikasi;
use crate::akun;
use crate::db::{AkunBaru, Profil};
use crate::hadir::STATUS;
use crate::kontak;

pub type Peta = serde_json::Map<String, Value>;

const MAKS_PESAN: usize = 64 * 1024;
const DETAK: Duration = Duration::from_secs(20);
const DIAM_MAKS: Duration = Duration::from_secs(60);
/// Umur token sesi bila `ingat` (bawaan): 30 hari; tanpa `ingat`: 24 jam.
const UMUR_SESI_INGAT: i64 = 30 * 24 * 3600;
const UMUR_SESI: i64 = 24 * 3600;
/// Sambungan ditutup sesudah sekian kali melewati batas laju.
const PELANGGARAN_MAKS: u32 = 100;

pub async fn sambung(State(app): State<Arc<Aplikasi>>, ws: WebSocketUpgrade) -> Response {
    ws.max_message_size(MAKS_PESAN)
        .max_frame_size(MAKS_PESAN)
        .on_upgrade(move |socket| layani(app, socket))
}

pub enum Siapa {
    Belum,
    Akun { profil: Profil, sidik: String },
    Tamu { profil: Profil, token: String },
}

/// Ember token: `laju` per detik, paling banyak `kapasitas`.
pub struct Ember {
    isi: f64,
    laju: f64,
    kapasitas: f64,
    terakhir: Instant,
    pelanggaran: u32,
}

impl Ember {
    fn baru(laju: f64, kapasitas: f64) -> Self {
        Self {
            isi: kapasitas,
            laju,
            kapasitas,
            terakhir: Instant::now(),
            pelanggaran: 0,
        }
    }

    /// Ambil satu token; `false` bila habis (dicatat sebagai pelanggaran).
    pub fn ambil(&mut self) -> bool {
        let kini = Instant::now();
        self.isi = (self.isi + kini.duration_since(self.terakhir).as_secs_f64() * self.laju)
            .min(self.kapasitas);
        self.terakhir = kini;
        if self.isi >= 1.0 {
            self.isi -= 1.0;
            true
        } else {
            self.pelanggaran += 1;
            false
        }
    }
}

pub struct Sambungan {
    pub app: Arc<Aplikasi>,
    pub keluar: mpsc::UnboundedSender<Message>,
    pub siapa: Siapa,
    /// Nomor sambungan di daftar kehadiran.
    pub nomor: u64,
    ember: Ember,
    /// Batas pesan obrolan dan colek: 3 per detik, ledakan 10 (protokol bagian 1).
    pub ember_obrolan: Ember,
}

pub fn teks<'a>(m: &'a Peta, k: &str) -> &'a str {
    m.get(k).and_then(Value::as_str).unwrap_or("")
}

pub fn teks_bool(m: &Peta, k: &str, bawaan: bool) -> bool {
    m.get(k).and_then(Value::as_bool).unwrap_or(bawaan)
}

pub fn potong(s: &str, n: usize) -> String {
    s.trim().chars().take(n).collect()
}

async fn layani(app: Arc<Aplikasi>, socket: WebSocket) {
    let (mut kirim, mut terima) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<Message>();
    let penulis = tokio::spawn(async move {
        while let Some(m) = rx.recv().await {
            if kirim.send(m).await.is_err() {
                break;
            }
        }
        let _ = kirim.close().await;
    });
    app.online_tambah(1);
    let nomor = app.hadir.nomor_baru();
    let mut s = Sambungan {
        app: app.clone(),
        keluar: tx,
        siapa: Siapa::Belum,
        nomor,
        ember: Ember::baru(10.0, 30.0),
        ember_obrolan: Ember::baru(3.0, 10.0),
    };
    let mut detak = tokio::time::interval(DETAK);
    detak.tick().await;
    let mut terakhir = Instant::now();
    loop {
        tokio::select! {
            pesan = terima.next() => {
                let Some(Ok(pesan)) = pesan else { break };
                terakhir = Instant::now();
                match pesan {
                    Message::Text(t) => {
                        if !s.olah(t.as_str()).await {
                            break;
                        }
                    }
                    Message::Binary(_) => s.galat(Value::Null, "tidak_sah", "pesan biner tidak dipakai"),
                    Message::Close(_) => break,
                    Message::Ping(_) | Message::Pong(_) => {}
                }
            }
            _ = detak.tick() => {
                if terakhir.elapsed() > DIAM_MAKS {
                    break;
                }
                let _ = s.keluar.send(Message::Ping(Vec::new().into()));
            }
        }
    }
    s.selesai();
    drop(s);
    let _ = penulis.await;
    app.online_tambah(-1);
}

impl Sambungan {
    pub fn kirim(&self, v: &Value) {
        let _ = self.keluar.send(Message::Text(v.to_string().into()));
    }

    pub fn jawab(&self, re: &Value, mut data: Value) {
        if let Value::Object(m) = &mut data {
            m.insert("re".into(), re.clone());
            m.insert("ok".into(), Value::Bool(true));
        }
        self.kirim(&data);
    }

    pub fn galat(&self, re: Value, kode: &str, pesan: &str) {
        self.kirim(&json!({ "re": re, "ok": false, "galat": kode, "pesan": pesan }));
    }

    pub fn sistem(&self, re: &Value, e: &dyn std::fmt::Display) {
        tracing::warn!(%e, "galat server");
        self.galat(re.clone(), "sistem", "galat server; coba lagi");
    }

    pub fn profil(&self) -> Option<Profil> {
        match &self.siapa {
            Siapa::Akun { profil, .. } | Siapa::Tamu { profil, .. } => Some(profil.clone()),
            Siapa::Belum => None,
        }
    }

    /// Id pengguna sambungan ini (akun positif, tamu negatif).
    pub fn id(&self) -> Option<i64> {
        self.profil().map(|p| p.id)
    }

    /// Satu pesan teks dari klien. `false` = tutup sambungan.
    async fn olah(&mut self, teks_mentah: &str) -> bool {
        let Ok(Value::Object(m)) = serde_json::from_str::<Value>(teks_mentah) else {
            self.galat(Value::Null, "tidak_sah", "pesan bukan objek JSON");
            return true;
        };
        let re = m.get("id").cloned().unwrap_or(Value::Null);
        if !self.ember.ambil() {
            self.galat(re, "terlalu_cepat", "terlalu banyak pesan; tunggu sebentar");
            return self.ember.pelanggaran < PELANGGARAN_MAKS;
        }
        if let Some(id) = self.id() {
            self.app.hadir.aktif(id);
        }
        let op = teks(&m, "op").to_string();
        match op.as_str() {
            "ping" => self.jawab(&re, json!({ "waktu": akun::sekarang_ms() })),
            "daftar" => self.daftar(&re, &m).await,
            "masuk" => self.masuk(&re, &m).await,
            "tamu" => self.tamu(&re, &m),
            "lanjut" => self.lanjut(&re, &m),
            "keluar" => self.keluar_sesi(&re),
            "saya" => match self.profil() {
                Some(p) => self.jawab(&re, json!({ "profil": p })),
                None => self.galat(re, "belum_masuk", "masuk dulu"),
            },
            "keadaan" => self.op_keadaan(&re),
            "status" => self.op_status(&re, &m),
            "profil_ubah" => self.op_profil_ubah(&re, &m),
            "sandi_ubah" => self.op_sandi_ubah(&re, &m).await,
            "teman_minta" => self.op_teman_minta(&re, &m),
            "teman_terima" => self.op_teman_terima(&re, &m),
            "teman_tolak" => self.op_teman_tolak(&re, &m),
            "teman_batal" => self.op_teman_batal(&re, &m),
            "teman_hapus" => self.op_teman_hapus(&re, &m),
            "teman_grup" => self.op_teman_grup(&re, &m),
            "teman_catatan" => self.op_teman_catatan(&re, &m),
            "abaikan" => self.op_blokir(&re, &m, "abaikan", true),
            "abaikan_batal" => self.op_blokir(&re, &m, "abaikan", false),
            "blokir" => self.op_blokir(&re, &m, "blokir", true),
            "blokir_batal" => self.op_blokir(&re, &m, "blokir", false),
            "cari" => self.op_cari(&re, &m),
            "whois" => self.op_whois(&re, &m),
            "ruang_daftar" => self.op_ruang_daftar(&re, &m),
            "ruang_buat" => self.op_ruang_buat(&re, &m).await,
            "ruang_masuk" => self.op_ruang_masuk(&re, &m).await,
            "ruang_keluar" => self.op_ruang_keluar(&re, &m),
            "ruang_ubah" => self.op_ruang_ubah(&re, &m).await,
            "ruang_mod" => self.op_ruang_mod(&re, &m),
            "ruang_kick" => self.op_ruang_kick(&re, &m),
            "ruang_mute" => self.op_ruang_mute(&re, &m),
            "ruang_ban" => self.op_ruang_ban(&re, &m),
            "ruang_ban_batal" => self.op_ruang_ban_batal(&re, &m),
            "kirim" => self.op_kirim(&re, &m),
            "riwayat" => self.op_riwayat(&re, &m),
            "reaksi" => self.op_reaksi(&re, &m),
            "ubah" => self.op_ubah(&re, &m),
            "hapus" => self.op_hapus(&re, &m),
            "colek" => self.op_colek(&re, &m),
            "baca" => self.op_baca(&re, &m),
            "notif_daftar" => self.op_notif_daftar(&re),
            "notif_baca" => self.op_notif_baca(&re, &m),
            "" => self.galat(re, "tidak_sah", "op wajib diisi"),
            _ => self.galat(re, "tidak_dikenal", "op belum ada di server v0.1"),
        }
        true
    }

    fn harus_belum(&self, re: &Value) -> bool {
        if matches!(self.siapa, Siapa::Belum) {
            true
        } else {
            self.galat(re.clone(), "dilarang", "sudah masuk; keluar dulu");
            false
        }
    }

    /// Daftarkan sambungan ini di daftar kehadiran; kabari kontak bila sebelumnya offline.
    fn daftarkan(&self, id: i64, status: &str) {
        if self
            .app
            .hadir
            .masuk(id, self.nomor, self.keluar.clone(), status)
            && id > 0
        {
            kontak::siarkan_hadir(&self.app, id);
        }
    }

    /// Lepas dari daftar kehadiran. Bila sambungan terakhir: kabari kontak (segera, atau sesudah tenggang).
    fn lepas(&self, segera: bool) {
        let Some(id) = self.id() else { return };
        if !self.app.hadir.keluar(id, self.nomor) || id < 0 {
            return;
        }
        if segera || self.app.tenggang.is_zero() {
            kontak::siarkan_hadir(&self.app, id);
        } else {
            let app = self.app.clone();
            tokio::spawn(async move {
                tokio::time::sleep(app.tenggang).await;
                if !app.hadir.tersambung(id) {
                    kontak::siarkan_hadir(&app, id);
                }
            });
        }
    }

    fn mulai_sesi(&mut self, re: &Value, profil: Profil, ingat: bool) {
        let token = akun::token_baru();
        let sidik = akun::sidik_token(&token);
        let umur = if ingat { UMUR_SESI_INGAT } else { UMUR_SESI };
        if let Err(e) = self
            .app
            .db
            .sesi_baru(&sidik, profil.id, akun::sekarang(), umur)
        {
            return self.sistem(re, &e);
        }
        tracing::info!(handle = %profil.handle, "masuk");
        let id = profil.id;
        let status = if STATUS.contains(&profil.status.as_str()) {
            profil.status.clone()
        } else {
            "online".into()
        };
        self.siapa = Siapa::Akun {
            profil: profil.clone(),
            sidik,
        };
        self.daftarkan(id, &status);
        let keadaan = kontak::keadaan(&self.app, id).unwrap_or_else(|e| {
            tracing::warn!(%e, "keadaan awal gagal dibaca");
            Value::Null
        });
        self.jawab(
            re,
            json!({ "token": token, "profil": profil, "umur_sesi": umur, "keadaan": keadaan }),
        );
    }

    async fn daftar(&mut self, re: &Value, m: &Peta) {
        if !self.harus_belum(re) {
            return;
        }
        let handle = match akun::handle_sah(teks(m, "handle")) {
            Ok(h) => h,
            Err(e) => return self.galat(re.clone(), "tidak_sah", e),
        };
        let sandi = teks(m, "sandi").to_string();
        if let Err(e) = akun::sandi_sah(&sandi) {
            return self.galat(re.clone(), "tidak_sah", e);
        }
        let ingat = teks_bool(m, "ingat", true);
        let baru = AkunBaru {
            handle,
            nama: potong(teks(m, "nama"), 48),
            kota: potong(teks(m, "kota"), 48),
            minat: potong(teks(m, "minat"), 64),
            warna: potong(teks(m, "warna"), 32),
        };
        let app = self.app.clone();
        let hasil = tokio::task::spawn_blocking(move || -> Result<Option<Profil>, String> {
            let h = akun::hash_sandi(&sandi)?;
            app.db
                .daftar(&baru, &h, akun::sekarang())
                .map_err(|e| e.to_string())
        })
        .await;
        match hasil {
            Ok(Ok(Some(profil))) => {
                tracing::info!(handle = %profil.handle, admin = profil.admin, "akun baru");
                self.mulai_sesi(re, profil, ingat);
            }
            Ok(Ok(None)) => self.galat(re.clone(), "handle_dipakai", "handle sudah dipakai"),
            Ok(Err(e)) => self.sistem(re, &e),
            Err(e) => self.sistem(re, &e),
        }
    }

    async fn masuk(&mut self, re: &Value, m: &Peta) {
        if !self.harus_belum(re) {
            return;
        }
        let handle = teks(m, "handle").trim().trim_start_matches('@').to_string();
        let sandi = teks(m, "sandi").to_string();
        let ingat = teks_bool(m, "ingat", true);
        let app = self.app.clone();
        let hasil = tokio::task::spawn_blocking(move || -> Result<Option<i64>, String> {
            match app.db.sandi_akun(&handle).map_err(|e| e.to_string())? {
                Some((id, h)) if akun::cocok_sandi(&sandi, &h) => Ok(Some(id)),
                Some(_) => Ok(None),
                None => {
                    // Waktu jawaban sama dengan handle yang ada, agar handle tidak bisa ditebak dari lamanya.
                    let _ = akun::hash_sandi(&sandi);
                    Ok(None)
                }
            }
        })
        .await;
        let id = match hasil {
            Ok(Ok(Some(id))) => id,
            Ok(Ok(None)) => {
                return self.galat(re.clone(), "sandi_salah", "handle atau kata sandi salah");
            }
            Ok(Err(e)) => return self.sistem(re, &e),
            Err(e) => return self.sistem(re, &e),
        };
        match self.app.db.profil(id) {
            Ok(Some(p)) => self.mulai_sesi(re, p, ingat),
            Ok(None) => self.galat(re.clone(), "tidak_ada", "akun tidak ada"),
            Err(e) => self.sistem(re, &e),
        }
    }

    fn tamu(&mut self, re: &Value, m: &Peta) {
        if !self.harus_belum(re) {
            return;
        }
        let status = if teks(m, "status") == "invisible" {
            "invisible"
        } else {
            "online"
        };
        match self.app.tamu_masuk(teks(m, "nick")) {
            Ok((token, nick, id)) => {
                let profil = Profil {
                    id,
                    handle: nick,
                    nama: String::new(),
                    kota: String::new(),
                    minat: String::new(),
                    warna: potong(teks(m, "warna"), 32),
                    pesan_status: String::new(),
                    admin: false,
                    status: status.into(),
                    dibuat: 0,
                    tamu: true,
                };
                tracing::info!(nick = %profil.handle, "tamu masuk");
                self.jawab(re, json!({ "token": token, "profil": profil }));
                self.siapa = Siapa::Tamu { profil, token };
                self.daftarkan(id, status);
            }
            Err(e) => self.galat(re.clone(), "tidak_sah", e),
        }
    }

    fn lanjut(&mut self, re: &Value, m: &Peta) {
        if !self.harus_belum(re) {
            return;
        }
        let token = teks(m, "token");
        if token.len() != 64 || !token.chars().all(|c| c.is_ascii_hexdigit()) {
            return self.galat(
                re.clone(),
                "tidak_ada",
                "sesi tidak ada atau sudah berakhir",
            );
        }
        let sidik = akun::sidik_token(token);
        let id = match self.app.db.sesi_akun(&sidik, akun::sekarang()) {
            Ok(Some(id)) => id,
            Ok(None) => {
                return self.galat(
                    re.clone(),
                    "tidak_ada",
                    "sesi tidak ada atau sudah berakhir",
                );
            }
            Err(e) => return self.sistem(re, &e),
        };
        match self.app.db.profil(id) {
            Ok(Some(profil)) => {
                tracing::info!(handle = %profil.handle, "lanjut sesi");
                let status = if STATUS.contains(&profil.status.as_str()) {
                    profil.status.clone()
                } else {
                    "online".into()
                };
                self.siapa = Siapa::Akun {
                    profil: profil.clone(),
                    sidik,
                };
                self.daftarkan(id, &status);
                let keadaan = kontak::keadaan(&self.app, id).unwrap_or(Value::Null);
                self.jawab(re, json!({ "profil": profil, "keadaan": keadaan }));
            }
            Ok(None) => self.galat(re.clone(), "tidak_ada", "akun tidak ada"),
            Err(e) => self.sistem(re, &e),
        }
    }

    fn keluar_sesi(&mut self, re: &Value) {
        crate::ruang::tinggalkan_semua(&self.app, self.nomor);
        self.lepas(true);
        match std::mem::replace(&mut self.siapa, Siapa::Belum) {
            Siapa::Akun { profil, sidik } => {
                if let Err(e) = self.app.db.sesi_hapus(&sidik) {
                    return self.sistem(re, &e);
                }
                tracing::info!(handle = %profil.handle, "keluar");
                self.jawab(re, json!({}));
            }
            Siapa::Tamu { profil, token } => {
                self.app.tamu_keluar(&token);
                tracing::info!(nick = %profil.handle, "tamu keluar");
                self.jawab(re, json!({}));
            }
            Siapa::Belum => self.galat(re.clone(), "belum_masuk", "belum masuk"),
        }
    }

    /// Sambungan berakhir: lepas dari kehadiran (kontak dikabari sesudah tenggang), tamu dilepas (nick bisa dipakai
    /// lagi). Sesi akun tetap berlaku untuk `lanjut`.
    fn selesai(&mut self) {
        crate::ruang::tinggalkan_semua(&self.app, self.nomor);
        self.lepas(false);
        if let Siapa::Tamu { token, .. } = &self.siapa {
            self.app.tamu_keluar(token);
        }
    }
}
