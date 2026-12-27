import type { NovaType } from "./ast/nodes.js";

interface Builtin {
  name: string;
  params: (NovaType | "colección" | "secuencia" | "elemento" | "cualquiera")[];
  returns: NovaType | "secuencia";
  /** Hay que traerla con "usar" de esta parte de la biblioteca. */
  from?: string;
  variables?: string[];
  /** Tipo variable que tiene que poder ordenarse, o ser un número. */
  ordered?: string;
  numeric?: string;
  /** Puede fallar: hay que atenderla con "si falla" o "intentar". */
  fails?: boolean;
  /** Solo se puede usar desde la biblioteca. */
  internal?: boolean;
}

/** Acciones incluidas en el lenguaje. La clave va sin tildes: "minusculas" y "minúsculas" valen igual. */
export const BUILTINS: Record<string, Builtin> = {
  largo: { name: "largo", params: ["colección"], returns: "entero" },
  contiene: { name: "contiene", params: ["colección", "elemento"], returns: "booleano" },
  minusculas: { name: "minúsculas", params: ["texto"], returns: "texto" },
  recortar: { name: "recortar", params: ["texto"], returns: "texto" },
  redondear: { name: "redondear", params: ["decimal"], returns: "entero" },
  cociente: { name: "cociente", params: ["entero", "entero"], returns: "entero" },
  preguntar: { name: "preguntar", params: ["texto"], returns: "texto" },
  preguntar_entero: { name: "preguntar_entero", params: ["texto"], returns: "entero" },
  preguntar_decimal: { name: "preguntar_decimal", params: ["texto"], returns: "decimal" },
  entero: { name: "entero", params: ["texto"], returns: "entero", fails: true },
  decimal: { name: "decimal", params: ["texto"], returns: "decimal", fails: true },
  es_entero: { name: "es_entero", params: ["texto"], returns: "booleano" },
  es_decimal: { name: "es_decimal", params: ["texto"], returns: "booleano" },
  separar: { name: "separar", params: ["texto", "texto"], returns: { list: "texto" } },
  unir: { name: "unir", params: [{ list: "texto" }, "texto"], returns: "texto" },
  reemplazar: { name: "reemplazar", params: ["texto", "texto", "texto"], returns: "texto" },
  empieza_con: { name: "empieza_con", params: ["texto", "texto"], returns: "booleano" },
  termina_con: { name: "termina_con", params: ["texto", "texto"], returns: "booleano" },

  ordenar: { name: "ordenar", from: "listas", variables: ["A"], ordered: "A", params: [{ list: { variable: "A" } }], returns: { list: { variable: "A" } } },
  ordenar_por: { name: "ordenar_por", from: "listas", variables: ["A", "B"], ordered: "B", params: [{ list: { variable: "A" } }, { params: [{ variable: "A" }], returns: { variable: "B" } }], returns: { list: { variable: "A" } } },
  suma: { name: "suma", from: "listas", variables: ["A"], numeric: "A", params: [{ list: { variable: "A" } }], returns: { variable: "A" } },
  mayor: { name: "mayor", from: "listas", variables: ["A"], ordered: "A", params: [{ list: { variable: "A" } }], returns: { optional: { variable: "A" } } },
  menor: { name: "menor", from: "listas", variables: ["A"], ordered: "A", params: [{ list: { variable: "A" } }], returns: { optional: { variable: "A" } } },
  claves: { name: "claves", from: "listas", variables: ["A", "B"], params: [{ key: { variable: "A" }, value: { variable: "B" } }], returns: { list: { variable: "A" } } },
  valores: { name: "valores", from: "listas", variables: ["A", "B"], params: [{ key: { variable: "A" }, value: { variable: "B" } }], returns: { list: { variable: "B" } } },
  tramo: { name: "tramo", from: "listas", params: ["secuencia", "entero", "entero"], returns: "secuencia" },
  posicion: { name: "posición", from: "listas", params: ["secuencia", "elemento"], returns: { optional: "entero" } },
  absoluto: { name: "absoluto", from: "números", variables: ["A"], numeric: "A", params: [{ variable: "A" }], returns: { variable: "A" } },
  maximo: { name: "máximo", from: "números", variables: ["A"], numeric: "A", params: [{ variable: "A" }, { variable: "A" }], returns: { variable: "A" } },
  minimo: { name: "mínimo", from: "números", variables: ["A"], numeric: "A", params: [{ variable: "A" }, { variable: "A" }], returns: { variable: "A" } },
  raiz: { name: "raíz", from: "números", params: ["decimal"], returns: "decimal" },
  potencia: { name: "potencia", from: "números", params: ["decimal", "entero"], returns: "decimal" },
  seno: { name: "seno", from: "números", params: ["decimal"], returns: "decimal" },
  coseno: { name: "coseno", from: "números", params: ["decimal"], returns: "decimal" },
  tangente: { name: "tangente", from: "números", params: ["decimal"], returns: "decimal" },
  arcotangente: { name: "arcotangente", from: "números", params: ["decimal"], returns: "decimal" },
  logaritmo: { name: "logaritmo", from: "números", params: ["decimal"], returns: "decimal" },
  exponencial: { name: "exponencial", from: "números", params: ["decimal"], returns: "decimal" },
  _mayusculas: { name: "_mayúsculas", params: ["texto"], returns: "texto", internal: true },
  _sin_tildes: { name: "_sin_tildes", params: ["texto"], returns: "texto", internal: true },
  _codigo: { name: "_código", params: ["texto"], returns: "entero", internal: true },
  _letra: { name: "_letra", params: ["entero"], returns: "texto", internal: true, fails: true },

  a_json: { name: "a_json", from: "json", params: ["cualquiera"], returns: "texto" },
  a_json_legible: { name: "a_json_legible", from: "json", params: ["cualquiera"], returns: "texto" },
  de_json: { name: "de_json", from: "json", params: ["texto"], returns: "desconocido", fails: true },
  leer_archivo: { name: "leer_archivo", from: "archivos", params: ["texto"], returns: "texto", fails: true },
  escribir_archivo: { name: "escribir_archivo", from: "archivos", params: ["texto", "texto"], returns: "nada", fails: true },
  agregar_a_archivo: { name: "agregar_a_archivo", from: "archivos", params: ["texto", "texto"], returns: "nada", fails: true },
  copiar_archivo: { name: "copiar_archivo", from: "archivos", params: ["texto", "texto"], returns: "nada", fails: true },
  mover_archivo: { name: "mover_archivo", from: "archivos", params: ["texto", "texto"], returns: "nada", fails: true },
  borrar_archivo: { name: "borrar_archivo", from: "archivos", params: ["texto"], returns: "nada", fails: true },
  existe: { name: "existe", from: "archivos", params: ["texto"], returns: "booleano" },
  es_carpeta: { name: "es_carpeta", from: "archivos", params: ["texto"], returns: "booleano" },
  es_archivo: { name: "es_archivo", from: "archivos", params: ["texto"], returns: "booleano" },
  es_enlace: { name: "es_enlace", from: "archivos", params: ["texto"], returns: "booleano" },
  listar_carpeta: { name: "listar_carpeta", from: "archivos", params: ["texto"], returns: { list: "texto" }, fails: true },
  crear_carpeta: { name: "crear_carpeta", from: "archivos", params: ["texto"], returns: "nada", fails: true },
  borrar_carpeta: { name: "borrar_carpeta", from: "archivos", params: ["texto"], returns: "nada", fails: true },
  argumentos: { name: "argumentos", from: "sistema", params: [], returns: { list: "texto" } },
  _variable: { name: "_variable", params: ["texto"], returns: { optional: "texto" }, internal: true },
  // Lo que dice el archivo ".env", o nada escrito si no hay.
  _env: { name: "_env", params: [], returns: "texto", internal: true },
  esperar: { name: "esperar", from: "sistema", params: ["decimal"], returns: "nada" },
  salir: { name: "salir", from: "sistema", params: ["entero"], returns: "nada" },
  _desfase: { name: "_desfase", params: ["entero"], returns: "entero", internal: true },
  _azar_entero: { name: "_azar_entero", params: [], returns: "entero", internal: true },
  _curl: { name: "_curl", params: ["texto"], returns: "texto", internal: true, fails: true },

  // Tamaño y última modificación de un archivo que se puede leer: "1500-1766450000000".
  _marca: { name: "_marca", params: ["texto"], returns: "texto", internal: true, fails: true },
  // La ubicación completa, sin enlaces, con "/" entre carpetas. Nada si no existe.
  _ubicacion: { name: "_ubicación", params: ["texto"], returns: { optional: "texto" }, internal: true },
  _decodificar: { name: "_decodificar", params: ["texto"], returns: "texto", internal: true },
  _codificar: { name: "_codificar", params: ["texto"], returns: "texto", internal: true },
  _direccion: { name: "_dirección", params: ["texto"], returns: "texto", internal: true },
  _es_palabra: { name: "_es_palabra", params: ["texto"], returns: "booleano", internal: true },
  _es_visible: { name: "_es_visible", params: ["texto"], returns: "booleano", internal: true },
  _respuesta_invalida: { name: "_respuesta_inválida", params: ["texto"], returns: "nada", internal: true },
  _ahora: { name: "_ahora", params: [], returns: "entero", internal: true },
  _azar: { name: "_azar", params: [], returns: "texto", internal: true },
  _cifrar: { name: "_cifrar", params: ["texto"], returns: "texto", internal: true },
  huella: { name: "huella", from: "seguridad", params: ["texto"], returns: "texto" },
  // Método, destino, cabeceras y cuerpo. Devuelve el estado, el cuerpo y después cada cabecera con su valor.
  pantalla: { name: "pantalla", from: "pruebas", params: [], returns: "texto" },
  _visitar: { name: "_visitar", params: ["texto", "texto", { key: "texto", value: "texto" }, "texto"], returns: { list: "texto" }, internal: true },
  _clave_coincide: { name: "_clave_coincide", params: ["texto", "texto"], returns: "booleano", internal: true }
};
