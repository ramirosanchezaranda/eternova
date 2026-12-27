# Preguntas

Un juego de preguntas en la terminal: tres niveles, diez preguntas por partida y una tabla con los mejores.

```bash
eternova juego.nova             # jugar
eternova probar                 # ejecutar sus 12 pruebas
eternova compilar juego.nova    # un ejecutable; llevalo junto con preguntas.json
```

```text
3 de 10. ¿Cuál es el hueso más largo del cuerpo humano?
  1  El húmero
  2  El fémur
  3  La tibia
  4  El peroné
¿Cuál es? 2
¡Bien! 17 puntos.
```

Una respuesta vale 10, 20 o 30 puntos según el nivel, menos uno por cada segundo que tardes. La tabla queda en `mejores.json`.

## Poner tus preguntas

Están en `preguntas.json`, una por renglón:

```json
{"nivel": "fácil", "pregunta": "¿Cuántas patas tiene una araña?", "correcta": "8", "otras": ["6", "10", "12"]}
```

El nivel es `fácil`, `medio` o `difícil`, y puede haber las opciones que quieras. Las opciones salen mezcladas, así que la correcta siempre va en su lugar. Si una pregunta está repetida o mal hecha, el juego lo dice al empezar.

## Cómo está armado

| Archivo | Qué tiene |
|---|---|
| `reglas.nova` | Los puntos, la tabla y qué hace que una pregunta esté bien hecha. No pregunta ni muestra nada, así que se prueba solo |
| `juego.nova` | El menú y las partidas |
| `preguntas.json` | Las 30 preguntas |

## Qué mirar

- **El nivel es una de las `opciones`,** y en el JSON se escribe con su nombre. Si alguien pone `"facil"`, sin tilde, el programa dice cuáles son las que hay.
- **En las pruebas el azar sale siempre igual.** Por eso se puede escribir una partida entera, con sus respuestas, y comparar todo lo que se vio.
- **`entrar_en_la_tabla` no cambia la tabla: devuelve cómo quedaría.** Sirve también para saber si el puntaje entra, antes de preguntar el nombre.

## Para seguir

Dos ideas para practicar: jugar de a dos por turnos, y una pista que cueste la mitad de los puntos.
