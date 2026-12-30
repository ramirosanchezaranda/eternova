/** Parte fija de los programas nativos. Equivale a src/runtime/runtime.ts y tiene que mostrar lo mismo. */
export const PRELUDE = String.raw`#![allow(warnings)]
use std::cell::RefCell;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::io::{self, BufRead, IsTerminal, Write};
use std::rc::Rc;
use std::sync::atomic::{AtomicBool, Ordering};

const MAX: i64 = 9007199254740991;
const MAX_TEXT: usize = 1 << 28;
/// Los 128 caracteres de ASCII, uno detrás del otro.
const ASCII: &str = "${Array.from({ length: 128 }, (_, code) => `\\x${code.toString(16).padStart(2, "0")}`).join("")}";
const STACK: usize = 512 << 20;
static mut LIMIT: usize = 0;
/// Atendiendo pedidos: un error corta el pedido y no el programa.
static SERVING: AtomicBool = AtomicBool::new(false);

// ---------- textos ----------

#[derive(Clone)]
enum T { S(&'static str), R(Rc<String>) }
impl T {
    fn s(&self) -> &str { match self { T::S(s) => s, T::R(s) => s } }
    fn new(s: String) -> T { T::R(Rc::new(s)) }
}
impl Default for T { fn default() -> T { T::S("") } }
impl PartialEq for T { fn eq(&self, o: &T) -> bool { self.s() == o.s() } }
impl Eq for T {}
impl Hash for T { fn hash<H: Hasher>(&self, h: &mut H) { self.s().hash(h) } }

fn sized(s: String, l: usize) -> T {
    if s.len() >= MAX_TEXT { fail("N402", "el texto es demasiado largo", l, "") }
    T::new(s)
}
fn cat(a: &T, b: &T, l: usize) -> T {
    if a.s().len() + b.s().len() >= MAX_TEXT { fail("N402", "el texto es demasiado largo", l, "") }
    let mut s = String::with_capacity(a.s().len() + b.s().len());
    s.push_str(a.s());
    s.push_str(b.s());
    T::new(s)
}
/// cambiar x a x + y: agrega al final sin copiar todo si nadie más usa el texto.
fn grow(a: &mut T, b: &T, l: usize) {
    if a.s().len() + b.s().len() >= MAX_TEXT { fail("N402", "el texto es demasiado largo", l, "") }
    if let T::S(s) = a { *a = T::new(s.to_string()) }
    if let T::R(r) = a { Rc::make_mut(r).push_str(b.s()) }
}
/// Lo que para JavaScript es un espacio.
fn is_space(c: char) -> bool { (c.is_whitespace() && c != '\u{85}') || c == '\u{feff}' }
fn trim(s: &str) -> &str { s.trim_matches(is_space) }

// Letras con marca y su letra base, para ordenar como un diccionario en español. La ñ va aparte: después de la n.
const BASES: [(char, &str); 20] = [('a', "áàâäãåāăą"), ('c', "çćĉċč"), ('d', "ďđ"), ('e', "éèêëēĕėęě"), ('g', "ĝğġģ"), ('h', "ĥħ"), ('i', "íìîïĩīĭįı"), ('j', "ĵ"), ('k', "ķ"), ('l', "ĺļľŀł"), ('n', "ńņňŉ"), ('o', "óòôöõøōŏő"), ('r', "ŕŗř"), ('s', "śŝşš"), ('t', "ţťŧ"), ('u', "úùûüũūŭůűų"), ('w', "ŵ"), ('y', "ýÿŷ"), ('z', "źżž"), ('?', "")];
fn weight(c: char) -> i64 {
    if c.is_ascii() { return c.to_ascii_lowercase() as i64 * 2 }
    let c = c.to_lowercase().next().unwrap();
    if c == 'ñ' { return 'n' as i64 * 2 + 1 }
    BASES.iter().find(|(_, all)| all.contains(c)).map_or(c as i64, |(base, _)| *base as i64) * 2
}
/// Menor que 0 si a va antes que b. Solo da 0 si son iguales.
fn order(a: &str, b: &str) -> i64 {
    let (mut x, mut y, mut tie) = (a.chars(), b.chars(), 0);
    loop {
        match (x.next(), y.next()) {
            (None, None) => return tie,
            (None, _) => return -1,
            (_, None) => return 1,
            (Some(c), Some(d)) => {
                let w = weight(c) - weight(d);
                if w != 0 { return w }
                if tie == 0 { tie = c as i64 - d as i64 }
            }
        }
    }
}
fn split(t: &T, separator: &T) -> L<T> {
    let s = t.s();
    if separator.s().is_empty() { return Rc::new(s.chars().map(one).collect()) }
    Rc::new(s.split(separator.s()).map(|part| T::new(part.to_string())).collect())
}
fn unite(list: &L<T>, separator: &T, l: usize) -> T {
    let mut s = String::new();
    for (i, t) in list.iter().enumerate() { if i > 0 { s.push_str(separator.s()) } s.push_str(t.s()) }
    sized(s, l)
}
fn replace(t: &T, what: &T, other: &T, l: usize) -> T {
    if what.s().is_empty() { t.clone() } else { sized(t.s().replace(what.s(), other.s()), l) }
}
/// Reemplaza cada %C3%B1 por la letra que representa.
fn decode(t: &T) -> T {
    let b = t.s().as_bytes();
    if !b.contains(&b'%') { return t.clone() }
    let hex = |i: usize| b.get(i).and_then(|c| (*c as char).to_digit(16));
    let (mut out, mut i) = (Vec::new(), 0);
    while i < b.len() {
        if let (b'%', Some(x), Some(y)) = (b[i], hex(i + 1), hex(i + 2)) { out.push((x * 16 + y) as u8); i += 3 } else { out.push(b[i]); i += 1 }
    }
    T::new(String::from_utf8_lossy(&out).into_owned())
}
fn percent(s: &str, keep: fn(u8) -> bool) -> String {
    let mut o = String::new();
    for b in s.bytes() { if keep(b) { o.push(b as char) } else { o.push_str(&format!("%{:02X}", b)) } }
    o
}
fn encoded(s: &str) -> String { percent(s, |b| b.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&b)) }
fn location(t: &T) -> T { T::new(percent(t.s(), |b| b > 32 && b < 127 && !b"\"<>\\^\x60{|}".contains(&b))) }
fn is_word(s: &str) -> bool { !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b"!#$%&'*+-.^_\x60|~".contains(&b)) }
fn is_visible(s: &str) -> bool { s.bytes().all(|b| b == 9 || (b >= 32 && b < 127)) }
fn bad_reply(reason: &T, l: usize) -> ! { fail("N408", reason.s(), l, "revisá lo que devuelve esta ruta") }
fn now() -> i64 { std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs() as i64) }

/// Protege un texto para ponerlo en el html.
fn escape(s: &str, o: &mut String) {
    for c in s.chars() {
        match c { '&' => o.push_str("&amp;"), '<' => o.push_str("&lt;"), '>' => o.push_str("&gt;"), '"' => o.push_str("&quot;"), '\'' => o.push_str("&#39;"), c => o.push(c) }
    }
}

// ---------- listas y diccionarios: se copian recién cuando alguien los modifica ----------

type L<X> = Rc<Vec<X>>;
fn at<X>(xs: &L<X>, i: i64, l: usize) -> &X {
    match xs.get(i as usize) { Some(x) => x, None => no_position(i, xs.len(), l) }
}
fn joined<X: Clone>(a: &L<X>, b: &L<X>) -> L<X> { Rc::new(a.iter().chain(b.iter()).cloned().collect()) }
fn at_mut<X: Clone>(xs: &mut L<X>, i: i64, l: usize) -> &mut X {
    let n = xs.len();
    match Rc::make_mut(xs).get_mut(i as usize) { Some(x) => x, None => no_position(i, n, l) }
}
fn remove_at<X: Clone>(xs: &mut L<X>, i: i64, l: usize) {
    if i < 0 || i as usize >= xs.len() { no_position(i, xs.len(), l) }
    Rc::make_mut(xs).remove(i as usize);
}
#[cold]
fn no_position(i: i64, n: usize, l: usize) -> ! {
    let help = if n == 0 { "la lista está vacía".to_string() }
        else { format!("la lista tiene {} {}: posiciones de 0 a {}", n, if n == 1 { "elemento" } else { "elementos" }, n - 1) };
    fail("N404", &format!("la posición {} no existe", i), l, &help)
}

/// Diccionario que recuerda el orden en que se agregaron las claves.
#[derive(Clone)]
struct D<K, V> { index: HashMap<K, usize>, items: Vec<Option<(K, V)>> }
impl<K, V> Default for D<K, V> { fn default() -> Self { D { index: HashMap::new(), items: Vec::new() } } }
impl<K: Eq + Hash + Clone, V: Clone> D<K, V> {
    fn from(entries: Vec<(K, V)>) -> Rc<Self> {
        let mut d = D::default();
        for (k, v) in entries { d.set(k, v) }
        Rc::new(d)
    }
    fn get(&self, k: &K) -> Option<&V> { self.index.get(k).map(|&i| &self.items[i].as_ref().unwrap().1) }
    fn set(&mut self, k: K, v: V) {
        if let Some(&i) = self.index.get(&k) { self.items[i].as_mut().unwrap().1 = v; return }
        self.index.insert(k.clone(), self.items.len());
        self.items.push(Some((k, v)));
    }
    fn remove(&mut self, k: &K) {
        if let Some(i) = self.index.remove(k) { self.items[i] = None }
        if self.items.len() > 32 && self.index.len() * 2 < self.items.len() {
            self.items.retain(|x| x.is_some());
            for (i, x) in self.items.iter().enumerate() { self.index.insert(x.as_ref().unwrap().0.clone(), i); }
        }
    }
    fn iter(&self) -> impl Iterator<Item = &(K, V)> { self.items.iter().flatten() }
}
impl<K: Eq + Hash + Clone, V: Clone + PartialEq> PartialEq for D<K, V> {
    fn eq(&self, o: &Self) -> bool { self.index.len() == o.index.len() && self.iter().all(|(k, v)| o.get(k) == Some(v)) }
}
fn need<'a, K: Eq + Hash + Clone + Show, V: Clone>(d: &'a mut Rc<D<K, V>>, k: &K, l: usize) -> &'a mut V {
    match d.index.get(k).copied() {
        Some(i) => &mut Rc::make_mut(d).items[i].as_mut().unwrap().1,
        None => fail("N404", &format!("la clave {} no existe", shown(k, true)), l, "ponele un valor antes, o comprobala con contiene(...)"),
    }
}

// ---------- números ----------

#[cold]
fn too_big(l: usize) -> ! {
    fail("N402", "el resultado es demasiado grande para calcularlo con exactitud", l, "el máximo es 9007199254740991 (unos 9 mil billones)")
}
#[inline(always)]
fn exact(n: i64, l: usize) -> i64 { if n <= MAX && n >= -MAX { n } else { too_big(l) } }
#[inline(always)]
fn mul(a: i64, b: i64, l: usize) -> i64 { match a.checked_mul(b) { Some(n) => exact(n, l), None => too_big(l) } }
#[inline(always)]
fn finite(n: f64, l: usize) -> f64 { if n.is_finite() { n } else { fail("N402", "el resultado es demasiado grande", l, "") } }
#[cold]
fn by_zero(l: usize) -> ! { fail("N402", "no se puede dividir por cero", l, "comprobá antes que el divisor sea distinto de 0") }
#[inline(always)]
fn non_zero(n: i64, l: usize) -> i64 { if n == 0 { by_zero(l) } else { n } }
#[inline(always)]
fn divisor(n: f64, l: usize) -> f64 { if n == 0.0 { by_zero(l) } else { finite(n, l) } }
/// Al entero más cercano, y el medio, hacia afuera. El "round" de algunos sistemas da 1 con 0.49999999999999994.
fn round(n: f64, l: usize) -> i64 {
    let whole = n.trunc();
    let r = if (n - whole).abs() >= 0.5 { whole + n.signum() } else { whole };
    if r.abs() <= MAX as f64 { r as i64 } else { too_big(l) }
}
fn times(n: i64, l: usize) -> i64 {
    if n >= 0 { n } else { fail("N404", &format!("no se puede repetir {} veces", n), l, "tiene que ser 0 o más") }
}
fn step(n: i64, l: usize) -> i64 {
    if n != 0 { n } else { fail("N404", "el paso no puede ser 0", l, "usá un número positivo para contar hacia arriba, o negativo para contar hacia abajo") }
}
fn to_integer(s: &str) -> Option<i64> {
    let s = trim(s);
    let digits = s.strip_prefix('-').unwrap_or(s);
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) { return None }
    s.parse::<i64>().ok().filter(|n| *n <= MAX && *n >= -MAX)
}
fn to_decimal(s: &str) -> Option<f64> {
    let s = trim(s);
    let body = s.strip_prefix('-').unwrap_or(s);
    let cut = body.find(|c| c == '.' || c == ',');
    let (whole, part) = match cut { Some(i) => (&body[..i], Some(&body[i + 1..])), None => (body, None) };
    let digits = |x: &str| !x.is_empty() && x.bytes().all(|b| b.is_ascii_digit());
    if !digits(whole) || !part.map_or(true, digits) { return None }
    if let (Some(i), Some(p)) = (cut, part) {
        if body.as_bytes()[i] == b'.' && p.len() == 3 && whole.len() <= 3 && !whole.starts_with('0') { return None }
    }
    s.replace(',', ".").parse::<f64>().ok().filter(|n| n.is_finite())
}
const INTEGER: &str = "un número entero";
const DECIMAL: &str = "un número";
const INTEGER_HELP: &str = "escribilo solo con cifras, por ejemplo 1500";
const DECIMAL_HELP: &str = "escribilo sin puntos de miles, por ejemplo 1500 o 3,5";
fn parsed<N>(n: Option<N>, text: &T, what: &str) -> Result<N, T> {
    n.ok_or_else(|| T::new(format!("{} no es {}", shown(text, true), what)))
}

// ---------- mostrar ----------

trait Show { fn show(&self, nested: bool, o: &mut String); }
fn shown<X: Show>(x: &X, nested: bool) -> String { let mut o = String::new(); x.show(nested, &mut o); o }
impl Show for i64 { fn show(&self, _: bool, o: &mut String) { o.push_str(&self.to_string()) } }
impl Show for bool { fn show(&self, _: bool, o: &mut String) { o.push_str(if *self { "verdadero" } else { "falso" }) } }
impl Show for f64 {
    fn show(&self, _: bool, o: &mut String) {
        let mut v = self.abs();
        if v != v.trunc() {
            // Mismo redondeo a 15 cifras que JavaScript: los empates van hacia arriba.
            let long = format!("{:.40e}", v);
            let digits: String = long.split('e').next().unwrap().chars().filter(|c| *c != '.').collect();
            let tie = digits.as_bytes()[15] == b'5' && digits[16..].bytes().all(|b| b == b'0');
            let near = if tie { f64::from_bits(v.to_bits() + 1) } else { v };
            v = format!("{:.14e}", near).parse().unwrap();
        }
        number(if *self < 0.0 { -v } else { v }, o)
    }
}
/// Un número con todas sus cifras, como lo escribe JavaScript.
fn number(n: f64, o: &mut String) {
    {
        let v = n.abs();
        if n < 0.0 { o.push('-') }
        let text = format!("{:e}", v);
        let (mantissa, e) = text.split_once('e').unwrap();
        let digits: String = mantissa.chars().filter(|c| *c != '.').collect();
        let (n, k) = (e.parse::<i32>().unwrap() + 1, digits.len() as i32);
        if v == 0.0 { o.push('0') }
        else if k <= n && n <= 21 { o.push_str(&digits); for _ in k..n { o.push('0') } }
        else if 0 < n && n <= 21 { o.push_str(&digits[..n as usize]); o.push('.'); o.push_str(&digits[n as usize..]) }
        else if -6 < n && n <= 0 { o.push_str("0."); for _ in n..0 { o.push('0') } o.push_str(&digits) }
        else {
            o.push_str(&digits[..1]);
            if k > 1 { o.push('.'); o.push_str(&digits[1..]) }
            o.push_str(&format!("e{}{}", if n > 0 { '+' } else { '-' }, (n - 1).abs()));
        }
    }
}
impl Show for T {
    fn show(&self, nested: bool, o: &mut String) {
        if !nested { o.push_str(self.s()); return }
        o.push('"');
        for c in self.s().chars() {
            match c {
                '"' => o.push_str("\\\""), '\\' => o.push_str("\\\\"),
                '\n' => o.push_str("\\n"), '\r' => o.push_str("\\r"), '\t' => o.push_str("\\t"),
                '\u{8}' => o.push_str("\\b"), '\u{c}' => o.push_str("\\f"),
                c if c < ' ' => o.push_str(&format!("\\u{:04x}", c as u32)),
                c => o.push(c),
            }
        }
        o.push('"');
    }
}
impl<X: Show> Show for Option<X> {
    fn show(&self, nested: bool, o: &mut String) { match self { Some(x) => x.show(nested, o), None => o.push_str("nada") } }
}
impl<X: Show> Show for Rc<Vec<X>> {
    fn show(&self, _: bool, o: &mut String) {
        o.push('[');
        for (i, x) in self.iter().enumerate() { if i > 0 { o.push_str(", ") } x.show(true, o) }
        o.push(']');
    }
}
impl<K: Show + Eq + Hash + Clone, V: Show + Clone> Show for Rc<D<K, V>> {
    fn show(&self, _: bool, o: &mut String) {
        o.push('{');
        for (i, (k, v)) in self.iter().enumerate() { if i > 0 { o.push_str(", ") } k.show(true, o); o.push_str(": "); v.show(true, o) }
        o.push('}');
    }
}

impl Show for () { fn show(&self, _: bool, _: &mut String) {} }

/// Lo que se puede hacer con un valor de un tipo variable.
trait Val: Clone + PartialEq + Default + Show + 'static {}
impl<X: Clone + PartialEq + Default + Show + 'static> Val for X {}

/// Una acción guardada en un dato. Recibe sus valores juntos, en una tupla.
struct F<A, R>(Option<Rc<dyn Fn(&mut G, A) -> R>>);
impl<A, R> F<A, R> {
    fn new(f: impl Fn(&mut G, A) -> R + 'static) -> Self { F(Some(Rc::new(f))) }
    fn call(&self, g: &mut G, a: A) -> R { (self.0.as_ref().unwrap())(g, a) }
}
impl<A, R> Clone for F<A, R> { fn clone(&self) -> Self { F(self.0.clone()) } }
impl<A, R> Default for F<A, R> { fn default() -> Self { F(None) } }
impl<A, R> PartialEq for F<A, R> { fn eq(&self, _: &Self) -> bool { false } }
impl<A, R> Show for F<A, R> { fn show(&self, _: bool, o: &mut String) { o.push_str("acción") } }

// ---------- biblioteca: listas y números ----------

trait Order: Clone { fn versus(&self, o: &Self) -> i64; }
impl Order for i64 { fn versus(&self, o: &i64) -> i64 { (*self > *o) as i64 - (*self < *o) as i64 } }
impl Order for f64 { fn versus(&self, o: &f64) -> i64 { (*self > *o) as i64 - (*self < *o) as i64 } }
impl Order for T { fn versus(&self, o: &T) -> i64 { order(self.s(), o.s()) } }
fn sorted<X: Order>(xs: &L<X>) -> L<X> { let mut all = (**xs).clone(); all.sort_by(|a, b| a.versus(b).cmp(&0)); Rc::new(all) }
fn sorted_by<X: Clone, K: Order>(g: &mut G, xs: L<X>, key: F<(X,), K>) -> L<X> {
    let mut all: Vec<(K, X)> = xs.iter().map(|x| (key.call(g, (x.clone(),)), x.clone())).collect();
    all.sort_by(|a, b| a.0.versus(&b.0).cmp(&0));
    Rc::new(all.into_iter().map(|x| x.1).collect())
}
fn extreme<X: Order>(xs: &L<X>, sign: i64) -> Option<X> {
    let mut best: Option<&X> = None;
    for x in xs.iter() { if best.map_or(true, |b| x.versus(b) * sign > 0) { best = Some(x) } }
    best.cloned()
}
trait Number: Copy + Default + PartialOrd { fn plus(self, o: Self, l: usize) -> Self; }
impl Number for i64 { fn plus(self, o: i64, l: usize) -> i64 { exact(self + o, l) } }
impl Number for f64 { fn plus(self, o: f64, l: usize) -> f64 { finite(self + o, l) } }
fn total<X: Number>(xs: &L<X>, l: usize) -> X { xs.iter().fold(X::default(), |a, b| a.plus(*b, l)) }
fn most<X: Number>(a: X, b: X) -> X { if b > a { b } else { a } }
fn least<X: Number>(a: X, b: X) -> X { if b < a { b } else { a } }
fn slice<X: Clone>(xs: &L<X>, from: i64, to: i64) -> L<X> {
    let to = to.clamp(0, xs.len() as i64) as usize;
    let from = from.clamp(0, to as i64) as usize;
    Rc::new(xs[from..to].to_vec())
}
fn slice_text(t: &T, from: i64, to: i64) -> T {
    let from = from.max(0);
    T::new(t.s().chars().skip(from as usize).take((to - from).max(0) as usize).collect())
}
fn find<X: PartialEq>(xs: &L<X>, what: &X) -> Option<i64> { xs.iter().position(|x| x == what).map(|i| i as i64) }
fn find_text(s: &str, what: &str) -> Option<i64> { s.find(what).map(|i| s[..i].chars().count() as i64) }
fn root(n: f64, l: usize) -> f64 { if n >= 0.0 { n.sqrt() } else { fail("N402", "un número negativo no tiene raíz cuadrada", l, "") } }
fn logarithm(n: f64, l: usize) -> f64 { if n > 0.0 { n.ln() } else { fail("N402", "solo los números mayores que 0 tienen logaritmo", l, "") } }
fn power(base: f64, exponent: i64, l: usize) -> f64 {
    let (mut r, mut b, mut e) = (1.0, base, exponent.abs());
    while e > 0 {
        if e % 2 == 1 { r *= b }
        if e > 1 { b *= b }
        e /= 2;
    }
    if exponent < 0 && r == 0.0 { fail("N402", "no se puede dividir por cero", l, "") }
    finite(if exponent < 0 { 1.0 / r } else { r }, l)
}
fn plain(c: char) -> char {
    if c.is_ascii() { return c }
    let lower = c.to_lowercase().next().unwrap();
    let base = if lower == 'ñ' { 'n' } else { BASES.iter().find(|(_, all)| all.contains(lower)).map_or(lower, |(b, _)| *b) };
    if base == lower { c } else if lower == c { base } else { base.to_ascii_uppercase() }
}
/// Un texto de una letra. Las de ASCII ya están hechas: no hay que pedir memoria.
fn one(c: char) -> T { if c.is_ascii() { let i = c as usize; T::S(&ASCII[i..i + 1]) } else { T::new(c.to_string()) } }
fn letter(code: i64) -> Result<T, T> {
    u32::try_from(code).ok().and_then(char::from_u32).map(one).ok_or_else(|| T::new(format!("el código {} no es de ninguna letra", code)))
}

// ---------- archivos y sistema ----------

/// Por qué Windows no acepta un nombre de archivo o de carpeta. Nada, si lo acepta.
fn refused(path: &str) -> Option<String> {
    let bar = |c: &char| matches!(c, '/' | '\\');
    let all: Vec<char> = path.chars().collect();
    let mut rest = &all[..];
    if let [a, b, '?' | '.', c, more @ ..] = rest { if bar(a) && bar(b) && bar(c) { rest = more } }
    if let [drive, ':', more @ ..] = rest { if drive.is_ascii_alphabetic() { rest = more } }
    for name in rest.split(bar) {
        if name.contains(&'\n') { return Some("\"\\n\" es un salto de línea: separá las carpetas con \"/\"".into()) } // "D:\notas"
        if let Some(c) = name.iter().find(|c| **c < ' ' || "<>:\"|?*".contains(**c)) {
            return Some(if *c < ' ' { "no puede llevar signos invisibles".into() } else { format!("no puede llevar {}", shown(&one(*c), true)) })
        }
        let text: String = name.iter().collect();
        if text.ends_with(['.', ' ']) && text != "." && text != ".." { return Some("no puede terminar en punto ni en espacio".into()) }
        let base = text.split('.').next().unwrap_or("").trim_end();
        let low = base.to_ascii_lowercase();
        let port = (low.starts_with("com") || low.starts_with("lpt")) && matches!(low.as_bytes()[3..], [b'1'..=b'9']);
        if port || matches!(low.as_str(), "con" | "prn" | "aux" | "nul") { return Some(format!("\"{}\" es un nombre reservado", base)) }
        if text.encode_utf16().count() > 255 { return Some("es demasiado largo".into()) }
    }
    None
}
fn attempt<X>(path: &T, folder: bool, work: impl FnOnce(&str) -> io::Result<X>) -> Result<X, T> {
    let (p, name) = (path.s(), shown(path, true));
    if let Some(why) = if cfg!(windows) { refused(p) } else { None } { return Err(T::new(format!("Windows no acepta el nombre {}: {}", name, why))) }
    let place = std::path::Path::new(p);
    if place.is_dir() != folder && (!folder || place.exists()) { return Err(T::new(format!("{} {}es una carpeta", name, if folder { "no " } else { "" }))) }
    work(p).map_err(|e| T::new(match e.kind() {
        // NotADirectory: algo del camino es un archivo. IsADirectory: "nuevo/" no existe, y termina en barra. Para Windows, eso es 123.
        io::ErrorKind::NotFound | io::ErrorKind::NotADirectory | io::ErrorKind::IsADirectory => format!("no existe {}", name),
        _ if cfg!(windows) && e.raw_os_error() == Some(123) => format!("no existe {}", name),
        io::ErrorKind::PermissionDenied => format!("no hay permiso para usar {}", name),
        io::ErrorKind::InvalidData => format!("{} no es un archivo de texto", name),
        io::ErrorKind::DirectoryNotEmpty => format!("{} no está vacía", name),
        _ => format!("no se pudo usar {}", name),
    }))
}
/// Las letras de Windows-1252 que en Unicode tienen otro número: las de 0x80 a 0x9F. Donde hay un espacio no hay ninguna.
const ANSI: &str = "€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ";
/// Lo que dice un archivo de texto, sin la marca del principio: en UTF-8, en UTF-16 si tiene la marca, o en "ANSI". Nada, si no es un texto.
fn text_of(bytes: Vec<u8>) -> Option<String> {
    if let [a @ (0xFF | 0xFE), b, rest @ ..] = &bytes[..] {
        if a ^ b == 1 {
            let units: Option<Vec<u16>> = rest.chunks(2).map(|u| Some(if *a == 0xFF { u16::from_le_bytes(u.try_into().ok()?) } else { u16::from_be_bytes(u.try_into().ok()?) })).collect();
            return String::from_utf16(&units?).ok()
        }
    }
    match String::from_utf8(bytes) {
        Ok(text) => Some(match text.strip_prefix('\u{feff}') { Some(rest) => rest.to_string(), None => text }),
        Err(e) => e.into_bytes().into_iter().map(|b| match b {
            0x80..=0x9F => ANSI.chars().nth(b as usize - 0x80).filter(|c| *c != ' '),
            0..=8 | 11 | 14..=31 => None,
            _ => Some(b as char),
        }).collect(),
    }
}
fn read_file(path: &T) -> Result<T, T> { attempt(path, false, |p| text_of(std::fs::read(p)?).map(T::new).ok_or_else(|| io::ErrorKind::InvalidData.into())) }
/// Pone un archivo en el lugar de otro. En Windows, un antivirus puede tener tomado el viejo un instante: 5 es "acceso denegado" y 32, "en uso".
fn replace_file(from: &str, to: &str) -> io::Result<()> {
    for _ in 1..if cfg!(windows) { 10 } else { 1 } {
        match std::fs::rename(from, to) {
            Err(e) if matches!(e.raw_os_error(), Some(5 | 32)) => std::thread::sleep(std::time::Duration::from_millis(20)),
            result => return result,
        }
    }
    std::fs::rename(from, to)
}
/// Escribe al lado y después reemplaza: si algo sale mal, el archivo queda como estaba.
fn rewrite(path: &str, fill: impl FnOnce(&mut std::fs::File) -> io::Result<()>) -> io::Result<()> {
    let draft = format!("{}.nuevo", path);
    let work = || {
        let mut file = std::fs::File::create(&draft)?;
        fill(&mut file)?;
        file.sync_all()?;
        drop(file);
        replace_file(&draft, path)
    };
    let result = work();
    if result.is_err() { let _ = std::fs::remove_file(&draft); }
    result
}
fn write_file(path: &T, text: &T) -> Result<(), T> { attempt(path, false, |p| rewrite(p, |file| file.write_all(text.s().as_bytes()))) }
fn copy_file(from: &T, to: &T) -> Result<(), T> {
    let mut source = attempt(from, false, |p| std::fs::File::open(p))?;
    // "move" lo cierra antes de reemplazar: si es el mismo archivo, Windows no deja mientras está abierto.
    attempt(to, false, |p| rewrite(p, move |file| io::copy(&mut source, file).map(|_| ())))
}
fn append_file(path: &T, text: &T) -> Result<(), T> {
    attempt(path, false, |p| std::fs::OpenOptions::new().append(true).create(true).open(p)?.write_all(text.s().as_bytes()))
}
fn move_file(from: &T, to: &T) -> Result<(), T> {
    attempt(from, false, |p| std::fs::metadata(p))?;
    match attempt(to, false, |p| match replace_file(from.s(), p) {
        Err(e) if e.kind() == io::ErrorKind::CrossesDevices => Ok(true), // están en discos distintos
        result => result.map(|_| false),
    })? {
        true => { copy_file(from, to)?; remove_file(from) }
        false => Ok(()),
    }
}
/// Lo que dice ".env", o nada si no hay.
fn dotenv(l: usize) -> T {
    if !std::path::Path::new(".env").is_file() { return T::S("") }
    match read_file(&T::S(".env")) {
        Ok(t) => t,
        Err(problem) => fail("N406", problem.s(), l, "de ahí salen las variables que no están en el entorno: tiene que ser un archivo de texto"),
    }
}
fn remove_file(path: &T) -> Result<(), T> { attempt(path, false, |p| std::fs::remove_file(p)) }
/// Un opcional que ya se comprobó: hay un valor seguro.
fn some<X>(x: &Option<X>) -> &X { x.as_ref().unwrap() }
fn some_mut<X>(x: &mut Option<X>) -> &mut X { x.as_mut().unwrap() }
fn exists(path: &T) -> bool { std::path::Path::new(path.s()).exists() }
fn list_folder(path: &T) -> Result<L<T>, T> {
    let names = attempt(path, true, |p| std::fs::read_dir(p)?.map(|e| e.map(|e| T::new(e.file_name().to_string_lossy().into_owned()))).collect::<io::Result<Vec<T>>>())?;
    Ok(sorted(&Rc::new(names)))
}
fn make_folder(path: &T) -> Result<(), T> {
    if is_folder(path) { return Ok(()) }
    // Si una de las de arriba es un archivo, dice cuál.
    let bar = |c: char| c == '/' || cfg!(windows) && c == '\\';
    let mut part = Some(path.s());
    while let Some(p) = part {
        let name = T::new(p.trim_end_matches(bar).to_string());
        if exists(&name) && !is_folder(&name) { return Err(T::new(format!("{} no es una carpeta", shown(&name, true)))) }
        part = p.trim_end_matches(bar).rfind(bar).map(|i| &p[..i]);
    }
    attempt(path, true, |p| {
        if p.is_empty() { return Err(io::ErrorKind::NotFound.into()) }
        // De a una: para Windows "a/b/.." es "a", y no crearía "a/b".
        let mut above: Vec<_> = std::path::Path::new(p).ancestors().take_while(|a| !a.as_os_str().is_empty() && !a.is_dir()).collect();
        while let Some(one) = above.pop() {
            if let Err(e) = std::fs::create_dir(one) { if !one.is_dir() { return Err(e) } } // si está, otro programa la creó justo antes
        }
        Ok(())
    })
}
fn remove_folder(path: &T) -> Result<(), T> { attempt(path, true, |p| std::fs::remove_dir(p)) }
fn is_folder(path: &T) -> bool { std::path::Path::new(path.s()).is_dir() }
fn is_file(path: &T) -> bool { std::path::Path::new(path.s()).is_file() }
fn is_link(path: &T) -> bool { std::path::Path::new(path.s()).is_symlink() }
/// La ubicación completa, sin enlaces, con "/" entre carpetas y sin "/" al final. Nada si no existe.
fn real(path: &str) -> Option<String> {
    let full = std::fs::canonicalize(path).ok()?.to_string_lossy().into_owned();
    Some(if cfg!(windows) { full.replace('\\', "/") } else { full }.trim_end_matches('/').to_string())
}
/// "tamaño-milisegundos" de un archivo que se puede leer.
fn mark(path: &T) -> Result<T, T> {
    attempt(path, false, |p| {
        let info = std::fs::metadata(p)?;
        if !info.is_file() { return Err(io::ErrorKind::Other.into()) } // un dispositivo dejaría el programa esperando
        std::fs::File::open(p)?;
        Ok(T::new(format!("{}-{}", info.len(), info.modified()?.duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis()))))
    })
}
fn publish(folder: T, l: usize) -> T {
    let (p, name) = (folder.s(), shown(&folder, true));
    if !std::path::Path::new(p).is_dir() { fail("N407", &format!("no existe la carpeta {}", name), l, "se cuenta desde donde se ejecuta el programa") }
    let at = |path: &str| format!("{}/", real(path).unwrap_or_default());
    if at(".").starts_with(&at(p)) {
        fail("N407", &format!("no se puede publicar {}: ahí está el programa", name), l, "cualquiera vería el código y los datos guardados; poné lo que querés publicar en una carpeta aparte, por ejemplo \"publico\"")
    }
    folder
}
fn allow(all: &mut L<T>, origin: T, l: usize) {
    let lower = origin.s().to_ascii_lowercase();
    let host = lower.strip_prefix("http://").or_else(|| lower.strip_prefix("https://")).unwrap_or("");
    if origin.s() != "*" && (host.is_empty() || !host.bytes().all(|b| b.is_ascii_alphanumeric() || b"_.:[]-".contains(&b))) {
        fail("N407", &format!("{} no es la dirección de una web", shown(&origin, true)), l, "va completa y sin barra al final, por ejemplo \"https://mi-front.com\"; o \"*\" para permitirlas a todas")
    }
    Rc::make_mut(all).push(T::new(lower));
}
/// La carpeta con los archivos que mandó un visitante. Dura lo que dura su pedido.
static TEMPORARY: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());
fn discard() {
    let mut folder = TEMPORARY.lock().unwrap_or_else(|e| e.into_inner());
    if !folder.is_empty() { let _ = std::fs::remove_dir_all(&*folder); folder.clear() }
}
fn curl(config: &T) -> Result<T, T> {
    use std::process::{Command, Stdio};
    flush();
    let Ok(mut child) = Command::new("curl").args(["-q", "--config", "-"]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn() else { return Err(T::S("sin curl")) };
    let _ = child.stdin.take().unwrap().write_all(config.s().as_bytes());
    let Ok(out) = child.wait_with_output() else { return Err(T::S("sin curl")) };
    // La marca del principio del contenido no es parte de lo que dice.
    let text = || text_of(out.stdout.clone()).unwrap_or_else(|| String::from_utf8_lossy(&out.stdout).into_owned()).replacen("\r\n\r\n\u{feff}", "\r\n\r\n", 1);
    if out.status.success() { Ok(T::new(text())) } else { Err(T::new(out.status.code().unwrap_or(-1).to_string())) }
}
/// Cuántos segundos hay que sumarle a la hora universal para tener la local.
#[cfg(unix)]
fn zone(t: i64) -> i64 {
    #[repr(C)]
    struct Tm { parts: [i32; 9], offset: std::os::raw::c_long, name: *const u8 }
    extern "C" { fn tzset(); fn localtime_r(t: *const i64, tm: *mut Tm) -> *mut Tm; }
    unsafe { let mut tm: Tm = std::mem::zeroed(); tzset(); localtime_r(&t, &mut tm); tm.offset as i64 }
}
#[cfg(windows)]
fn zone(t: i64) -> i64 {
    #[repr(C)]
    struct Tm { parts: [i32; 9] }
    extern "C" { fn _localtime64_s(tm: *mut Tm, t: *const i64) -> i32; fn _mkgmtime64(tm: *mut Tm) -> i64; }
    unsafe { let mut tm: Tm = std::mem::zeroed(); _localtime64_s(&mut tm, &t); _mkgmtime64(&mut tm) - t }
}

// ---------- entrada, salida y errores ----------

thread_local! {
    static OUT: RefCell<Box<dyn Write>> = RefCell::new(
        if io::stdout().is_terminal() { Box::new(io::stdout()) } else { Box::new(io::BufWriter::with_capacity(1 << 16, io::stdout())) });
}
fn write_out(s: &str) { OUT.with(|o| { let _ = o.borrow_mut().write_all(s.as_bytes()); }) }
fn flush() { OUT.with(|o| { let _ = o.borrow_mut().flush(); }) }
/// Lo que ya se mostró tiene que verse antes de esperar, aunque la salida vaya a un archivo.
fn rest(seconds: f64) { flush(); std::thread::sleep(std::time::Duration::from_secs_f64(seconds.clamp(0.0, 1e9))) }
fn print<X: Show>(x: &X) { let mut s = shown(x, false); s.push('\n'); write_out(&s) }

fn ask(question: &T, l: usize) -> T {
    write_out(question.s());
    write_out(" ");
    flush();
    let mut bytes = Vec::new();
    let _ = io::stdin().lock().read_until(b'\n', &mut bytes);
    if bytes.is_empty() {
        fail("N405", "se terminó la entrada y falta una respuesta", l, "el programa hizo más preguntas que las respuestas que recibió")
    }
    if bytes.last() == Some(&b'\n') { bytes.pop(); }
    if bytes.last() == Some(&b'\r') { bytes.pop(); }
    T::new(String::from_utf8_lossy(&bytes).into_owned())
}
fn ask_number<N>(parse: fn(&str) -> Option<N>, what: &str, help: &str, question: &T, l: usize) -> N {
    loop {
        if let Some(n) = parse(ask(question, l).s()) { return n }
        write_out(&format!("Eso no es {}: {}.\n", what, help));
    }
}

#[cold]
fn fail(code: &str, problem: &str, l: usize, help: &str) -> ! {
    flush();
    let (place, excerpt) = LOCATIONS[l];
    eprintln!("\nError {}{}\n\n{}\n\nProblema: {}", code, place, excerpt, problem);
    if !help.is_empty() { eprintln!("Solución: {}", help) }
    eprintln!("Más detalle: eternova explicar {}", code);
    if SERVING.load(Ordering::Relaxed) { std::panic::resume_unwind(Box::new(())) }
    std::process::exit(1)
}
fn ready(ok: bool, name: &str, l: usize) {
    if !ok { fail("N401", &format!("\"{}\" todavía no tiene valor", name), l, "la acción se usó antes de la línea que lo declara: mové la declaración más arriba") }
}
/// La pila se agota si una acción se llama a sí misma sin fin: se avisa antes de llegar al borde.
#[inline(always)]
fn deep(name: &str, l: usize) {
    let mark = 0u8;
    if (std::hint::black_box(&mark) as *const u8 as usize) < unsafe { LIMIT } {
        let who = if name.is_empty() { "esta acción".to_string() } else { format!("\"{}\"", name) };
        fail("N403", &format!("{} se llamó a sí misma demasiadas veces", who), l, "revisá que tenga un caso en el que termina sin volver a llamarse")
    }
}
/// Lo que se muestra de un valor en el error de un contrato.
fn clip(s: String) -> String {
    if s.chars().count() > 200 { s.chars().take(200).collect::<String>() + "…" } else { s }
}
trait Limited: Show { fn within(&self, min: f64, max: f64) -> bool; }
impl Limited for i64 { fn within(&self, min: f64, max: f64) -> bool { (*self as f64) >= min && (*self as f64) <= max } }
impl Limited for f64 { fn within(&self, min: f64, max: f64) -> bool { *self >= min && *self <= max } }
impl<X: Limited> Limited for Option<X> { fn within(&self, min: f64, max: f64) -> bool { self.as_ref().map_or(true, |x| x.within(min, max)) } }
fn limited<X: Limited>(x: X, min: f64, max: f64, rule: &str, l: usize) -> X {
    if !x.within(min, max) { fail("N410", &format!("{}, y acá sería {}", rule, shown(&x, false)), l, "revisá la cuenta; si el valor viene de afuera, comprobalo antes con \"si\"") }
    x
}
#[cold]
fn broken_requires(action: &str, text: &str, values: &[(&str, String)], l: usize) -> ! {
    let list: Vec<String> = values.iter().map(|(n, v)| format!("{} = {}", n, clip(v.clone()))).collect();
    let help = if list.is_empty() { String::new() } else { format!("revisá los valores; recibió {}", list.join(", ")) };
    fail("N501", &format!("\"{}\" requiere que se cumpla: {}", action, text), l, &help)
}
#[cold]
fn broken_ensures(action: &str, text: &str, result: Option<String>, l: usize) -> ! {
    let help = match result { Some(r) => format!("revisá la acción; devolvió {}", clip(r)), None => "revisá la acción".to_string() };
    fail("N502", &format!("\"{}\" no cumplió lo que asegura: {}", action, text), l, &help)
}
fn main() {
    let work = || {
        let mark = 0u8;
        unsafe { LIMIT = &mark as *const u8 as usize - STACK + (4 << 20) }
        run(&mut G::default());
        flush();
    };
    std::thread::Builder::new().stack_size(STACK).spawn(work).unwrap().join().unwrap();
}
`;
