# Clima

El tiempo de hoy y de mañana, en la terminal.

```bash
eternova clima.nova "Buenos Aires"
eternova clima.nova Córdoba, España    # sin comillas también anda
eternova probar                        # ejecutar sus 11 pruebas
eternova compilar clima.nova           # un ejecutable: ./clima "Buenos Aires"
```

```text
Córdoba, Provincia de Córdoba, Argentina

Ahora: 31°, casi despejado.
Hoy: de 19° a 33°, algo nublado. Probabilidad de lluvia: 10%.
Mañana: de 19° a 28°, tormenta. Probabilidad de lluvia: 80%.

Datos de Open-Meteo.com (CC BY 4.0)
```

Lo que averigua queda en `clima.json`, en la carpeta donde lo ejecutaste. Durante media hora no pregunta de nuevo, y si un día no hay internet muestra lo último que supo y de cuándo es.

Los datos son de [Open-Meteo](https://open-meteo.com). No pide clave y es gratis para uso no comercial, pero hay que nombrarlo: por eso está la última línea.

## Qué mirar

- **Las estructuras `Contestado` y `PorDía` nombran los campos como los manda el servicio.** Con `de_json(...) como Contestado`, si un día cambia la respuesta el programa lo dice, en vez de mostrar cualquier cosa.
- **Lo que el servicio no sabe llega vacío,** así que esos campos son `opcional`. eterNova no deja usarlos sin decir qué pasa si faltan.
- **Las pruebas no usan internet.** `con internet {LUGARES: _lugares}` dice qué contesta cada dirección, y `momento` qué día es. Dan lo mismo hoy que dentro de un año.
- **"Hoy" es el de allá.** Cuando en Buenos Aires es domingo a la noche, en Tokio ya es lunes: el servicio dice cuántos segundos de diferencia hay, y con eso se sabe qué día es en ese lugar.

## Para seguir

Dos ideas para practicar: el pronóstico de toda la semana, y avisar si mañana llueve.
