/** Casos que comparten las pruebas de siempre y la comparación de motores. */

/** Una acción de la biblioteca con un valor que no puede usar: qué traer, la llamada y el código del error. */
export const libraryErrors: [use: string, call: string, code: string][] = [
  ['repetir_texto de "textos"', 'repetir_texto("a", -1)', "N501"],
  ['repetir_texto de "textos"', 'repetir_texto("ab", 9007199254740991)', "N402"],
  ['completar de "textos"', 'completar("ab", 9007199254740991, "x")', "N402"],
  ['código_de de "textos"', 'código_de("ab")', "N501"],
  ['con_formato de "números"', "con_formato(9007199254740991.0, 1)", "N402"],
  ['con_formato de "números"', "con_formato(1, 7)", "N501"],
  ['logaritmo de "números"', "logaritmo(-1)", "N402"],
  ['exponencial de "números"', "exponencial(1000)", "N402"],
  ['fecha_larga, Fecha de "fechas"', "fecha_larga(Fecha(año: 2026, mes: 13, día: 40))", "N501"],
  ['fecha_a_texto, Fecha de "fechas"', "fecha_a_texto(Fecha(año: 2026, mes: 2, día: 30))", "N501"],
  ['día_de_semana, Fecha de "fechas"', "día_de_semana(Fecha(año: 9007199254740991, mes: 1, día: 1))", "N501"],
  ['sumar_días, Fecha de "fechas"', "sumar_días(Fecha(año: 2026, mes: 1, día: 1), 9007199254740991)", "N402"],
  ['momento_de de "fechas"', "momento_de(9007199254740991)", "N501"],
  ['entero_al_azar de "azar"', "entero_al_azar(5, 1)", "N501"],
  ['entero_al_azar de "azar"', "entero_al_azar(-9007199254740991, 1)", "N501"],
  ['elegir de "azar"\ndato xs: lista de entero = []', "elegir(xs)", "N501"],
  ['visitar de "pruebas"', 'visitar("GET /").estado', "N406"],
  ['visitar de "pruebas"', 'visitar("/").estado', "N501"]
];

/** Un día en el negocio de examples/stock, con lo que quedó guardado de otro día. */
export const stockDay = {
  disk: { "negocio.json": JSON.stringify({ productos: { pan: { nombre: "Pan", precio: 90000, cantidad: 5, mínimo: 3 } }, ventas: [{ fecha: "2026-12-01", renglones: [{ producto: "Pan", cantidad: 2 }], total: 180000, pago: { crédito: { cuotas: 3 } } }] }) },
  answers: ["2", "3", "Café molido", "caro", "$ 4.500,50", "1", "0", "3", "Café en grano", "6.000", "3", "9", "1", "pan", "3", "PAN", "3", "queso", "cafe", "2", "1", "", "3", "2", "s", "4", "pan", "-6", "4", "pan", "10", "5", "grano", "s", "2", "6", "", "6", "1/12/2026", "6", "31/2/2026", "2026-12-02", "x", "7"]
};

/** Una carpeta que se publica, y algo afuera de ella. Los nombres tienen que valer también en Windows. */
export const publicFiles: Record<string, string> = {
  "publico/estilos.css": "h1 {}", "publico/index.html": "índice", "publico/sub/index.html": "sub", "publico/a b.txt": "ñ", "publico/raro.xyz": "x", "publico/FOTO.PNG": "png",
  "publico/100% ya#/index.html": "raro", "publico/vacia/otro.txt": "x", "publico/v1.2/licencia": "x", "publico/contacto/index.html": "contacto", "publico/nada.txt": "",
  "publico/.secreto": "x", "publico/.git/config": "x", "publico/video.mp4": "0123456789", "fuera.txt": "x"
};

/** Lo que se entrega: qué se pide, con qué tipo llega y qué dice. */
export const publicPaths: [path: string, type: string, body: string][] = [
  ["/", "text/html; charset=utf-8", "inicio"], ["/estilos.css", "text/css; charset=utf-8", "h1 {}"], ["/estilos.css?v=2", "text/css; charset=utf-8", "h1 {}"],
  ["/sub/", "text/html; charset=utf-8", "sub"], ["/index.html", "text/html; charset=utf-8", "índice"], ["/a%20b.txt", "text/plain; charset=utf-8", "ñ"], ["/raro.xyz", "application/octet-stream", "x"],
  ["/FOTO.PNG", "image/png", "png"], ["/v1.2/licencia", "application/octet-stream", "x"], ["/100%25%20ya%23/", "text/html; charset=utf-8", "raro"], ["/nada.txt", "text/plain; charset=utf-8", ""]
];

/** Lo que nunca se entrega. */
export const hiddenPaths = ["/.secreto", "/.git/config", "/../fuera.txt", "/%2e%2e/fuera.txt", "/..%2ffuera.txt", "/sub/../../fuera.txt", "/sub%5c..%5c..%5cfuera.txt", "/sub/%2e/index.html",
  "/estilos.css/", "/nada.css", "//fuera.txt", "//estilos.css", "/sub//index.html", "/estilos.css%00", "/estilos.css%0a", "/estilos.css.", "/estilos.css%20", "/C:%5cfuera.txt", "/estilos.css::$DATA", "/vacia", "/vacia/", "/...", "/%ff"];

/** Partes de un archivo que dice "0123456789": qué se pide y qué llega. */
export const ranges: [range: string, reply: [status: number, range: string | undefined, body: string]][] = [
  ["bytes=0-3", [206, "bytes 0-3/10", "0123"]], ["bytes=4-", [206, "bytes 4-9/10", "456789"]], ["bytes=-3", [206, "bytes 7-9/10", "789"]], ["bytes=-99", [206, "bytes 0-9/10", "0123456789"]],
  ["bytes=8-99", [206, "bytes 8-9/10", "89"]], ["bytes=9-9", [206, "bytes 9-9/10", "9"]], ["bytes = 0-3", [206, "bytes 0-3/10", "0123"]],
  ["bytes=10-", [416, "bytes */10", ""]], ["bytes=-0", [416, "bytes */10", ""]], ["bytes=50-60", [416, "bytes */10", ""]],
  ["bytes=3-1", [200, undefined, "0123456789"]], ["bytes=0-1,4-5", [200, undefined, "0123456789"]], ["bytes=-", [200, undefined, "0123456789"]], ["bytes=a-b", [200, undefined, "0123456789"]], ["items=0-1", [200, undefined, "0123456789"]], ["bytes=99999999999999999999-", [200, undefined, "0123456789"]]
];
