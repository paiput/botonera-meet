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
| `main.js` | Demo interactiva del hero: dibuja los clips en un canvas y sintetiza los sonidos, sin archivos de medios. |
| `assets/` | Íconos. |

Recursos externos: las tipografías (Archivo y Chivo Mono) desde Google Fonts y los datos de la última versión desde la API de GitHub.
