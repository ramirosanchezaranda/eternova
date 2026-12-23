# Cambios

Lo que nota quien usa eterNova. La versión más nueva va arriba.

## 0.10.0 · 23 de diciembre de 2026

La web completa. Probada en Linux; en Windows, todavía no.

- `json(a_json(productos))` arma una API. Los errores también le llegan en JSON a quien espera datos.
- `publicar "publico"` entrega estilos, imágenes o un front ya armado, con su `404.html`. `enviar_archivo` manda uno solo, y lo puede hacer descargar.
- Los formularios reciben archivos: `archivo_de(pedido, "foto")` y `guardar_subido`.
- `permitir "https://mi-front.com"` deja que un front en otra dirección use la API.
- `escuchar 3000 en "0.0.0.0"` atiende a toda la red: desde el celular o desde un contenedor.
- `huella`, para guardar códigos de sesión sin que sirvan para entrar. El login de ejemplo ahora recuerda cuentas y sesiones.
- `copiar_archivo`, para cualquier archivo.
- Una guía nueva: [Publicar una web](docs/publicar.md).

**Lo que cambia en una web que ya tenías:**

- La cabecera `X-Forwarded-For` se cree solo si quien conecta está en una red privada, que es donde está un proxy. Antes, un visitante podía inventar su dirección.
- En la red de tu casa, las cookies ahora andan sin HTTPS.
- Un formulario con archivos ya no se rechaza.

**Arreglado:**

- Al compilar, `entero(separar(texto, "-")[0])` daba un error interno.

## 0.9.0 · 22 de diciembre de 2026

Probada en Linux. En Windows todavía no se probó: es la [tarea 1 del plan](docs/plans/2026-12-22-0.9-cerrar-lo-adelantado.md).

**Dos cosas que pueden pedir un cambio en un programa viejo:**

- `según` pasó a ser una palabra del lenguaje. Si un dato se llamaba así, hay que cambiarle el nombre.
- Lo que empieza con `_` ahora es privado de su archivo: no se puede traer con `usar`.

**Escribir más cómodo**

- Una instrucción sigue en la línea de abajo mientras haya un `(`, `[` o `{` sin cerrar.
- `por cada i desde 1 hasta 10 de a 2`, `cortar` y `seguir`.
- `precio si es_socio si no otro_precio`, para elegir un valor sin un bloque.
- Valores por defecto en los parámetros y en los campos.
- Llamar con punto: `personas.filtrar(...).ordenar_por(...)`.
- Los textos se comparan en el orden del diccionario y se recorren letra por letra. Las listas se suman.

**Tipos**

- `opciones`, con `según` y `es`: un dato que puede ser una de varias cosas, y el aviso si te olvidás de alguna.
- Acciones como valores: `con p: p.edad >= 18`.
- Acciones, estructuras y opciones que sirven para cualquier tipo: `acción último de A(xs: lista de A)`.

**Datos y mundo exterior**

- `dato visitas: entero = 0 guardado en "visitas.json"` recuerda su valor hasta la próxima vez.
- Biblioteca nueva: `"listas"`, `"textos"`, `"números"`, `"json"`, `"archivos"`, `"sistema"`, `"fechas"`, `"azar"` e `"internet"`.

**Errores**

- Un error ya no trae otros de regalo.
- Si escribís algo de otro lenguaje, como `let`, `&&` o `print`, te dice cómo es acá.
- Los errores de la biblioteca señalan tu programa, no el de ella.

**Desde JavaScript**

- Las opciones y las acciones se pueden pasar y recibir.

## 0.1 a 0.6 · diciembre de 2026

La base: datos y tipos, acciones con contratos, estructuras, valores opcionales, diccionarios, fallas, varios archivos, HTML seguro, servidor web, contraseñas cifradas, y dos motores: JavaScript y ejecutables nativos con Rust.
