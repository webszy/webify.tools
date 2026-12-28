// Canvas area is charged once per animation frame, including for subframes.
export const PNGDEER_MAX_BYTES = 10 * 1024 * 1024
export const PNGDEER_MAX_PIXELS = 4_000_000
export const PNGDEER_MAX_SIDE = 8192
export const pngdeerJpeg = { precision: 8, components: [1, 3] as const } as const
