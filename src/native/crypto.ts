/** Cifrado de claves para los programas nativos: scrypt (RFC 7914) sobre SHA-256. Da lo mismo que node:crypto. */
export const CRYPTO = String.raw`
// ---------- cifrado de claves ----------

const ROUNDS: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

struct Sha { state: [u32; 8], block: [u8; 64], used: usize, total: u64 }
impl Sha {
    fn new() -> Sha {
        let state = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
        Sha { state, block: [0; 64], used: 0, total: 0 }
    }
    fn add(&mut self, data: &[u8]) -> &mut Sha {
        self.total += data.len() as u64;
        for &byte in data {
            self.block[self.used] = byte;
            self.used += 1;
            if self.used == 64 { self.compress(); self.used = 0 }
        }
        self
    }
    fn end(&mut self) -> [u8; 32] {
        let bits = self.total * 8;
        self.add(&[0x80]);
        while self.used != 56 { self.add(&[0]); }
        self.add(&bits.to_be_bytes());
        let mut out = [0u8; 32];
        for (i, word) in self.state.iter().enumerate() { out[i * 4..i * 4 + 4].copy_from_slice(&word.to_be_bytes()) }
        out
    }
    fn compress(&mut self) {
        let mut w = [0u32; 64];
        for i in 0..16 { w[i] = u32::from_be_bytes([self.block[i * 4], self.block[i * 4 + 1], self.block[i * 4 + 2], self.block[i * 4 + 3]]) }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = self.state;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let t1 = h.wrapping_add(s1).wrapping_add((e & f) ^ (!e & g)).wrapping_add(ROUNDS[i]).wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let t2 = s0.wrapping_add((a & b) ^ (a & c) ^ (b & c));
            h = g; g = f; f = e; e = d.wrapping_add(t1); d = c; c = b; b = a; a = t1.wrapping_add(t2);
        }
        for (s, v) in self.state.iter_mut().zip([a, b, c, d, e, f, g, h]) { *s = s.wrapping_add(v) }
    }
}

fn hmac(key: &[u8], parts: &[&[u8]]) -> [u8; 32] {
    let mut k = [0u8; 64];
    if key.len() > 64 { k[..32].copy_from_slice(&Sha::new().add(key).end()) } else { k[..key.len()].copy_from_slice(key) }
    let mut inner = Sha::new();
    inner.add(&k.map(|b| b ^ 0x36));
    for part in parts { inner.add(part); }
    let inner = inner.end();
    Sha::new().add(&k.map(|b| b ^ 0x5c)).add(&inner).end()
}
/// PBKDF2 con una sola vuelta, que es como lo usa scrypt.
fn stretch(password: &[u8], salt: &[u8], out: &mut [u8]) {
    for (i, chunk) in out.chunks_mut(32).enumerate() {
        chunk.copy_from_slice(&hmac(password, &[salt, &(i as u32 + 1).to_be_bytes()])[..chunk.len()]);
    }
}
fn salsa(b: &mut [u32; 16]) {
    let mut x = *b;
    macro_rules! quarter { ($a:expr, $b:expr, $c:expr, $d:expr) => {
        x[$b] ^= x[$a].wrapping_add(x[$d]).rotate_left(7);
        x[$c] ^= x[$b].wrapping_add(x[$a]).rotate_left(9);
        x[$d] ^= x[$c].wrapping_add(x[$b]).rotate_left(13);
        x[$a] ^= x[$d].wrapping_add(x[$c]).rotate_left(18);
    } }
    for _ in 0..4 {
        quarter!(0, 4, 8, 12); quarter!(5, 9, 13, 1); quarter!(10, 14, 2, 6); quarter!(15, 3, 7, 11);
        quarter!(0, 1, 2, 3); quarter!(5, 6, 7, 4); quarter!(10, 11, 8, 9); quarter!(15, 12, 13, 14);
    }
    for i in 0..16 { b[i] = b[i].wrapping_add(x[i]) }
}
fn mix(x: &[u32], y: &mut [u32], r: usize) {
    let mut t = [0u32; 16];
    t.copy_from_slice(&x[(2 * r - 1) * 16..]);
    for i in 0..2 * r {
        for j in 0..16 { t[j] ^= x[i * 16 + j] }
        salsa(&mut t);
        let place = if i % 2 == 0 { i / 2 } else { r + i / 2 };
        y[place * 16..place * 16 + 16].copy_from_slice(&t);
    }
}
fn scrypt(password: &[u8], salt: &[u8], ln: u32, r: usize, p: usize) -> [u8; 32] {
    let (n, words) = (1usize << ln, 32 * r);
    let mut blocks = vec![0u8; p * 128 * r];
    stretch(password, salt, &mut blocks);
    let mut table = vec![0u32; n * words];
    let (mut x, mut y) = (vec![0u32; words], vec![0u32; words]);
    for block in blocks.chunks_mut(128 * r) {
        for (word, b) in x.iter_mut().zip(block.chunks(4)) { *word = u32::from_le_bytes([b[0], b[1], b[2], b[3]]) }
        for row in table.chunks_mut(words) {
            row.copy_from_slice(&x);
            mix(&x, &mut y, r);
            std::mem::swap(&mut x, &mut y);
        }
        for _ in 0..n {
            let j = x[words - 16] as usize & (n - 1);
            for (a, b) in x.iter_mut().zip(&table[j * words..(j + 1) * words]) { *a ^= *b }
            mix(&x, &mut y, r);
            std::mem::swap(&mut x, &mut y);
        }
        for (word, b) in x.iter().zip(block.chunks_mut(4)) { b.copy_from_slice(&word.to_le_bytes()) }
    }
    let mut key = [0u8; 32];
    stretch(password, &blocks, &mut key);
    key
}

const LETTERS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
fn to_base64(bytes: &[u8]) -> String {
    let mut out = String::new();
    for chunk in bytes.chunks(3) {
        let n = chunk.iter().enumerate().fold(0u32, |n, (i, b)| n | (*b as u32) << (16 - 8 * i));
        for i in 0..=chunk.len() { out.push(LETTERS[(n >> (18 - 6 * i)) as usize & 63] as char) }
    }
    out
}
fn from_base64(text: &str) -> Option<Vec<u8>> {
    let (mut n, mut bits, mut out) = (0u32, 0, Vec::new());
    for b in text.bytes() {
        n = n << 6 | LETTERS.iter().position(|l| *l == b)? as u32;
        bits += 6;
        if bits >= 8 { bits -= 8; out.push((n >> bits) as u8); n &= (1 << bits) - 1 }
    }
    Some(out)
}

fn random_int() -> i64 { let mut b = [0u8; 8]; random(&mut b); (u64::from_le_bytes(b) >> 12) as i64 }
#[cfg(unix)]
fn random(buf: &mut [u8]) {
    use std::io::Read;
    std::fs::File::open("/dev/urandom").and_then(|mut f| f.read_exact(buf)).expect("el sistema no dio números al azar");
}
#[cfg(windows)]
#[link(name = "bcrypt")]
extern "system" { fn BCryptGenRandom(algorithm: *mut u8, buf: *mut u8, len: u32, flags: u32) -> i32; }
#[cfg(windows)]
fn random(buf: &mut [u8]) {
    let status = unsafe { BCryptGenRandom(std::ptr::null_mut(), buf.as_mut_ptr(), buf.len() as u32, 2) };
    if status != 0 { panic!("el sistema no dio números al azar") }
}

fn secret() -> T {
    let mut bytes = [0u8; 32];
    random(&mut bytes);
    T::new(url_safe(&bytes))
}
/// Con letras que valen en una dirección y en un nombre de archivo.
fn url_safe(bytes: &[u8]) -> String { to_base64(bytes).replace('+', "-").replace('/', "_") }
fn hash_password(password: &T) -> T {
    let mut salt = [0u8; 16];
    random(&mut salt);
    // Costo recomendado por OWASP: 32 MB de memoria por intento.
    let key = to_base64(&scrypt(password.s().as_bytes(), &salt, 15, 8, 3));
    T::new(["$scrypt$ln=15,r=8,p=3", &to_base64(&salt), &key].join("$"))
}
fn verify_password(password: &T, stored: &T) -> bool {
    let parts: Vec<&str> = stored.s().split('$').collect();
    let ["", "scrypt", cost, salt, key] = parts[..] else { return false };
    let Some((ln, p)) = cost.strip_prefix("ln=1").and_then(|c| c.split_once(",r=8,p=")) else { return false };
    let digit = |s: &str, max: u8| if s.len() == 1 && s.as_bytes()[0].is_ascii_digit() && s.as_bytes()[0] - b'0' <= max { Some((s.as_bytes()[0] - b'0') as u32) } else { None };
    let (Some(ln), Some(p)) = (digit(ln, 7), digit(p, 9)) else { return false };
    if p == 0 || salt.len() != 22 || key.len() != 43 { return false }
    let Some(salt) = from_base64(salt) else { return false };
    let actual = to_base64(&scrypt(password.s().as_bytes(), &salt, 10 + ln, 8, p as usize));
    // Compara siempre todo: el tiempo que tarda no revela cuánto coincide.
    actual.bytes().zip(key.bytes()).fold(0, |d, (a, b)| d | (a ^ b)) == 0
}
`;
