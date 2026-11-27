//! Ruang publik (protokol bagian 6, Q202c2): penghuni per sambungan di memori, masuk/keluar, ubah, moderasi (mod, kick,
//! bisu, larangan), dan ruang sementara yang dihapus sesudah kosong.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use axum::extract::ws::Message;
use serde_json::{Value, json};

use crate::Aplikasi;
use crate::akun;
use crate::db_ruang::{KATEGORI, PesanBaru, Ruang, RuangBaru};
use crate::hadir::Pengirim;
use crate::kontak::status_terlihat;
use crate::pesan::pesan_json;
use crate::ws::{Peta, Sambungan, potong, teks, teks_bool};

const MAKS_BAWAAN: i64 = 50;
const MAKS_BATAS: i64 = 500;
/// Jumlah pesan riwayat yang ikut jawaban `ruang_masuk`.
const RIWAYAT_MASUK: i64 = 50;

#[derive(Clone)]
struct Penghuni {
    akun: i64,
    handle: String,
    tamu: bool,
    pengirim: Pengirim,
}

/// Penghuni semua ruang (per nomor sambungan), daftar bisu, dan jeda colek. Hanya di memori.
#[derive(Default)]
pub struct Ruangan {
    peta: Mutex<HashMap<i64, HashMap<u64, Penghuni>>>,
    bisu: Mutex<HashMap<(i64, i64), Instant>>,
    colek: Mutex<HashMap<(i64, i64), Instant>>,
}

fn kunci<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Ruangan {
    /// Masukkan sambungan `nomor`. `true` bila orang itu baru hadir (belum ada lewat sambungan lain).
    fn gabung(&self, ruang: i64, nomor: u64, p: Penghuni) -> bool {
        let mut peta = kunci(&self.peta);
        let r = peta.entry(ruang).or_default();
        let baru = !r.values().any(|x| x.akun == p.akun);
        r.insert(nomor, p);
        baru
    }

    /// Keluarkan sambungan `nomor`: (akun, handle, habis), habis = orang itu tidak tersisa di ruang.
    fn pergi(&self, ruang: i64, nomor: u64) -> Option<(i64, String, bool)> {
        let mut peta = kunci(&self.peta);
        let r = peta.get_mut(&ruang)?;
        let p = r.remove(&nomor)?;
        let habis = !r.values().any(|x| x.akun == p.akun);
        if r.is_empty() {
            peta.remove(&ruang);
        }
        Some((p.akun, p.handle, habis))
    }

    fn ruang_sambungan(&self, nomor: u64) -> Vec<i64> {
        kunci(&self.peta)
            .iter()
            .filter(|(_, r)| r.contains_key(&nomor))
            .map(|(id, _)| *id)
            .collect()
    }

    /// Sambungan `nomor` ada di ruang.
    pub fn di_dalam(&self, ruang: i64, nomor: u64) -> bool {
        kunci(&self.peta)
            .get(&ruang)
            .is_some_and(|r| r.contains_key(&nomor))
    }

    /// Orang `akun` ada di ruang (lewat sambungan mana saja).
    pub fn ada(&self, ruang: i64, akun: i64) -> bool {
        kunci(&self.peta)
            .get(&ruang)
            .is_some_and(|r| r.values().any(|p| p.akun == akun))
    }

    /// Penghuni unik (akun, handle, tamu), urut handle.
    fn penghuni(&self, ruang: i64) -> Vec<(i64, String, bool)> {
        let peta = kunci(&self.peta);
        let mut v: Vec<(i64, String, bool)> = Vec::new();
        if let Some(r) = peta.get(&ruang) {
            for p in r.values() {
                if !v.iter().any(|(a, _, _)| *a == p.akun) {
                    v.push((p.akun, p.handle.clone(), p.tamu));
                }
            }
        }
        v.sort_by_key(|(_, h, _)| h.to_lowercase());
        v
    }

    pub fn jumlah(&self, ruang: i64) -> usize {
        self.penghuni(ruang).len()
    }

    fn cari(&self, ruang: i64, handle: &str) -> Option<(i64, String, bool)> {
        self.penghuni(ruang)
            .into_iter()
            .find(|(_, h, _)| h.eq_ignore_ascii_case(handle))
    }

    /// Kirim `v` ke semua sambungan di ruang kecuali `kecuali` (0 = semua).
    pub fn kirim(&self, ruang: i64, v: &Value, kecuali: u64) {
        let isi = v.to_string();
        if let Some(r) = kunci(&self.peta).get(&ruang) {
            for (n, p) in r {
                if *n != kecuali {
                    let _ = p.pengirim.send(Message::Text(isi.clone().into()));
                }
            }
        }
    }

    /// Kirim `v` ke semua sambungan `akun` di ruang lalu keluarkan. Hasil: ada yang dikeluarkan.
    fn usir(&self, ruang: i64, akun: i64, v: &Value) -> bool {
        let mut peta = kunci(&self.peta);
        let Some(r) = peta.get_mut(&ruang) else {
            return false;
        };
        let isi = v.to_string();
        let mut ada = false;
        r.retain(|_, p| {
            if p.akun == akun {
                let _ = p.pengirim.send(Message::Text(isi.clone().into()));
                ada = true;
                false
            } else {
                true
            }
        });
        if r.is_empty() {
            peta.remove(&ruang);
        }
        ada
    }

    fn bisu_atur(&self, ruang: i64, akun: i64, sampai: Option<Instant>) {
        let mut b = kunci(&self.bisu);
        match sampai {
            Some(t) => {
                b.insert((ruang, akun), t);
            }
            None => {
                b.remove(&(ruang, akun));
            }
        }
    }

    /// `akun` sedang dibisukan di ruang.
    pub fn bisu(&self, ruang: i64, akun: i64) -> bool {
        let mut b = kunci(&self.bisu);
        let sampai = b.get(&(ruang, akun)).copied();
        match sampai {
            Some(t) if t > Instant::now() => true,
            Some(_) => {
                b.remove(&(ruang, akun));
                false
            }
            None => false,
        }
    }

    /// Colek dari `dari` ke `ke` paling banyak sekali per 10 detik.
    pub fn colek_boleh(&self, dari: i64, ke: i64) -> bool {
        let mut b = kunci(&self.colek);
        let kini = Instant::now();
        let lalu = b.get(&(dari, ke)).copied();
        if lalu.is_some_and(|t| kini.duration_since(t) < Duration::from_secs(10)) {
            return false;
        }
        b.insert((dari, ke), kini);
        true
    }
}

