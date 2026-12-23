/**
 * Servidor web de los programas nativos: lee pedidos HTTP/1.1 y escribe respuestas.
 * Cada conexión tiene su hilo, pero el programa atiende los pedidos de a uno.
 * Qué se hace con cada pedido lo decide la biblioteca "web", igual que en JavaScript.
 */
export const SERVER = String.raw`
// ---------- servidor web ----------

use std::io::{BufReader, Read, Seek, SeekFrom};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::sync::atomic::AtomicUsize;
use std::time::{Duration, Instant};

const MAX_HEAD: usize = 16_384;
const MAX_BODY: usize = 1_000_000;
/// Un formulario con archivos, y todos los que están llegando a la vez.
const MAX_FORM: usize = 20_000_000;
const MAX_ARRIVING: usize = 200_000_000;
const MAX_CONNECTIONS: usize = 256;

/// El pedido como llega. "fields" y "files" son lo que trae un formulario con archivos.
struct Raw { method: String, target: String, headers: Vec<(String, String)>, body: Vec<u8>, ip: String, problem: i64, fields: Vec<(String, String)>, files: Vec<Upload>, hold: Option<Hold> }
struct Upload { field: String, name: String, kind: String, size: i64, path: String }
/// Los bytes de un formulario que está llegando: se descuentan solos cuando termina, pase lo que pase.
struct Hold(usize);
static ARRIVING: AtomicUsize = AtomicUsize::new(0);
impl Hold {
    fn take(size: usize) -> Option<Hold> {
        let hold = Hold(size);
        if ARRIVING.fetch_add(size, Ordering::Relaxed) + size > MAX_ARRIVING { None } else { Some(hold) }
    }
}
impl Drop for Hold { fn drop(&mut self) { ARRIVING.fetch_sub(self.0, Ordering::Relaxed); } }

struct Reply { status: i64, headers: Vec<(String, String)>, body: String, piece: Option<Piece> }
/// Bytes de un archivo, para mandar en vez del cuerpo.
struct Piece { path: String, from: u64, count: u64 }
impl Piece {
    fn open(&self) -> io::Result<io::Take<std::fs::File>> {
        let mut file = std::fs::File::open(&self.path)?;
        file.seek(SeekFrom::Start(self.from))?;
        Ok(file.take(self.count))
    }
}

/// De un pedido rechazado solo importa cómo contestarle: si viene de una web permitida, y si espera datos.
fn kept(headers: &[(String, String)]) -> Vec<(String, String)> {
    headers.iter().filter(|(name, _)| ["origin", "accept", "content-type"].iter().any(|n| name.eq_ignore_ascii_case(n))).cloned().collect()
}
fn rejected(problem: i64, headers: Vec<(String, String)>) -> Raw {
    Raw { method: "GET".into(), target: "/".into(), headers, body: Vec::new(), ip: String::new(), problem, fields: Vec::new(), files: Vec::new(), hold: None }
}

/// Si es un formulario con archivos, lo separa y deja los archivos en el disco.
fn unpack(mut raw: Raw, l: usize) -> Raw {
    let kind = raw.headers.iter().find(|(name, _)| name.eq_ignore_ascii_case("content-type")).map_or("", |(_, v)| v).to_string();
    if raw.problem > 0 || !is_multipart(&kind) { return raw }
    let Some(parts) = boundary_of(&kind).and_then(|b| parse_form(&raw.body, &b)) else { return rejected(400, kept(&raw.headers)) };
    if parts.iter().filter(|p| p.file.is_some()).count() > MAX_FILES { return rejected(413, kept(&raw.headers)) }
    let folder = if parts.iter().any(|p| p.file.is_some()) { new_folder() } else { Ok(std::path::PathBuf::new()) };
    let done = folder.and_then(|folder| {
        for p in parts {
            let content = &raw.body[p.from..p.to];
            let Some((name, kind)) = p.file else { raw.fields.push((p.field, String::from_utf8_lossy(content).into_owned())); continue };
            let path = folder.join(raw.files.len().to_string());
            std::fs::write(&path, content)?;
            raw.files.push(Upload { field: p.field, name, kind, size: content.len() as i64, path: path.to_string_lossy().into_owned() });
        }
        Ok::<_, io::Error>(())
    });
    if done.is_err() { fail("N406", "no se pudieron guardar los archivos que llegaron", l, "revisá que haya lugar en el disco, y permiso para usar la carpeta de temporales") }
    raw.body = Vec::new();
    raw
}
/// Una carpeta que solo puede ver quien ejecuta el programa.
fn new_folder() -> io::Result<std::path::PathBuf> {
    for n in 0.. {
        let folder = std::env::temp_dir().join(format!("eternova-{}-{}", std::process::id(), n));
        let mut builder = std::fs::DirBuilder::new();
        #[cfg(unix)] std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
        match builder.create(&folder) {
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists && n < 1000 => continue,
            Err(e) => return Err(e),
            Ok(()) => { *TEMPORARY.lock().unwrap_or_else(|e| e.into_inner()) = folder.to_string_lossy().into_owned(); return Ok(folder) }
        }
    }
    unreachable!()
}

/// Para publicar una web en internet hace falta adelante un servidor con HTTPS.
fn serve(g: &mut G, port: i64, address: &T, l: usize) {
    if port < 1 || port > 65535 { fail("N407", &format!("el puerto {} no existe", port), l, "van de 1 a 65535; para probar se suele usar 3000") }
    let Ok(ip) = address.s().parse::<std::net::IpAddr>() else {
        fail("N407", &format!("{} no es una dirección", shown(address, true)), l, "se escribe \"127.0.0.1\", que atiende solo a esta computadora, o \"0.0.0.0\", que atiende a toda la red")
    };
    let listener = TcpListener::bind((ip, port as u16)).unwrap_or_else(|e| {
        // 97, 47 y 10047 son "acá no hay IPv6", en Linux, Mac y Windows.
        if e.kind() == io::ErrorKind::AddrNotAvailable || matches!(e.raw_os_error(), Some(97 | 47 | 10047)) { fail("N407", &format!("la dirección \"{}\" no es de esta computadora", address.s()), l, "con \"0.0.0.0\" atiende en todas las que tenga") }
        fail("N407", &match e.kind() {
            io::ErrorKind::AddrInUse => format!("el puerto {} ya está en uso", port),
            io::ErrorKind::PermissionDenied => format!("no hay permiso para usar el puerto {}", port),
            _ => format!("no se pudo abrir el puerto {}", port),
        }, l, "elegí otro puerto, o cerrá el programa que lo está usando")
    });
    let name = if address.s() == "127.0.0.1" { "localhost".to_string() } else if ip.is_ipv6() { format!("[{}]", address.s()) } else { address.s().to_string() };
    write_out(&format!("Escuchando en http://{}:{}\n", name, port));
    flush();
    SERVING.store(true, Ordering::Relaxed);
    accept(listener, Arc::new(Program(Mutex::new(g), l)));
}

/// El programa, compartido por los hilos de las conexiones, y dónde dice "escuchar".
struct Program(Mutex<*mut G>, usize);
// Los datos de G no se pueden usar desde dos hilos a la vez: solo se tocan en "answer", con el turno tomado.
unsafe impl Send for Program {}
unsafe impl Sync for Program {}

const DEPTH: usize = 8 << 20;

fn answer(program: &Program, raw: Raw) -> Reply {
    let mut turn = program.0.lock().unwrap_or_else(|e| e.into_inner());
    let g = unsafe { &mut **turn };
    let mark = 0u8;
    unsafe { LIMIT = &mark as *const u8 as usize - DEPTH }
    let from = kept(&raw.headers);
    // Un error corta ese pedido, no el servidor: "fail" ya lo mostró.
    let reply = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| { let r = dispatch(g, unpack(raw, program.1)); save(g); r })).unwrap_or_else(|_| { restore(g); dispatch(g, rejected(500, from)) });
    discard();
    flush();
    reply
}

/// El lugar que ocupa una conexión: se libera solo cuando termina, pase lo que pase.
struct Place(Arc<AtomicUsize>);
impl Drop for Place { fn drop(&mut self) { self.0.fetch_sub(1, Ordering::Relaxed); } }

fn accept(listener: TcpListener, program: Arc<Program>) {
    let open = Arc::new(AtomicUsize::new(0));
    for stream in listener.incoming() {
        let Ok(mut stream) = stream else { std::thread::sleep(Duration::from_millis(20)); continue };
        if open.load(Ordering::Relaxed) >= MAX_CONNECTIONS {
            let _ = stream.write_all(b"HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            continue;
        }
        open.fetch_add(1, Ordering::Relaxed);
        let (program, place) = (program.clone(), Place(open.clone()));
        let _ = std::thread::Builder::new().stack_size(DEPTH + (4 << 20)).spawn(move || {
            let _place = place;
            attend(stream, &program)
        });
    }
}

/// Lee de la red, pero nunca más allá de "until": un visitante lento no ocupa su lugar para siempre.
struct Timed { stream: TcpStream, until: Instant }
impl Read for Timed {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        let left = self.until.saturating_duration_since(Instant::now());
        if left.is_zero() { return Err(io::ErrorKind::TimedOut.into()) }
        self.stream.set_read_timeout(Some(left))?;
        self.stream.read(buf)
    }
}
type Input = BufReader<Timed>;

fn attend(stream: TcpStream, program: &Program) -> io::Result<()> {
    let ip = stream.peer_addr()?.ip().to_string();
    stream.set_nodelay(true)?;
    stream.set_write_timeout(Some(Duration::from_secs(30)))?;
    let mut out = stream.try_clone()?;
    let mut input = BufReader::new(Timed { stream, until: Instant::now() });
    loop {
        input.get_mut().until = Instant::now() + Duration::from_secs(5);
        if input.fill_buf()?.is_empty() { return Ok(()) }
        input.get_mut().until = Instant::now() + Duration::from_secs(10);
        let (raw, keep) = receive(&mut input, &mut out, &ip)?.unwrap_or_else(|raw| (raw, false));
        let (head, from) = (raw.method == "HEAD", kept(&raw.headers));
        let mut reply = answer(program, raw);
        let mut file = reply.piece.as_ref().map(Piece::open).transpose();
        // Borraron el archivo justo antes de mandarlo: todavía se puede contestar otra cosa.
        if file.is_err() { (reply, file) = (answer(program, rejected(404, from)), Ok(None)) }
        write_reply(&mut out, &reply, file?, head, keep)?;
        if !keep {
            // Termina de leer lo que falte: cerrar de golpe haría que la respuesta no llegue.
            out.shutdown(Shutdown::Write)?;
            input.get_mut().until = Instant::now() + Duration::from_secs(30);
            let _ = io::copy(&mut input, &mut io::sink());
            return Ok(());
        }
    }
}

/// Una línea terminada en \r\n. Err es el estado con el que hay que rechazar el pedido.
fn read_line(input: &mut Input, left: &mut usize) -> io::Result<Result<Vec<u8>, i64>> {
    let mut line = Vec::new();
    Read::take(&mut *input, *left as u64).read_until(b'\n', &mut line)?;
    *left -= line.len();
    if line.last() != Some(&b'\n') { return Ok(Err(if *left == 0 { 431 } else { 400 })) }
    line.pop();
    if line.pop() != Some(b'\r') { return Ok(Err(400)) }
    Ok(Ok(line))
}

/// El pedido y si la conexión sigue abierta, o lo que hay que contestar si no sirve.
fn receive(input: &mut Input, out: &mut TcpStream, ip: &str) -> io::Result<Result<(Raw, bool), Raw>> {
    let no = |problem| Ok(Err(rejected(problem, Vec::new())));
    macro_rules! line { ($left:expr) => { match read_line(input, $left)? { Ok(l) => l, Err(problem) => return no(problem) } } }
    let text = |bytes: &[u8]| bytes.iter().map(|b| *b as char).collect::<String>();
    let mut left = MAX_HEAD;
    let mut first = line!(&mut left);
    if first.is_empty() { first = line!(&mut left) }
    let first = text(&first);
    let words: Vec<&str> = first.split(' ').collect();
    let [method, target, version] = words[..] else { return no(400) };
    let old = version == "HTTP/1.0";
    if !old && version != "HTTP/1.1" { return no(400) }
    if method.is_empty() || !method.bytes().all(|b| b.is_ascii_uppercase()) { return no(400) }
    if !target.starts_with('/') || !target.bytes().all(|b| b > 32 && b < 127) { return no(400) }

    let mut headers: Vec<(String, String)> = Vec::new();
    loop {
        let line = line!(&mut left);
        if line.is_empty() { break }
        let Some(colon) = line.iter().position(|b| *b == b':') else { return no(400) };
        let (name, value) = (text(&line[..colon]), &line[colon + 1..]);
        if !is_word(&name) || value.iter().any(|b| (*b < 32 && *b != 9) || *b == 127) { return no(400) }
        headers.push((name, text(value).trim_matches(|c| c == ' ' || c == '\t').to_string()));
    }
    let no = |problem| Ok(Err(rejected(problem, kept(&headers))));
    let all = |name: &str| headers.iter().filter(|(n, _)| n.eq_ignore_ascii_case(name)).map(|(_, v)| v.as_str()).collect::<Vec<_>>();
    let hosts = all("host").len();
    if hosts > 1 || (hosts == 0 && !old) { return no(400) }
    if !all("transfer-encoding").is_empty() { return no(411) }
    let size = match all("content-length")[..] {
        [] => 0,
        [n] if !n.is_empty() && n.len() < 16 && n.bytes().all(|b| b.is_ascii_digit()) => n.parse::<usize>().unwrap_or(usize::MAX),
        _ => return no(400),
    };
    let form = all("content-type").first().is_some_and(|kind| is_multipart(kind));
    if size > if form { MAX_FORM } else { MAX_BODY } { return no(413) }
    let hold = if form { Hold::take(size) } else { None };
    if form && hold.is_none() { return no(503) }
    if size > 0 && all("expect").iter().any(|v| v.eq_ignore_ascii_case("100-continue")) { out.write_all(b"HTTP/1.1 100 Continue\r\n\r\n")? }
    let close = all("connection").iter().any(|v| v.split(',').any(|x| x.trim().eq_ignore_ascii_case("close")));
    // Treinta segundos, y uno más por cada 100 KB: una foto grande llega aunque la conexión sea lenta.
    input.get_mut().until = Instant::now() + Duration::from_millis(30_000 + size as u64 / 100);
    let mut body = vec![0; size];
    input.read_exact(&mut body)?;
    let raw = Raw { method: method.into(), target: target.into(), headers, body, ip: ip.into(), problem: 0, fields: Vec::new(), files: Vec::new(), hold };
    Ok(Ok((raw, !old && !close)))
}

fn write_reply(out: &mut TcpStream, r: &Reply, file: Option<io::Take<std::fs::File>>, head: bool, keep: bool) -> io::Result<()> {
    let reason = match r.status {
        200 => "OK", 201 => "Created", 204 => "No Content", 206 => "Partial Content", 301 => "Moved Permanently", 302 => "Found", 303 => "See Other", 304 => "Not Modified",
        400 => "Bad Request", 401 => "Unauthorized", 403 => "Forbidden", 404 => "Not Found", 405 => "Method Not Allowed", 409 => "Conflict",
        411 => "Length Required", 413 => "Payload Too Large", 415 => "Unsupported Media Type", 416 => "Range Not Satisfiable", 422 => "Unprocessable Entity", 429 => "Too Many Requests",
        431 => "Request Header Fields Too Large", 500 => "Internal Server Error", 503 => "Service Unavailable", _ => "",
    };
    let empty = r.status == 204 || r.status == 304;
    let mut text = format!("HTTP/1.1 {} {}\r\n", r.status, reason);
    for (name, value) in &r.headers { text.push_str(&format!("{}: {}\r\n", name, value)) }
    let length = file.as_ref().map_or(r.body.len() as u64, |f| f.limit());
    if !empty { text.push_str(&format!("Content-Length: {}\r\n", length)) }
    text.push_str(&format!("Date: {}\r\n{}\r\n\r\n", date(), if keep { "Connection: keep-alive\r\nKeep-Alive: timeout=5" } else { "Connection: close" }));
    let mut bytes = text.into_bytes();
    if !head && !empty { bytes.extend_from_slice(r.body.as_bytes()) }
    out.write_all(&bytes)?;
    match file {
        // Si el archivo se achicó mientras se mandaba, faltan bytes: se corta para que el visitante no los espere.
        Some(mut file) if !head && !empty => if io::copy(&mut file, out)? < length { Err(io::ErrorKind::UnexpectedEof.into()) } else { Ok(()) },
        _ => Ok(()),
    }
}

/// La fecha como la pide HTTP: "Mon, 21 Dec 2026 22:15:00 GMT"
fn date() -> String {
    let t = now();
    let (days, s) = (t / 86400, t % 86400);
    let z = days + 719468;
    let era = z / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let m = (5 * doy + 2) / 153;
    let day = doy - (153 * m + 2) / 5 + 1;
    let year = yoe + era * 400 + if m >= 10 { 1 } else { 0 };
    let month = ["Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb"][m as usize];
    let name = ["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"][(days % 7) as usize];
    format!("{}, {:02} {} {} {:02}:{:02}:{:02} GMT", name, day, month, year, s / 3600, s / 60 % 60, s % 60)
}
`;
