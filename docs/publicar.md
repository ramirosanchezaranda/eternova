# Publicar una web

Cómo dejar en internet una web hecha en eterNova: siempre prendida, con tu dominio y con HTTPS. Sirve cualquier computadora con Linux que no se apague: una de tu casa o un servidor alquilado.

> Comprobado en Ubuntu 24.04: crear el ejecutable, instalarlo, los datos, la versión nueva y el contenedor. Falta comprobar lo que necesita un servidor de verdad: que se prenda con la computadora, el dominio y el HTTPS.

En los ejemplos, el programa es `web.nova` y la web se llama `mi-web`. Cambialos por los tuyos.

## 1. Mostrarla un rato

Para que alguien la vea hoy no hace falta nada de lo que sigue. Con la web andando en tu computadora, [cloudflared](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) le da una dirección pública:

```bash
cloudflared tunnel --url http://localhost:3000
```

Dura mientras el comando esté abierto, y no pide cuenta ni dominio.

## 2. Crear el ejecutable

En la computadora con Linux, con eterNova y [Rust](https://rustup.rs) instalados:

```bash
eternova compilar web.nova
```

Deja un archivo `web`. Eso y la carpeta que publiques, si hay una, es todo lo que la web necesita. Un ejecutable hecho en Windows no anda en Linux: hay que crearlo ahí.

## 3. Instalarla

```bash
sudo useradd --system --home-dir /srv/mi-web --shell /usr/sbin/nologin mi-web
sudo install -d -o mi-web -g mi-web -m 750 /srv/mi-web
sudo cp -r publico /srv/mi-web/
sudo install web /usr/local/bin/mi-web
```

El programa queda en `/usr/local/bin`, y todo lo suyo en `/srv/mi-web`: la carpeta `publico` y los datos que guarde. Corre con un usuario propio, que no puede tocar nada más, y nadie más puede leer esa carpeta.

## 4. Dejarla siempre prendida

Creá el archivo `/etc/systemd/system/mi-web.service`, por ejemplo con `sudo nano`:

```ini
[Unit]
Description=Mi web
After=network.target

[Service]
ExecStart=/usr/local/bin/mi-web
WorkingDirectory=/srv/mi-web
User=mi-web
Restart=always
RestartSec=2
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/srv/mi-web

[Install]
WantedBy=multi-user.target
```

Prendela, y que se prenda sola cada vez que arranque la computadora:

```bash
sudo systemctl enable --now mi-web
```

| Para | Comando |
|---|---|
| Ver si contesta | `curl -i http://localhost:3000` |
| Ver lo que muestra, errores incluidos | `journalctl -u mi-web -f` |
| Reiniciarla | `sudo systemctl restart mi-web` |

Si el programa lee algo con `variable("CLAVE")`, va en `[Service]`, en una línea como `Environment="CLAVE=abc123"`.

Un servidor suele tener la hora de Londres. Si el programa usa `hoy()` o `momento_actual()`, la de Argentina se pone con `Environment="TZ=America/Argentina/Buenos_Aires"`.

## 5. Ponerle dominio y HTTPS

1. En la web donde compraste el dominio, creá un registro `A` que apunte a la dirección pública de la computadora.
2. Si está en tu casa, abrí los puertos 80 y 443 en el router, hacia esa computadora.
3. [Instalá Caddy](https://caddyserver.com/docs/install), que consigue y renueva los certificados solo.
4. Reemplazá lo que tenga `/etc/caddy/Caddyfile` por esto:

   ```text
   mi-web.com {
     reverse_proxy 127.0.0.1:3000
   }
   ```

5. Aplicalo con `sudo systemctl reload caddy` y entrá a `https://mi-web.com`.

El programa sigue escuchando solo adentro de la computadora: desde afuera, todo pasa por Caddy. Él le dice al programa la dirección de cada visitante, así que `pedido.ip` es la correcta.

**Si no podés abrir puertos.** Muchos proveedores no dan una dirección propia en las conexiones de casa. En ese caso, en vez de los pasos 1 a 5 se usa un [túnel de Cloudflare](https://developers.cloudflare.com/tunnel/get-started/) con tu dominio, que apunte a `http://localhost:3000`.

## 6. Los datos

Lo que guarda la web queda en `/srv/mi-web`, en los archivos que nombra cada `guardado en`. Para hacer una copia:

```bash
sudo tar czf copia.tar.gz -C /srv mi-web
```

Se puede hacer con la web andando, porque cada archivo se reemplaza entero: nunca hay uno a medio escribir. Guardá la copia en otra computadora. Para volver a ella:

```bash
sudo systemctl stop mi-web
sudo tar xzf copia.tar.gz -C /srv
sudo systemctl start mi-web
```

## 7. Subir una versión nueva

```bash
eternova compilar web.nova
sudo install web /usr/local/bin/mi-web
sudo cp -r publico /srv/mi-web/
sudo systemctl restart mi-web
```

Los datos quedan como estaban. Si a una estructura guardada le agregaste un campo, dale un [valor por defecto](manual.md#20-guardar-datos): si no, la versión nueva no puede leer lo anterior y no arranca.

## 8. Con Docker

En vez de los pasos 3 a 5. El programa necesita dos cambios: que atienda a la red del contenedor, y que guarde los datos en una carpeta aparte.

```text
dato cuentas: diccionario de texto a texto = {} guardado en "datos/cuentas.json"
...
escuchar 3000 en "0.0.0.0"
```

Al lado del ejecutable van tres archivos. `Dockerfile`:

```dockerfile
FROM debian:stable-slim
RUN useradd --system mi-web && mkdir -p /srv/datos && chown mi-web: /srv/datos
COPY web /usr/local/bin/mi-web
COPY publico /srv/publico
WORKDIR /srv
USER mi-web
CMD ["mi-web"]
```

`compose.yaml`:

```yaml
services:
  web:
    build: .
    init: true
    restart: unless-stopped
    volumes:
      - datos:/srv/datos
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - certificados:/data
volumes:
  datos:
  certificados:
```

`Caddyfile`:

```text
mi-web.com {
  reverse_proxy web:3000
}
```

Y se prende con:

```bash
docker compose up -d --build
```

- `init: true` hace falta: sin eso, el contenedor tarda 10 segundos en cerrarse.
- El puerto 3000 no se publica a propósito: solo Caddy tiene que poder llegar a él.
- El mismo comando, después de compilar, sube una versión nueva sin tocar los datos.
