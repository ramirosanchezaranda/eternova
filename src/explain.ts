import { format } from "./format.js";

export interface Explanation { title: string; why: string; wrong: string; right: string }

/** Explicación larga de cada error. Los tests ejecutan los ejemplos: "wrong" falla con ese código y "right" anda. */
export const EXPLANATIONS: Record<string, Explanation> = {
  N101: { title: "Indentación incorrecta", why: "Los espacios al comienzo de la línea dicen a qué bloque pertenece. Cada nivel suma exactamente dos espacios; los tabuladores no se permiten.",
    wrong: 'si 2 > 1:\n    mostrar "sí"', right: 'si 2 > 1:\n  mostrar "sí"' },
  N102: { title: "Texto mal escrito", why: "Un texto empieza y termina con comillas dobles en la misma línea. Las llaves insertan un valor y también hay que cerrarlas. La barra \\ sirve para escribir signos especiales: \\n es un salto de línea, \\\" una comilla, \\\\ una barra y \\{ una llave. Para separar carpetas va la otra, también en Windows: \"C:/Users/Ana\".",
    wrong: 'mostremos "hola', right: 'mostremos "hola"' },
  N103: { title: "Símbolo o número no válido", why: "Hay un carácter que el lenguaje no usa en ese lugar. Lo más común es un punto final o un punto y coma.",
    wrong: "creemos un dato edad que vale 25.", right: "dato edad = 25" },
  N104: { title: "Valor en un lugar no permitido del html", why: "En algunos lugares del html el navegador ejecuta lo que encuentra, así que un texto de un usuario podría convertirse en código. Los valores van entre etiquetas o entre las comillas de un atributo común, y las direcciones tienen que empezar con algo escrito por vos. También aparece si el html quedó sin cerrar.",
    wrong: 'creemos un dato enlace que vale "javascript:robar()"\nmostremos html "<a href=\'{enlace}\'>Ver</a>"', right: 'dato id = 5\nmostrar html "<a href=\'/ver/{id}\'>Ver</a>"' },
  N201: { title: "Instrucción mal escrita", why: "La línea no sigue ninguna de las formas del lenguaje: falta una palabra, sobra algo o está mal escrita.",
    wrong: "edad = 25", right: "dato edad = 25" },
  N202: { title: "Definición en un lugar incorrecto", why: "Las acciones y las estructuras se definen sin indentación, fuera de cualquier bloque.",
    wrong: "si 2 > 1:\n  armemos una función saludar:\n    mostremos 1", right: "acción saludar():\n  mostrar 1\nsi 2 > 1:\n  saludar()" },
  N203: { title: "Tipo ausente o inexistente", why: "Parámetros y campos necesitan un tipo: texto, entero, decimal, booleano, html, lista de ..., diccionario de ... a ..., opcional ... o una estructura tuya.",
    wrong: "armemos una función saludar que recibe un nombre:\n  mostremos nombre", right: "acción saludar(nombre: texto):\n  mostrar nombre" },
  N204: { title: "Palabra reservada", why: "Las palabras del lenguaje no pueden usarse como nombres.",
    wrong: "creemos un dato mostrar que vale 1", right: "dato visible = 1" },
  N205: { title: "Expresión demasiado anidada", why: "Una sola cuenta tiene miles de paréntesis o partes. Hay que dividirla en varios datos.",
    wrong: `mostrar ${"(".repeat(20000)}1${")".repeat(20000)}`, right: "dato parte = 1 + 2\nmostrar parte * 3" },
  N206: { title: "Problema al usar otro archivo", why: "El archivo que se nombra en usar no existe, no termina en .nova, o los dos archivos se usan entre sí. La ubicación se cuenta desde el archivo que lo usa.",
    wrong: 'usar saludar de "saludos.nova"\nsaludar()', right: 'usar ahora de "tiempo"\nmostrar ahora() > 0' },
  N207: { title: "Problema con las rutas", why: "La dirección empieza con una barra: \"/inicio\". En la forma corta va antes el método, como en atender \"GET /inicio\". Además, el programa principal tiene que terminar con escuchemos en el puerto y el número.",
    wrong: 'cuando alguien entre a "inicio":\n  respondamos con la página "<h1>Hola</h1>"\nescuchemos en el puerto 3000', right: 'atender "GET /inicio":\n  devolver html "<h1>Hola</h1>"\nescuchar 3000' },
  N208: { title: "Cortar o seguir fuera de un bucle", why: "cortemos termina el bucle y sigamos pasa a la vuelta siguiente: afuera de un bucle no hay nada que cortar. Para salir de una acción se usa devolver.",
    wrong: 'si 2 > 1:\n  cortar', right: 'por cada n en [1, 2, 3]:\n  si n == 2:\n    cortar\n  mostrar n' },
  N209: { title: "Valor inicial no válido", why: "Un valor por defecto, o con lo que empieza una prueba, se usa antes que todo lo demás: tiene que estar escrito ahí mismo, o en un dato fijo del nivel principal, sin depender de nada que se calcule o cambie. Los parámetros con valor por defecto van al final, porque al llamar se completan en orden.",
    wrong: 'dato base = 2\nacción sumar(n: entero, más: entero = base) devuelve entero:\n  devolver n + más\nmostrar sumar(1)',
    right: 'fijo base = 2\nacción sumar(n: entero, más: entero = base) devuelve entero:\n  devolver n + más\nmostrar sumar(1)' },
  N301: { title: "Nombre inexistente", why: "Se usa un dato, acción o estructura que no fue creado, está mal escrito o solo existe dentro de otro bloque.",
    wrong: "dato edad = 25\nmostrar edda", right: "dato edad = 25\nmostrar edad" },
  N302: { title: "Nombre repetido", why: "Ese nombre ya está en uso. Para darle otro valor a un dato se usa cambiemos.",
    wrong: "dato edad = 25\ndato edad = 26", right: "dato edad = 25\ncambiar edad a 26" },
  N303: { title: "Tipo incorrecto", why: "Cada dato tiene un tipo y no se mezclan solos. Un entero sirve como decimal, pero no al revés: se convierte con redondear. Para armar un texto con otros valores se usan llaves.",
    wrong: 'dato edad = 25\nmostrar "Edad: " + edad', right: 'dato edad = 25\nmostrar "Edad: {edad}"' },
  N304: { title: "Cambio de algo que no cambia", why: "Los datos fijos, los parámetros y el elemento de un para cada no se pueden modificar. Un dato es fijo cuando dice cuánto vale: para que pueda cambiar se crea con \"que empieza en\".",
    wrong: "fijo edad = 25\ncambiar edad a 26", right: "dato edad = 25\ncambiar edad a 26" },
  N305: { title: "Cantidad de valores incorrecta", why: "A una acción hay que pasarle exactamente los valores que declara.",
    wrong: "acción doble(n: entero):\n  mostrar n * 2\ndoble()", right: "acción doble(n: entero):\n  mostrar n * 2\ndoble(4)" },
  N306: { title: "Problema al devolver", why: "Una acción que declara devuelve tiene que devolver un valor en todos sus caminos; una que no lo declara no puede devolver.",
    wrong: "acción doble(n: entero):\n  devolver n * 2", right: "acción doble(n: entero) devuelve entero:\n  devolver n * 2" },
  N307: { title: "Campo incorrecto", why: "Al crear una estructura se completan todos sus campos por nombre, y solo se pueden usar los que tiene.",
    wrong: 'estructura Persona:\n  nombre: texto\ndato ana = Persona("Ana")', right: 'estructura Persona:\n  nombre: texto\ndato ana = Persona(nombre: "Ana")' },
  N308: { title: "Estructura infinita", why: "Una estructura no puede contenerse a sí misma, porque para crear una haría falta otra, y otra más. Una lista sí puede, porque puede estar vacía.",
    wrong: "estructura Nodo:\n  hijo: Nodo", right: "estructura Nodo:\n  hijos: lista de Nodo" },
  N309: { title: "Falla sin atender", why: "Una acción que puede fallar puede no lograr su tarea, y hay que decir qué hacer en ese caso: dar un reemplazo con si falla, usar intentemos, o decir que la acción que la llama también puede fallar. También aparece si se atiende algo que nunca falla.",
    wrong: 'mostrar entero("hola")', right: 'mostrar entero("hola") si falla 0' },
  N310: { title: "Valor opcional sin comprobar", why: "Un valor opcional puede ser nada. Antes de usarlo hay que comprobarlo con si hay, o darle un reemplazo con si falta.",
    wrong: 'dato edades = {"Ana": 30}\nmostrar edades["Ana"] + 1', right: 'dato edades = {"Ana": 30}\nsi hay edad = edades["Ana"]:\n  mostrar edad + 1' },
  N311: { title: "Casos incompletos o repetidos", why: "según tiene que decir qué hacer con cada caso, una sola vez. Con opciones tuyas alcanza con nombrarlas todas. Con un texto o un número hace falta si no, porque pueden tener cualquier valor.",
    wrong: 'opciones Luz:\n  roja\n  verde\nfijo luz = Luz.roja\nsegún luz:\n  caso roja:\n    mostrar "Frená"',
    right: 'opciones Luz:\n  roja\n  verde\nfijo luz = Luz.roja\nsegún luz:\n  caso roja:\n    mostrar "Frená"\n  caso verde:\n    mostrar "Seguí"' },
  N312: { title: "Permiso que falta", why: "Una acción puede decir qué usa del mundo de afuera: archivos, internet o preguntas. Si lo dice, tiene que decirlo todo, también lo que usa a través de otras acciones. Así, con leer el encabezado alcanza para saber qué puede tocar. Es opcional: una acción que no dice nada no se controla.",
    wrong: 'usar existe de "archivos"\nacción hay_datos() devuelve booleano usa nada:\n  devolver existe("datos.json")\nmostrar hay_datos()', right: 'acción doble(n: entero) devuelve entero usa nada:\n  devolver n * 2\nmostrar doble(3)' },
  N313: { title: "Valor fuera de sus límites", why: "Un número puede decir entre qué valores está, como entero entre 0 y 120. Lo que está escrito se controla antes de ejecutar.",
    wrong: "dato edad: entero entre 0 y 120 = 130\nmostrar edad", right: "dato edad: entero entre 0 y 120 = 30\nmostrar edad" },
  N401: { title: "Dato usado antes de tener valor", why: "Se llamó a una acción que usa un dato declarado más abajo.",
    wrong: "acción ver():\n  mostrar edad\nver()\ndato edad = 25", right: "acción ver():\n  mostrar edad\ndato edad = 25\nver()" },
  N402: { title: "Cuenta imposible", why: "Se dividió por cero, o un entero pasa de 9007199254740991. Desde ahí se redondearía solo, y eterNova prefiere avisar antes que dar un resultado falso.",
    wrong: "dato personas = 0\nmostrar 100 / personas", right: "dato personas = 0\nsi personas > 0:\n  mostrar 100 / personas" },
  N403: { title: "Recursión sin fin", why: "Una acción se llama a sí misma y nunca llega a un caso en el que termina.",
    wrong: "acción contar(n: entero):\n  contar(n - 1)\ncontar(3)", right: "acción contar(n: entero):\n  si n > 0:\n    contar(n - 1)\ncontar(3)" },
  N404: { title: "Posición, clave o cantidad no válida", why: "Las listas empiezan en la posición 0, así que la última es su largo menos uno. Las repeticiones no pueden ser negativas.",
    wrong: "dato notas = [7, 9]\nmostrar notas[2]", right: "dato notas = [7, 9]\nmostrar notas[1]" },
  N405: { title: "Falta una respuesta", why: "El programa hizo una pregunta y no había nadie para responder o se terminó la entrada.",
    wrong: 'dato nombre = preguntar("¿Nombre?")', right: 'dato nombre = "Ana"' },
  N406: { title: "Acá no se puede", why: "Los archivos, las esperas, las variables de entorno e internet dependen de dónde se ejecuta el programa. En el navegador, por ejemplo, no hay archivos. Desde la terminal andan todos.",
    wrong: 'usar leer_archivo de "archivos"\nmostrar leer_archivo("notas.txt") si falla "no está"', right: 'mostrar "Esto anda en todos lados"' },
  N407: { title: "No se pudo empezar a escuchar", why: "El puerto no existe, ya lo está usando otro programa o hace falta permiso para usarlo. También aparece si la carpeta que se publica no existe, o si es la del programa: cualquiera vería el código y los datos guardados. O si lo que dice permitamos no es la dirección de una web, como https://mi-front.com.",
    wrong: 'atender "GET /":\n  devolver html "<h1>Hola</h1>"\nescuchar 99999', right: 'atender "GET /":\n  devolver html "<h1>Hola</h1>"\nescuchar 3000' },
  N408: { title: "Respuesta que no se puede enviar", why: "Una ruta devolvió una respuesta con un estado, una cabecera o una cookie que no es válida. El visitante recibe una página de error y el servidor sigue atendiendo.",
    wrong: 'usar redirigir de "web"\natender "GET /":\n  dato r = redirigir("/inicio")\n  cambiar r.cabeceras["mi cabecera"] a "1"\n  devolver r\nescuchar 3000',
    right: 'usar redirigir de "web"\natender "GET /":\n  dato r = redirigir("/inicio")\n  cambiar r.cabeceras["mi-cabecera"] a "1"\n  devolver r\nescuchar 3000' },
  N409: { title: "Problema con los datos guardados", why: "El archivo de un dato con guardado en tiene que tener la forma de su tipo. Si lo cambiaste a mano, o si cambiaste el tipo en el programa, dejan de coincidir. Para agregar un campo a una estructura ya guardada, dale un valor por defecto.",
    wrong: 'usar escribir_archivo de "archivos"\nintentar:\n  escribir_archivo("edades.json", "[1, 2]")\nsi falla:\n  mostrar "no se pudo"\ndato edades: diccionario de texto a entero = {} guardado en "edades.json"',
    right: 'dato visitas: entero = 0 guardado en "visitas.json"\ncambiar visitas a visitas + 1\nmostrar "Visita {visitas}"' },
  N410: { title: "Un dato se pasó de sus límites", why: "El dato o el campo dice entre qué valores puede estar, y una cuenta dio otro. El programa se detiene antes de guardarlo, así nunca queda un valor que no sirve.",
    wrong: "dato stock: entero desde 0 = 1\ncambiar stock a stock - 2", right: "dato stock: entero desde 0 = 1\nsi stock >= 2:\n  cambiar stock a stock - 2\nmostrar stock" },
  N501: { title: "No se cumplió un requiere", why: "La acción pone una condición para usarla y quien la llamó no la cumplió. Hay que corregir la llamada.",
    wrong: "acción mitad(n: entero):\n  requiere n > 0\n  mostrar n / 2\nmitad(-4)", right: "acción mitad(n: entero):\n  requiere n > 0\n  mostrar n / 2\nmitad(4)" },
  N502: { title: "No se cumplió un asegura", why: "La acción prometió algo sobre su resultado y no lo cumplió. El error está dentro de la acción.",
    wrong: "acción mitad(n: entero) devuelve decimal:\n  asegura resultado * 2 == n\n  devolver n / 3\nmostrar mitad(4)",
    right: "acción mitad(n: entero) devuelve decimal:\n  asegura resultado * 2 == n\n  devolver n / 2\nmostrar mitad(4)" },
  N503: { title: "No se cumplió una comprobación", why: "Una prueba comprobó algo y no dio lo que esperaba. Puede estar mal la acción, o puede estar mal la prueba: el error muestra cuánto dio cada lado. También aparece si algo falló sin que la prueba lo atienda.",
    wrong: 'acción doble(n: entero) devuelve entero:\n  devolver n + n\nprueba "el doble":\n  comprobar doble(3) == 9', right: 'acción doble(n: entero) devuelve entero:\n  devolver n + n\nprueba "el doble":\n  comprobar doble(3) == 6' },
  N601: { title: "Aviso: algo que no se usa", why: "Se creó un dato, se trajo algo de la biblioteca o se calculó un resultado, y nadie lo mira. Suele ser un resto de algo que cambió, o un olvido: ordenar(notas), por ejemplo, no cambia la lista, sino que devuelve otra. El programa anda igual.",
    wrong: 'usar ordenar de "listas"\ndato notas = [7, 4, 9]\nordenar(notas)\nmostrar notas', right: 'usar ordenar de "listas"\ndato notas = [7, 4, 9]\nmostrar ordenar(notas)' },
  N602: { title: "Aviso: código que nunca se ejecuta", why: "devolver, fallemos, cortemos y sigamos salen de donde están. Lo que sigue en el mismo bloque no se llega a ejecutar nunca.",
    wrong: 'acción doble(n: entero) devuelve entero:\n  devolver n * 2\n  mostrar "listo"\nmostrar doble(3)', right: 'acción doble(n: entero) devuelve entero:\n  mostrar "listo"\n  devolver n * 2\nmostrar doble(3)' },
  N603: { title: "Aviso: un dato que podría ser fijo", why: "Un dato que nunca cambia se entiende mejor si dice \"que vale\" en lugar de \"que empieza en\": quien lo lee sabe que siempre vale lo mismo y, si alguien lo cambia sin querer, aparece un error.",
    wrong: "acción área(radio: decimal) devuelve decimal:\n  dato pi = 3.14\n  devolver pi * radio * radio\nmostrar área(2)", right: "acción área(radio: decimal) devuelve decimal:\n  fijo pi = 3.14\n  devolver pi * radio * radio\nmostrar área(2)" }
};

export function explain(code: string): string | undefined {
  const key = code.toUpperCase();
  if (!Object.hasOwn(EXPLANATIONS, key)) return undefined;
  const { title, why, wrong, right } = EXPLANATIONS[key];
  // Los ejemplos se muestran en la forma natural. Los que están mal escritos a propósito ya lo están.
  const natural = (source: string): string => {
    try {
      return format(source, undefined, "natural").code.trimEnd();
    } catch {
      return source; // miles de paréntesis
    }
  };
  const example = (source: string) => source.split("\n").map(l => `    ${l.length > 200 ? `${l.slice(0, 60)}...` : l}`).join("\n");
  return `${key}: ${title}\n\n${why}\n\nMal:\n${example(natural(wrong))}\n\nBien:\n${example(natural(right))}`;
}