/// Peran di ruang: `tamu`, `anggota`, `mod`, `admin` (admin server), `pemilik`.
fn nama_peran(app: &Aplikasi, r: &Ruang, akun: i64) -> &'static str {
    if akun <= 0 {
        "tamu"
    } else if r.pemilik == Some(akun) {
        "pemilik"
    } else if app.db.profil(akun).ok().flatten().is_some_and(|p| p.admin) {
        "admin"
    } else if app.db.mod_ada(r.id, akun).unwrap_or(false) {
        "mod"
    } else {
        "anggota"
    }
}

/// Peringkat di ruang: 3 pemilik atau admin server, 2 mod, 1 anggota dan tamu.
pub fn peringkat(app: &Aplikasi, r: &Ruang, akun: i64) -> u8 {
    match nama_peran(app, r, akun) {
        "pemilik" | "admin" => 3,
        "mod" => 2,
        _ => 1,
    }
}

fn handle_akun(app: &Aplikasi, id: Option<i64>) -> String {
    id.and_then(|i| app.db.profil(i).ok().flatten())
        .map(|p| p.handle)
        .unwrap_or_default()
}

pub fn ruang_json(app: &Aplikasi, r: &Ruang) -> Value {
    json!({
        "id": r.id,
        "nama": r.nama,
        "topik": r.topik,
        "motd": r.motd,
        "kategori": r.kategori,
        "maks": r.maks,
        "online": app.ruangan.jumlah(r.id),
        "terkunci": !r.kunci.is_empty(),
        "sementara": r.sementara,
        "pemilik": handle_akun(app, r.pemilik),
    })
}

fn penghuni_json(
    app: &Aplikasi,
    r: &Ruang,
    pengamat: i64,
    akun: i64,
    handle: &str,
    tamu: bool,
) -> Value {
    let status = status_terlihat(app, pengamat, akun);
    json!({
        "handle": handle,
        "tamu": tamu,
        "peran": nama_peran(app, r, akun),
        "status": status,
        "idle_menit": app.hadir.idle_menit(akun),
    })
}

