//! WebSocket `/ws` (protokol v0.1 bagian 1-2). Q202b: `ping`, `daftar`, `masuk`, `tamu`, `lanjut`, `keluar`, `saya`;
//! detak 20 detik, putus bila diam 60 detik; batas laju 10 pesan/detik (ledakan 30). Op lain dijawab `tidak_dikenal`
//! sampai Q202c.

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

type Peta = serde_json::Map<String, Value>;

const MAKS_PESAN: usize = 64 * 1024;
const DETAK: Duration = Duration::from_secs(20);
const DIAM_MAKS: Duration = Duration::from_secs(60);
/// Umur token sesi bila `ingat` (bawaan): 30 hari; tanpa `ingat`: 24 jam.
const UMUR_SESI_INGAT: i64 = 30 * 24 * 3600;
const UMUR_SESI: i64 = 24 * 3600;
/// Sambungan ditutup sesudah sekian kali melewati batas laju.
const PELANGGARAN_MAKS: u32 = 100;

pub async fn sambung(State(app): State<Arc<Aplikasi>>, ws: WebSocketUpgrade) -> Response {
    ws.max_message_size(MAKS_PESAN).max_frame_size(MAKS_PESAN).on_upgrade(move |socket| layani(app, socket))
}

enum Siapa {
    Belum,
    Akun { profil: Profil, sidik: String },
    Tamu { profil: Profil, token: String },
}

/// Ember token: 10 per detik, kapasitas 30.
struct Ember {
    isi: f64,
    terakhir: Instant,
    pelanggaran: u32,
}

impl Ember {
    const LAJU: f64 = 10.0;
    const KAPASITAS: f64 = 30.0;

    fn baru() -> Self {
        Self { isi: Self::KAPASITAS, terakhir: Instant::now(), pelanggaran: 0 }
    }

    fn ambil(&mut self) -> bool {
        let kini = Instant::now();
        self.isi = (self.isi + kini.duration_since(self.terakhir).as_secs_f64() * Self::LAJU).min(Self::KAPASITAS);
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

struct Sambungan {
    app: Arc<Aplikasi>,
    keluar: mpsc::UnboundedSender<Message>,
    siapa: Siapa,
    ember: Ember,
}

fn teks<'a>(m: &'a Peta, k: &str) -> &'a str {
    m.get(k).and_then(Value::as_str).unwrap_or("")
}

fn teks_bool(m: &Peta, k: &str, bawaan: bool) -> bool {
    m.get(k).and_then(Value::as_bool).unwrap_or(bawaan)
}

fn potong(s: &str, n: usize) -> String {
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
    let mut s = Sambungan { app: app.clone(), keluar: tx, siapa: Siapa::Belum, ember: Ember::baru() };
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
    fn kirim(&self, v: &Value) {
        let _ = self.keluar.send(Message::Text(v.to_string().into()));
    }

    fn jawab(&self, re: &Value, mut data: Value) {
        if let Value::Object(m) = &mut data {
            m.insert("re".into(), re.clone());
            m.insert("ok".into(), Value::Bool(true));
        }
        self.kirim(&data);
    }

    fn galat(&self, re: Value, kode: &str, pesan: &str) {
        self.kirim(&json!({ "re": re, "ok": false, "galat": kode, "pesan": pesan }));
    }

    fn sistem(&self, re: &Value, e: &dyn std::fmt::Display) {
        tracing::warn!(%e, "galat server");
        self.galat(re.clone(), "sistem", "galat server; coba lagi");
    }

    fn profil(&self) -> Option<Profil> {
        match &self.siapa {
            Siapa::Akun { profil, .. } | Siapa::Tamu { profil, .. } => Some(profil.clone()),
            Siapa::Belum => None,
        }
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

    fn mulai_sesi(&mut self, re: &Value, profil: Profil, ingat: bool) {
        let token = akun::token_baru();
        let sidik = akun::sidik_token(&token);
        let umur = if ingat { UMUR_SESI_INGAT } else { UMUR_SESI };
        if let Err(e) = self.app.db.sesi_baru(&sidik, profil.id, akun::sekarang(), umur) {
            return self.sistem(re, &e);
        }
        tracing::info!(handle = %profil.handle, "masuk");
        self.jawab(re, json!({ "token": token, "profil": profil, "umur_sesi": umur }));
        self.siapa = Siapa::Akun { profil, sidik };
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
            app.db.daftar(&baru, &h, akun::sekarang()).map_err(|e| e.to_string())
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
            Ok(Ok(None)) => return self.galat(re.clone(), "sandi_salah", "handle atau kata sandi salah"),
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
        match self.app.tamu_masuk(teks(m, "nick")) {
            Ok((token, nick)) => {
                let profil = Profil {
                    id: 0,
                    handle: nick,
                    nama: String::new(),
                    kota: String::new(),
                    minat: String::new(),
                    warna: potong(teks(m, "warna"), 32),
                    pesan_status: String::new(),
                    admin: false,
                    tamu: true,
                };
                tracing::info!(nick = %profil.handle, "tamu masuk");
                self.jawab(re, json!({ "token": token, "profil": profil }));
                self.siapa = Siapa::Tamu { profil, token };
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
            return self.galat(re.clone(), "tidak_ada", "sesi tidak ada atau sudah berakhir");
        }
        let sidik = akun::sidik_token(token);
        let id = match self.app.db.sesi_akun(&sidik, akun::sekarang()) {
            Ok(Some(id)) => id,
            Ok(None) => return self.galat(re.clone(), "tidak_ada", "sesi tidak ada atau sudah berakhir"),
            Err(e) => return self.sistem(re, &e),
        };
        match self.app.db.profil(id) {
            Ok(Some(profil)) => {
                tracing::info!(handle = %profil.handle, "lanjut sesi");
                self.jawab(re, json!({ "profil": profil }));
                self.siapa = Siapa::Akun { profil, sidik };
            }
            Ok(None) => self.galat(re.clone(), "tidak_ada", "akun tidak ada"),
            Err(e) => self.sistem(re, &e),
        }
    }

    fn keluar_sesi(&mut self, re: &Value) {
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

    /// Sambungan berakhir: tamu dilepas (nick bisa dipakai lagi). Sesi akun tetap berlaku untuk `lanjut`.
    fn selesai(&mut self) {
        if let Siapa::Tamu { token, .. } = &self.siapa {
            self.app.tamu_keluar(token);
        }
    }
}
