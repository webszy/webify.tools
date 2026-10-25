import { optimize, type Config } from 'svgo/browser'
import { assertSvgPrecision, SvgOptimizeError, type SvgOptimizeOptions } from './measure'

/** Pure CPU work: this module is loaded by the dedicated browser Worker. */
export function optimizeSvgMarkup(markup: string, options: SvgOptimizeOptions): string {
  assertSvgPrecision(options.precision)
  const preserve = options.precision === 'preserve'
  const config: Config = {
    multipass: options.multipass,
    ...(preserve ? {} : { floatPrecision: options.precision as number }),
    plugins: [
      {
        name: 'preset-default',
        params: {
          overrides: {
            removeComments: options.removeComments ? {} : false,
            removeMetadata: options.removeMetadata ? null : false,
            removeEditorsNSData: options.removeMetadata ? {} : false,
            removeDesc: false,
            removeUnknownsAndDefaults: { unknownAttrs: false },
            // Keep original geometry by default, including tiny viewBoxes and
            // coordinates made visible by transforms. Rounding is opt-in.
            ...(preserve ? {
              cleanupNumericValues: false,
              convertShapeToPath: false,
              convertPathData: false,
              convertTransform: false,
            } : {}),
          },
        },
      },
      'removeScripts',
    ],
  }
  try {
    const code = optimize(markup, config).data
    if (!code.trim()) throw new SvgOptimizeError('optimize-failed')
    return code
  }
  catch {
    throw new SvgOptimizeError('optimize-failed')
  }
}