/// Simpan pesan sistem ruang dan kirim ke penghuni (kecuali sambungan `kecuali`).
pub fn pesan_ruang(
    app: &Aplikasi,
    ruang: i64,
    dari: i64,
    handle: &str,
    jenis: &str,
    isi: &str,
    kecuali: u64,
) {
    let baru = PesanBaru {
        ruang: Some(ruang),
        dari: (dari > 0).then_some(dari),
        dari_handle: handle,
        ke: None,
        jenis,
        teks: isi,
        balas_ke: None,
        waktu: akun::sekarang_ms(),
    };
    match app.db.pesan_simpan(&baru) {
        Ok(p) => app.ruangan.kirim(
            ruang,
            &json!({ "ev": "pesan", "pesan": pesan_json(app, &p) }),
            kecuali,
        ),
        Err(e) => tracing::warn!(%e, "pesan sistem ruang gagal disimpan"),
    }
}

/// Ruang sementara yang kosong dihapus sesudah `app.sementara` bila tetap kosong.
fn jadwal_hapus(app: &Arc<Aplikasi>, ruang: i64) {
    if app.ruangan.jumlah(ruang) > 0 {
        return;
    }
    let Ok(Some(r)) = app.db.ruang_id(ruang) else {
        return;
    };
    if !r.sementara {
        return;
    }
    let app = app.clone();
    tokio::spawn(async move {
        tokio::time::sleep(app.sementara).await;
        if app.ruangan.jumlah(ruang) == 0 && app.db.ruang_hapus(ruang).unwrap_or(false) {
            tracing::info!(ruang = %r.nama, "ruang sementara dihapus");
        }
    });
}

/// Sambungan `nomor` keluar dari `ruang`. Hasil: sambungan itu memang di ruang.
fn keluar_dari(app: &Arc<Aplikasi>, ruang: i64, nomor: u64) -> bool {
    let Some((akun, handle, habis)) = app.ruangan.pergi(ruang, nomor) else {
        return false;
    };
    if habis {
        app.ruangan.kirim(
            ruang,
            &json!({ "ev": "ruang_pergi", "ruang": ruang, "user": handle }),
            0,
        );
        pesan_ruang(app, ruang, akun, &handle, "pergi", "", 0);
    }
    jadwal_hapus(app, ruang);
    true
}

/// Sambungan `nomor` putus atau keluar akun: tinggalkan semua ruang.
pub fn tinggalkan_semua(app: &Arc<Aplikasi>, nomor: u64) {
    for r in app.ruangan.ruang_sambungan(nomor) {
        keluar_dari(app, r, nomor);
    }
}

/// Nama ruang sah: `#` + 2-32 karakter `A-Z a-z 0-9 _ -`.
pub fn nama_ruang(mentah: &str) -> Result<String, &'static str> {
    let s = mentah.trim().trim_start_matches('#');
    let n = s.chars().count();
    if !(2..=32).contains(&n) {
        return Err("nama ruang harus 2-32 karakter");
    }
    if !s
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return Err("nama ruang hanya boleh huruf, angka, _ dan -");
    }
    Ok(format!("#{s}"))
}

fn maks_sah(m: &Peta) -> Result<i64, &'static str> {
    match m.get("maks") {
        None | Some(Value::Null) => Ok(MAKS_BAWAAN),
        Some(v) => v
            .as_i64()
            .filter(|x| (2..=MAKS_BATAS).contains(x))
            .ok_or("maks harus 2-500"),
    }
}

async fn hash_sandi_ruang(sandi: String) -> Result<String, String> {
    if sandi.chars().count() < 4 {
        return Err("sandi ruang minimal 4 karakter".into());
    }
    tokio::task::spawn_blocking(move || akun::hash_sandi(&sandi))
        .await
        .map_err(|e| e.to_string())?
}

