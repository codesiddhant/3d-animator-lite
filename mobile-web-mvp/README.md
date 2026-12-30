# Animator Lite — Mobile 3D Studio

An independent, touch-first 3D animation playground. It renders locally in the browser using Three.js and WebGL; no backend or scene upload is required.

## Features
- Responsive mobile-first workspace
- Four procedural 3D scene presets: ocean, cloudscape, rainstorm, orbit
- Touch drag to orbit, pinch to zoom, mouse wheel zoom
- Play/pause, motion speed and lighting controls
- Prompt-to-preset keyword routing (not AI text-to-3D)
- Export current preview as PNG and full-screen mode

## Run locally
Requires Node.js 18+.

```bash
cd mobile-web-mvp
npm install
npm run dev
```

Open the Vite network URL on your phone. For local phone testing, connect both devices to the same Wi-Fi.

## Production build
```bash
npm run build
npm run preview
```
The static site is generated in `dist/`.

## Limitations
- Rendering performance depends on the phone GPU and WebGL support.
- Prompt input currently maps keywords to one of four procedural scenes; it does not generate arbitrary 3D geometry.
- PNG still export is included; MP4/video export is not.
