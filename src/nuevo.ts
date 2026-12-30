const PLAIN = String.raw`# Un saludo distinto según la hora.

traigamos momento_actual de "fechas"

armemos una función saludo que recibe un nombre (texto) y una hora (entero) y devuelve un texto:
  si hora < 6 o hora >= 20:
    devolver "Buenas noches, {nombre}"
  si hora < 13:
    devolver "Buen día, {nombre}"
  devolver "Buenas tardes, {nombre}"

armemos una prueba "saluda según la hora":
  comprobemos que saludo("Ana", 9) == "Buen día, Ana"
  comprobemos que saludo("Ana", 15) == "Buenas tardes, Ana"
  comprobemos que saludo("Ana", 23) == "Buenas noches, Ana"

preguntemos "¿Cómo te llamás?" y guardemos la respuesta en nombre
mostremos saludo(nombre, momento_actual().hora)
`;

const WEB = String.raw`# Un libro de visitas. Lo que se anota queda guardado en nombres.json.

traigamos visitar de "pruebas"
traigamos redirigir de "web"

creemos una lista de textos llamada nombres, guardada en "nombres.json"

publiquemos la carpeta "publico"

cuando alguien entre a "/":
  armemos una lista filas con html "<li>{n}</li>" por cada n de nombres
  respondamos con la página:
    <!doctype html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>NOMBRE</title>
      <link rel="stylesheet" href="/estilos.css">
    </head>
    <body>
      <h1>Libro de visitas</h1>
      <form method="post" action="/anotar">
        <label for="nombre">Tu nombre</label>
        <input id="nombre" name="nombre" maxlength="80" required>
        <button>Firmar</button>
      </form>
      <ul>{filas}</ul>
    </body>
    </html>

cuando alguien mande un formulario a "/anotar" con pedido:
  creemos un dato nombre que vale recortar(pedido.formulario["nombre"] si falta "")
  si nombre != "":
    agreguemos nombre a nombres
  respondamos con redirigir("/")

armemos una prueba "anota un nombre":
  comprobemos que visitar("POST /anotar", {"nombre": "Ana & Leo"}).estado == 303
  comprobemos que contiene(visitar("GET /").cuerpo, "<li>Ana &amp; Leo</li>")

armemos una prueba "sin nombre no anota nada":
  comprobemos que visitar("POST /anotar", {"nombre": "  "}).estado == 303
  comprobemos que nombres == []

escuchemos en el puerto 3000
`;

const STYLES = `:root {
  color-scheme: light dark;
  --fondo: light-dark(#faf8f3, #17191c);
  --texto: light-dark(#23262b, #eceae4);
  --linea: light-dark(#8d8a82, #74777d);
  --acento: light-dark(#8a3b12, #f0a36b);
}

* {
  box-sizing: border-box;
}

body {
  max-width: 34rem;
  margin: 0 auto;
  padding: 3rem 1.25rem;
  background: var(--fondo);
  color: var(--texto);
  font: 1.125rem/1.5 system-ui, sans-serif;
}

h1 {
  margin: 0 0 1.5rem;
  font-size: 2rem;
  line-height: 1.2;
}

form {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

label {
  width: 100%;
}

input,
button {
  padding: 0.6rem 0.8rem;
  border: 1px solid var(--linea);
  border-radius: 0.4rem;
  background: transparent;
  color: inherit;
  font: inherit;
}

input {
  flex: 1 1 12rem;
  min-width: 0;
}

button {
  border-color: var(--acento);
  color: var(--acento);
  cursor: pointer;
}

ul {
  margin: 2rem 0 0;
  padding: 0;
  list-style: none;
}

li {
  padding: 0.6rem 0;
  border-top: 1px solid var(--linea);
  overflow-wrap: anywhere;
}
`;

/** Lo leen Cursor, Codex y otros. Claude Code lee CLAUDE.md, que lo trae. */
const AGENTS = `# Para una IA que trabaje acá

Este proyecto está en eterNova, un lenguaje de programación en español. No se parece del todo a ningún otro: antes de escribir o cambiar código, ejecutá \`eternova guía\` y leé lo que muestra.

Después de cada cambio:

1. \`eternova revisar --json\`, y corregí hasta que \`errores\` sea 0. \`eternova explicar N303\` explica un error.
2. \`eternova probar\`. Lo nuevo lleva su prueba en el mismo archivo.
3. \`eternova formatear\`.
`;

/** Los archivos de un proyecto para empezar: su ubicación y su contenido. */
export function newProject(name: string, web: boolean): Record<string, string> {
  const run = web ? "Prendela y abrí http://localhost:3000 en el navegador. Se corta con Ctrl+C:" : "Ejecutalo:";
  const compiled = web ? "Eso y la carpeta `publico` es lo único que hace falta para usarla en otra computadora." : "Anda en cualquier computadora con el mismo sistema, sin instalar nada.";
  return {
    "principal.nova": web ? WEB.replace("NOMBRE", name.replace(/[&<>{}\\]/g, "")) : PLAIN,
    ...(web && { "publico/estilos.css": STYLES }),
    "LEEME.md": `# ${name}

${run}

\`\`\`bash
eternova principal.nova
\`\`\`

Comprobá que siga haciendo lo que tiene que hacer. Las pruebas están en el mismo archivo:

\`\`\`bash
eternova probar
\`\`\`

Creá un ejecutable (necesita [Rust](https://rustup.rs)). ${compiled}

\`\`\`bash
eternova compilar principal.nova
\`\`\`
`,
    "AGENTS.md": AGENTS,
    "CLAUDE.md": "@AGENTS.md\n",
    ".gitignore": `# Las claves\n.env\n\n# Los ejecutables\nprincipal\n*.exe\n${web ? "\n# Los datos que guarda la web\n*.json\n" : ""}`
  };
}