impl Sambungan {
    fn ruang_dari(&self, re: &Value, m: &Peta) -> Option<Ruang> {
        let hasil = match m.get("ruang") {
            Some(Value::Number(n)) => match n.as_i64() {
                Some(id) => self.app.db.ruang_id(id),
                None => Ok(None),
            },
            Some(Value::String(s)) => self
                .app
                .db
                .ruang_nama(&format!("#{}", s.trim().trim_start_matches('#'))),
            _ => {
                self.galat(re.clone(), "tidak_sah", "ruang wajib diisi (id atau nama)");
                return None;
            }
        };
        match hasil {
            Ok(Some(r)) => Some(r),
            Ok(None) => {
                self.galat(re.clone(), "tidak_ada", "ruang tidak ada");
                None
            }
            Err(e) => {
                self.sistem(re, &e);
                None
            }
        }
    }

    /// Sasaran moderasi dari `m.user`: penghuni ruang (termasuk tamu) atau akun terdaftar.
    fn sasaran(&self, re: &Value, r: &Ruang, m: &Peta, saya: i64) -> Option<(i64, String, bool)> {
        let h = teks(m, "user").trim().trim_start_matches('@');
        if h.is_empty() {
            self.galat(re.clone(), "tidak_sah", "user wajib diisi");
            return None;
        }
        let x = match self.app.ruangan.cari(r.id, h) {
            Some(x) => x,
            None => match self.app.db.profil_handle(h) {
                Ok(Some(p)) => (p.id, p.handle, false),
                Ok(None) => {
                    self.galat(re.clone(), "tidak_ada", "pengguna tidak ada");
                    return None;
                }
                Err(e) => {
                    self.sistem(re, &e);
                    return None;
                }
            },
        };
        if x.0 == saya {
            self.galat(re.clone(), "tidak_sah", "tidak bisa untuk diri sendiri");
            return None;
        }
        Some(x)
    }

    /// Pelaku boleh memoderasi sasaran: pelaku mod ke atas dan peringkatnya lebih tinggi.
    fn boleh_atur(&self, re: &Value, r: &Ruang, saya: i64, sasaran: i64) -> bool {
        let p = peringkat(&self.app, r, saya);
        if p < 2 {
            self.galat(re.clone(), "dilarang", "hanya pemilik atau mod ruang");
            return false;
        }
        if peringkat(&self.app, r, sasaran) >= p {
            self.galat(
                re.clone(),
                "dilarang",
                "tidak bisa terhadap pengguna dengan peran setara atau lebih tinggi",
            );
            return false;
        }
        true
    }

    pub fn op_ruang_daftar(&self, re: &Value, m: &Peta) {
        if self.id().is_none() {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        }
        let kategori = teks(m, "kategori").trim();
        let kata = teks(m, "kata").trim().to_lowercase();
        match self.app.db.ruang_daftar() {
            Ok(semua) => {
                let mut v: Vec<(usize, Value)> = semua
                    .iter()
                    .filter(|r| kategori.is_empty() || r.kategori == kategori)
                    .filter(|r| {
                        kata.is_empty()
                            || r.nama.to_lowercase().contains(&kata)
                            || r.topik.to_lowercase().contains(&kata)
                    })
                    .map(|r| {
                        let mut j = ruang_json(&self.app, r);
                        j["di_dalam"] = json!(self.app.ruangan.di_dalam(r.id, self.nomor));
                        (self.app.ruangan.jumlah(r.id), j)
                    })
                    .collect();
                v.sort_by_key(|x| std::cmp::Reverse(x.0));
                let ruang: Vec<Value> = v.into_iter().map(|x| x.1).collect();
                self.jawab(re, json!({ "ruang": ruang, "kategori": KATEGORI }));
            }
            Err(e) => self.sistem(re, &e),
        }
    }

