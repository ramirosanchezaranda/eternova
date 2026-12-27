# Buscar en archivos

Muestra cada línea que tiene un texto, en todos los archivos de una carpeta.

```bash
eternova buscar.nova . "precio"                    # en la carpeta donde estás
eternova buscar.nova notas "accion" --sin-tildes   # también encuentra "Acción"
eternova probar                                    # ejecutar sus 8 pruebas
eternova compilar buscar.nova                      # un ejecutable: ./buscar . "precio"
```

```text
notas/compras/enero.txt:4: Subió el precio del pan
notas/ideas.txt:12: una acción por cada precio que cambie

2 líneas en 2 archivos.
1 archivo salteado: no es de texto, o no se puede leer.
```

- Entra en las subcarpetas. Saltea lo que empieza con un punto, como `.git`, y `node_modules`.
- Para buscar algo que empieza con dos guiones, van otros dos antes: `eternova buscar.nova . -- "--todo"`.
- Termina con 0 si encontró algo, con 1 si no, y con 2 si algo está mal escrito. Así se puede usar adentro de otro script.

Conviene compilarlo: recorre mil archivos de 20 KB en menos de un segundo.

## Qué mirar

- **`recorrer` se llama a sí misma** para entrar en cada subcarpeta. No sigue los enlaces: uno que apunta más arriba daría vueltas para siempre.
- **Un solo `intentar` alcanza** para todo lo que puede salir mal con un archivo: que no sea de texto, que no haya permiso, que lo borren justo en ese momento. Se saltea, se cuenta y se sigue.
- **Primero mira el archivo entero** y recién si el texto está lo separa en líneas. Es la diferencia entre rápido y lento.
- **Las pruebas inventan las carpetas** con `con archivos {...}`: no hace falta crearlas ni borrarlas después.

## Para seguir

Dos ideas para practicar: buscar solo en los archivos que terminan con `.md`, y mostrar también la línea de arriba y la de abajo.
