# Shopify Product Add Automation — motion film

60-second, 1920×1080 Quantanite film. Scenes are React files, so copy, timing, and colors can be edited in Composer and rendered again.

| Edit | File |
|---|---|
| Words and the demo URL | `src/copy.ts` |
| Colors and scene lengths | `src/theme.ts` |
| A single scene | `src/scenes/` |
| Logo | `public/quantanite-logo.png` |

```bash
cd motion
npm install
npm run render
```

The file is written to `out/shopify-product-add.mp4`.

Open `player/index.html` through a local server. When the film ends, **Register** stays on screen and opens https://shopifyproadd.onrender.com/register.
