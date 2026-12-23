# eterNova

Lenguaje de programación en español, con tipos estáticos y contratos.
Nace de NOVA Natural v0.1.

```nova
fijo mínima = 18
dato edad = 16

acción saludar(nombre: texto):
  mostrar "Hola, {nombre}"

repetir 3 veces:
  cambiar edad a edad + 1

si edad es mayor que mínima:
  saludar("Ana")
si no:
  mostrar "No podés pasar"
```

```salida
Hola, Ana
```

Una web completa:

```nova pedido: GET /hola/Ana
atender "GET /hola/{nombre}":
  devolver html "<h1>Hola, {nombre}</h1>"

escuchar 3000
```

```salida
<h1>Hola, Ana</h1>
```

## Usarlo

Necesita Node.js 22.12 o superior.

```bash
npm install
npm test
npm run nova -- examples/edad.nova           # ejecuta
npm run nova -- revisar examples/edad.nova   # busca errores sin ejecutar
npm run nova -- explicar N303                # explica un error con ejemplos
npm run nova -- traducir examples/edad.nova  # muestra el JavaScript generado
npm run nova -- compilar examples/edad.nova  # crea un ejecutable (necesita Rust)
npm run test:nativo                          # compara los dos motores (necesita Rust)
npm run login                                # login completo, en http://localhost:3000
npm run progreso                             # cuánto falta para la 1.0
```

## Documentación

- **[Manual](docs/manual.md):** el lenguaje completo, con ejemplos.
- **[Publicar una web](docs/publicar.md):** dejarla en internet, con dominio y HTTPS.
- **[Cómo funciona por dentro](docs/como-funciona.md):** arquitectura, decisiones, velocidad y cómo sumar funciones.
- **[Especificación](docs/especificacion.md):** qué tiene que tener la 1.0, con ejemplos que se ejecutan.
- **[Plan](docs/plans/README.md):** cómo se llega, tarea por tarea.
- **[Cambios](CAMBIOS.md):** qué trajo cada versión.

## Qué viene de Rust y qué de Rattle

- **Rust:** los ejecutables nativos, `fijo` y parámetros que no cambian, tipos revisados antes de ejecutar,
  acciones que declaran qué reciben y devuelven, valores opcionales y fallas en el tipo, y errores que
  señalan el código y sugieren el arreglo.
- **Rattle:** la idea de `requiere` / `asegura`. En eterNova se comprueban al ejecutar;
  no son una demostración matemática.

## Estado

Versión 0.10. Ejecuta con JavaScript y, con Rust instalado, crea ejecutables nativos.

- **Listo:** los tipos, la biblioteca, los datos guardados, las páginas HTML y la web completa. Todo está en el [manual](docs/manual.md).
- **Falta:** pruebas, formato automático, editor e instalación con un comando. Ver el [plan](docs/plans/README.md).

Es un proyecto experimental, probado en Linux. En Windows todavía no se probó.
