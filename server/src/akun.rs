//! Aturan akun NusaChat v0.1 (protokol bagian 2): handle, kata sandi (Argon2id), token sesi, nick tamu.

use argon2::password_hash::SaltString;
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use sha2::{Digest, Sha256};

/// Panjang kata sandi paling sedikit (keputusan protokol v0.1).
pub const SANDI_MIN: usize = 8;
const SANDI_MAKS: usize = 256;

/// Handle bersih tanpa `@` di depan: 2-24 karakter `A-Z a-z 0-9 _ -`.
pub fn handle_sah(mentah: &str) -> Result<String, &'static str> {
    let h = mentah.trim().trim_start_matches('@');
    let n = h.chars().count();
    if !(2..=24).contains(&n) {
        return Err("handle harus 2-24 karakter");
    }
    if !h
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return Err("handle hanya boleh huruf, angka, _ dan -");
    }
    Ok(h.to_string())
}

pub fn sandi_sah(s: &str) -> Result<(), &'static str> {
    let n = s.chars().count();
    if n < SANDI_MIN {
        return Err("kata sandi minimal 8 karakter");
    }
    if n > SANDI_MAKS {
        return Err("kata sandi terlalu panjang");
    }
    Ok(())
}

fn acak<const N: usize>() -> [u8; N] {
    let mut b = [0u8; N];
    getrandom::fill(&mut b).expect("sumber acak sistem tidak tersedia");
    b
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// Token sesi baru: 32 byte acak, 64 karakter hex. Hanya dikirim ke klien; server menyimpan sidiknya.
pub fn token_baru() -> String {
    hex(&acak::<32>())
}

/// Sidik SHA-256 token (yang disimpan di database), agar isi database tidak bisa dipakai untuk masuk.
pub fn sidik_token(token: &str) -> String {
    hex(&Sha256::digest(token.as_bytes()))
}

/// Hash Argon2id (parameter bawaan crate argon2 0.5) dengan salt acak 16 byte, format PHC.
pub fn hash_sandi(sandi: &str) -> Result<String, String> {
    let salt = SaltString::encode_b64(&acak::<16>()).map_err(|e| e.to_string())?;
    Argon2::default()
        .hash_password(sandi.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| e.to_string())
}

pub fn cocok_sandi(sandi: &str, tersimpan: &str) -> bool {
    PasswordHash::new(tersimpan).is_ok_and(|h| {
        Argon2::default()
            .verify_password(sandi.as_bytes(), &h)
            .is_ok()
    })
}

/// Nick tamu dari `mentah` (aturan sama dengan handle); bila `terpakai`, diberi akhiran `_2`, `_3`, ... (tetap <= 24).
pub fn nick_tamu(mentah: &str, terpakai: impl Fn(&str) -> bool) -> Result<String, &'static str> {
    let dasar = handle_sah(mentah)?;
    if !terpakai(&dasar) {
        return Ok(dasar);
    }
    for n in 2..1000u32 {
        let akhiran = format!("_{n}");
        let potong: String = dasar.chars().take(24 - akhiran.len()).collect();
        let calon = format!("{potong}{akhiran}");
        if !terpakai(&calon) {
            return Ok(calon);
        }
    }
    Err("nick sudah terpakai")
}

/// Waktu sekarang dalam detik Unix.
pub fn sekarang() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_secs()).unwrap_or(i64::MAX))
}

/// Waktu sekarang dalam milidetik Unix.
pub fn sekarang_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aturan_handle() {
        assert_eq!(handle_sah(" @Ratu_Id ").unwrap(), "Ratu_Id");
        assert_eq!(handle_sah("Budi-Sby").unwrap(), "Budi-Sby");
        assert!(handle_sah("a").is_err());
        assert!(handle_sah("nama spasi").is_err());
        assert!(handle_sah("tanda!").is_err());
        assert!(handle_sah(&"x".repeat(25)).is_err());
        assert!(handle_sah(&"x".repeat(24)).is_ok());
    }

    #[test]
    fn aturan_sandi() {
        assert!(sandi_sah("1234567").is_err());
        assert!(sandi_sah("12345678").is_ok());
        assert!(sandi_sah(&"a".repeat(257)).is_err());
    }

    #[test]
    fn hash_dan_cocok() {
        let h = hash_sandi("sandi-panjang-sekali").unwrap();
        assert!(h.starts_with("$argon2id$"));
        assert!(cocok_sandi("sandi-panjang-sekali", &h));
        assert!(!cocok_sandi("sandi-lain-sekali", &h));
        assert!(!cocok_sandi("apa saja", "bukan-hash"));
        assert_ne!(
            h,
            hash_sandi("sandi-panjang-sekali").unwrap(),
            "salt harus acak"
        );
    }

    #[test]
    fn token_dan_sidik() {
        let a = token_baru();
        assert_eq!(a.len(), 64);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, token_baru());
        assert_eq!(
            sidik_token("abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn nick_tamu_diberi_akhiran() {
        assert_eq!(nick_tamu("Tamu", |_| false).unwrap(), "Tamu");
        assert_eq!(nick_tamu("Ratu", |n| n == "Ratu").unwrap(), "Ratu_2");
        assert_eq!(
            nick_tamu("Ratu", |n| n == "Ratu" || n == "Ratu_2").unwrap(),
            "Ratu_3"
        );
        let panjang = "x".repeat(24);
        let n = nick_tamu(&panjang, |n| n == panjang).unwrap();
        assert_eq!(n.len(), 24);
        assert!(n.ends_with("_2"));
        assert!(nick_tamu("!", |_| false).is_err());
    }
}
