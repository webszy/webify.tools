# Sprite Normal Map Generator

The canonical English route is `/en/image-tools/sprite-normal-map-generator`. The tool appears in the Image category, site search, and the localized sitemap. The same locale catalogs supply the page copy, tool facts, and generated AI documentation.

## Rebuilding the shipped engine

Webify builds [Sprite Fusion Sprite Normals](https://github.com/Hugo-Dz/spritefusion-sprite-normals/tree/d14b06726cabab09c68a403ce2e684a52efbfe4c) at commit `d14b06726cabab09c68a403ce2e684a52efbfe4c` with its locked dependencies and no source patches. The shipped binaries used Rust 1.97.1. The upstream manifest requires Rust 1.85 or later. Install the `wasm32-unknown-unknown` Rust target and the official `wasm-bindgen` CLI version 0.2.126. From the pinned upstream checkout run:

```sh
cargo build --release --target wasm32-unknown-unknown --no-default-features --locked
wasm-bindgen target/wasm32-unknown-unknown/release/spritefusion_sprite_normals.wasm \
  --target web --no-typescript --out-dir pkg
```

Copy the generated `.js` and `_bg.wasm` to `public/wasm/sprite-normals/d14b067/`. This directory retains the upstream MIT license and the linked libraries' notices. The site's existing Nuxt/Cloudflare public-asset pipeline publishes the files to the same origin. The module resolves the WASM binary beside its JS file. For an engine upgrade, use a new commit-derived directory and update the Worker, tests, and notices together.

| Shipped file | SHA-256 |
| --- | --- |
| `spritefusion_sprite_normals.js` | `202deb51f69cccb3520842086662d61e6cf542ff088888647c44797be0b07bfb` |
| `spritefusion_sprite_normals_bg.wasm` | `29e7e22703ac98a88a2d79dd90aeafa5b7bca6d75f79a960eb9ba0638ea3ab28` |

## Generation and preview

| Setting | WASM key | Default | Range |
| --- | --- | --- | --- |
| Normal Strength | `strength` | 1.5 | 0–8 |
| Detail Strength | `detail` | 6 | 0–8 |
| Detail Smoothing | `smoothing` | 0.6 | 0.6–8 px |
| Shape Strength | `volume` | 1.15 | 0–8 |
| Normal Format | `directx` | `false` (OpenGL) | `false` / `true` |
| Sheet Mode | `frame_width`, `frame_height` | omitted | Positive integer divisors of the corresponding image dimensions |

The Worker checks the PNG structure and CRCs, rejects animation, and checks the 64 MiB limit and the 4,194,304-pixel budget including upstream padding. The browser verifies that the source image decodes before showing the workspace. Each file's Worker retains the encoded input and lazily initializes the WASM module once. The page debounces settings by 250 ms, runs only one generation at a time, and discards stale results. A failed update leaves the last valid result available. Replacement, removal and navigation terminate the Worker and free preview URLs. Temporary download URLs expire after giving the browser time to start the download.

With a frame size, the upstream generator processes each grid cell independently and preserves row-major order and atlas dimensions. Atlas PNGs and JSON downloads use the returned bytes and metadata directly. The JSON includes `width`, `height` and a nested `animation` record with frame dimensions, column and frame counts, and rational millisecond delays (100 ms by default for PNG cells).

The lighting preview uses nearest-neighbor WebGL2 textures and ambient plus Lambert diffuse lighting. The shader linearizes color once and samples normal channels as raw data. It corrects the Y direction for DirectX. Pointer and keyboard movement update the shader uniforms. Replacing the result uploads just the normal texture. The preview and its checkerboard are separate from the PNG export.

## Retest

1. Run `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test:unit`, and `pnpm test:sprite-normals`.
2. Run `pnpm dev` and open the tool in Chrome when browser testing is requested. Test a transparent 16×16 sprite, detailed 32×32 and 64×64 sprites, a solid sprite, an entirely transparent PNG, a sprite sheet, a large PNG, an APNG and a corrupt PNG. Verify upload by click and drop, replacement, the same file twice, removal, and recovery after an error.
3. Drag each slider and check the new PNG. Toggle DirectX and verify the change is confined to Y and that the preview direction stays consistent. Test drag, touch, arrow keys, light intensity and reset. Verify light changes leave the exported PNG bytes unchanged. Check fit and 100%, 200% and 400% preview scales. Disable WebGL2 and verify the static previews and downloads still work.
4. Enter frame dimensions that divide the image and then ones that do not. Verify that valid settings produce matching normal and color atlases with the original dimensions, transparency and row-major order, plus the expected frame JSON. Confirm that an invalid grid stays actionable and leaves the previous valid map available.
5. Check every locale (`en`, `zh-cn`, `zh-tw`, `ja`, `es`) at 1440px, 768px, 390px and 320px. Check long file names, console errors, and requests. Only same-origin code assets should be fetched by the processing flow.
6. With dev running, run `pnpm check:seo`, `pnpm check:geo`, `pnpm check:llms`, and `pnpm test:llms`. Verify HTTP 200 on `/sitemap.xml`, `/llms.txt` and `/llms-full.txt`, and check the five canonical URLs and the source for SSR title, H1, facts, FAQ, hreflang, and JSON-LD.
