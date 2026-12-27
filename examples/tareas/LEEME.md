# Tareas

Una web donde cada uno crea su cuenta y anota lo que tiene que hacer, con vencimiento, estado y un archivo adjunto.

```bash
eternova principal.nova             # abrirla en http://localhost:3000
eternova probar                     # ejecutar sus 14 pruebas, sin abrir el navegador
eternova compilar principal.nova    # un ejecutable; al lado tiene que ir la carpeta publico
```

Hay que ejecutarla **parado en esta carpeta**, porque `publico` se busca desde ahí. Las cuentas, las sesiones y las tareas quedan en tres archivos `.json`, y los adjuntos, en la carpeta `adjuntos`. Para hacer una copia de seguridad alcanza con copiar todo eso.

## Cómo está armada

| Archivo | Qué tiene |
|---|---|
| `principal.nova` | Las rutas: quién puede pedir qué, y qué se le contesta |
| `tareas.nova` | Qué es una tarea y qué se puede hacer con ella |
| `paginas.nova` | El html |
| `cuentas.nova`, `reglas.nova` | Las cuentas y las sesiones. Son las de [`examples/login`](../login), sin tocar |
| `publico` | Los estilos, el ícono y la letra de los números. Es lo único que cualquiera puede pedir directamente |

## Qué mirar

- **Cada ruta resuelve primero lo que puede estar mal.** Sin sesión, a ingresar; si la tarea no es de quien la pide, 404. Lo que sigue ya sabe que hay una persona y una tarea.
- **Lo de otro se contesta igual que lo que no existe.** Con un "no tenés permiso", alguien podría probar números hasta saber cuántas tareas hay.
- **Los adjuntos se guardan con un nombre al azar y fuera de `publico`.** La única forma de bajarlos es la ruta que comprueba de quién son.
- **Si algo está mal, el formulario vuelve con lo que habías escrito.** El archivo no: los navegadores no dejan completarlo solo.

## Antes de publicarla

- La guía es [Publicar una web](../../docs/publicar.md).
- Un servidor suele tener la hora de Londres. Para que "hoy" sea el de Argentina se inicia con `TZ=America/Argentina/Buenos_Aires`.
- No hay un límite de tareas ni de espacio por persona. Si la va a usar cualquiera, conviene ponerlo en `anotar`.
- La letra de los números es Alfa Slab One. Es libre, y su licencia está en `publico/almanaque-licencia.txt`.
