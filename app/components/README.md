# Local tool, file and image components

## TransformToolLayout

`tools/TransformToolLayout.vue` is a reusable Input → Transform → Output workspace.
Import it explicitly as `TransformToolLayout`. Required props: `inputLabel`,
`outputLabel`; `status` defaults to `idle` (`idle | ready | processing | success`).
Optional `animateReady = true` suppresses the ready entry sweep when false,
allowing callers to return to ready after cancellation/error without replaying it.
Slots: `input`, `input-meta`, `output`, `output-meta`, `controls`. No events.

It owns equal panes, fixed preview surfaces, metadata spacing, the decorative
CSS arrow, responsive stacking and controls placement. Preview slot content
should fill its surface; callers own content, actions and busy/error semantics.
Labels use instance-unique heading IDs. Page headers and page width stay outside.
Compress Image is the integration example; no processing or media APIs are used.

Nuxt auto-imports the file and image components as `FilePicker`, `ImageLoader` and `ImagePreviewer`.

## FilePicker

```vue
<FilePicker accept="image/*,.heic" :max-file-size="20 * 1024 * 1024" @select="handleFiles" @invalid="handleInvalid" />
```

| Prop | Default | Meaning |
| --- | --- | --- |
| `accept` | `''` | Comma-separated extensions, exact MIME types or MIME wildcards. |
| `multiple` | `false` | Allow more than one file. |
| `disabled` | `false` | Block choose, drop and paste. |
| `maxFiles` | unset | Maximum files per selection; single mode always caps at one. |
| `maxFileSize` | unset | Maximum bytes per file, inclusive. |
| `localOnly` | `true` | Show “Stays on your device”; set false if the parent sends files elsewhere. |
| `paste` | `false` | Accept clipboard files only while focus is within this picker. No global listener. |
| `primaryText` | unset | Tool-specific idle prompt; drag and accepted messages still follow the picker state. |

`select` emits the original `File[]` immediately. `invalid` emits
`{ code: 'type' | 'size' | 'count', message: string, files: File[] }`.
Each batch is accepted or rejected as a whole, with count, type, then size checked.
An empty/cancelled selection does nothing. The native input resets before emission
so the same file can be selected again. There are no slots.

Validation checks browser-supplied names, MIME types and byte sizes only. It does
not read contents or infer MIME types from extensions: include extension tokens
when an OS may omit the MIME type. Files are never read, decoded or sent anywhere.
The parent owns subsequent processing and must keep `localOnly` truthful.

Idle, hover, keyboard focus, drag-active, invalid, accepted and disabled states are
local UI feedback. Accepted feedback lasts 300ms and never delays `select`.

## ImageLoader

```vue
<ImageLoader :src="previewUrl" alt="Preview" fit="contain" aspect-ratio="16 / 9" />
```

Props: required `src: string`; `alt = ''`; `fit = 'contain'` (`contain | cover`);
optional `aspectRatio: string | number`; `loading = 'eager'` (`eager | lazy`).
There are no custom events or slots. Use `alt=""` for decorative images.

Native load is followed by `decode()` when supported. A usable native image can
still display when decode rejects. Cached images follow the same path; source
generations, element identity and source attributes prevent stale completion.

- Ambient starts after 140ms; preparing text appears after 800ms.
- Fast images fade for 120ms, without a minimum loading duration.
- Materialization takes 450ms, with 12px blur (6px on mobile) and scale 1.01 → 1.
- Three radial light layers drift over 9 / 11 / 13 seconds. They pause during
  reveal, crossfade out and are removed afterward.
- Reduced motion uses a 120ms fade with no drift, blur or scale animation.
- Empty source is idle; errors stop effects and preserve the container.

Provide an aspect ratio to reserve space, or give the parent a definite height.
Without either, the component reserves 12rem. The final image has no filter,
transform, ambient layer or color treatment.

The components do not import each other. A parent can create an object URL from
the selected file, pass it as `src`, then revoke it on replacement and unmount.
**ImageLoader never creates or revokes object URLs.** Ordinary URL sources use
the browser's native image request; there is no separate fetch/API layer.

## ImagePreviewer

```vue
<ImagePreviewer v-model:open="previewOpen" v-model:index="previewIndex" :items="previewItems">
  <template #actions="{ item, index }">
    <!-- The parent owns the action and its accessible label. -->
    <button aria-label="Save image" @click.stop="saveImage(item, index)">Save</button>
  </template>
</ImagePreviewer>
```

Import `PreviewImage` from `~/components/image/types`:

```ts
interface PreviewImage {
  id?: string | number
  src: string
  alt?: string
  label?: string
  meta?: string
}
```

| Prop/model | Default | Meaning |
| --- | --- | --- |
| `open` | `false` | Fullscreen visibility; supports `v-model:open`. |
| `items` | required | Display-only image sources supplied by the caller. |
| `index` | `0` | Active zero-based index; supports `v-model:index` or internal state. |
| `closeOnBackdrop` | `true` | Close when clicking outside the rendered image/controls. |
| `loop` | `false` | Opt into wrapping at the first/last image. |

Events: `update:open(boolean)`, `update:index(number)`, `close()` and
`change(item: PreviewImage, index: number)`. `change` reports the active image on
open and navigation; `close` also covers caller-driven closes. The `actions`
slot receives `{ item, index }`. No download, editing or processing is built in.

Fullscreen images reuse ImageLoader and fit entirely within the available
viewport. Labels/meta form an optional info pill. Single images have no arrows.
Previous/Next and Left/Right respect boundaries unless `loop` is enabled. Escape,
Close and the backdrop dismiss the preview. Invalid indices clamp to the current
collection; an empty collection closes it.

Nuxt UI's existing UModal/Reka supplies the portal, dialog, focus trap and shared,
reference-counted body scroll lock. Focus enters Close and returns to the prior
connected element after the leave animation. Callers opening from pointer events
should focus their trigger before setting `open` (WebKit does not focus buttons
on click). Arrow listeners exist only while open and clean up on close/unmount;
inputs inside business actions retain their own arrow-key handling.

`assets/css/overlays.css` shares the Dock/Command Search blur, dim, easing and
layer tokens. Preview uses a darker neutral variant above the Dock/launcher.
Reka Presence waits for the 260ms leave animation before unmounting. Reduced
motion uses a 120ms fade; mobile controls have 44px touch targets and navigation
below the image.

**ImagePreviewer never creates or revokes object URLs.** The caller owns source
lifetime, closes the viewer before releasing results, and supplies business
actions. Video Frame Extractor passes its existing frame URLs and uses the same
native download links/filenames in the grid and actions slot.

## Verification

Run `pnpm test:components` for actual Vue component rendering, event, timer,
decode-race, cache, error, preview navigation/boundaries, empty collections,
keyboard cleanup, slots and SSR checks using Node's built-in test runner.
Native keyboard behavior, responsive layout and visual effects additionally
require browser checks. No production demo route or navigation entry is added.
