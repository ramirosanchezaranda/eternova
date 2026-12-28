# API de productos

Una API en JSON para usar desde un front, por ejemplo uno hecho en React. Guarda productos, y para cambiarlos pide una clave.

```bash
eternova principal.nova             # iniciarla en http://localhost:3000
eternova probar                     # ejecutar sus 7 pruebas
eternova compilar principal.nova    # un ejecutable, para el servidor
```

La primera vez no arranca: te da una clave nueva y te dice que la guardes en un archivo `.env`. Ese archivo no se comparte ni se sube.

## Qué se le puede pedir

| Pedido | Qué hace | Contesta |
|---|---|---|
| `GET /productos` | Todos. Con `?buscar=cafe`, los que tienen eso en el nombre | 200 y una lista |
| `GET /productos/3` | Uno | 200, o 404 |
| `POST /productos` | Crea uno: `{"nombre": "Mate", "precio": 1200000, "stock": 5}` | 201 y el producto, con su `id` |
| `PATCH /productos/3` | Cambia solo lo que mandes: `{"precio": 900000}` | 200 y cómo quedó |
| `DELETE /productos/3` | Lo borra | 204, sin contenido |

- **Los precios van en centavos:** `1200000` es $12.000,00.
- **Los tres últimos llevan la clave** en una cabecera: `Authorization: Bearer <la clave>`. Sin ella contestan 401.
- **Los errores son siempre iguales:** `{"error": "falta \"precio\""}`. El texto ya sirve para mostrárselo a la persona.

Desde la terminal:

```bash
curl http://localhost:3000/productos
curl http://localhost:3000/productos -H "Authorization: Bearer <la clave>" -d '{"nombre": "Mate", "precio": 1200000}'
```

`ejemplos.js` tiene lo mismo hecho con `fetch`, listo para copiar a un proyecto, y un componente de React.

## Qué mirar

- **Qué front puede usarla** lo dice `permitamos`, en `principal.nova`. Está el de Vite, `http://localhost:5173`. Cuando lo publiques, agregá otro con su dirección.
- **Lo que llega se comprueba solo.** `de_json(...) como Nuevo` falla si falta un campo o es de otro tipo, y el motivo dice cuál.
- **Un cambio parcial es una estructura con todo opcional:** `Cambios`. Lo que no llega queda en `nada`, y se deja como estaba.
- **La clave no va en el front.** Quien abra la página la puede leer. Que la escriba la persona, o que ese pedido lo haga un servidor.
