//! buzz-server (Q202b, RENCANA_BUZZ): satu program yang menyajikan antarmuka web Buzz (`frontend/dist`) dan
//! WebSocket `/ws` dengan protokol `docs/protokol-v0.1.md`. Q202b: akun, sesi, tamu, detak, batas laju. Q202c1: kontak,
//! kehadiran, blokir/abaikan, profil. Q202c2: ruang publik, moderasi, pesan, riwayat, reaksi, colek, notifikasi. Data di SQLite (`<data>/buzz.db`). Lokal dulu (NK3): bawaan `127.0.0.1:28900`.
#![forbid(unsafe_code)]

mod akun;
mod db;
mod db_ruang;
mod hadir;
mod kontak;
mod pesan;
mod ruang;
mod ws;

use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use axum::extract::State;
use axum::http::{HeaderValue, header};
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{Value, json};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_header::SetResponseHeaderLayer;

const USAGE: &str = "pemakaian: buzz-server [--bind 127.0.0.1] [--port 28900] [--data data] [--web frontend/dist] \
                     [--tenggang 30] [--sementara 600]\n  --tenggang <detik>  jeda sebelum orang yang terputus dianggap offline (0-3600)\n  --sementara <detik> ruang sementara dihapus sesudah kosong selama ini (1-86400)";

/// Keadaan bersama semua sambungan.
pub struct Aplikasi {
    pub db: db::Db,
    pub hadir: hadir::Hadir,
    /// Jeda sebelum orang yang sambungannya putus diumumkan offline (protokol bagian 1: 30 detik).
    pub tenggang: Duration,
    /// Jeda sebelum ruang sementara yang kosong dihapus (opsi `--sementara`, bawaan 600 detik).
    pub sementara: Duration,
    /// Penghuni ruang, bisu, dan jeda colek (Q202c2).
    pub ruangan: ruang::Ruangan,
    /// Tamu yang sedang tersambung: token sesi -> nick. Hanya di memori; hilang saat tamu keluar atau server berhenti.
    tamu: Mutex<HashMap<String, String>>,
    /// Nomor tamu berikutnya (negatif, agar tidak bentrok dengan id akun).
    tamu_nomor: AtomicI64,
    online: AtomicI64,
}

impl Aplikasi {
    fn baru(db: db::Db, tenggang: Duration, sementara: Duration) -> Self {
        Self {
            db,
            hadir: hadir::Hadir::default(),
            tenggang,
            sementara,
            ruangan: ruang::Ruangan::default(),
            tamu: Mutex::new(HashMap::new()),
            tamu_nomor: AtomicI64::new(-1),
            online: AtomicI64::new(0),
        }
    }

    pub fn online_tambah(&self, n: i64) {
        self.online.fetch_add(n, Ordering::Relaxed);
    }

    pub fn online(&self) -> i64 {
        self.online.load(Ordering::Relaxed)
    }

    fn tamu_kunci(&self) -> MutexGuard<'_, HashMap<String, String>> {
        self.tamu.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Tamu baru: (token, nick, id negatif). Nick yang bentrok dengan handle terdaftar atau tamu lain diberi akhiran `_2`, ...
    pub fn tamu_masuk(&self, mentah: &str) -> Result<(String, String, i64), &'static str> {
        let mut daftar = self.tamu_kunci();
        let nick = akun::nick_tamu(mentah, |n| {
            self.db.handle_ada(n).unwrap_or(true)
                || daftar.values().any(|x| x.eq_ignore_ascii_case(n))
        })?;
        let token = akun::token_baru();
        daftar.insert(token.clone(), nick.clone());
        Ok((token, nick, self.tamu_nomor.fetch_sub(1, Ordering::Relaxed)))
    }

    pub fn tamu_keluar(&self, token: &str) {
        self.tamu_kunci().remove(token);
    }
}

struct Opsi {
    bind: String,
    port: u16,
    data: PathBuf,
    web: PathBuf,
    tenggang: u64,
    sementara: u64,
}

fn nilai(args: &[String], i: usize) -> Result<String, String> {
    args.get(i + 1)
        .cloned()
        .ok_or_else(|| format!("{} butuh nilai\n{USAGE}", args[i]))
}

fn baca_opsi(args: &[String]) -> Result<Opsi, String> {
    let mut o = Opsi {
        bind: "127.0.0.1".into(),
        port: 28900,
        data: PathBuf::from("data"),
        web: PathBuf::from("frontend/dist"),
        tenggang: 30,
        sementara: 600,
    };
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--bind" => o.bind = nilai(args, i)?,
            "--port" => {
                o.port = nilai(args, i)?
                    .parse()
                    .map_err(|_| format!("--port bukan angka 1-65535\n{USAGE}"))?;
            }
            "--data" => o.data = PathBuf::from(nilai(args, i)?),
            "--web" => o.web = PathBuf::from(nilai(args, i)?),
            "--tenggang" => {
                o.tenggang = nilai(args, i)?
                    .parse()
                    .ok()
                    .filter(|d| *d <= 3600)
                    .ok_or_else(|| format!("--tenggang harus 0-3600 detik\n{USAGE}"))?;
            }
            "--sementara" => {
                o.sementara = nilai(args, i)?
                    .parse()
                    .ok()
                    .filter(|d| (1..=86_400).contains(d))
                    .ok_or_else(|| format!("--sementara harus 1-86400 detik\n{USAGE}"))?;
            }
            "-h" | "--help" => return Err(USAGE.to_string()),
            lain => return Err(format!("opsi tidak dikenal: {lain}\n{USAGE}")),
        }
        i += 2;
    }
    Ok(o)
}

