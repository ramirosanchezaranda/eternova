/**
 * Formularios con archivos, para los programas nativos. Hace lo mismo que src/runtime/forms.ts
 * y tiene que dar lo mismo: tests/nativo.ts compara los dos con miles de formularios al azar.
 */
export const FORMS = String.raw`
// ---------- formularios con archivos ----------

const MAX_PART_HEAD: usize = 8192;
const MAX_FILES: usize = 20;

/// "file" es el nombre y el tipo, si es un archivo. El contenido son los bytes de "from" a "to".
struct Part { field: String, file: Option<(String, String)>, from: usize, to: usize }

fn is_multipart(kind: &str) -> bool { trim(kind).get(..19).is_some_and(|k| k.eq_ignore_ascii_case("multipart/form-data")) }

/// El separador que dice la cabecera Content-Type, o nada si falta o no sirve.
fn boundary_of(kind: &str) -> Option<String> {
    let mut all = kind.split(';').map(trim);
    if !all.next()?.eq_ignore_ascii_case("multipart/form-data") { return None }
    let found = &all.find(|p| p.get(..9).is_some_and(|p| p.eq_ignore_ascii_case("boundary=")))?[9..];
    let found = found.strip_prefix('"').and_then(|f| f.strip_suffix('"')).unwrap_or(found);
    let valid = !found.is_empty() && found.len() <= 70 && found.bytes().all(|b| b.is_ascii_alphanumeric() || b"_'()+,./:=? -".contains(&b));
    if valid && !found.starts_with(' ') && !found.ends_with(' ') { Some(found.to_string()) } else { None }
}

/// Las partes, o nada si está mal hecho.
fn parse_form(body: &[u8], boundary: &str) -> Option<Vec<Part>> {
    let mark = format!("\r\n--{}", boundary).into_bytes();
    let is_end = |i: usize| body.get(i) == Some(&b'\r') && body.get(i + 1) == Some(&b'\n');
    // El próximo separador: dónde empieza, dónde termina y si es el último. Va al comienzo de un renglón.
    // Antes del primero no hace falta otro renglón: por eso se empieza a buscar en -2.
    let separator = |from: isize| -> Option<(usize, usize, bool)> {
        let mut i = from;
        loop {
            if i >= 0 { i += body.get(i as usize..)?.iter().position(|b| *b == b'\r')? as isize }
            let skip = (-i).max(0) as usize;
            let start = i.max(0) as usize;
            if body[start.min(body.len())..].starts_with(&mark[skip..]) {
                let mut end = start + mark.len() - skip;
                if body[end..].starts_with(b"--") { return Some((start, end, true)) }
                while matches!(body.get(end), Some(b' ' | b'\t')) { end += 1 }
                if is_end(end) { return Some((start, end + 2, false)) }
            }
            i = (i + 1).max(0);
        }
    };

    let mut parts = Vec::new();
    let mut here = separator(-2)?;
    while !here.2 {
        let mut blank = here.1;
        while !(is_end(blank) && is_end(blank + 2)) {
            blank += 1;
            if blank > here.1 + MAX_PART_HEAD || blank >= body.len() { return None }
        }
        let (mut disposition, mut kind) = (String::new(), String::new());
        for line in String::from_utf8_lossy(&body[here.1..blank]).split("\r\n") {
            let Some((name, value)) = line.split_once(':') else { continue };
            if name.eq_ignore_ascii_case("content-disposition") { disposition = trim(value).to_string() }
            if name.eq_ignore_ascii_case("content-type") { kind = trim(value).to_string() }
        }
        let (field, named) = parameters(&disposition)?;
        let next = separator(blank as isize + 4)?;
        let (from, to) = (blank + 4, next.0);
        match named {
            None => parts.push(Part { field, file: None, from, to }),
            // Sin nombre y sin nada adentro: el campo quedó sin elegir.
            Some(name) if name.is_empty() && from == to => {}
            Some(name) => parts.push(Part { field, file: Some((without_folders(&name), if kind.is_empty() { "application/octet-stream".to_string() } else { kind })), from, to }),
        }
        here = next;
    }
    Some(parts)
}

/// form-data; name="foto"; filename="gato.png" → el nombre del campo y el del archivo. Nada si no es de un formulario o no dice el campo.
fn parameters(header: &str) -> Option<(String, Option<String>)> {
    if !trim(header.split(';').next()?).eq_ignore_ascii_case("form-data") { return None }
    let (mut field, mut file) = (None, None);
    let mut at = 0;
    while let Some(i) = header[at..].find(';') {
        at += i + 1;
        let text = &header[at..];
        let start = text.find(|c| !is_space(c)).unwrap_or(text.len());
        let Some(equal) = text[start..].find(|c| is_space(c) || c == '=' || c == ';').map(|n| start + n) else { break };
        if equal == start || !text[equal..].starts_with('=') { continue }
        let key = text[start..equal].to_lowercase();
        let (value, used) = match text[equal + 1..].strip_prefix('"').and_then(|t| closing(t).map(|end| (t, end))) {
            Some((t, end)) => (t[..end].replace("\\\"", "\""), equal + 2 + end + 1),
            None => { let end = text[equal..].find(';').map_or(text.len(), |n| equal + n); (trim(&text[equal + 1..end]).to_string(), end) }
        };
        at += used;
        let value = value.replace("%22", "\"").replace("%0D", "\r").replace("%0d", "\r").replace("%0A", "\n").replace("%0a", "\n");
        match key.as_str() {
            "name" if field.is_none() => field = Some(value),
            "filename" if file.is_none() => file = Some(value),
            "filename*" => file = Some(decode(&T::new(value.splitn(3, '\'').nth(2).unwrap_or(&value).to_string())).s().to_string()),
            _ => {}
        }
    }
    Some((field?, file))
}

/// Dónde está la comilla que cierra. \" no cierra, salvo que no haya otra.
fn closing(text: &str) -> Option<usize> {
    let (b, mut i, mut last) = (text.as_bytes(), 0, None);
    loop {
        match b.get(i) {
            None => return last,
            Some(b'"') => return Some(i),
            Some(b'\\') if b.get(i + 1) == Some(&b'"') => { last = Some(i + 1); i += 2 }
            _ => i += 1,
        }
    }
}

fn without_folders(name: &str) -> String {
    let last = name.rsplit(|c| c == '/' || c == '\\').next().unwrap_or("");
    if ["", ".", ".."].contains(&last) { "archivo".to_string() } else { last.to_string() }
}
`;