    pub async fn op_ruang_buat(&self, re: &Value, m: &Peta) {
        let Some((saya, sp)) = self.akun_saja(re) else {
            return;
        };
        let nama = match nama_ruang(teks(m, "nama")) {
            Ok(n) => n,
            Err(e) => return self.galat(re.clone(), "tidak_sah", e),
        };
        let kategori = match teks(m, "kategori").trim() {
            "" => "Ngobrol Santai",
            k => k,
        };
        if !KATEGORI.contains(&kategori) {
            return self.galat(re.clone(), "tidak_sah", "kategori tidak dikenal");
        }
        let maks = match maks_sah(m) {
            Ok(x) => x,
            Err(e) => return self.galat(re.clone(), "tidak_sah", e),
        };
        let sandi = teks(m, "sandi").to_string();
        let kunci_ruang = if sandi.is_empty() {
            String::new()
        } else {
            match hash_sandi_ruang(sandi).await {
                Ok(h) => h,
                Err(e) => return self.galat(re.clone(), "tidak_sah", &e),
            }
        };
        let topik = potong(teks(m, "topik"), 120);
        let baru = RuangBaru {
            nama: &nama,
            topik: &topik,
            kategori,
            maks,
            kunci: &kunci_ruang,
            sementara: teks_bool(m, "sementara", false),
            pemilik: saya,
            waktu: akun::sekarang(),
        };
        match self.app.db.ruang_buat(&baru) {
            Ok(Some(r)) => {
                tracing::info!(ruang = %r.nama, oleh = %sp.handle, sementara = r.sementara, "ruang baru");
                jadwal_hapus(&self.app, r.id);
                self.jawab(re, json!({ "ruang": ruang_json(&self.app, &r) }));
            }
            Ok(None) => self.galat(re.clone(), "dilarang", "nama ruang sudah dipakai"),
            Err(e) => self.sistem(re, &e),
        }
    }

    fn jawab_masuk(&self, re: &Value, r: &Ruang, saya: i64) {
        let penghuni: Vec<Value> = self
            .app
            .ruangan
            .penghuni(r.id)
            .iter()
            .map(|(a, h, t)| penghuni_json(&self.app, r, saya, *a, h, *t))
            .collect();
        let riwayat: Vec<Value> = match self.app.db.riwayat_ruang(r.id, i64::MAX, RIWAYAT_MASUK) {
            Ok(v) => v.iter().map(|p| pesan_json(&self.app, p)).collect(),
            Err(e) => return self.sistem(re, &e),
        };
        self.jawab(
            re,
            json!({
                "ruang": ruang_json(&self.app, r),
                "peran": nama_peran(&self.app, r, saya),
                "penghuni": penghuni,
                "riwayat": riwayat,
            }),
        );
    }

    pub async fn op_ruang_masuk(&self, re: &Value, m: &Peta) {
        let Some(p) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(r) = self.ruang_dari(re, m) else {
            return;
        };
        let saya = p.id;
        if self.app.ruangan.di_dalam(r.id, self.nomor) {
            return self.jawab_masuk(re, &r, saya);
        }
        if saya > 0 {
            match self.app.db.ban_aktif(r.id, saya, akun::sekarang()) {
                Ok(Some(_)) => {
                    return self.galat(re.clone(), "dilarang", "Anda dilarang masuk ruang ini");
                }
                Ok(None) => {}
                Err(e) => return self.sistem(re, &e),
            }
        }
        let tingkat = peringkat(&self.app, &r, saya);
        if !r.kunci.is_empty() && tingkat < 2 {
            let sandi = teks(m, "sandi").to_string();
            let hash = r.kunci.clone();
            let cocok = tokio::task::spawn_blocking(move || akun::cocok_sandi(&sandi, &hash))
                .await
                .unwrap_or(false);
            if !cocok {
                return self.galat(re.clone(), "terkunci", "ruang ini memakai sandi");
            }
        }
        let penuh = i64::try_from(self.app.ruangan.jumlah(r.id)).unwrap_or(i64::MAX) >= r.maks;
        if penuh && tingkat < 2 && !self.app.ruangan.ada(r.id, saya) {
            return self.galat(re.clone(), "penuh", "ruang penuh");
        }
        let penghuni = Penghuni {
            akun: saya,
            handle: p.handle.clone(),
            tamu: p.tamu,
            pengirim: self.keluar.clone(),
        };
        if self.app.ruangan.gabung(r.id, self.nomor, penghuni) {
            let satu = penghuni_json(&self.app, &r, 0, saya, &p.handle, p.tamu);
            self.app.ruangan.kirim(
                r.id,
                &json!({ "ev": "ruang_gabung", "ruang": r.id, "penghuni": satu }),
                self.nomor,
            );
            pesan_ruang(&self.app, r.id, saya, &p.handle, "gabung", "", self.nomor);
        }
        self.jawab_masuk(re, &r, saya);
    }