async fn status(State(app): State<Arc<Aplikasi>>) -> Json<Value> {
    Json(json!({
        "nama": "buzz-server",
        "versi": env!("CARGO_PKG_VERSION"),
        "protokol": "0.1",
        "skema": app.db.versi_skema().unwrap_or(-1),
        "akun": app.db.jumlah_akun().unwrap_or(-1),
        "online": app.online(),
    }))
}

async fn berhenti() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let term = async {
        if let Ok(mut s) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            s.recv().await;
        }
    };
    #[cfg(not(unix))]
    let term = std::future::pending::<()>();
    tokio::select! {
        () = ctrl_c => {}
        () = term => {}
    }
}

async fn jalan(opsi: Opsi) -> Result<(), String> {
    std::fs::create_dir_all(&opsi.data)
        .map_err(|e| format!("folder data {}: {e}", opsi.data.display()))?;
    let db = db::Db::buka(&opsi.data.join("buzz.db")).map_err(|e| format!("database: {e}"))?;
    let index = opsi.web.join("index.html");
    if !index.is_file() {
        return Err(format!(
            "{} tidak ada (bangun antarmuka dulu: cd frontend && npm run build)",
            index.display()
        ));
    }
    let awal = db
        .ruang_isi_awal(akun::sekarang())
        .map_err(|e| format!("ruang awal: {e}"))?;
    if awal > 0 {
        tracing::info!(ruang = awal, "ruang awal dibuat");
    }
    let app = Arc::new(Aplikasi::baru(
        db,
        Duration::from_secs(opsi.tenggang),
        Duration::from_secs(opsi.sementara),
    ));
    let statis = ServeDir::new(&opsi.web).fallback(ServeFile::new(&index));
    let router = Router::new()
        .route("/ws", get(ws::sambung))
        .route("/api/status", get(status))
        .fallback_service(statis)
        // Q202c3c: peramban selalu memeriksa ulang halaman, agar build antarmuka baru langsung dipakai (304 bila tidak berubah).
        .layer(SetResponseHeaderLayer::overriding(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-cache"),
        ))
        .with_state(app);
    let alamat: SocketAddr = format!("{}:{}", opsi.bind, opsi.port)
        .parse()
        .map_err(|_| {
            format!(
                "alamat {}:{} tidak sah (IPv4, misalnya 127.0.0.1 atau 0.0.0.0)",
                opsi.bind, opsi.port
            )
        })?;
    let listener = tokio::net::TcpListener::bind(alamat)
        .await
        .map_err(|e| format!("bind {alamat}: {e}"))?;
    println!("buzz: http://{alamat}/");
    tracing::info!(%alamat, data = %opsi.data.display(), tenggang = opsi.tenggang, "server berjalan");
    axum::serve(listener, router)
        .with_graceful_shutdown(berhenti())
        .await
        .map_err(|e| e.to_string())?;
    tracing::info!("server berhenti");
    Ok(())
}

#[tokio::main]
async fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let opsi = match baca_opsi(&args) {
        Ok(o) => o,
        Err(e) => {
            eprintln!("{e}");
            return ExitCode::from(2);
        }
    };
    tracing_subscriber::fmt()
        .with_target(false)
        .with_ansi(false)
        .init();
    match jalan(opsi).await {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("galat: {e}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::baca_opsi;

    fn a(x: &[&str]) -> Vec<String> {
        x.iter().map(|s| (*s).to_string()).collect()
    }

    #[test]
    fn opsi_bawaan_dan_diubah() {
        let o = baca_opsi(&[]).unwrap();
        assert_eq!(
            (o.bind.as_str(), o.port, o.tenggang),
            ("127.0.0.1", 28900, 30)
        );
        let o = baca_opsi(&a(&[
            "--port",
            "29000",
            "--bind",
            "0.0.0.0",
            "--data",
            "d",
            "--web",
            "w",
            "--tenggang",
            "1",
        ]))
        .unwrap();
        assert_eq!(
            (
                o.bind.as_str(),
                o.port,
                o.data.to_str(),
                o.web.to_str(),
                o.tenggang
            ),
            ("0.0.0.0", 29000, Some("d"), Some("w"), 1)
        );
        assert!(baca_opsi(&a(&["--port"])).is_err());
        assert!(baca_opsi(&a(&["--port", "x"])).is_err());
        assert!(baca_opsi(&a(&["--tenggang", "3601"])).is_err());
        assert!(baca_opsi(&a(&["--sementara", "0"])).is_err());
        assert_eq!(baca_opsi(&a(&["--sementara", "3"])).unwrap().sementara, 3);
        assert_eq!(baca_opsi(&[]).unwrap().sementara, 600);
        assert!(baca_opsi(&a(&["--entah"])).is_err());
    }
}
