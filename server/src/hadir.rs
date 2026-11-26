//! Kehadiran dan sambungan aktif (protokol bagian 4, Q202c1). Hanya di memori: siapa tersambung (bisa beberapa sambungan per
//! orang), status yang sedang dipakai, dan kapan terakhir aktif (untuk idle).

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use axum::extract::ws::Message;
use serde_json::Value;
use tokio::sync::mpsc::UnboundedSender;

pub type Pengirim = UnboundedSender<Message>;

/// Status yang boleh dipilih pengguna (`offline` tidak dipilih; itu keadaan tanpa sambungan).
pub const STATUS: [&str; 4] = ["online", "away", "busy", "invisible"];

struct Orang {
    sambungan: Vec<(u64, Pengirim)>,
    status: String,
    aktif: Instant,
}

#[derive(Default)]
pub struct Hadir {
    peta: Mutex<HashMap<i64, Orang>>,
    nomor: AtomicU64,
}

impl Hadir {
    fn kunci(&self) -> MutexGuard<'_, HashMap<i64, Orang>> {
        self.peta.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Nomor sambungan baru (mulai 1).
    pub fn nomor_baru(&self) -> u64 {
        self.nomor.fetch_add(1, Ordering::Relaxed) + 1
    }

    /// Daftarkan sambungan `nomor` milik `id` dengan `status`. `true` bila sebelumnya `id` tidak tersambung.
    pub fn masuk(&self, id: i64, nomor: u64, pengirim: Pengirim, status: &str) -> bool {
        let mut p = self.kunci();
        if let Some(o) = p.get_mut(&id) {
            o.sambungan.push((nomor, pengirim));
            o.aktif = Instant::now();
            false
        } else {
            p.insert(
                id,
                Orang {
                    sambungan: vec![(nomor, pengirim)],
                    status: status.to_string(),
                    aktif: Instant::now(),
                },
            );
            true
        }
    }

    /// Lepas sambungan `nomor` milik `id`. `true` bila `id` tidak punya sambungan lagi.
    pub fn keluar(&self, id: i64, nomor: u64) -> bool {
        let mut p = self.kunci();
        let Some(o) = p.get_mut(&id) else { return true };
        o.sambungan.retain(|(n, _)| *n != nomor);
        if o.sambungan.is_empty() {
            p.remove(&id);
            true
        } else {
            false
        }
    }

    pub fn tersambung(&self, id: i64) -> bool {
        self.kunci().contains_key(&id)
    }

    /// Status yang sedang dipakai; `None` = tidak tersambung.
    pub fn status(&self, id: i64) -> Option<String> {
        self.kunci().get(&id).map(|o| o.status.clone())
    }

    pub fn ubah_status(&self, id: i64, status: &str) {
        if let Some(o) = self.kunci().get_mut(&id) {
            status.clone_into(&mut o.status);
        }
    }

    pub fn aktif(&self, id: i64) {
        if let Some(o) = self.kunci().get_mut(&id) {
            o.aktif = Instant::now();
        }
    }

    /// Menit sejak terakhir aktif (0 bila tidak tersambung).
    pub fn idle_menit(&self, id: i64) -> u64 {
        self.kunci()
            .get(&id)
            .map_or(0, |o| o.aktif.elapsed().as_secs() / 60)
    }

    /// Kirim `v` ke semua sambungan `id`, kecuali sambungan bernomor `kecuali` (0 = kirim ke semua).
    pub fn kirim(&self, id: i64, v: &Value, kecuali: u64) {
        let teks = v.to_string();
        if let Some(o) = self.kunci().get(&id) {
            for (n, s) in &o.sambungan {
                if *n != kecuali {
                    let _ = s.send(Message::Text(teks.clone().into()));
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::sync::mpsc::unbounded_channel;

    #[test]
    fn sambungan_ganda_dan_kirim() {
        let h = Hadir::default();
        let (t1, mut r1) = unbounded_channel();
        let (t2, mut r2) = unbounded_channel();
        let (n1, n2) = (h.nomor_baru(), h.nomor_baru());
        assert_ne!(n1, n2);
        assert!(h.masuk(7, n1, t1, "away"));
        assert!(
            !h.masuk(7, n2, t2, "online"),
            "sambungan kedua tidak mengubah status"
        );
        assert_eq!(h.status(7).as_deref(), Some("away"));
        h.kirim(7, &serde_json::json!({"ev": "x"}), n1);
        assert!(r1.try_recv().is_err());
        assert!(matches!(r2.try_recv(), Ok(Message::Text(_))));
        h.kirim(7, &serde_json::json!({"ev": "y"}), 0);
        assert!(r1.try_recv().is_ok() && r2.try_recv().is_ok());
        h.ubah_status(7, "busy");
        assert_eq!(h.status(7).as_deref(), Some("busy"));
        assert_eq!(h.idle_menit(7), 0);
        assert!(!h.keluar(7, n1));
        assert!(h.tersambung(7));
        assert!(h.keluar(7, n2));
        assert!(!h.tersambung(7));
        assert_eq!(h.status(7), None);
        assert!(h.keluar(7, n2), "keluar dua kali aman");
    }
}
