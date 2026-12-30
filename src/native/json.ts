/** Lectura y escritura de JSON en los programas nativos. Equivale a src/runtime/json.ts y tiene que dar lo mismo. */
export const JSON_RS = String.raw`
// ---------- JSON ----------

#[derive(Clone)]
enum J { Null, Bool(bool), Num(f64), Str(String), Arr(Vec<J>), Obj(Rc<D<String, J>>) }

struct Reader<'a> { s: &'a str, b: &'a [u8], i: usize }
impl<'a> Reader<'a> {
    fn wrong<X>(&self, at: usize) -> Result<X, String> { Err(format!("el JSON está mal escrito en la posición {}", self.s[..at.min(self.b.len())].chars().count())) }
    fn peek(&self) -> u8 { self.b.get(self.i).copied().unwrap_or(0) }
    fn skip(&mut self) { while matches!(self.peek(), b' ' | b'\n' | b'\r' | b'\t') { self.i += 1 } }
    fn digits(&mut self) -> Result<(), String> {
        if !self.peek().is_ascii_digit() { return self.wrong(self.i) }
        while self.peek().is_ascii_digit() { self.i += 1 }
        Ok(())
    }
    fn hex(&self, at: usize) -> Option<u32> {
        let part = self.b.get(at..at + 4)?;
        if part.iter().all(|c| c.is_ascii_hexdigit()) { u32::from_str_radix(std::str::from_utf8(part).unwrap(), 16).ok() } else { None }
    }
    fn string(&mut self) -> Result<String, String> {
        let mut out: Vec<u8> = Vec::new();
        self.i += 1;
        while self.peek() != b'"' {
            if self.i >= self.b.len() || self.peek() < 32 { return self.wrong(self.i) }
            if self.peek() != b'\\' { out.push(self.peek()); self.i += 1; continue }
            let start = self.i;
            self.i += 1;
            let simple = match self.peek() { b'"' => b'"', b'\\' => b'\\', b'/' => b'/', b'b' => 8, b'f' => 12, b'n' => 10, b'r' => 13, b't' => 9, _ => 0 };
            if simple != 0 { out.push(simple); self.i += 1; continue }
            let Some(mut code) = (if self.peek() == b'u' { self.hex(self.i + 1) } else { None }) else { return self.wrong(start) };
            self.i += 5;
            if (0xD800..0xDC00).contains(&code) && self.b.get(self.i..self.i + 2) == Some(&b"\\u"[..]) {
                if let Some(low) = self.hex(self.i + 2).filter(|c| (0xDC00..0xE000).contains(c)) {
                    code = 0x10000 + (code - 0xD800) * 0x400 + low - 0xDC00;
                    self.i += 6;
                }
            }
            out.extend_from_slice(char::from_u32(code).unwrap_or('\u{FFFD}').to_string().as_bytes());
        }
        self.i += 1;
        Ok(String::from_utf8(out).unwrap())
    }
    fn value(&mut self, depth: usize) -> Result<J, String> {
        if depth > 100 { return Err("el JSON tiene demasiados niveles".into()) }
        self.skip();
        match self.peek() {
            b'"' => return Ok(J::Str(self.string()?)),
            b'[' => {
                let mut items = Vec::new();
                self.i += 1;
                self.skip();
                if self.peek() == b']' { self.i += 1; return Ok(J::Arr(items)) }
                loop {
                    items.push(self.value(depth + 1)?);
                    self.skip();
                    if self.peek() == b']' { self.i += 1; return Ok(J::Arr(items)) }
                    if self.peek() != b',' { return self.wrong(self.i) }
                    self.i += 1;
                }
            }
            b'{' => {
                let mut entries: D<String, J> = D::default();
                self.i += 1;
                self.skip();
                if self.peek() == b'}' { self.i += 1; return Ok(J::Obj(Rc::new(entries))) }
                loop {
                    self.skip();
                    if self.peek() != b'"' { return self.wrong(self.i) }
                    let key = self.string()?;
                    self.skip();
                    if self.peek() != b':' { return self.wrong(self.i) }
                    self.i += 1;
                    let value = self.value(depth + 1)?;
                    entries.set(key, value);
                    self.skip();
                    if self.peek() == b'}' { self.i += 1; return Ok(J::Obj(Rc::new(entries))) }
                    if self.peek() != b',' { return self.wrong(self.i) }
                    self.i += 1;
                }
            }
            _ => {}
        }
        for (word, result) in [("true", J::Bool(true)), ("false", J::Bool(false)), ("null", J::Null)] {
            if self.b[self.i..].starts_with(word.as_bytes()) { self.i += word.len(); return Ok(result) }
        }
        let start = self.i;
        if self.peek() == b'-' { self.i += 1 }
        if self.peek() == b'0' { self.i += 1 } else { self.digits()? }
        if self.peek() == b'.' { self.i += 1; self.digits()? }
        if matches!(self.peek(), b'e' | b'E') {
            self.i += 1;
            if matches!(self.peek(), b'+' | b'-') { self.i += 1 }
            self.digits()?
        }
        Ok(J::Num(self.s[start..self.i].parse().unwrap()))
    }
}

enum Seg { Field(&'static str), Index(usize), Key(String) }
fn place(path: &[Seg]) -> String {
    let plain = |k: &str| {
        let ok = |c: char| c == '_' || c.is_ascii_alphabetic() || "áéíóúüñÁÉÍÓÚÜÑ".contains(c);
        k.chars().next().map_or(false, ok) && k.chars().all(|c| ok(c) || c.is_ascii_digit())
    };
    let text: String = path.iter().map(|s| match s {
        Seg::Field(f) if f.is_empty() => String::new(),
        Seg::Field(f) => format!(".{}", f),
        Seg::Index(i) => format!("[{}]", i),
        Seg::Key(k) if plain(k) => format!(".{}", k),
        Seg::Key(k) => format!("[{}]", shown(&T::new(k.clone()), true)),
    }).collect();
    text.strip_prefix('.').map(|s| s.to_string()).unwrap_or(text)
}
fn must<X>(path: &[Seg], what: &str) -> Result<X, String> { Err(format!("{} tiene que ser {}", place(path), what).trim().to_string()) }
fn object<'a>(j: &'a J, path: &[Seg]) -> Result<&'a D<String, J>, String> { match j { J::Obj(d) => Ok(d), _ => must(path, "un objeto") } }
fn field<X: Json>(d: &D<String, J>, name: &'static str, path: &mut Vec<Seg>, default: Option<fn() -> X>) -> Result<X, String> {
    let Some(j) = d.get(&name.to_string()) else {
        if let Some(x) = default.map(|f| f()).or_else(X::missing) { return Ok(x) }
        let at = place(path);
        return Err(if at.is_empty() { format!("falta \"{}\"", name) } else { format!("falta \"{}\" en {}", name, at) });
    };
    path.push(Seg::Field(name));
    let x = X::from_json(j, path)?;
    path.pop();
    Ok(x)
}

/// Un número que tiene límites.
fn inside<X: Limited>(x: X, min: f64, max: f64, what: &str, at: Seg, path: &mut Vec<Seg>) -> Result<X, String> {
    if x.within(min, max) { return Ok(x) }
    path.push(at);
    must(path, what)
}

/// "level" es la indentación, o None para escribir todo en una línea.
type Level = Option<usize>;
fn next(level: Level) -> Level { level.map(|n| n + 1) }
fn indent(o: &mut String, level: Level) { if let Some(n) = level { o.push('\n'); for _ in 0..n { o.push_str("  ") } } }
fn item(o: &mut String, level: Level, first: &mut bool) { if !*first { o.push(',') } *first = false; indent(o, next(level)) }
fn key(o: &mut String, level: Level, first: &mut bool, name: &str) {
    item(o, level, first);
    T::new(name.to_string()).show(true, o);
    o.push_str(if level.is_some() { ": " } else { ":" });
}
fn close(o: &mut String, level: Level, first: bool, end: char) { if !first { indent(o, level) } o.push(end) }

trait Json: Sized {
    fn to_json(&self, o: &mut String, level: Level);
    fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<Self, String>;
    /// Lo que vale un campo que no está.
    fn missing() -> Option<Self> { None }
    /// Un campo sin valor no se escribe.
    fn absent(&self) -> bool { false }
}
impl Json for T {
    fn to_json(&self, o: &mut String, _: Level) { self.show(true, o) }
    fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<T, String> { match j { J::Str(s) => Ok(T::new(s.clone())), _ => must(path, "un texto") } }
}
impl Json for bool {
    fn to_json(&self, o: &mut String, _: Level) { o.push_str(if *self { "true" } else { "false" }) }
    fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<bool, String> { match j { J::Bool(b) => Ok(*b), _ => must(path, "verdadero o falso (true o false)") } }
}
impl Json for i64 {
    fn to_json(&self, o: &mut String, _: Level) { o.push_str(&self.to_string()) }
    fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<i64, String> { match j { J::Num(n) if n.trunc() == *n && n.abs() <= MAX as f64 => Ok(*n as i64), _ => must(path, "un entero") } }
}
impl Json for f64 {
    fn to_json(&self, o: &mut String, _: Level) { number(*self, o) }
    fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<f64, String> { match j { J::Num(n) if n.is_finite() => Ok(*n), _ => must(path, "un número") } }
}
impl<X: Json> Json for Option<X> {
    fn to_json(&self, o: &mut String, level: Level) { match self { Some(x) => x.to_json(o, level), None => o.push_str("null") } }
    fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<Self, String> { match j { J::Null => Ok(None), _ => X::from_json(j, path).map(Some) } }
    fn missing() -> Option<Self> { Some(None) }
    fn absent(&self) -> bool { self.is_none() }
}
impl<X: Json> Json for Rc<Vec<X>> {
    fn to_json(&self, o: &mut String, level: Level) {
        let mut first = true;
        o.push('[');
        for x in self.iter() { item(o, level, &mut first); x.to_json(o, next(level)) }
        close(o, level, first, ']')
    }
    fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<Self, String> {
        let J::Arr(items) = j else { return must(path, "una lista") };
        let mut all = Vec::with_capacity(items.len());
        for (i, x) in items.iter().enumerate() { path.push(Seg::Index(i)); all.push(X::from_json(x, path)?); path.pop(); }
        Ok(Rc::new(all))
    }
}
/// Claves de diccionario: textos o enteros.
trait Key: Eq + Hash + Clone { fn write(&self) -> String; fn read(s: &str) -> Option<Self>; }
impl Key for T { fn write(&self) -> String { self.s().to_string() } fn read(s: &str) -> Option<T> { Some(T::new(s.to_string())) } }
impl Key for i64 {
    fn write(&self) -> String { self.to_string() }
    fn read(s: &str) -> Option<i64> { s.parse::<i64>().ok().filter(|n| n.abs() <= MAX && n.to_string() == s) }
}
impl<K: Key, X: Json + Clone> Json for Rc<D<K, X>> {
    fn to_json(&self, o: &mut String, level: Level) {
        let mut first = true;
        o.push('{');
        for (k, x) in self.iter() { key(o, level, &mut first, &k.write()); x.to_json(o, next(level)) }
        close(o, level, first, '}')
    }
    fn from_json(j: &J, path: &mut Vec<Seg>) -> Result<Self, String> {
        let mut all = D::default();
        for (k, x) in object(j, path)?.iter() {
            path.push(Seg::Key(k.clone()));
            let Some(k) = K::read(k) else { return must(path, "una clave entera") };
            all.set(k, X::from_json(x, path)?);
            path.pop();
        }
        Ok(Rc::new(all))
    }
}
fn to_json<X: Json>(x: &X, level: Level) -> T { let mut o = String::new(); x.to_json(&mut o, level); T::new(o) }
fn from_json<X: Json>(text: &T) -> Result<X, T> {
    let mut r = Reader { s: text.s(), b: text.s().as_bytes(), i: 0 };
    let read = |r: &mut Reader| { let j = r.value(0)?; r.skip(); if r.i < r.b.len() { return r.wrong(r.i) } Ok(j) };
    read(&mut r).and_then(|j| X::from_json(&j, &mut Vec::new())).map_err(T::new)
}

// ---------- datos guardados ----------

fn keep<X: Json>(path: &str, l: usize, initial: impl FnOnce() -> X, check: impl FnOnce(X) -> Result<X, String>) -> X {
    let name = T::new(path.to_string());
    if !exists(&name) { return initial() }
    read_file(&name).and_then(|t| from_json(&t)).and_then(|x| check(x).map_err(T::new)).unwrap_or_else(|e| fail("N409", &format!("no se pudo leer {}: {}", shown(&name, true), e.s()), l,
        "corregí el archivo, o borralo para empezar de cero; si agregaste un campo, dale un valor por defecto"))
}
fn store<X: Json>(path: &str, x: &X, l: usize) {
    let mut text = String::new();
    x.to_json(&mut text, Some(0));
    text.push('\n');
    if let Err(e) = write_file(&T::new(path.to_string()), &T::new(text)) { fail("N409", &format!("no se pudo guardar: {}", e.s()), l, "la carpeta tiene que existir y permitir escribir") }
}
`;
