/** Programas para empezar. Van del más corto al más largo. */
export const EXAMPLES: { name: string; source: string }[] = [
  { name: "Saludo", source: String.raw`# Cambiá lo que quieras y tocá Ejecutar

fijo nombre = preguntar("¿Cómo te llamás?")
fijo letras = largo(nombre)

mostrar "Hola, {nombre}"
mostrar "Tu nombre tiene {letras} letras"

si letras es mayor que 6:
  mostrar "Es largo"
si no:
  mostrar "Es corto"
` },
  { name: "Tabla del siete", source: String.raw`fijo tabla = 7

por cada i desde 1 hasta 10:
  mostrar "{tabla} x {i} = {tabla * i}"
` },
  { name: "Promedio de notas", source: String.raw`usar suma, mayor, filtrar de "listas"

fijo notas = [7, 4, 9, 6, 10]

acción promedio(números: lista de entero) devuelve decimal:
  requiere largo(números) > 0
  devolver suma(números) / largo(números)

fijo aprobadas = notas.filtrar(con nota: nota >= 6)

mostrar "Promedio: {promedio(notas)}"
mostrar "La más alta: {mayor(notas) si falta 0}"
mostrar "Aprobaste {largo(aprobadas)} de {largo(notas)}"
` },
  { name: "Medios de pago", source: String.raw`opciones Pago:
  efectivo
  transferencia
  tarjeta(cuotas: entero)

acción total(precio: entero, pago: Pago) devuelve entero:
  requiere precio > 0
  según pago:
    caso efectivo:
      devolver cociente(precio * 90, 100)
    caso transferencia:
      devolver precio
    caso tarjeta(cuotas):
      devolver cociente(precio * (100 + cuotas * 5), 100)

mostrar "En efectivo: \${total(12000, Pago.efectivo)}"
mostrar "En 3 cuotas: \${total(12000, Pago.tarjeta(cuotas: 3))}"
`.replaceAll("\\$", "$") },
  { name: "Adivinar el número", source: String.raw`usar entero_al_azar de "azar"

fijo secreto = entero_al_azar(1, 100)
dato intentos = 0
dato número = 0

mostrar "Pensé un número del 1 al 100"

mientras número es distinto de secreto:
  cambiar número a preguntar_entero("¿Cuál es?")
  cambiar intentos a intentos + 1
  si número es menor que secreto:
    mostrar "Es más grande"
  si no si número es mayor que secreto:
    mostrar "Es más chico"

mostrar "¡Sí! Lo encontraste en {intentos} intentos"
` },
  { name: "Libro de visitas (una web)", source: String.raw`usar convertir de "listas"
usar redirigir de "web"

# Lo que se anota queda guardado
dato nombres: lista de texto = [] guardado en "nombres.json"

atender "GET /":
  fijo filas = nombres.convertir(con n: html "<li>{n}</li>")
  devolver html:
    <!doctype html>
    <title>Libro de visitas</title>
    <style>
      body { font: 18px/1.5 system-ui; margin: 24px; }
      input, button { font: inherit; padding: 6px 10px; }
    </style>
    <h1>Libro de visitas</h1>
    <form method="post" action="/anotar">
      <input name="nombre" aria-label="Tu nombre" required>
      <button>Firmar</button>
    </form>
    <ul>{filas}</ul>

atender "POST /anotar" con pedido:
  agregar pedido.formulario["nombre"] si falta "Alguien" a nombres
  devolver redirigir("/")

escuchar 3000
` },
  { name: "Con errores, para corregir", source: String.raw`# Tocá Ejecutar: las correcciones aparecen en rojo

fijo precios = [1500, 800, 2300]
dato total = 0

por cada precio en precios:
  cambiar totl a total + precio

mostrar "Son " + total
` }
];
