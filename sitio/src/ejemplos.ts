/** Programas para empezar. Van del más corto al más largo. */
export const EXAMPLES: { name: string; source: string }[] = [
  { name: "Saludo", source: String.raw`# Este programa se puede modificar y ejecutar

preguntemos "¿Cómo te llamás?" y guardemos la respuesta en nombre
creemos un dato letras que vale largo(nombre)

mostremos "Hola, {nombre}"
mostremos "Tu nombre tiene {letras} letras"

si letras es mayor que 6:
  mostremos "Es largo"
si no:
  mostremos "Es corto"
` },
  { name: "Tabla del siete", source: String.raw`creemos un dato tabla que vale 7 y no cambia

para cada i desde 1 hasta 10:
  mostremos "{tabla} x {i} = {tabla * i}"
` },
  { name: "Promedio de notas", source: String.raw`traigamos suma y mayor de "listas"

creemos un dato notas que vale [7, 4, 9, 6, 10]

armemos una función promedio que recibe unos números (lista de entero) y devuelve un decimal:
  requiere largo(números) > 0
  devolver suma(números) / largo(números)

armemos una lista aprobadas con cada nota de notas que cumpla: nota >= 6

mostremos "Promedio: {promedio(notas)}"
mostremos "La más alta: {mayor(notas) si falta 0}"
mostremos "Aprobaste {largo(aprobadas)} de {largo(notas)}"
` },
  { name: "Medios de pago", source: String.raw`armemos un tipo Pago que puede ser:
  efectivo
  transferencia
  tarjeta(cuotas: entero)

armemos una función total que recibe un precio (entero) y un pago (Pago) y devuelve un entero:
  requiere precio > 0
  según pago:
    caso efectivo:
      devolver cociente(precio * 90, 100)
    caso transferencia:
      devolver precio
    caso tarjeta(cuotas):
      devolver cociente(precio * (100 + cuotas * 5), 100)

mostremos "En efectivo: \${total(12000, Pago.efectivo)}"
mostremos "En 3 cuotas: \${total(12000, Pago.tarjeta(cuotas: 3))}"
`.replaceAll("\\$", "$") },
  { name: "Adivinar el número", source: String.raw`traigamos entero_al_azar de "azar"

creemos un dato secreto que vale entero_al_azar(1, 100)
creemos un dato intentos que empieza en 0
creemos un dato número que empieza en 0

mostremos "Pensé un número del 1 al 100"

mientras número es distinto de secreto:
  cambiemos número a preguntar_entero("¿Cuál es?")
  sumemos 1 a intentos
  si número es menor que secreto:
    mostremos "Es más grande"
  si no si número es mayor que secreto:
    mostremos "Es más chico"

mostremos "¡Sí! Lo encontraste en {intentos} intentos"
` },
  { name: "Libro de visitas (una web)", source: String.raw`traigamos redirigir de "web"

# Lo que se anota queda guardado
creemos una lista de textos llamada nombres, guardada en "nombres.json"

cuando alguien entre a "/":
  armemos una lista filas con html "<li>{n}</li>" por cada n de nombres
  respondamos con la página:
    <!doctype html>
    <title>Libro de visitas</title>
    <style>
      body { font: 18px/1.5 system-ui; margin: 24px; }
      input, button { font: inherit; padding: 6px 10px; max-width: 100%; box-sizing: border-box; }
    </style>
    <h1>Libro de visitas</h1>
    <form method="post" action="/anotar">
      <input name="nombre" aria-label="Tu nombre" required>
      <button>Firmar</button>
    </form>
    <ul>{filas}</ul>

cuando alguien mande un formulario a "/anotar" con pedido:
  agreguemos pedido.formulario["nombre"] si falta "Alguien" a nombres
  respondamos con redirigir("/")

escuchemos en el puerto 3000
` },
  { name: "Con errores, para corregir", source: String.raw`# Al ejecutarlo, las correcciones aparecen en rojo

creemos un dato precios que vale [1500, 800, 2300]
creemos un dato total que empieza en 0

para cada precio de precios:
  cambiemos totl a total + precio

mostremos "Son " + total
` },
  { name: "Permisos y límites", source: String.raw`# La función dice que no usa nada, pero hace una pregunta.
# eterNova lo detecta antes de ejecutar.

armemos una función con_descuento que recibe un precio (entero desde 0) y devuelve un decimal y no usa nada:
  preguntemos "¿Qué porcentaje?" y guardemos la respuesta en respuesta como entero
  creemos un dato porcentaje (entero entre 0 y 100) que vale respuesta
  devolver precio - precio * porcentaje / 100

mostremos con_descuento(12000)
` }
];
