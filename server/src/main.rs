//! nusachat-server (Q202b, RENCANA_NUSACHAT): satu program yang menyajikan antarmuka web NusaChat (`frontend/dist`) dan
//! WebSocket `/ws` dengan protokol `docs/protokol-v0.1.md`. Kerangka v0.1: akun, sesi, tamu, detak, batas laju; data di
//! SQLite (`<data>/nusachat.db`). Lokal dulu (NK3): bawaan hanya `127.0.0.1:28900`.
#![forbid(unsafe_code)]

mod akun;
mod db;
mod ws;

use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{Value, json};
use tower_http::services::{ServeDir, ServeFile};

const USAGE: &str =
    "pemakaian: nusachat-server [--bind 127.0.0.1] [--port 28900] [--data data] [--web frontend/dist]";

/// Keadaan bersama semua sambungan.
pub struct Aplikasi {
    pub db: db::Db,
    /// Tamu yang sedang tersambung: token sesi -> nick. Hanya di memori; hilang saat tamu keluar atau server berhenti.
    tamu: Mutex<HashMap<String, String>>,
    online: AtomicI64,
}

impl Aplikasi {
    fn baru(db: db::Db) -> Self {
        Self { db, tamu: Mutex::new(HashMap::new()), online: AtomicI64::new(0) }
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

    /// Tamu baru: (token, nick). Nick yang bentrok dengan handle terdaftar atau tamu lain diberi akhiran `_2`, `_3`, ...
    pub fn tamu_masuk(&self, mentah: &str) -> Result<(String, String), &'static str> {
        let mut daftar = self.tamu_kunci();
        let nick = akun::nick_tamu(mentah, |n| {
            self.db.handle_ada(n).unwrap_or(true) || daftar.values().any(|x| x.eq_ignore_ascii_case(n))
        })?;
        let token = akun::token_baru();
        daftar.insert(token.clone(), nick.clone());
        Ok((token, nick))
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
}

fn nilai(args: &[String], i: usize) -> Result<String, String> {
    args.get(i + 1).cloned().ok_or_else(|| format!("{} butuh nilai\n{USAGE}", args[i]))
}

fn baca_opsi(args: &[String]) -> Result<Opsi, String> {
    let mut o = Opsi {
        bind: "127.0.0.1".into(),
        port: 28900,
        data: PathBuf::from("data"),
        web: PathBuf::from("frontend/dist"),
    };
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--bind" => o.bind = nilai(args, i)?,
            "--port" => {
                o.port = nilai(args, i)?.parse().map_err(|_| format!("--port bukan angka 1-65535\n{USAGE}"))?;
            }
            "--data" => o.data = PathBuf::from(nilai(args, i)?),
            "--web" => o.web = PathBuf::from(nilai(args, i)?),
            "-h" | "--help" => return Err(USAGE.to_string()),
            lain => return Err(format!("opsi tidak dikenal: {lain}\n{USAGE}")),
        }
        i += 2;
    }
    Ok(o)
}

async fn status(State(app): State<Arc<Aplikasi>>) -> Json<Value> {
    let akun = app.db.jumlah_akun().unwrap_or(-1);
    Json(json!({
        "nama": "nusachat-server",
        "versi": env!("CARGO_PKG_VERSION"),
        "protokol": "0.1",
        "akun": akun,
        "online": app.online(),
    }))
}

async fn berhenti() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let term = async {
        if let Ok(mut s) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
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
    std::fs::create_dir_all(&opsi.data).map_err(|e| format!("folder data {}: {e}", opsi.data.display()))?;
    let db = db::Db::buka(&opsi.data.join("nusachat.db")).map_err(|e| format!("database: {e}"))?;
    let index = opsi.web.join("index.html");
    if !index.is_file() {
        return Err(format!("{} tidak ada (bangun antarmuka dulu: cd frontend && npm run build)", index.display()));
    }
    let app = Arc::new(Aplikasi::baru(db));
    let statis = ServeDir::new(&opsi.web).fallback(ServeFile::new(&index));
    let router = Router::new()
        .route("/ws", get(ws::sambung))
        .route("/api/status", get(status))
        .fallback_service(statis)
        .with_state(app);
    let alamat: SocketAddr = format!("{}:{}", opsi.bind, opsi.port)
        .parse()
        .map_err(|_| format!("alamat {}:{} tidak sah (IPv4, misalnya 127.0.0.1 atau 0.0.0.0)", opsi.bind, opsi.port))?;
    let listener = tokio::net::TcpListener::bind(alamat).await.map_err(|e| format!("bind {alamat}: {e}"))?;
    println!("nusachat: http://{alamat}/");
    tracing::info!(%alamat, data = %opsi.data.display(), "server berjalan");
    axum::serve(listener, router).with_graceful_shutdown(berhenti()).await.map_err(|e| e.to_string())?;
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
    tracing_subscriber::fmt().with_target(false).with_ansi(false).init();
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
        assert_eq!((o.bind.as_str(), o.port), ("127.0.0.1", 28900));
        let o = baca_opsi(&a(&["--port", "29000", "--bind", "0.0.0.0", "--data", "d", "--web", "w"])).unwrap();
        assert_eq!((o.bind.as_str(), o.port, o.data.to_str(), o.web.to_str()), ("0.0.0.0", 29000, Some("d"), Some("w")));
        assert!(baca_opsi(&a(&["--port"])).is_err());
        assert!(baca_opsi(&a(&["--port", "x"])).is_err());
        assert!(baca_opsi(&a(&["--entah"])).is_err());
    }
}