    pub fn op_ruang_keluar(&self, re: &Value, m: &Peta) {
        let Some(r) = self.ruang_dari(re, m) else {
            return;
        };
        if keluar_dari(&self.app, r.id, self.nomor) {
            self.jawab(re, json!({}));
        } else {
            self.galat(re.clone(), "tidak_ada", "tidak sedang di ruang ini");
        }
    }

    pub async fn op_ruang_ubah(&self, re: &Value, m: &Peta) {
        let Some(p) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(mut r) = self.ruang_dari(re, m) else {
            return;
        };
        let tingkat = peringkat(&self.app, &r, p.id);
        if tingkat < 2 {
            return self.galat(re.clone(), "dilarang", "hanya pemilik atau mod ruang");
        }
        let mut berubah: Vec<&str> = Vec::new();
        if let Some(t) = m.get("topik").and_then(Value::as_str) {
            r.topik = potong(t, 120);
            berubah.push("topik");
        }
        if let Some(t) = m.get("motd").and_then(Value::as_str) {
            r.motd = potong(t, 300);
            berubah.push("motd");
        }
        if m.contains_key("sandi") || m.contains_key("maks") {
            if tingkat < 3 {
                return self.galat(
                    re.clone(),
                    "dilarang",
                    "sandi dan batas penghuni hanya untuk pemilik ruang",
                );
            }
            if let Some(s) = m.get("sandi").and_then(Value::as_str) {
                if s.is_empty() {
                    r.kunci.clear();
                } else {
                    match hash_sandi_ruang(s.to_string()).await {
                        Ok(h) => r.kunci = h,
                        Err(e) => return self.galat(re.clone(), "tidak_sah", &e),
                    }
                }
                berubah.push("sandi");
            }
            if m.contains_key("maks") {
                match maks_sah(m) {
                    Ok(x) => r.maks = x,
                    Err(e) => return self.galat(re.clone(), "tidak_sah", e),
                }
                berubah.push("maks");
            }
        }
        if berubah.is_empty() {
            return self.galat(re.clone(), "tidak_sah", "tidak ada yang diubah");
        }
        if let Err(e) = self.app.db.ruang_simpan(&r) {
            return self.sistem(re, &e);
        }
        let j = ruang_json(&self.app, &r);
        self.app.ruangan.kirim(
            r.id,
            &json!({ "ev": "ruang_berubah", "ruang": j }),
            self.nomor,
        );
        if berubah.contains(&"topik") {
            let isi = format!("@{} mengganti topik: {}", p.handle, r.topik);
            pesan_ruang(&self.app, r.id, p.id, &p.handle, "sistem", &isi, 0);
        }
        self.jawab(re, json!({ "ruang": j, "berubah": berubah }));
    }

    pub fn op_ruang_mod(&self, re: &Value, m: &Peta) {
        let Some((saya, sp)) = self.akun_saja(re) else {
            return;
        };
        let Some(r) = self.ruang_dari(re, m) else {
            return;
        };
        if peringkat(&self.app, &r, saya) < 3 {
            return self.galat(re.clone(), "dilarang", "hanya pemilik ruang atau admin");
        }
        let Some((t, th, tamu)) = self.sasaran(re, &r, m, saya) else {
            return;
        };
        if tamu {
            return self.galat(re.clone(), "tidak_sah", "tamu tidak bisa menjadi mod");
        }
        if r.pemilik == Some(t) {
            return self.galat(
                re.clone(),
                "tidak_sah",
                "pemilik ruang tidak perlu dijadikan mod",
            );
        }
        let nyala = teks_bool(m, "nyala", true);
        let ubah = match self.app.db.mod_atur(r.id, t, nyala) {
            Ok(u) => u,
            Err(e) => return self.sistem(re, &e),
        };
        let peran = nama_peran(&self.app, &r, t);
        if ubah {
            self.app.ruangan.kirim(
                r.id,
                &json!({ "ev": "ruang_peran", "ruang": r.id, "user": th, "peran": peran }),
                0,
            );
            let isi = if nyala {
                format!("@{th} dijadikan mod oleh @{}", sp.handle)
            } else {
                format!("@{th} tidak lagi mod (oleh @{})", sp.handle)
            };
            pesan_ruang(&self.app, r.id, saya, &sp.handle, "sistem", &isi, 0);
        }
        self.jawab(re, json!({ "ubah": ubah, "peran": peran }));
    }

