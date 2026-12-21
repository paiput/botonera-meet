# Botonera para Meet

Una botonera para Google Meet: tocás un botón y tu cámara pasa a ser un clip con su audio. Al terminar vuelven solos tu cámara y tu micrófono.

- Sitio: <https://botonera.lucaspiputto.com>
- Descarga: <https://github.com/paiput/botonera-meet/releases/latest/download/botonera-meet.zip>

## Qué hay en el repo

| Carpeta | Qué es |
|---|---|
| [`extension/`](extension/) | La extensión de Chrome. Sin paso de build: se carga descomprimida tal cual. |
| [`landing/`](landing/) | La página que explica qué hace y cómo instalarla. HTML, CSS y JS estáticos. |
| `scripts/pack.sh` | Arma el ZIP instalable de la extensión en `dist/`. |
| `.github/workflows/` | Publica el ZIP en el release `latest`. |

Cada carpeta tiene su propio README con el detalle.

## Qué pasa en cada push a `main`

- **Si cambió `extension/`**: GitHub Actions arma el ZIP y reemplaza el del release `latest`. El enlace de descarga no cambia.
- **Siempre**: Vercel vuelve a publicar `landing/`.
