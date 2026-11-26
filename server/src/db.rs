//! Penyimpanan SQLite NusaChat (protokol bagian 11). Q202b: tabel `akun` dan `sesi`; tabel lain menyusul di Q202c.

use std::path::Path;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use rusqlite::{Connection, OptionalExtension, params};

const SKEMA: &str = "
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS akun (
  id INTEGER PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
  sandi TEXT NOT NULL,
  nama TEXT NOT NULL DEFAULT '',
  kota TEXT NOT NULL DEFAULT '',
  minat TEXT NOT NULL DEFAULT '',
  warna TEXT NOT NULL DEFAULT '',
  pesan_status TEXT NOT NULL DEFAULT '',
  admin INTEGER NOT NULL DEFAULT 0,
  dibuat INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sesi (
  sidik TEXT PRIMARY KEY,
  akun INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  dibuat INTEGER NOT NULL,
  kedaluwarsa INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sesi_akun ON sesi(akun);
";

/// Profil yang dikirim ke klien (tanpa hash kata sandi).
#[derive(Clone, Debug, serde::Serialize)]
pub struct Profil {
    pub id: i64,
    pub handle: String,
    pub nama: String,
    pub kota: String,
    pub minat: String,
    pub warna: String,
    pub pesan_status: String,
    pub admin: bool,
    pub tamu: bool,
}

/// Isi pendaftaran yang sudah diperiksa.
pub struct AkunBaru {
    pub handle: String,
    pub nama: String,
    pub kota: String,
    pub minat: String,
    pub warna: String,
}

pub struct Db(Mutex<Connection>);

fn baris_profil(r: &rusqlite::Row<'_>) -> rusqlite::Result<Profil> {
    Ok(Profil {
        id: r.get(0)?,
        handle: r.get(1)?,
        nama: r.get(2)?,
        kota: r.get(3)?,
        minat: r.get(4)?,
        warna: r.get(5)?,
        pesan_status: r.get(6)?,
        admin: r.get(7)?,
        tamu: false,
    })
}

impl Db {
    pub fn buka(path: &Path) -> rusqlite::Result<Self> {
        Self::siapkan(Connection::open(path)?)
    }

    #[cfg(test)]
    pub fn memori() -> rusqlite::Result<Self> {
        Self::siapkan(Connection::open_in_memory()?)
    }

    fn siapkan(c: Connection) -> rusqlite::Result<Self> {
        c.busy_timeout(Duration::from_secs(5))?;
        let _mode: String = c.query_row("PRAGMA journal_mode = WAL", [], |r| r.get(0))?;
        c.execute_batch(SKEMA)?;
        Ok(Self(Mutex::new(c)))
    }

    fn kunci(&self) -> MutexGuard<'_, Connection> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn jumlah_akun(&self) -> rusqlite::Result<i64> {
        self.kunci().query_row("SELECT COUNT(*) FROM akun", [], |r| r.get(0))
    }

    /// Handle sudah dipakai akun (tanpa beda huruf besar/kecil).
    pub fn handle_ada(&self, handle: &str) -> rusqlite::Result<bool> {
        self.kunci().query_row("SELECT EXISTS(SELECT 1 FROM akun WHERE handle = ?1)", [handle], |r| r.get(0))
    }

    /// Akun baru; `None` bila handle sudah dipakai. Akun pertama menjadi admin.
    pub fn daftar(&self, b: &AkunBaru, sandi_hash: &str, sekarang: i64) -> rusqlite::Result<Option<Profil>> {
        let c = self.kunci();
        let hasil = c.execute(
            "INSERT INTO akun (handle, sandi, nama, kota, minat, warna, admin, dibuat)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, (SELECT COUNT(*) = 0 FROM akun), ?7)",
            params![b.handle, sandi_hash, b.nama, b.kota, b.minat, b.warna, sekarang],
        );
        match hasil {
            Ok(_) => {}
            Err(rusqlite::Error::SqliteFailure(e, _)) if e.code == rusqlite::ErrorCode::ConstraintViolation => {
                return Ok(None);
            }
            Err(e) => return Err(e),
        }
        let id = c.last_insert_rowid();
        drop(c);
        self.profil(id)
    }

    pub fn profil(&self, id: i64) -> rusqlite::Result<Option<Profil>> {
        self.kunci()
            .query_row(
                "SELECT id, handle, nama, kota, minat, warna, pesan_status, admin FROM akun WHERE id = ?1",
                [id],
                baris_profil,
            )
            .optional()
    }

    /// (id, hash sandi) akun dengan handle itu.
    pub fn sandi_akun(&self, handle: &str) -> rusqlite::Result<Option<(i64, String)>> {
        self.kunci()
            .query_row("SELECT id, sandi FROM akun WHERE handle = ?1", [handle], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()
    }

    pub fn sesi_baru(&self, sidik: &str, akun: i64, sekarang: i64, umur: i64) -> rusqlite::Result<()> {
        self.kunci().execute(
            "INSERT INTO sesi (sidik, akun, dibuat, kedaluwarsa) VALUES (?1, ?2, ?3, ?4)",
            params![sidik, akun, sekarang, sekarang + umur],
        )?;
        Ok(())
    }

    /// Akun pemilik sesi yang masih berlaku. Sesi kedaluwarsa dihapus lebih dulu.
    pub fn sesi_akun(&self, sidik: &str, sekarang: i64) -> rusqlite::Result<Option<i64>> {
        let c = self.kunci();
        c.execute("DELETE FROM sesi WHERE kedaluwarsa <= ?1", [sekarang])?;
        c.query_row("SELECT akun FROM sesi WHERE sidik = ?1", [sidik], |r| r.get(0)).optional()
    }

    pub fn sesi_hapus(&self, sidik: &str) -> rusqlite::Result<bool> {
        Ok(self.kunci().execute("DELETE FROM sesi WHERE sidik = ?1", [sidik])? > 0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn baru(handle: &str) -> AkunBaru {
        AkunBaru {
            handle: handle.into(),
            nama: "Nama".into(),
            kota: "Bandung".into(),
            minat: "Kopi".into(),
            warna: String::new(),
        }
    }

    #[test]
    fn daftar_admin_pertama_dan_handle_unik() {
        let db = Db::memori().unwrap();
        let a = db.daftar(&baru("Ratu"), "h", 1).unwrap().unwrap();
        assert!(a.admin);
        assert_eq!((a.handle.as_str(), a.kota.as_str()), ("Ratu", "Bandung"));
        let b = db.daftar(&baru("Budi"), "h", 2).unwrap().unwrap();
        assert!(!b.admin);
        assert!(db.daftar(&baru("ratu"), "h", 3).unwrap().is_none());
        assert!(db.handle_ada("RATU").unwrap());
        assert!(!db.handle_ada("Citra").unwrap());
        assert_eq!(db.jumlah_akun().unwrap(), 2);
        assert_eq!(db.sandi_akun("rAtU").unwrap().map(|x| x.0), Some(a.id));
    }

    #[test]
    fn sesi_berlaku_kedaluwarsa_dan_dihapus() {
        let db = Db::memori().unwrap();
        let a = db.daftar(&baru("Ratu"), "h", 1).unwrap().unwrap();
        db.sesi_baru("s1", a.id, 100, 10).unwrap();
        db.sesi_baru("s2", a.id, 100, 1000).unwrap();
        assert_eq!(db.sesi_akun("s1", 105).unwrap(), Some(a.id));
        assert_eq!(db.sesi_akun("s1", 110).unwrap(), None);
        assert_eq!(db.sesi_akun("s2", 110).unwrap(), Some(a.id));
        assert!(db.sesi_hapus("s2").unwrap());
        assert!(!db.sesi_hapus("s2").unwrap());
        assert_eq!(db.sesi_akun("s2", 110).unwrap(), None);
        assert_eq!(db.sesi_akun("tidak-ada", 110).unwrap(), None);
    }
}