    pub fn op_ruang_kick(&self, re: &Value, m: &Peta) {
        let Some(p) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(r) = self.ruang_dari(re, m) else {
            return;
        };
        let Some((t, th, _)) = self.sasaran(re, &r, m, p.id) else {
            return;
        };
        if !self.boleh_atur(re, &r, p.id, t) {
            return;
        }
        let alasan = potong(teks(m, "alasan"), 120);
        let ev = json!({ "ev": "ruang_dikick", "ruang": r.id, "nama": r.nama, "oleh": p.handle, "alasan": alasan, "ban": false });
        if !self.app.ruangan.usir(r.id, t, &ev) {
            return self.galat(re.clone(), "tidak_ada", "pengguna tidak di ruang ini");
        }
        self.app.ruangan.kirim(
            r.id,
            &json!({ "ev": "ruang_pergi", "ruang": r.id, "user": th }),
            0,
        );
        let isi = if alasan.is_empty() {
            format!("@{th} dikeluarkan oleh @{}", p.handle)
        } else {
            format!("@{th} dikeluarkan oleh @{} ({alasan})", p.handle)
        };
        pesan_ruang(&self.app, r.id, p.id, &p.handle, "sistem", &isi, 0);
        self.jawab(re, json!({}));
    }

    pub fn op_ruang_mute(&self, re: &Value, m: &Peta) {
        let Some(p) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(r) = self.ruang_dari(re, m) else {
            return;
        };
        let Some((t, th, _)) = self.sasaran(re, &r, m, p.id) else {
            return;
        };
        if !self.boleh_atur(re, &r, p.id, t) {
            return;
        }
        let Some(menit) = m
            .get("menit")
            .map_or(Some(10), Value::as_u64)
            .filter(|x| *x <= 1440)
        else {
            return self.galat(
                re.clone(),
                "tidak_sah",
                "menit harus 0-1440 (0 = cabut bisu)",
            );
        };
        let sampai = (menit > 0).then(|| Instant::now() + Duration::from_secs(menit * 60));
        self.app.ruangan.bisu_atur(r.id, t, sampai);
        let isi = if menit > 0 {
            format!("@{th} dibisukan {menit} menit oleh @{}", p.handle)
        } else {
            format!("@{th} tidak lagi dibisukan (oleh @{})", p.handle)
        };
        pesan_ruang(&self.app, r.id, p.id, &p.handle, "sistem", &isi, 0);
        self.jawab(re, json!({ "menit": menit }));
    }

    pub fn op_ruang_ban(&self, re: &Value, m: &Peta) {
        let Some(p) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(r) = self.ruang_dari(re, m) else {
            return;
        };
        let Some((t, th, tamu)) = self.sasaran(re, &r, m, p.id) else {
            return;
        };
        if !self.boleh_atur(re, &r, p.id, t) {
            return;
        }
        if tamu || t <= 0 {
            return self.galat(
                re.clone(),
                "tidak_sah",
                "tamu tidak bisa dilarang; pakai kick",
            );
        }
        let Some(menit) = m
            .get("menit")
            .map_or(Some(0), Value::as_i64)
            .filter(|x| (0..=525_600).contains(x))
        else {
            return self.galat(
                re.clone(),
                "tidak_sah",
                "menit harus 0-525600 (0 = selamanya)",
            );
        };
        let sampai = if menit == 0 {
            0
        } else {
            akun::sekarang() + menit * 60
        };
        if let Err(e) = self.app.db.ban_atur(r.id, t, sampai, &p.handle) {
            return self.sistem(re, &e);
        }
        let ev = json!({ "ev": "ruang_dikick", "ruang": r.id, "nama": r.nama, "oleh": p.handle, "alasan": "", "ban": true });
        if self.app.ruangan.usir(r.id, t, &ev) {
            self.app.ruangan.kirim(
                r.id,
                &json!({ "ev": "ruang_pergi", "ruang": r.id, "user": th }),
                0,
            );
        }
        let isi = if menit == 0 {
            format!("@{th} dilarang masuk oleh @{}", p.handle)
        } else {
            format!("@{th} dilarang masuk {menit} menit oleh @{}", p.handle)
        };
        pesan_ruang(&self.app, r.id, p.id, &p.handle, "sistem", &isi, 0);
        self.jawab(re, json!({ "sampai": sampai }));
    }

