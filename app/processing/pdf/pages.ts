import type { PDFArray, PDFDocument, PDFObject, PDFPage, PDFRef } from 'pdf-lib'
import { checkpoint, type PdfTaskContext } from './info'

interface InternalLink {
  annotationIndex: number
  key: 'Dest' | 'A'
  destination?: PDFArray
}

/** Copy a batch with shared resources and links to the actual output pages. */
export async function copyPdfPages(source: PDFDocument, output: PDFDocument, indices: number[], context: PdfTaskContext = {}): Promise<PDFPage[]> {
  checkpoint(context)
  const { PDFArray, PDFDict, PDFHexString, PDFName, PDFNumber, PDFObjectCopier, PDFRef, PDFString } = await import('pdf-lib')
  checkpoint(context)
  const destKey = PDFName.of('Dest')
  const actionKey = PDFName.of('A')
  const targetKey = PDFName.of('D')
  const pageKey = PDFName.of('P')
  const namesKey = PDFName.of('Names')
  const destsKey = PDFName.of('Dests')
  const namedDestinations = new Map<string, PDFObject>()
  const legacyDests = source.catalog.lookup(destsKey)
  if (legacyDests instanceof PDFDict) {
    for (const [name, value] of legacyDests.entries()) namedDestinations.set(name.decodeText(), value)
  }
  const names = source.catalog.lookup(namesKey)
  const nameTree = names instanceof PDFDict ? names.lookup(destsKey) : undefined
  const pending = nameTree instanceof PDFDict ? [nameTree] : []
  const visited = new Set<PDFObject>()
  while (pending.length) {
    checkpoint(context)
    const node = pending.pop()!
    if (visited.has(node)) continue
    visited.add(node)
    const entries = node.lookup(namesKey)
    if (entries instanceof PDFArray) {
      for (let index = 0; index + 1 < entries.size(); index += 2) {
        const name = entries.lookup(index)
        if (name instanceof PDFString || name instanceof PDFHexString) namedDestinations.set(name.decodeText(), entries.get(index + 1))
      }
    }
    const kids = node.lookup(PDFName.of('Kids'))
    if (kids instanceof PDFArray) {
      for (let index = 0; index < kids.size(); index++) {
        const kid = kids.lookup(index)
        if (kid instanceof PDFDict) pending.push(kid)
      }
    }
  }

  function resolveDestination(value: PDFObject | undefined): PDFArray | undefined {
    const seen = new Set<PDFObject>()
    while (value && !seen.has(value)) {
      seen.add(value)
      value = source.context.lookup(value)
      if (value instanceof PDFArray) return value
      if (value instanceof PDFDict) value = value.get(targetKey)
      else if (value instanceof PDFName || value instanceof PDFString || value instanceof PDFHexString) value = namedDestinations.get(value.decodeText())
      else return undefined
    }
  }

  const originalAnnotations = new Map<PDFPage, PDFObject>()
  const links: InternalLink[][] = []
  try {
    // Detach destinations before copying: following them would copy orphan pages,
    // including pages excluded from a split. Restore the source for later groups.
    for (const index of indices) {
      checkpoint(context)
      const page = source.getPage(index)
      const annotations = page.node.Annots()
      const pageLinks: InternalLink[] = []
      links.push(pageLinks)
      if (!annotations) continue
      originalAnnotations.set(page, page.node.get(PDFName.Annots)!)
      const detached = annotations.clone()
      for (let annotationIndex = 0; annotationIndex < annotations.size(); annotationIndex++) {
        const original = annotations.lookup(annotationIndex)
        if (!(original instanceof PDFDict)) continue
        const annotation = original.clone()
        annotation.delete(pageKey)
        if (original.lookup(PDFName.of('Subtype')) === PDFName.of('Link')) {
          if (original.has(destKey)) {
            pageLinks.push({ annotationIndex, key: 'Dest', destination: resolveDestination(original.get(destKey)) })
            annotation.delete(destKey)
          }
          const action = original.lookup(actionKey)
          if (action instanceof PDFDict && action.lookup(PDFName.of('S')) === PDFName.of('GoTo')) {
            pageLinks.push({ annotationIndex, key: 'A', destination: resolveDestination(action.get(targetKey)) })
            const detachedAction = action.clone()
            detachedAction.delete(targetKey)
            annotation.set(actionKey, detachedAction)
          }
        }
        detached.set(annotationIndex, annotation)
      }
      page.node.set(PDFName.Annots, detached)
    }

    const pages = await output.copyPages(source, indices)
    checkpoint(context)
    const pageRefs = new Map<string, PDFRef>()
    for (const [index, page] of pages.entries()) pageRefs.set(source.getPage(indices[index]!).ref.toString(), page.ref)
    const copier = PDFObjectCopier.for(source.context, output.context)
    for (const [index, page] of pages.entries()) {
      checkpoint(context)
      const annotations = page.node.Annots()
      if (!annotations) continue
      for (let annotationIndex = 0; annotationIndex < annotations.size(); annotationIndex++) {
        const annotation = annotations.lookup(annotationIndex)
        if (annotation instanceof PDFDict) {
          annotation.set(pageKey, page.ref)
          if (!(annotations.get(annotationIndex) instanceof PDFRef)) annotations.set(annotationIndex, output.context.register(annotation))
        }
      }
      for (const link of links[index]!) {
        const annotation = annotations.lookup(link.annotationIndex)
        if (!(annotation instanceof PDFDict)) continue
        const originalTarget = link.destination?.get(0)
        const target = originalTarget instanceof PDFRef
          ? pageRefs.get(originalTarget.toString())
          : originalTarget instanceof PDFNumber ? pageRefs.get(source.getPages()[originalTarget.asNumber()]?.ref.toString() ?? '') : undefined
        if (!target || !link.destination) {
          annotation.delete(link.key === 'Dest' ? destKey : actionKey)
          continue
        }
        const destination = PDFArray.withContext(output.context)
        destination.push(target)
        for (let offset = 1; offset < link.destination.size(); offset++) destination.push(copier.copy(link.destination.get(offset)))
        if (link.key === 'Dest') annotation.set(destKey, destination)
        else {
          const action = annotation.lookup(actionKey)
          if (action instanceof PDFDict) action.set(targetKey, destination)
        }
      }
    }
    return pages
  }
  finally {
    for (const [page, annotations] of originalAnnotations) page.node.set(PDFName.Annots, annotations)
  }
}
