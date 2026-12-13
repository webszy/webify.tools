import { fill, lookup, type TranslateVars } from './translate'

type Translator = (path: string, vars?: TranslateVars) => string

const exact: Record<string, string> = {
  'Unable to read this image.': 'errors.unableReadImage',
  'Unable to read this image metadata.': 'errors.unableReadImageMetadata',
  'Unable to read image metadata.': 'errors.unableReadMetadata',
  'Unable to export this image.': 'errors.unableExportImage',
  'Unable to process this image.': 'errors.unableProcessImage',
  'Unable to crop this image.': 'errors.unableCropImage',
  'The crop area is invalid.': 'errors.invalidCrop',
  'Unable to download this image. Try again.': 'errors.unableDownloadImage',
  'Unable to compress this image.': 'errors.unableCompressImage',
  'Unable to compress this PNG.': 'errors.unableCompressPng',
  'Enter a target size greater than zero.': 'errors.targetInvalid',
  'Enter a target size of at least 1 KB.': 'errors.targetTooSmall',
  'Enter a target size of 20 MB or less.': 'errors.targetTooLarge',
  'Animated images aren’t supported yet.': 'errors.animatedImages',
  'Animated PNG isn’t supported yet.': 'errors.animatedPng',
  'Animated WebP isn’t supported yet.': 'errors.animatedWebp',
  'Unsupported image format.': 'errors.unsupportedImage',
  'Unsupported image format. Choose a JPEG, WebP, or static PNG.': 'errors.unsupportedJpegWebpPng',
  'Unsupported image format. Choose a JPEG, PNG, or WebP.': 'errors.unsupportedJpegPngWebp',
  'Unsupported image format. Choose a PNG.': 'errors.unsupportedPng',
  'Unsupported image format. Choose a HEIC or HEIF image.': 'errors.unsupportedHeic',
  'Choose one image at a time.': 'errors.chooseOneImage',
  'Choose a static PNG.': 'errors.chooseStaticPng',
  'This image is empty. Choose another image.': 'errors.imageEmpty',
  'This image is too large for your browser to process.': 'errors.imageTooLarge',
  'This image is too large for your browser to process. Choose smaller dimensions.': 'errors.imageTooLargeDimensions',
  'Unable to encode this image. Try smaller dimensions.': 'errors.encodeFailed',
  'The selected output format is not supported by this browser.': 'errors.encodeUnsupported',
  'Image encoding timed out.': 'errors.encodeTimeout',
  'Width and height must be positive integers.': 'errors.positiveIntegers',
  'Width and height must be positive whole numbers.': 'errors.positiveWholeNumbers',
  'Width must be a positive whole number.': 'errors.positiveWidth',
  'Height must be a positive whole number.': 'errors.positiveHeight',
  'HEIC conversion requires browser Worker support.': 'errors.heicWorker',
  'Unable to prepare a preview of this HEIC image.': 'errors.heicPreview',
  'Unable to decode this HEIC image.': 'errors.heicDecode',
  'Processing cancelled': 'errors.processingCancelled',
  'Processing cancelled. Your original image is ready.': 'errors.processingCancelledReady',
  'Processing image…': 'errors.processingImage',
  'Already optimized. Download keeps the original image.': 'errors.alreadyOptimizedOriginal',
  'Done. Your download is ready.': 'errors.downloadReady',
  'Settings changed. Process again before downloading.': 'common.processAgain',
  'Preparing image…': 'errors.preparingImage',
  'Compressing image…': 'errors.compressingImage',
  'Reading PNG…': 'errors.readingPng',
  'Preparing PNG optimizer…': 'errors.preparingPng',
  'Optimizing PNG…': 'errors.optimizingPng',
  'Done': 'errors.done',
  'This PDF is password-protected and isn’t supported yet.': 'errors.pdfPassword',
  'Unable to read this PDF.': 'errors.unableReadPdf',
  'Add at least one more PDF.': 'errors.addAnotherPdf',
  'Unable to merge these PDFs.': 'errors.unableMerge',
  'Unable to split this PDF.': 'errors.unableSplit',
  'Page ranges overlap.': 'errors.rangesOverlap',
  'Enter a page range.': 'errors.enterRange',
  'Enter a valid page range.': 'errors.enterValidRange',
  'PDF processing isn’t supported by this browser.': 'errors.pdfUnsupported',
  'OffscreenCanvas export is unavailable.': 'errors.canvasUnavailable',
  'Unable to read the video duration. Try another video.': 'errors.videoDuration',
  'Unable to read the video duration or dimensions. Try another video.': 'errors.videoDurationDimensions',
  'This video is empty. Choose another video.': 'errors.videoEmpty',
  'Choose an interval of at least 0.1 seconds.': 'errors.intervalMinimum',
  'This setting would create more than 100 frames. Choose a larger interval.': 'errors.tooManyFrames',
  'Choose a whole number of frames from 1 to 100.': 'errors.frameCountRange',
  'Unable to save this frame.': 'errors.unableSaveFrame',
  'Unable to prepare this frame.': 'errors.unablePrepareFrame',
  'Unable to prepare the ZIP. Try again.': 'errors.unableZip',
  'Reading PDF…': 'errors.readingPdf',
  'Reading PDFs…': 'errors.readingPdfs',
  'Combining pages…': 'errors.combiningPages',
  'Saving PDF…': 'errors.savingPdf',
  'Creating files…': 'errors.creatingFiles',
  'Saving PDFs…': 'errors.savingPdfs',
  'Enter a rectangle inside the image.': 'errors.rectangle',
  'Compression cancelled. Your original image is ready.': 'errors.compressionCancelledReady',
  'Unable to read this PNG.': 'errors.unableReadPng',
  'Check your settings.': 'errors.checkSettings',
  'Unable to extract frames from this video. Try again or choose another video.': 'errors.unableExtractFrames',
  'Preparing video…': 'errors.preparingVideo',
  'Applying redactions…': 'errors.applyingRedactions',
  'Encoding image…': 'errors.encodingImage',
  'Unsupported file type. Choose a PDF, DOC, DOCX, TXT, or Markdown file.': 'errors.unsupportedFileType',
  'This file is too large to read in your browser.': 'errors.fileTooLarge',
  'This file is empty.': 'errors.fileEmpty',
  'Unable to read this file.': 'errors.fileReadFailed',
  'No extractable text found. This PDF may be scanned or image-based.': 'errors.pdfNoText',
  'No extractable text found in this document.': 'errors.documentNoText',
  'Unable to read this DOC file. It may be damaged.': 'errors.docUnreadable',
  'Unable to read this DOCX file. It may be damaged.': 'errors.docxUnreadable',
  'This DOC file is password-protected and isn’t supported yet.': 'errors.docPassword',
  'This DOCX file is password-protected and isn’t supported yet.': 'errors.docxPassword',
  'The file contents do not match its extension, so the preview was blocked.': 'errors.viewerTypeMismatch',
  'We couldn’t safely preview this file.': 'errors.viewerUnsafe',
  'This document has no previewable content.': 'errors.viewerNoContent',
  'Unsupported file type': 'components.filePicker.unsupportedType',
  'This file is too large': 'components.filePicker.tooLarge',
  'Too many files': 'components.filePicker.tooMany',
}

/** Translate a known processor or picker message. Unknown text is returned unchanged. */
export function localizeKnownMessage(message: string, translate: Translator): string {
  const key = exact[message]
  if (key) {
    const translated = translate(key)
    return translated || message
  }
  const compression = /^(JPEG|WebP|PNG) compression isn’t supported by this browser\.$/.exec(message)
  if (compression?.[1]) return translate('errors.compressionUnsupported', { format: compression[1] })
  const outside = /^Page (\d+) is outside this (\d+)-page PDF\.?$/.exec(message)
  if (outside?.[1] && outside[2]) return translate('errors.pageOutside', { page: outside[1], total: outside[2] })
  const range = /^Page range (\d+)-(\d+) is invalid\.$/.exec(message)
  if (range?.[1] && range[2]) return translate('errors.rangeInvalid', { start: range[1], end: range[2] })
  const frame = /^Extracting frame (\d+) of (\d+)$/.exec(message)
  if (frame?.[1] && frame[2]) return translate('errors.extractingFrame', { current: frame[1], total: frame[2] })
  return message
}

export function messageFromCatalog(catalog: unknown, path: string, vars?: TranslateVars): string {
  const value = lookup(catalog, path)
  return typeof value === 'string' ? fill(value, vars) : ''
}
