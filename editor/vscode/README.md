# eterNova para VS Code

Para escribir programas en [eterNova](https://github.com/ramirosanchezaranda/eternova), el lenguaje de programación en español.

- **Colores** para todo el lenguaje, también adentro de los textos y del html.
- **Errores y avisos** mientras escribís, con la solución. Si es una sola, la lamparita la aplica.
- **Formato** al guardar.
- **Completar** palabras, tus propios nombres y toda la biblioteca. Lo que hay que traer con `usar` se agrega solo.
- **▷ Ejecutar**, arriba a la derecha o con `Ctrl+F5`. En la flechita de al lado está **Ejecutar las pruebas**.
- **Plantillas:** `acción`, `por cada`, `si no`, `estructura`, `atender`, `prueba` y otras.

No hace falta instalar nada más: trae eterNova adentro. Para crear ejecutables, sí: `npm install -g eternova` y [Rust](https://rustup.rs).

Si preferís dar formato a mano, poné esto en tu configuración:

```json
"[nova]": { "editor.formatOnSave": false }
```
