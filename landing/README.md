# Landing de Botonera para Meet

Página estática que explica qué hace la extensión y cómo descargarla. No tiene paso de build.

## Verla

Abrí `index.html` en el navegador, o levantá un servidor local:

```sh
python3 -m http.server 8080
```

## Publicarla

Está en Vercel como proyecto `botonera-meet` (directorio raíz `landing/`), en <https://botonera.lucaspiputto.com>. Cada push a `main` la vuelve a publicar.

## Descarga

Los botones apuntan a un enlace fijo de GitHub:

```
https://github.com/paiput/botonera-meet/releases/latest/download/botonera-meet.zip
```

El workflow del repo regenera ese ZIP en cada push a `main` que toca `extension/`, así que la landing no necesita cambios cuando sale una versión nueva. La versión que muestra la página se lee de la API pública de GitHub al cargar; si no responde, queda la escrita en `index.html`.

## Archivos

| Archivo | Rol |
|---|---|
| `index.html` | Contenido de la página. |
| `styles.css` | Estilos. Los colores y tipografías están como variables al principio. |
| `main.js` | Demo interactiva: la cámara (ilustrada o real), los clips y fondos, el recorte de la silueta y la botonera flotante. |
| `assets/` | Íconos. |
| `assets/media/` | Clips y fondos de la demo (ver “Demo”). |

Recursos externos: las tipografías, los datos de la última versión (API de GitHub) y, solo si se prueba un fondo con la cámara, MediaPipe desde jsDelivr y su modelo desde Google.

## Demo

El hero tiene a la derecha un rectángulo que hace de tu cámara en Meet. Arranca con una ilustración; con “Probar con mi cámara” pasa a la cámara real, que se dibuja en un canvas espejado y no sale del navegador. La botonera flota sobre la página: se arrastra desde la cabecera, se minimiza y se minimiza sola cuando la cámara sale de la pantalla (mientras no la toques).

Los botones usan archivos reales de `assets/media/`, sacados de Wikimedia Commons y reducidos a 640×360 (H.264 + AAC) o JPG 1280×720:

| Botón | Archivo | Fuente | Licencia |
|---|---|---|---|
| Aplausos | `aplausos.mp4` | [Applaudissements à la Wikiconvention Francophone 2022](https://commons.wikimedia.org/wiki/File:Applaudissements_%C3%A0_la_Wikiconvention_Francophone_2022.webm), Habib M’henni | CC BY-SA 4.0 |
| Gato | `gato.mp4` | [Cat Jumpscare](https://commons.wikimedia.org/wiki/File:Cat_Jumpscare.webm), Panini! | CC0 |
| Ya vuelvo | `ya-vuelvo.jpg` | [Coffee Cup on Modern Table](https://commons.wikimedia.org/wiki/File:Coffee_Cup_on_Modern_Table.jpg), Genaro35 | CC0 |
| Playa | `playa.mp4` | [Beach in Carrascal](https://commons.wikimedia.org/wiki/File:Beach_in_Carrascal.webm), Wazzup Carl | CC BY-SA 4.0 |
| Espacio | `espacio.jpg` | [Earthrise](https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg), Bill Anders / NASA | Dominio público |

Los créditos también están en el pie de la página, como piden las licencias CC BY-SA. Los fondos con la cámara real recortan tu silueta con el mismo modelo que la extensión (`selfie_segmenter` de MediaPipe), que se descarga la primera vez que hace falta.

## Estilo

Imita a [paisanos.io](https://paisanos.io): fondo `#fafafa`, tinta negra, Söhne para el texto y Exposure para la marca “(Botonera)”, radios de 2px (8px en mobile), texto secundario por opacidad y vidrio esmerilado en la barra de descarga.

Söhne (Klim) y Exposure (205TF) son fuentes comerciales y no están en el repo: se piden a `www.paisanos.io/_next/static/immutable/media/`, que las sirve con CORS abierto. Si paisanos.io cambia esos archivos, la página cae a Helvetica y Georgia, igual que el sitio original. Las mismas URLs están en `extension/options/options.css` y `extension/src/panel.js`.
