# Stock y ventas

Un programa de terminal para un negocio chico: cargar productos, vender, corregir el stock y ver qué se vendió en el día.

```bash
eternova principal.nova             # usarlo
eternova probar                     # ejecutar sus 17 pruebas
eternova compilar principal.nova    # un ejecutable, para llevarlo a otra computadora
```

```text
¿Qué lleva? (Enter para terminar) pan
¿Cuántos? 3
Van $2.700,00.
¿Qué lleva? (Enter para terminar) cafe
  1  Café en grano, $6.000,00
  2  Café molido, $4.500,50
¿Cuál? 2
¿Cuántos? 2
No alcanza: queda 1 de Café molido, y la venta lleva 2.
```

Los datos quedan en `negocio.json`, en la carpeta donde lo abriste. Se puede mirar, corregir a mano y copiar a otra parte: esa es la copia de seguridad.

## Cómo está armado

| Archivo | Qué tiene |
|---|---|
| `reglas.nova` | Qué es un producto y una venta, y qué se puede hacer con ellos. No pregunta ni muestra nada, así que se prueba solo |
| `pantalla.nova` | Todo lo que se pregunta y se muestra |
| `principal.nova` | Los datos guardados y el menú: une las otras dos partes |

## Qué mirar

- **La plata va en centavos, en un entero.** Se convierte al leerla (`centavos_de`) y al mostrarla (`pesos`). En el medio no hay nada que redondear.
- **`vender` no cambia nada: devuelve cómo quedaría todo.** Por eso se puede ensayar una venta para avisar que no alcanza, sin tener que deshacerla.
- **Los productos y las ventas van en el mismo dato guardado.** Si se corta la luz, quedan los dos como antes o los dos como después.
- **Los medios de pago son `opciones`.** El día que agregues uno, eterNova marca los lugares donde falta decidir qué hacer.

## Para seguir

Dos ideas para practicar: anular una venta, y un resumen del mes.
