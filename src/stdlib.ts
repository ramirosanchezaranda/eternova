import { BUILTINS } from "./builtins.js";

/**
 * Biblioteca de eterNova, escrita en eterNova. Se usa con: usar redirigir de "web".
 * Lo que empieza con "_" es interno: no se puede usar desde un programa.
 */
export const LIBRARY: Record<string, string> = {
  web: String.raw`
# Lo que reciben y devuelven las rutas de "atender".

# Un archivo que mandó el visitante. "temporal" es dónde está: se borra al terminar el pedido.
estructura ArchivoSubido:
  campo: texto
  nombre: texto
  tipo: texto
  tamaño: entero
  temporal: texto

estructura Pedido:
  método: texto
  ruta: texto
  consulta: diccionario de texto a texto
  formulario: diccionario de texto a texto
  cookies: diccionario de texto a texto
  cabeceras: diccionario de texto a texto
  cuerpo: texto
  ip: texto
  archivos: lista de ArchivoSubido = []

estructura Cookie:
  valor: texto
  segundos: entero

estructura Respuesta:
  estado: entero
  tipo: texto
  cuerpo: texto
  cabeceras: diccionario de texto a texto
  cookies: diccionario de texto a Cookie
  # La ubicación de un archivo, para mandarlo en vez del cuerpo.
  archivo: texto = ""

acción página(contenido: html) devuelve Respuesta:
  devolver responder(200, contenido)

acción responder(estado: entero, contenido: html) devuelve Respuesta:
  devolver Respuesta(estado: estado, tipo: "text/html; charset=utf-8", cuerpo: "{contenido}", cabeceras: {}, cookies: {})

acción archivo(tipo: texto, contenido: texto) devuelve Respuesta:
  devolver Respuesta(estado: 200, tipo: tipo, cuerpo: contenido, cabeceras: {}, cookies: {})

# Para una API: json(a_json(producto)).
acción json(contenido: texto, estado: entero = 200) devuelve Respuesta:
  devolver Respuesta(estado: estado, tipo: "application/json; charset=utf-8", cuerpo: contenido, cabeceras: {}, cookies: {})

# Con nombre, el navegador lo descarga con ese nombre. Sin nombre, lo muestra.
acción enviar_archivo(ruta: texto, nombre: texto = "") devuelve Respuesta o falla:
  # Si una parte llega de afuera, como en "fotos/{id}", no puede llevar a otra carpeta.
  si contiene(separar(reemplazar(ruta, "\\", "/"), "/"), ".."):
    fallar "la ubicación no puede llevar \"..\""
  fijo _ = _marca(ruta)
  dato r = Respuesta(estado: 200, tipo: _tipo_de(nombre si nombre != "" si no ruta), cuerpo: "", cabeceras: {}, cookies: {}, archivo: ruta)
  si nombre != "":
    fijo escrito = _codificar(nombre).reemplazar("'", "%27").reemplazar("(", "%28").reemplazar(")", "%29").reemplazar("*", "%2A")
    cambiar r.cabeceras["Content-Disposition"] a "attachment; filename*=UTF-8''" + escrito
  devolver r

acción archivo_de(p: Pedido, campo: texto) devuelve opcional ArchivoSubido:
  por cada a en p.archivos:
    si a.campo == campo:
      devolver a
  devolver nada

acción guardar_subido(a: ArchivoSubido, destino: texto) o falla:
  copiar_archivo(a.temporal, destino)

# Solo a rutas de la misma web: si la dirección viene de un usuario, no puede sacarlo a otra.
acción redirigir(ruta: texto) devuelve Respuesta:
  requiere empieza_con(ruta, "/") y no empieza_con(ruta, "//")
  devolver Respuesta(estado: 303, tipo: "", cuerpo: "", cabeceras: {"Location": _dirección(ruta)}, cookies: {})

# ---------- entre la red y las rutas ----------

estructura _Cabecera:
  nombre: texto
  valor: texto

# El pedido como llega. "problema" es el estado a responder si la red ya lo rechazó, o 0.
estructura _Crudo:
  método: texto
  destino: texto
  cabeceras: lista de _Cabecera
  cuerpo: texto
  ip: texto
  problema: entero
  # La carpeta que se publica, o "".
  carpeta: texto = ""
  # Lo que trae un formulario con archivos.
  campos: lista de _Cabecera = []
  subidos: lista de ArchivoSubido = []
  # Las otras webs que pueden leer las respuestas y mandar datos. "*" son todas.
  permitidas: lista de texto = []

# Con archivo, en vez del cuerpo van "cantidad" bytes de ese archivo.
estructura _Salida:
  estado: entero
  cabeceras: lista de _Cabecera
  cuerpo: texto
  archivo: texto = ""
  desde: entero = 0
  cantidad: entero = 0

estructura _Lectura:
  pedido: Pedido
  partes: lista de texto
  seguro: booleano
  rechazo: opcional Respuesta
  # Las cabeceras con las que el navegador deja que otra web lea la respuesta.
  permiso: diccionario de texto a texto

acción _leer(crudo: _Crudo) devuelve _Lectura:
  dato cabeceras: diccionario de texto a texto = {}
  por cada c en crudo.cabeceras:
    fijo nombre = minúsculas(c.nombre)
    si hay anterior = cabeceras[nombre]:
      si nombre == "cookie":
        cambiar cabeceras[nombre] a "{anterior}; {c.valor}"
      si no:
        cambiar cabeceras[nombre] a "{anterior}, {c.valor}"
    si no:
      cambiar cabeceras[nombre] a c.valor

  dato trozos = separar(crudo.destino, "?")
  dato partes: lista de texto = []
  por cada parte en separar(trozos[0], "/"):
    agregar _decodificar(parte) a partes
  quitar partes[0]
  quitar trozos[0]

  fijo tipo = minúsculas(cabeceras["content-type"] si falta "")
  dato formulario: diccionario de texto a texto = {}
  si empieza_con(tipo, "application/x-www-form-urlencoded"):
    cambiar formulario a _leer_campos(crudo.cuerpo)
  por cada c en crudo.campos:
    si no contiene(formulario, c.nombre):
      cambiar formulario[c.nombre] a c.valor

  # Detrás de un proxy, él dice de dónde viene el visitante y si usa HTTPS. Se le cree solo a quien conecta
  # desde una red privada, que es donde está un proxy: así un visitante no puede inventar su dirección.
  dato ip = crudo.ip
  si empieza_con(ip, "::ffff:"):
    cambiar ip a tramo(ip, 7, largo(ip))
  dato seguro = no _es_local(cabeceras["host"] si falta "")
  si _es_privada(ip):
    fijo protocolo = _último(cabeceras["x-forwarded-proto"] si falta "")
    fijo visitante = _último(cabeceras["x-forwarded-for"] si falta "")
    si protocolo != "":
      cambiar seguro a minúsculas(protocolo) != "http"
    si visitante != "":
      cambiar ip a visitante

  # El navegador dice de qué web viene el pedido. Lo que depende de eso lleva "Vary", para que nadie guarde una copia y se la dé a otra.
  fijo origen = cabeceras["origin"] si falta ""
  dato permiso: diccionario de texto a texto = {}
  si contiene(crudo.permitidas, "*"):
    cambiar permiso a {"Access-Control-Allow-Origin": "*"}
  si no si largo(crudo.permitidas) > 0:
    cambiar permiso["Vary"] a "Origin"
    si contiene(crudo.permitidas, minúsculas(origen)):
      cambiar permiso["Access-Control-Allow-Origin"] a origen

  dato rechazo: opcional Respuesta = nada
  si crudo.problema > 0:
    cambiar rechazo a _aviso(crudo.problema, cabeceras)
  si no si no contiene(permiso, "Access-Control-Allow-Origin") y _viene_de_otra_web(crudo.método, cabeceras):
    cambiar rechazo a _aviso(403, cabeceras)

  dato método = crudo.método
  si método == "HEAD":
    cambiar método a "GET"
  fijo pedido = Pedido(método: método, ruta: "/" + unir(partes, "/"), consulta: _leer_campos(unir(trozos, "?")), formulario: formulario, cookies: _leer_cookies(cabeceras["cookie"] si falta ""), cabeceras: cabeceras, cuerpo: crudo.cuerpo, ip: ip, archivos: crudo.subidos)
  devolver _Lectura(pedido: pedido, partes: partes, seguro: seguro, rechazo: rechazo, permiso: permiso)

# nombre=Ana+Paz&edad=30
acción _leer_campos(texto: texto) devuelve diccionario de texto a texto:
  dato campos: diccionario de texto a texto = {}
  por cada par en separar(reemplazar(texto, "+", " "), "&"):
    dato lados = separar(par, "=")
    fijo nombre = _decodificar(lados[0])
    quitar lados[0]
    si par != "" y no contiene(campos, nombre):
      cambiar campos[nombre] a _decodificar(unir(lados, "="))
  devolver campos

acción _leer_cookies(texto: texto) devuelve diccionario de texto a texto:
  dato cookies: diccionario de texto a texto = {}
  por cada par en separar(texto, ";"):
    dato lados = separar(par, "=")
    fijo nombre = recortar(lados[0])
    quitar lados[0]
    si nombre != "" y no contiene(cookies, nombre):
      cambiar cookies[nombre] a _decodificar(recortar(unir(lados, "=")))
  devolver cookies

# Otra web puede hacer que el navegador de un usuario mande formularios acá, con sus cookies.
# El navegador avisa de dónde viene cada envío: si no es de esta web, se rechaza.
acción _viene_de_otra_web(método: texto, cabeceras: diccionario de texto a texto) devuelve booleano:
  si contiene(["GET", "HEAD", "OPTIONS"], método):
    devolver falso
  si hay sitio = cabeceras["sec-fetch-site"]:
    devolver no contiene(["same-origin", "none"], sitio)
  si hay origen = cabeceras["origin"]:
    fijo lados = separar(origen, "://")
    devolver largo(lados) != 2 o lados[1] != (cabeceras["host"] si falta "")
  devolver falso

# "1.1.1.1, 2.2.2.2": cada proxy agrega lo suyo al final.
acción _último(lista: texto) devuelve texto:
  fijo partes = separar(lista, ",")
  devolver recortar(partes[largo(partes) - 1])

# ¿Esta web se usa sin salir a internet? Ahí no suele haber HTTPS.
acción _es_local(host: texto) devuelve booleano:
  dato nombre = minúsculas(host)
  si empieza_con(nombre, "["):
    cambiar nombre a separar(tramo(nombre, 1, largo(nombre)), "]")[0]
  si no:
    cambiar nombre a separar(nombre, ":")[0]
  devolver nombre == "localhost" o termina_con(nombre, ".localhost") o termina_con(nombre, ".local") o _es_privada(nombre)

# Las direcciones de una casa, una oficina o un contenedor: desde internet no se llega a ellas.
acción _es_privada(ip: texto) devuelve booleano:
  si contiene(ip, ":"):
    devolver ip == "::1" o empieza_con(ip, "fc") o empieza_con(ip, "fd") o empieza_con(ip, "fe80:")
  dato n: lista de entero = []
  por cada parte en separar(ip, "."):
    agregar (entero(parte) si falla -1) a n
  si largo(n) != 4 o contiene(n, -1):
    devolver falso
  devolver n[0] == 127 o n[0] == 10 o (n[0] == 192 y n[1] == 168) o (n[0] == 172 y n[1] >= 16 y n[1] <= 31)

# Compara la ruta pedida con una de "atender". Devuelve las partes que cambian, o nada si no es esa.
acción _coincide(partes: lista de texto, modelo: lista de opcional texto) devuelve opcional lista de texto:
  si largo(partes) != largo(modelo):
    devolver nada
  dato valores: lista de texto = []
  dato i = 0
  por cada esperada en modelo:
    si hay esperada:
      si esperada != partes[i]:
        devolver nada
    si no si partes[i] == "":
      devolver nada
    si no:
      agregar partes[i] a valores
    cambiar i a i + 1
  devolver valores

# ---------- archivos ----------

fijo _tipos = {
  "html": "text/html; charset=utf-8", "htm": "text/html; charset=utf-8", "css": "text/css; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8",
  "json": "application/json; charset=utf-8", "map": "application/json; charset=utf-8", "webmanifest": "application/manifest+json; charset=utf-8", "txt": "text/plain; charset=utf-8", "md": "text/markdown; charset=utf-8",
  "csv": "text/csv; charset=utf-8", "xml": "application/xml; charset=utf-8", "svg": "image/svg+xml; charset=utf-8", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp",
  "avif": "image/avif", "ico": "image/x-icon", "pdf": "application/pdf", "zip": "application/zip", "woff2": "font/woff2", "woff": "font/woff", "ttf": "font/ttf", "otf": "font/otf",
  "mp3": "audio/mpeg", "wav": "audio/wav", "ogg": "audio/ogg", "m4a": "audio/mp4", "mp4": "video/mp4", "webm": "video/webm", "mov": "video/quicktime", "wasm": "application/wasm", "glb": "model/gltf-binary", "gltf": "model/gltf+json"
}

acción _tipo_de(ruta: texto) devuelve texto:
  fijo trozos = separar(ruta, ".")
  fijo final = trozos[largo(trozos) - 1] si largo(trozos) > 1 si no ""
  devolver _tipos[minúsculas(final)] si falta "application/octet-stream"

# El archivo de la carpeta publicada que corresponde a este pedido, si hay uno.
acción _publicado(p: _Lectura, crudo: _Crudo) devuelve opcional Respuesta:
  si p.pedido.método != "GET":
    devolver nada
  dato partes = p.partes
  fijo última = largo(partes) - 1
  fijo con_barra = partes[última] == ""
  si con_barra:
    cambiar partes[última] a "index.html"
  por cada parte en partes:
    si no _es_nombre_simple(parte):
      devolver nada
  fijo ruta = "{crudo.carpeta}/{unir(partes, "/")}"
  si _se_entrega(crudo.carpeta, ruta):
    devolver Respuesta(estado: 200, tipo: _tipo_de(ruta), cuerpo: "", cabeceras: {"Cache-Control": "no-cache"}, cookies: {}, archivo: ruta)
  # Sin la barra del final, los enlaces de adentro de esa página llevarían a otro lado.
  si no con_barra y _se_entrega(crudo.carpeta, ruta + "/index.html"):
    dato trozos = separar(crudo.destino, "?")
    cambiar trozos[0] a trozos[0] + "/"
    devolver Respuesta(estado: 301, tipo: "", cuerpo: "", cabeceras: {"Location": _dirección(unir(trozos, "?"))}, cookies: {})
  devolver nada

# Ni oculto, ni con algo que lleve a otra carpeta, ni que Windows entienda como otro nombre: "a.css." o "a.css::$DATA".
acción _es_nombre_simple(t: texto) devuelve booleano:
  si t == "" o empieza_con(t, ".") o termina_con(t, ".") o termina_con(t, " "):
    devolver falso
  por cada letra en separar(t, ""):
    si contiene("/\\:", letra) o _código(letra) < 32 o _código(letra) == 127:
      devolver falso
  devolver verdadero

# Un enlace puede llevar a cualquier lado: se mira dónde está de verdad, y que en el camino no haya nada oculto.
acción _se_entrega(carpeta: texto, ruta: texto) devuelve booleano:
  fijo base = "{_ubicación(carpeta) si falta ""}/"
  fijo real = _ubicación(ruta) si falta ""
  si no empieza_con(real, base) o contiene(tramo(real, largo(base) - 1, largo(real)), "/."):
    devolver falso
  devolver (_marca(ruta) si falla "") != ""

# If-None-Match: las versiones que el navegador ya tiene.
acción _ya_la_tiene(pedidas: texto, versión: texto) devuelve booleano:
  por cada una en separar(pedidas, ","):
    si contiene(["*", versión, "W/" + versión], recortar(una)):
      devolver verdadero
  devolver falso

estructura _Parte:
  desde: entero
  cantidad: entero

# Range: "bytes=0-99", "bytes=100-" o "bytes=-50" piden una parte, y así un video se puede adelantar.
# Si no se entiende, va el archivo entero. Si esa parte no existe, la cantidad es 0.
acción _parte_pedida(rango: texto, tamaño: entero) devuelve opcional _Parte:
  fijo lados = separar(rango, "=")
  si tamaño == 0 o largo(lados) != 2 o recortar(lados[0]) != "bytes":
    devolver nada
  fijo puntas = separar(lados[1], "-")
  si largo(puntas) != 2:
    devolver nada
  fijo final = recortar(puntas[1])
  si recortar(puntas[0]) == "":
    si no es_entero(final):
      devolver nada
    fijo cantidad = mínimo(entero(final) si falla 0, tamaño)
    devolver _Parte(desde: tamaño - cantidad, cantidad: cantidad)
  si no es_entero(puntas[0]) o no (final == "" o es_entero(final)):
    devolver nada
  fijo desde = entero(puntas[0]) si falla 0
  fijo hasta = entero(final) si falla tamaño - 1
  si final != "" y hasta < desde:
    devolver nada
  devolver _Parte(desde: desde, cantidad: máximo(mínimo(hasta, tamaño - 1) - desde + 1, 0))

acción _sin_ruta(métodos: lista de texto, p: _Lectura, crudo: _Crudo) devuelve Respuesta:
  fijo carpeta = crudo.carpeta
  dato admitidos = métodos
  si contiene(admitidos, "GET"):
    agregar "HEAD" a admitidos
  si no si largo(métodos) == 0 y carpeta != "":
    cambiar admitidos a ["GET", "HEAD"]
  # Antes de un envío que no es un formulario común, el navegador pregunta si puede.
  si crudo.método == "OPTIONS" y contiene(p.permiso, "Access-Control-Allow-Origin") y largo(admitidos) > 0:
    fijo permisos = {"Access-Control-Allow-Methods": unir(admitidos, ", "), "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "600"}
    devolver Respuesta(estado: 204, tipo: "", cuerpo: "", cabeceras: permisos, cookies: {})

  fijo propia = carpeta + "/404.html"
  si largo(métodos) == 0:
    si carpeta == "" o _espera_datos(p.pedido.cabeceras) o no _se_entrega(carpeta, propia):
      devolver _aviso(404, p.pedido.cabeceras)
    devolver Respuesta(estado: 404, tipo: _tipo_de(propia), cuerpo: "", cabeceras: {"Cache-Control": "no-cache"}, cookies: {}, archivo: propia)
  dato respuesta = _aviso(405, p.pedido.cabeceras)
  cambiar respuesta.cabeceras["Allow"] a unir(admitidos, ", ")
  devolver respuesta

# Un front o un programa no sabrían qué hacer con una página de error.
acción _espera_datos(cabeceras: diccionario de texto a texto) devuelve booleano:
  fijo acepta = minúsculas(cabeceras["accept"] si falta "")
  fijo manda = minúsculas(cabeceras["content-type"] si falta "")
  devolver no contiene(acepta, "text/html") y (contiene(acepta, "application/json") o empieza_con(manda, "application/json"))

acción _enviar(r: Respuesta, p: _Lectura) devuelve _Salida o falla:
  si r.estado < 200 o r.estado > 599:
    fallar "el estado {r.estado} no existe: van de 200 a 599"
  dato salida = _Salida(estado: r.estado, cabeceras: [], cuerpo: r.cuerpo)
  dato finales = p.permiso
  cambiar finales["X-Content-Type-Options"] a "nosniff"
  cambiar finales["X-Frame-Options"] a "SAMEORIGIN"
  cambiar finales["Cache-Control"] a "no-store"
  si r.archivo != "":
    fijo marca = _marca(r.archivo)
    fijo tamaño = entero(separar(marca, "-")[0]) si falla 0
    fijo versión = "\"{marca}\""
    fijo pide = p.pedido.cabeceras
    cambiar finales["ETag"] a versión
    cambiar finales["Accept-Ranges"] a "bytes"
    cambiar salida.cuerpo a ""
    cambiar salida.archivo a r.archivo
    cambiar salida.cantidad a tamaño
    si r.estado == 200 y _ya_la_tiene(pide["if-none-match"] si falta "", versión):
      cambiar salida.estado a 304
    si no si r.estado == 200 y (pide["if-range"] si falta versión) == versión:
      si hay parte = _parte_pedida(pide["range"] si falta "", tamaño):
        cambiar salida.estado a 206 si parte.cantidad > 0 si no 416
        cambiar salida.desde a parte.desde
        cambiar salida.cantidad a parte.cantidad
        cambiar finales["Content-Range"] a "bytes {parte.desde}-{parte.desde + parte.cantidad - 1}/{tamaño}" si parte.cantidad > 0 si no "bytes */{tamaño}"
    si salida.estado == 304 o salida.estado == 416:
      cambiar salida.archivo a ""
  si salida.cuerpo != "" o salida.archivo != "":
    cambiar finales["Content-Type"] a r.tipo
  por cada nombre, valor en r.cabeceras:
    si contiene(["content-length", "transfer-encoding", "connection", "date", "set-cookie", "content-type"], minúsculas(nombre)):
      fallar "la cabecera \"{nombre}\" la pone el servidor"
    # Si ya estaba con otras mayúsculas, se reemplaza.
    por cada otro, _ en finales:
      si minúsculas(otro) == minúsculas(nombre):
        quitar finales[otro]
    cambiar finales[nombre] a valor

  por cada nombre, valor en finales:
    si no _es_palabra(nombre):
      fallar "\"{nombre}\" no sirve como nombre de cabecera: lleva letras, números y guiones, sin espacios ni tildes"
    si no _es_visible(valor):
      fallar "el valor de la cabecera \"{nombre}\" solo puede llevar letras sin tilde, números y signos comunes"
    agregar _Cabecera(nombre: nombre, valor: valor) a salida.cabeceras

  por cada nombre, cookie en r.cookies:
    si no _es_palabra(nombre):
      fallar "\"{nombre}\" no sirve como nombre de cookie: lleva letras, números y guiones, sin espacios ni tildes"
    dato valor = "{nombre}={_codificar(cookie.valor)}; Max-Age={cookie.segundos}; Path=/; HttpOnly; SameSite=Lax"
    si p.seguro:
      cambiar valor a valor + "; Secure"
    agregar _Cabecera(nombre: "Set-Cookie", valor: valor) a salida.cabeceras
  devolver salida

acción _aviso(estado: entero, cabeceras: diccionario de texto a texto) devuelve Respuesta:
  fijo títulos = {400: "El pedido no es válido", 403: "Este envío vino de otra web", 404: "Esta página no existe", 405: "Esto no se puede hacer acá", 411: "Falta el tamaño del envío", 413: "El envío es demasiado grande", 431: "El pedido trae demasiados datos", 503: "Hay demasiados envíos a la vez: probá de nuevo en un rato"}
  fijo título = títulos[estado] si falta "Algo salió mal"
  si _espera_datos(cabeceras):
    devolver json("\{\"error\":\"{título}\"}", estado)
  fijo contenido = html:
    <!doctype html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>{título}</title>
      <style>
        :root { color-scheme: light dark }
        body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px; font: 18px/1.5 system-ui, sans-serif; text-align: center }
        h1 { font-size: 24px; line-height: 1.25; margin: 0 0 8px }
        p { margin: 0 }
      </style>
    </head>
    <body>
      <h1>{título}</h1>
      <p><a href="/">Volver al inicio</a></p>
    </body>
    </html>
  devolver responder(estado, contenido)
`,

  seguridad: String.raw`
# Guardá siempre la clave cifrada, nunca la clave. Cifrar es lento a propósito: así,
# si alguien roba los datos, probar claves de a millones le sale carísimo.
acción cifrar_clave(clave: texto) devuelve texto:
  devolver _cifrar(clave)

acción clave_coincide(clave: texto, cifrada: texto) devuelve booleano:
  devolver _clave_coincide(clave, cifrada)

# "huella" está hecha en cada motor: SHA-256. Es rápida, así que para claves no sirve.

# Imposible de adivinar: sirve para reconocer una sesión.
acción código_secreto() devuelve texto:
  devolver _azar()
`,

  json: "# Está hecha en cada motor.",
  archivos: "# Está hecha en cada motor.",
  sistema: String.raw`
usar renglones de "textos"

# Las que no están en el entorno se buscan en ".env": NOMBRE=valor, de a una por renglón.
acción variable(nombre: texto) devuelve opcional texto:
  fijo puesta = _variable(nombre)
  si hay puesta:
    devolver puesta
  por cada renglón en renglones(_env()):
    fijo igual = posición(renglón, "=")
    si hay igual y _sin_export(recortar(tramo(renglón, 0, igual))) == nombre:
      devolver _sin_comillas(recortar(tramo(renglón, igual + 1, largo(renglón))))
  devolver nada

acción _sin_export(t: texto) devuelve texto:
  devolver recortar(tramo(t, 7, largo(t))) si empieza_con(t, "export ") si no t

acción _sin_comillas(valor: texto) devuelve texto:
  por cada comilla en ["\"", "'"]:
    si empieza_con(valor, comilla):
      fijo cierre = posición(tramo(valor, 1, largo(valor)), comilla)
      si hay cierre:
        devolver tramo(valor, 1, cierre + 1)
  # Lo que sigue a un espacio y "#" es un comentario.
  devolver recortar(separar(" " + valor, " #")[0])
`,

  fechas: String.raw`
usar ahora de "tiempo"
usar completar de "textos"

estructura Fecha:
  año: entero
  mes: entero
  día: entero

estructura Momento:
  fecha: Fecha
  hora: entero
  minuto: entero
  segundo: entero

fijo _meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
fijo _días = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]

# División que redondea siempre hacia abajo, también con negativos.
acción _abajo(a: entero, b: entero) devuelve entero:
  devolver cociente(a, b) - 1 si a % b < 0 si no cociente(a, b)

# Días desde el 1/1/1970. El año se cuenta desde marzo: así el 29 de febrero queda al final.
acción _a_días(f: Fecha) devuelve entero:
  fijo año = f.año - (1 si f.mes <= 2 si no 0)
  fijo mes = f.mes - 3 si f.mes > 2 si no f.mes + 9
  fijo era = _abajo(año, 400)
  fijo en_era = año - era * 400
  fijo en_año = cociente(153 * mes + 2, 5) + f.día - 1
  devolver era * 146097 + en_era * 365 + cociente(en_era, 4) - cociente(en_era, 100) + en_año - 719468

acción _de_días(días: entero) devuelve Fecha:
  fijo z = días + 719468
  fijo era = _abajo(z, 146097)
  fijo en_era = z - era * 146097
  fijo año = cociente(en_era - cociente(en_era, 1460) + cociente(en_era, 36524) - cociente(en_era, 146096), 365)
  fijo en_año = en_era - (365 * año + cociente(año, 4) - cociente(año, 100))
  fijo m = cociente(5 * en_año + 2, 153)
  fijo mes = m + 3 si m < 10 si no m - 9
  devolver Fecha(año: año + era * 400 + (1 si mes <= 2 si no 0), mes: mes, día: en_año - cociente(153 * m + 2, 5) + 1)

acción _existe(f: Fecha) devuelve booleano:
  devolver f.mes >= 1 y f.mes <= 12 y f.año > -1000000 y f.año < 1000000 y _de_días(_a_días(f)) == f

# Más allá de esos años, las fechas de JavaScript no existen.
acción momento_de(segundos: entero) devuelve Momento:
  requiere segundos > -8640000000000 y segundos < 8640000000000
  fijo local = segundos + _desfase(segundos)
  fijo días = _abajo(local, 86400)
  fijo resto = local - días * 86400
  devolver Momento(fecha: _de_días(días), hora: cociente(resto, 3600), minuto: cociente(resto, 60) % 60, segundo: resto % 60)

acción hora_a_texto(m: Momento) devuelve texto:
  devolver "{completar("{m.hora}", 2, "0")}:{completar("{m.minuto}", 2, "0")}"

acción momento_actual() devuelve Momento:
  devolver momento_de(ahora())

acción hoy() devuelve Fecha:
  devolver momento_actual().fecha

acción crear_fecha(año: entero, mes: entero, día: entero) devuelve Fecha o falla:
  fijo f = Fecha(año: año, mes: mes, día: día)
  si no _existe(f):
    fallar "no existe el {día}/{mes}/{año}"
  devolver f

acción fecha_de_texto(t: texto) devuelve Fecha o falla:
  dato partes = separar(recortar(t), "/")
  si largo(partes) != 3:
    cambiar partes a separar(recortar(t), "-")
    si largo(partes) == 3:
      cambiar partes a [partes[2], partes[1], partes[0]]
  dato números: lista de entero = []
  por cada p en partes:
    si es_entero(p) y largo(p) <= 4:
      agregar entero(p) si falla 0 a números
  # Con "1/1/26" no se sabe el siglo: mejor avisar que guardar una fecha del año 26.
  si largo(partes) != 3 o largo(números) != 3 o largo(partes[2]) != 4:
    fallar "\"{t}\" no es una fecha: se escribe 21/12/2026"
  devolver crear_fecha(números[2], números[1], números[0])

acción fecha_a_texto(f: Fecha) devuelve texto:
  requiere _existe(f)
  devolver "{completar("{f.día}", 2, "0")}/{completar("{f.mes}", 2, "0")}/{f.año}"

acción fecha_iso(f: Fecha) devuelve texto:
  requiere _existe(f)
  devolver "{completar("{f.año}", 4, "0")}-{completar("{f.mes}", 2, "0")}-{completar("{f.día}", 2, "0")}"

acción fecha_larga(f: Fecha) devuelve texto:
  requiere _existe(f)
  devolver "{_días[día_de_semana(f) - 1]} {f.día} de {_meses[f.mes - 1]} de {f.año}"

acción sumar_días(f: Fecha, n: entero) devuelve Fecha:
  requiere _existe(f)
  devolver _de_días(_a_días(f) + n)

acción sumar_meses(f: Fecha, n: entero) devuelve Fecha:
  requiere _existe(f)
  fijo total = f.año * 12 + f.mes - 1 + n
  fijo primero = Fecha(año: _abajo(total, 12), mes: total - _abajo(total, 12) * 12 + 1, día: 1)
  fijo siguiente = Fecha(año: _abajo(total + 1, 12), mes: total + 1 - _abajo(total + 1, 12) * 12 + 1, día: 1)
  fijo último = _a_días(siguiente) - _a_días(primero)
  devolver Fecha(año: primero.año, mes: primero.mes, día: último si f.día > último si no f.día)

acción días_entre(a: Fecha, b: Fecha) devuelve entero:
  requiere _existe(a) y _existe(b)
  devolver _a_días(b) - _a_días(a)

# De 1 (lunes) a 7 (domingo). El 1/1/1970 fue jueves.
acción día_de_semana(f: Fecha) devuelve entero:
  requiere _existe(f)
  fijo n = _a_días(f) + 3
  devolver n - _abajo(n, 7) * 7 + 1
`,

  azar: String.raw`
fijo _tope = 4503599627370496

acción entero_al_azar(desde: entero, hasta: entero) devuelve entero:
  requiere desde <= hasta
  requiere desde > -4503599627370496 y hasta < 4503599627370496 y hasta - desde < 4503599627370496
  fijo cuántos = hasta - desde + 1
  # Lo que sobra se descarta: si no, los primeros números saldrían un poco más seguido.
  fijo límite = _tope - _tope % cuántos
  dato n = _azar_entero()
  mientras n >= límite:
    cambiar n a _azar_entero()
  devolver desde + n % cuántos

acción decimal_al_azar() devuelve decimal:
  devolver _azar_entero() / _tope

acción elegir de A(xs: lista de A) devuelve A:
  requiere largo(xs) > 0
  devolver xs[entero_al_azar(0, largo(xs) - 1)]

acción mezclar de A(xs: lista de A) devuelve lista de A:
  dato r = xs
  por cada i desde largo(xs) - 1 hasta 1 de a -1:
    fijo j = entero_al_azar(0, i)
    fijo x = r[i]
    cambiar r[i] a r[j]
    cambiar r[j] a x
  devolver r
`,

  internet: String.raw`
estructura Consulta:
  dirección: texto
  parámetros: diccionario de texto a texto = {}
  método: texto = "GET"
  cabeceras: diccionario de texto a texto = {}
  cuerpo: texto = ""
  segundos: entero = 10

estructura RespuestaWeb:
  estado: entero
  cabeceras: diccionario de texto a texto
  cuerpo: texto

acción pedir(dirección: texto, parámetros: diccionario de texto a texto = {}) devuelve RespuestaWeb o falla:
  devolver consultar(Consulta(dirección: dirección, parámetros: parámetros))

# Deja un texto listo para ir en el medio de una dirección.
acción codificar(t: texto) devuelve texto:
  devolver _codificar(t)

# Los parámetros van después de los que la dirección ya tenga, y antes del "#".
acción _completa(c: Consulta) devuelve texto:
  dato base = c.dirección
  dato final = ""
  fijo corte = posición(base, "#")
  si hay corte:
    cambiar final a tramo(base, corte, largo(base))
    cambiar base a tramo(base, 0, corte)
  por cada nombre, valor en c.parámetros:
    fijo unión = "?" si no contiene(base, "?") si no "" si termina_con(base, "?") o termina_con(base, "&") si no "&"
    cambiar base a "{base}{unión}{_codificar(nombre)}={_codificar(valor)}"
  devolver base + final

# Arma la configuración de curl. Va por la entrada y no por la línea de comandos, donde otros usuarios podrían ver las claves.
acción consultar(c: Consulta) devuelve RespuestaWeb o falla:
  fijo inicio = minúsculas(c.dirección)
  si no empieza_con(inicio, "http://") y no empieza_con(inicio, "https://"):
    fallar "la dirección tiene que empezar con http:// o https://"
  si no _es_palabra(c.método):
    fallar "{_citar(c.método)} no sirve como método"
  dato config = texto:
    silent
    include
    globoff
    location
    suppress-connect-headers
    max-redirs = 5
    proto = "=http,https"
    max-filesize = 10000000
    user-agent = "eterNova"
    max-time = {c.segundos}
    url = {_citar(_completa(c))}
  dato con_tipo = falso
  por cada nombre, valor en c.cabeceras:
    si no _es_palabra(nombre):
      fallar "{_citar(nombre)} no sirve como nombre de cabecera"
    si contiene(valor, "\n") o contiene(valor, "\r"):
      fallar "la cabecera {_citar(nombre)} no puede tener varios renglones"
    cambiar con_tipo a con_tipo o minúsculas(nombre) == "content-type"
    cambiar config a config + "\nheader = " + _citar("{nombre}: {valor}")
  según c.método:
    caso "GET":
      si c.cuerpo != "":
        cambiar config a config + "\nrequest = \"GET\""
    caso "HEAD":
      cambiar config a config + "\nhead"
    caso "POST":
      si c.cuerpo == "":
        cambiar config a config + "\ndata-raw = \"\""
    si no:
      cambiar config a config + "\nrequest = " + _citar(c.método)
  si c.cuerpo != "":
    cambiar config a config + "\ndata-raw = " + _citar(c.cuerpo)
    si no con_tipo:
      cambiar config a config + "\nheader = \"Content-Type: application/json\""
  devolver _leer_respuesta(_llamar(config, separar(separar(c.dirección, "://")[1], "/")[0]))

acción _citar(t: texto) devuelve texto:
  devolver "\"" + t.reemplazar("\\", "\\\\").reemplazar("\"", "\\\"").reemplazar("\n", "\\n").reemplazar("\r", "\\r").reemplazar("\t", "\\t") + "\""

acción _llamar(config: texto, lugar: texto) devuelve texto o falla:
  dato crudo = ""
  intentar:
    cambiar crudo a _curl(config)
  si falla código:
    según código:
      caso "sin curl":
        fallar "para usar internet hace falta tener instalado curl"
      caso "6":
        fallar "no se encontró {lugar}"
      caso "7":
        fallar "no se pudo conectar con {lugar}"
      caso "28":
        fallar "{lugar} tardó demasiado en responder"
      caso "35", "51", "58", "59", "60", "77", "83", "90", "91":
        fallar "la conexión con {lugar} no es segura"
      caso "47":
        fallar "{lugar} redirige demasiadas veces"
      caso "63":
        fallar "la respuesta de {lugar} es demasiado grande"
      si no:
        fallar "no se pudo hacer el pedido a {lugar} (curl {código})"
  devolver crudo

# Antes de la respuesta final puede haber otras: avisos 1xx y redirecciones.
acción _leer_respuesta(crudo: texto) devuelve RespuestaWeb o falla:
  dato resto = crudo
  mientras verdadero:
    fijo fin = posición(resto, "\r\n\r\n") si falta largo(resto)
    fijo líneas = separar(tramo(resto, 0, fin), "\r\n")
    cambiar resto a tramo(resto, fin + 4, largo(resto))
    fijo palabras = separar(líneas[0], " ")
    si largo(palabras) < 2:
      fallar "la respuesta no se entiende"
    fijo estado = entero(palabras[1])
    dato cabeceras: diccionario de texto a texto = {}
    por cada i desde 1 hasta largo(líneas) - 1:
      fijo corte = posición(líneas[i], ":") si falta 0
      fijo nombre = minúsculas(tramo(líneas[i], 0, corte))
      fijo valor = recortar(tramo(líneas[i], corte + 1, largo(líneas[i])))
      cambiar cabeceras[nombre] a "{cabeceras[nombre] si falta ""}, {valor}" si contiene(cabeceras, nombre) si no valor
    si estado >= 200 y no (estado >= 300 y estado < 400 y contiene(cabeceras, "location")):
      devolver RespuestaWeb(estado: estado, cabeceras: cabeceras, cuerpo: resto)
`,

  listas: String.raw`
acción filtrar de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve lista de A:
  dato r: lista de A = []
  por cada x en xs:
    si cumple(x):
      agregar x a r
  devolver r

acción convertir de A a B(xs: lista de A, f: acción(A) devuelve B) devuelve lista de B:
  dato r: lista de B = []
  por cada x en xs:
    agregar f(x) a r
  devolver r

acción acumular de A a B(xs: lista de A, inicial: B, f: acción(B, A) devuelve B) devuelve B:
  dato r = inicial
  por cada x en xs:
    cambiar r a f(r, x)
  devolver r

acción buscar de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve opcional A:
  por cada x en xs:
    si cumple(x):
      devolver x
  devolver nada

acción buscar_posición de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve opcional entero:
  por cada i, x en xs:
    si cumple(x):
      devolver i
  devolver nada

acción alguno de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve booleano:
  por cada x en xs:
    si cumple(x):
      devolver verdadero
  devolver falso

acción todos de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve booleano:
  por cada x en xs:
    si no cumple(x):
      devolver falso
  devolver verdadero

acción contar de A(xs: lista de A, cumple: acción(A) devuelve booleano) devuelve entero:
  devolver largo(filtrar(xs, cumple))

acción invertir de A(xs: lista de A) devuelve lista de A:
  dato r: lista de A = []
  por cada i desde largo(xs) - 1 hasta 0 de a -1:
    agregar xs[i] a r
  devolver r

acción insertar de A(xs: lista de A, posición: entero, x: A) devuelve lista de A:
  requiere posición >= 0 y posición <= largo(xs)
  dato r = tramo(xs, 0, posición)
  agregar x a r
  devolver r + tramo(xs, posición, largo(xs))

acción sin_repetir de A(xs: lista de A) devuelve lista de A:
  dato r: lista de A = []
  por cada x en xs:
    si no contiene(r, x):
      agregar x a r
  devolver r

acción agrupar de A(xs: lista de A, clave: acción(A) devuelve texto) devuelve diccionario de texto a lista de A:
  dato r: diccionario de texto a lista de A = {}
  por cada x en xs:
    fijo k = clave(x)
    si no contiene(r, k):
      cambiar r[k] a []
    agregar x a r[k]
  devolver r
`,

  textos: String.raw`
acción mayúsculas(t: texto) devuelve texto:
  devolver _mayúsculas(t)

acción sin_tildes(t: texto) devuelve texto:
  devolver _sin_tildes(t)

# Duplica el bloque en cada vuelta: repetir algo un millón de veces son veinte vueltas.
acción repetir_texto(t: texto, veces: entero) devuelve texto:
  requiere veces >= 0
  dato r = ""
  dato bloque = t
  dato faltan = 0 si t == "" si no veces
  mientras faltan > 0:
    si faltan % 2 == 1:
      cambiar r a r + bloque
    cambiar faltan a cociente(faltan, 2)
    si faltan > 0:
      cambiar bloque a bloque + bloque
  devolver r

# Agrega adelante hasta llegar al ancho.
acción completar(t: texto, ancho: entero, relleno: texto) devuelve texto:
  requiere largo(relleno) == 1
  fijo faltan = ancho - largo(t)
  devolver t si faltan <= 0 si no repetir_texto(relleno, faltan) + t

acción completar_al_final(t: texto, ancho: entero, relleno: texto) devuelve texto:
  requiere largo(relleno) == 1
  fijo faltan = ancho - largo(t)
  devolver t si faltan <= 0 si no t + repetir_texto(relleno, faltan)

acción renglones(t: texto) devuelve lista de texto:
  dato r = separar(reemplazar(t, "\r\n", "\n"), "\n")
  si r[largo(r) - 1] == "":
    quitar r[largo(r) - 1]
  devolver r

acción código_de(letra: texto) devuelve entero:
  requiere largo(letra) == 1
  devolver _código(letra)

acción letra_de(código: entero) devuelve texto o falla:
  devolver _letra(código)
`,

  números: String.raw`
usar completar de "textos"
fijo pi = 3.141592653589793

acción piso(n: decimal) devuelve entero:
  fijo r = redondear(n)
  devolver r - 1 si r > n si no r

acción techo(n: decimal) devuelve entero:
  fijo r = redondear(n)
  devolver r + 1 si r < n si no r

# Como se escribe en español: 1.234,50
acción con_formato(n: decimal, decimales: entero) devuelve texto:
  requiere decimales >= 0 y decimales <= 6
  fijo escala = redondear(potencia(10, decimales))
  fijo total = redondear(absoluto(n) * escala)
  dato cifras = "{cociente(total, escala)}"
  dato r = ""
  mientras largo(cifras) > 3:
    cambiar r a "." + tramo(cifras, largo(cifras) - 3, largo(cifras)) + r
    cambiar cifras a tramo(cifras, 0, largo(cifras) - 3)
  cambiar r a cifras + r
  si decimales > 0:
    cambiar r a r + "," + completar("{total % escala}", decimales, "0")
  devolver "-" + r si n < 0 y total > 0 si no r
`,

  pruebas: String.raw`
usar letra_de de "textos"
usar alguno, convertir, todos, valores de "listas"
usar Cookie, Respuesta, _tipo_de de "web"

# Le hace un pedido al programa, sin pasar por la red. Las cookies no se recuerdan de una visita a otra.
# "archivos" dice, de cada campo, la ubicación del archivo que manda.
acción visitar(ruta: texto, formulario: diccionario de texto a texto = {}, cookies: diccionario de texto a texto = {}, cabeceras: diccionario de texto a texto = {}, cuerpo: texto = "", archivos: diccionario de texto a texto = {}) devuelve Respuesta:
  requiere contiene(ruta, " /")
  requiere valores(archivos).todos(con a: existe(a) y no es_carpeta(a))
  fijo corte = posición(ruta, " ") si falta 0
  dato todas = {"Host": "localhost"}
  dato contenido = cuerpo
  si cuerpo != "":
    cambiar todas["Content-Type"] a "application/json" si empieza_con(cuerpo, "\{") o empieza_con(cuerpo, "[") si no "text/plain"
  si largo(archivos) > 0:
    # Lo que separa las partes no puede aparecer en ninguna.
    fijo contenidos = valores(formulario) + valores(archivos).convertir(con a: leer_archivo(a) si falla "")
    dato límite = "eterNova"
    mientras contenidos.alguno(con t: contiene(t, límite)):
      cambiar límite a límite + "x"
    cambiar todas["Content-Type"] a "multipart/form-data; boundary={límite}"
    cambiar contenido a _en_partes(formulario, archivos, límite)
  si no si largo(formulario) > 0:
    cambiar todas["Content-Type"] a "application/x-www-form-urlencoded"
    cambiar contenido a unir(_pares(formulario), "&")
  si largo(cookies) > 0:
    cambiar todas["Cookie"] a unir(_pares(cookies), "; ")
  por cada nombre, valor en cabeceras:
    por cada otro, _ en todas:
      si minúsculas(otro) == minúsculas(nombre):
        quitar todas[otro]
    cambiar todas[nombre] a valor

  dato partes = _visitar(tramo(ruta, 0, corte), _dirección(tramo(ruta, corte + 1, largo(ruta))), todas, contenido)
  dato r = Respuesta(estado: entero(partes[0]) si falla 0, tipo: "", cuerpo: partes[1], cabeceras: {}, cookies: {})
  por cada i desde 2 hasta largo(partes) - 1 de a 2:
    fijo valor = partes[i + 1]
    según minúsculas(partes[i]):
      caso "content-type":
        cambiar r.tipo a valor
      caso "set-cookie":
        fijo trozos = separar(valor, "; ")
        fijo igual = posición(trozos[0], "=") si falta 0
        dato segundos = 0
        por cada t en trozos:
          si empieza_con(t, "Max-Age="):
            cambiar segundos a entero(tramo(t, 8, largo(t))) si falla 0
        cambiar r.cookies[tramo(trozos[0], 0, igual)] a Cookie(valor: _decodificar(tramo(trozos[0], igual + 1, largo(trozos[0]))), segundos: segundos)
      si no:
        cambiar r.cabeceras[partes[i]] a valor
  devolver r

# Un formulario con archivos, como lo escribe un navegador.
acción _en_partes(formulario: diccionario de texto a texto, archivos: diccionario de texto a texto, límite: texto) devuelve texto:
  fijo fin = "{letra_de(13) si falla ""}\n"
  dato r = ""
  por cada campo, valor en formulario:
    cambiar r a r + "--{límite}{fin}Content-Disposition: form-data; name=\"{_en_cabecera(campo)}\"{fin}{fin}{valor}{fin}"
  por cada campo, dónde en archivos:
    fijo nombre = separar(dónde, "/")[largo(separar(dónde, "/")) - 1]
    cambiar r a r + "--{límite}{fin}Content-Disposition: form-data; name=\"{_en_cabecera(campo)}\"; filename=\"{_en_cabecera(nombre)}\"{fin}Content-Type: {separar(_tipo_de(nombre), ";")[0]}{fin}{fin}{leer_archivo(dónde) si falla ""}{fin}"
  devolver r + "--{límite}--{fin}"

acción _en_cabecera(t: texto) devuelve texto:
  devolver reemplazar(reemplazar(reemplazar(t, "\"", "%22"), letra_de(13) si falla "", "%0D"), "\n", "%0A")

acción _pares(datos: diccionario de texto a texto) devuelve lista de texto:
  dato r: lista de texto = []
  por cada nombre, valor en datos:
    agregar "{_codificar(nombre)}={_codificar(valor)}" a r
  devolver r
`,

  tiempo: String.raw`
# Segundos desde el comienzo de 1970. Sirve para medir cuánto pasó.
acción ahora() devuelve entero:
  devolver _ahora()
`
};

/** Nombres que ofrece cada parte de la biblioteca, para sugerir de dónde usarlos. */
export function libraryNames(name: string): string[] {
  return [
    ...[...LIBRARY[name].matchAll(/^(?:acción|estructura|opciones|fijo) ([\p{L}][\p{L}\p{Nd}_]*)/gmu)].map(m => m[1]),
    ...Object.values(BUILTINS).filter(b => b.from === name).map(b => b.name)
  ];
}
