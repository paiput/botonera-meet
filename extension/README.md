# Botonera para Meet

Extensión de Chrome que agrega una botonera a Google Meet. Cada botón es configurable:

- **Clip**: reemplaza tu cámara por un video (con su audio), una imagen o solo un sonido. Mientras dura se silencia tu micrófono; al terminar vuelven solos tu cámara y tu micrófono.
- **Fondo**: pone una imagen o un video detrás tuyo.
- **Desenfoque**: desenfoca lo que hay detrás tuyo.

Todo corre local en tu navegador. Los archivos se guardan en el almacenamiento de la extensión y no salen de tu máquina.

## Instalar

1. Abrí `chrome://extensions` (sirve también en Brave, Edge y Arc).
2. Activá **Modo de desarrollador** (arriba a la derecha).
3. **Cargar descomprimida** → elegí esta carpeta (`extension/` si clonaste el repo).

No hay paso de build. Después de cambiar código, tocá el botón de recargar de la extensión y recargá la pestaña de Meet.

## Descarga

Cada push a `main` que toca la extensión arma el ZIP instalable y lo sube al release `latest` (ver `.github/workflows/publicar-descarga.yml` en la raíz del repo). El enlace no cambia:

```
https://github.com/paiput/botonera-meet/releases/latest/download/botonera-meet.zip
```

Para armar el mismo ZIP a mano, desde la raíz del repo: `./scripts/pack.sh` lo deja en `dist/`.

## Usar

1. Click en el ícono de la extensión para abrir la configuración y cargar botones.
2. Entrá a una reunión de Meet. Si la pestaña ya estaba abierta, recargala: la extensión tiene que estar activa antes de que Meet pida la cámara.
3. Usá el panel flotante **Botonera** (se puede arrastrar y minimizar) o los atajos.

Tocar un clip que está sonando lo corta. Tocar un fondo activo lo saca.

### Atajos

- **Por botón**: se graban en la configuración y funcionan con la pestaña de Meet en foco.
- **Globales**: en `chrome://extensions/shortcuts` podés asignar teclas a los primeros 8 botones (por orden) y a "Detener todo", y marcarlas como *Global* para dispararlas desde cualquier app.

## Cosas a saber

- **Cancelación de ruido de Meet**: está pensada para voz y puede filtrar música y efectos. Si el audio de un clip llega entrecortado, desactivala en Meet → Configuración → Audio.
- **Tu vista previa está espejada**: Meet te muestra tu propia cámara en espejo, así que el texto de un clip lo vas a ver al revés. Los demás lo ven bien.
- **Formatos**: MP4 (H.264/AAC) y WebM para video; MP3, WAV, M4A para audio; JPG, PNG, WebP para imágenes. Hasta 25 MB por archivo.
- **Efectos de Meet**: si usás un fondo de la botonera, apagá los fondos propios de Meet para no recortar dos veces.

## Cómo funciona

```
Meet ──getUserMedia──▶ src/shim.js (mundo de la página)
                          │  entrega el stream real y recibe el procesado
                          ▼
                       src/engine.js (mundo aislado de la extensión)
                          ├─ video: cada frame de la cámara se redibuja en un canvas
                          │         (cámara, clip, o cámara + fondo) y sale como pista nueva
                          └─ audio: micrófono + audio del clip mezclados con Web Audio
```

| Archivo | Rol |
|---|---|
| `src/shim.js` | Envuelve `getUserMedia` en la página y hace que la pista procesada se comporte como la del dispositivo real (etiqueta, settings, `stop()`). |
| `src/engine.js` | Pipelines de video y audio, estado de clip/fondo activos. |
| `src/segmenter.js` | Recorte de persona con MediaPipe; se carga recién al usar un fondo. |
| `src/panel.js` | Panel flotante sobre Meet. |
| `src/content.js` | Sincroniza la configuración y enruta atajos. |
| `src/store.js` | Lectura y escritura en `chrome.storage.local`, compartido con la página de opciones. |
| `src/background.js` | Abre la configuración y reenvía los atajos globales. |
| `options/` | Página de configuración. |
| `vendor/mediapipe/` | `@mediapipe/tasks-vision` 1.4.0 y el modelo `selfie_segmenter` (Apache 2.0). |
