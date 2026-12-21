// Person segmentation for backgrounds, loaded only when a background is first
// used (the WASM runtime is ~15 MB).
(() => {
  'use strict';

  const B = (globalThis.Botonera ??= {});
  const BASE = chrome.runtime.getURL('vendor/mediapipe/');

  // Confidence below LOW is background, above HIGH is person; in between is
  // the soft edge.
  const LOW = 0.35;
  const HIGH = 0.7;

  let segmenter = null;
  let loading = null;
  let maskCanvas = null;
  let maskCtx = null;
  let maskImage = null;
  let lastTimestamp = 0;
  let failures = 0;

  const api = (B.segmenter = {
    state: 'idle', // idle | loading | ready | error
    error: null,
    load,
    run,
  });

  function load() {
    if (loading) return loading;
    api.state = 'loading';
    loading = (async () => {
      const [vision, loader] = await Promise.all([
        import(BASE + 'vision_bundle.mjs'),
        import(BASE + 'vision_wasm_module_internal.js'),
      ]);
      const create = (delegate) => {
        // The library consumes self.ModuleFactory on every create call. Setting
        // it here (instead of passing a loader URL) keeps it from injecting a
        // <script> tag, which would run in the page's world rather than ours.
        self.ModuleFactory = loader.default;
        return vision.ImageSegmenter.createFromOptions(
          { wasmBinaryPath: BASE + 'vision_wasm_module_internal.wasm' },
          {
            baseOptions: { modelAssetPath: BASE + 'selfie_segmenter.tflite', delegate },
            runningMode: 'VIDEO',
            outputConfidenceMasks: true,
            outputCategoryMask: false,
          },
        );
      };
      try {
        segmenter = await create('GPU');
      } catch (err) {
        console.warn('[Botonera] segmentación por GPU no disponible, se usa CPU', err);
        segmenter = await create('CPU');
      }
      api.state = 'ready';
    })().catch((err) => {
      api.state = 'error';
      api.error = err;
      console.error('[Botonera] no se pudo cargar la segmentación', err);
    });
    return loading;
  }

  function writeMask(mask) {
    const { width, height } = mask;
    if (!maskCanvas || maskCanvas.width !== width || maskCanvas.height !== height) {
      maskCanvas = new OffscreenCanvas(width, height);
      maskCtx = maskCanvas.getContext('2d');
      maskImage = maskCtx.createImageData(width, height);
    }
    const confidence = mask.getAsFloat32Array();
    const pixels = maskImage.data;
    const scale = 255 / (HIGH - LOW);
    for (let i = 0, p = 3; i < confidence.length; i++, p += 4) {
      const alpha = (confidence[i] - LOW) * scale;
      pixels[p] = alpha < 0 ? 0 : alpha > 255 ? 255 : alpha;
    }
    maskCtx.putImageData(maskImage, 0, 0);
  }

  // Returns a canvas whose alpha channel is the person mask for `source`, or
  // null while the model isn't usable.
  function run(source) {
    if (api.state !== 'ready') return null;
    // The model requires strictly increasing timestamps.
    lastTimestamp = Math.max(lastTimestamp + 1, Math.round(performance.now()));
    try {
      segmenter.segmentForVideo(source, lastTimestamp, (result) => {
        const masks = result.confidenceMasks;
        if (masks && masks.length) writeMask(masks[masks.length - 1]);
      });
      failures = 0;
    } catch (err) {
      if (++failures >= 30) {
        api.state = 'error';
        api.error = err;
        console.error('[Botonera] la segmentación falló repetidamente y se desactivó', err);
      }
      return null;
    }
    return maskCanvas;
  }
})();
