# Sistema de diseño

Los colores, las letras y las medidas de la [página de eterNova](https://eternova-leng.vercel.app/#diseno). Son variables de CSS y están en `:root`, en [`sitio/estilos.css`](../sitio/estilos.css). Una prueba (`tests/diseno.test.ts`) controla que esta guía, la página y los estilos digan lo mismo.

## La idea

Un planeta en el espacio. El fondo es negro, la luz va del violeta al naranja y el lima señala por dónde seguir. El símbolo es ese planeta con sus fases, que se abren y se cierran como los paréntesis del código.

## Colores

Los cinco primeros son la marca. Los demás acompañan.

| Color | Variable | Valor | Para qué |
|---|---|---|---|
| Negro | `--negro` | `#000000` | El fondo principal, y el texto sobre fondos claros |
| Niebla | `--niebla` | `#E9E8EC` | El fondo de las partes para leer |
| Violeta | `--violeta` | `#5C45D6` | El lenguaje y cómo funciona |
| Naranja | `--naranja` | `#FF6019` | La luz del planeta |
| Lima | `--lima` | `#D8FF45` | La marca, los botones principales y el foco |
| Blanco | `--blanco` | `#FFFFFF` | El texto sobre fondos oscuros, y los nombres en el código |
| Carbón | `--carbon` | `#17151D` | El editor y los paneles |
| Borde | `--borde` | `#3A3744` | Las líneas que separan |
| Contorno | `--contorno` | `#777283` | El borde de lo que se puede tocar |
| Lápiz | `--lapiz` | `#A5A1B2` | El texto secundario y los comentarios del código |
| Lavanda | `--lavanda` | `#B3A5FF` | Las palabras del lenguaje: el violeta, aclarado para leerse |
| Rosa | `--rosa` | `#ED6BB8` | El paso del violeta al naranja, solo en degradados |
| Durazno | `--durazno` | `#FFB185` | Los textos y números del código: el naranja, aclarado |
| Coral | `--coral` | `#FF8B80` | Los errores |

## Letras

**Host Grotesk** para todo lo que se lee y **Atkinson Hyperlegible Mono** para el código, porque distingue bien `0` de `O` y `1` de `l`. Las dos son libres y están en el sitio.

| Uso | Variable | Tamaño |
|---|---|---|
| Portada | `--t-portada` | de 60 a 208 px |
| Título | `--t-titulo` | de 40 a 88 px |
| Subtítulo | `--t-subtitulo` | 28 px |
| Bajada | `--t-bajada` | de 18 a 22 px |
| Cuerpo | `--t-cuerpo` | 18 px |
| Chico | `--t-chico` | 16 px, el mínimo |

## Medidas

| Uso | Variable | Tamaño |
|---|---|---|
| Margen a los lados | `--lado` | de 20 a 64 px |
| Aire entre secciones | `--aire` | de 64 a 144 px |
| Separación entre partes | `--separa` | de 32 a 56 px |
| Renglón del código | `--renglon` | 28 px |
| Esquina de láminas y paneles | `--radio` | 20 px |
| Esquina de lo que va adentro | `--radio-chico` | 8 px |
| Esquina de botones | `--pastilla` | 32 px |

## Criterios

- El lima se reserva para la marca y para lo que se puede accionar. Un botón principal por lugar.
- El degradado va siempre del violeta al naranja, pasando por el rosa.
- El texto de lectura supera un contraste de 4,5 a 1 con su fondo.
- El color nunca es la única señal: un error también se subraya y se explica.
- El movimiento se detiene si la persona lo pidió en su sistema.