    pub fn op_ruang_ban_batal(&self, re: &Value, m: &Peta) {
        let Some(p) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(r) = self.ruang_dari(re, m) else {
            return;
        };
        if peringkat(&self.app, &r, p.id) < 2 {
            return self.galat(re.clone(), "dilarang", "hanya pemilik atau mod ruang");
        }
        let Some((t, _, _)) = self.sasaran(re, &r, m, p.id) else {
            return;
        };
        match self.app.db.ban_hapus(r.id, t) {
            Ok(ubah) => self.jawab(re, json!({ "ubah": ubah })),
            Err(e) => self.sistem(re, &e),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::sync::mpsc::unbounded_channel;

    fn orang(akun: i64, handle: &str) -> (Penghuni, tokio::sync::mpsc::UnboundedReceiver<Message>) {
        let (tx, rx) = unbounded_channel();
        (
            Penghuni {
                akun,
                handle: handle.into(),
                tamu: akun < 0,
                pengirim: tx,
            },
            rx,
        )
    }

    #[test]
    fn nama_ruang_sah() {
        assert_eq!(nama_ruang(" #Ruang-Uji ").unwrap(), "#Ruang-Uji");
        assert_eq!(nama_ruang("ab").unwrap(), "#ab");
        assert!(nama_ruang("#a").is_err());
        assert!(nama_ruang("dua kata").is_err());
        assert!(nama_ruang(&"x".repeat(33)).is_err());
    }

    #[test]
    fn penghuni_per_sambungan() {
        let r = Ruangan::default();
        let (a1, mut ra1) = orang(1, "Ratu");
        let (a2, _ra2) = orang(1, "Ratu");
        let (b, mut rb) = orang(-1, "Tamu");
        assert!(r.gabung(7, 10, a1));
        assert!(!r.gabung(7, 11, a2), "sambungan kedua orang yang sama");
        assert!(r.gabung(7, 12, b));
        assert_eq!(r.jumlah(7), 2);
        assert!(r.di_dalam(7, 11) && !r.di_dalam(7, 99) && r.ada(7, -1));
        assert_eq!(r.cari(7, "tamu").map(|x| x.0), Some(-1));
        r.kirim(7, &json!({"ev": "x"}), 10);
        assert!(ra1.try_recv().is_err() && rb.try_recv().is_ok());
        assert_eq!(r.ruang_sambungan(11), vec![7]);
        assert_eq!(
            r.pergi(7, 10).map(|x| x.2),
            Some(false),
            "Ratu masih ada lewat sambungan 11"
        );
        assert_eq!(r.pergi(7, 11).map(|x| x.2), Some(true));
        assert!(r.pergi(7, 11).is_none());
        assert!(r.usir(7, -1, &json!({"ev": "ruang_dikick"})));
        assert!(rb.try_recv().is_ok());
        assert_eq!(r.jumlah(7), 0);
        assert!(r.ruang_sambungan(12).is_empty());
    }

    #[test]
    fn bisu_dan_colek() {
        let r = Ruangan::default();
        assert!(!r.bisu(1, 2));
        r.bisu_atur(1, 2, Some(Instant::now() + Duration::from_secs(60)));
        assert!(r.bisu(1, 2) && !r.bisu(1, 3));
        r.bisu_atur(1, 2, Some(Instant::now()));
        assert!(!r.bisu(1, 2), "bisu yang sudah lewat");
        r.bisu_atur(1, 2, Some(Instant::now() + Duration::from_secs(60)));
        r.bisu_atur(1, 2, None);
        assert!(!r.bisu(1, 2));
        assert!(r.colek_boleh(1, 2));
        assert!(!r.colek_boleh(1, 2));
        assert!(r.colek_boleh(2, 1) && r.colek_boleh(1, 3));
    }
}
