/** Valid, generated documents shared by the engine and browser acceptance tests. */
import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, StandardFonts, degrees } from 'pdf-lib'
import { zipSync, unzipSync } from 'fflate'
import { encode } from 'fast-png'
import * as XLSX from 'xlsx'

export const fixtureSecret = 'fictional-metadata-owner-9cf807'
export const fixtureText = 'Visible document content 42'
export const fixturePng = encode({ width: 2, height: 1, channels: 4, data: new Uint8Array([255, 0, 0, 255, 0, 0, 255, 255]) })
export const fixtureRdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
export const fixtureXmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="${fixtureSecret}">
  <r:RDF xmlns:r="${fixtureRdf}"><r:Description r:about=""
    xmlns:d="http://purl.org/dc/elements/1.1/" xmlns:p="http://ns.adobe.com/pdf/1.3/"
    xmlns:m="http://ns.adobe.com/xap/1.0/" p:Producer="${fixtureSecret}" m:CreatorTool="${fixtureSecret}"
    m:CreateDate="2020-01-01T00:00:00Z" m:ModifyDate="2021-01-01T00:00:00Z" m:MetadataDate="2022-01-01T00:00:00Z">
    <d:title><r:Alt><r:li xml:lang="x-default">${fixtureSecret}</r:li></r:Alt></d:title>
    <d:creator><r:Seq><r:li>${fixtureSecret}</r:li></r:Seq></d:creator>
    <d:description>${fixtureSecret}</d:description><p:Keywords>${fixtureSecret}</p:Keywords>
  </r:Description></r:RDF></x:xmpmeta>`

export async function fixturePdf(options: { xmp?: string | false, signed?: boolean, encrypted?: boolean } = {}): Promise<Uint8Array> {
  const document = await PDFDocument.create({ updateMetadata: false })
  const font = await document.embedFont(StandardFonts.Helvetica)
  const first = document.addPage([612, 792])
  first.drawText(fixtureText, { x: 50, y: 700, font, size: 14 })
  first.drawImage(await document.embedPng(fixturePng), { x: 50, y: 600, width: 80, height: 80 })
  const second = document.addPage([400, 300])
  second.setRotation(degrees(90))
  second.drawText('Second page', { x: 30, y: 100, font })
  document.setTitle(fixtureSecret)
  document.setAuthor(fixtureSecret)
  document.setSubject(fixtureSecret)
  document.setKeywords([fixtureSecret])
  document.setCreator(fixtureSecret)
  document.setProducer(fixtureSecret)
  document.setCreationDate(new Date('2020-01-01T00:00:00Z'))
  document.setModificationDate(new Date('2021-01-01T00:00:00Z'))
  const info = document.context.lookup(document.context.trailerInfo.Info)
  if (info instanceof PDFDict) {
    info.set(PDFName.of('CustomOwner'), PDFString.of(fixtureSecret))
    info.set(PDFName.of('Trapped'), PDFName.of('False'))
  }
  const text = options.xmp === undefined ? fixtureXmp : options.xmp
  if (text !== false) {
    document.catalog.set(PDFName.of('Metadata'), document.context.register(document.context.flateStream(text, { Type: 'Metadata', Subtype: 'XML' })))
  }
  const field = document.getForm().createTextField('visible-field')
  field.setText('Visible form value')
  field.addToPage(first, { x: 50, y: 500, width: 180, height: 24, font })
  document.getForm().updateFieldAppearances(font)
  const annotation = document.context.register(document.context.obj({
    Type: 'Annot', Subtype: 'Text', Rect: [50, 450, 80, 480],
    Contents: PDFString.of('Visible comment preserved'), T: PDFString.of('Comment author preserved'),
  }))
  first.node.addAnnot(annotation)
  document.context.trailerInfo.ID = document.context.obj([PDFHexString.of('1234567890abcdef'), PDFHexString.of('abcdef1234567890')])
  if (options.signed) {
    const signature = document.context.register(document.context.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3], Contents: PDFHexString.of('00') }))
    document.catalog.set(PDFName.of('Perms'), document.context.obj({ DocMDP: signature }))
  }
  if (options.encrypted) {
    // A real trailer encryption declaration exercises refusal before any attempt to modify data.
    document.context.trailerInfo.Encrypt = document.context.register(document.context.obj({
      Filter: 'Standard', V: 1, R: 2, O: PDFHexString.of('00'.repeat(32)), U: PDFHexString.of('00'.repeat(32)), P: -4,
    }))
  }
  return document.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false })
}

const CT = 'http://schemas.openxmlformats.org/package/2006/content-types'
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main'
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const propertyTypes = {
  'docProps/core.xml': 'application/vnd.openxmlformats-package.core-properties+xml',
  'docProps/app.xml': 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
  'docProps/custom.xml': 'application/vnd.openxmlformats-officedocument.custom-properties+xml',
}
const propertyRelations = `<Relationship Id="core" Type="${REL}/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="app" Type="${R}/extended-properties" Target="docProps/app.xml"/>
  <Relationship Id="custom" Type="${R}/custom-properties" Target="docProps/custom.xml"/>`

export function zipFixture(parts: Record<string, string | Uint8Array>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(parts).map(([path, value]) => [path, typeof value === 'string' ? new TextEncoder().encode(value) : value])),
    { level: 0, mtime: new Date('1980-01-01T12:00:00Z') })
}

export function changeFixture(bytes: Uint8Array, change: (parts: Record<string, Uint8Array>) => void): Uint8Array {
  const parts = unzipSync(bytes)
  change(parts)
  return zipFixture(parts)
}

function officeProperties(): Record<string, string> {
  return {
    'docProps/core.xml': `<c:coreProperties xmlns:c="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:d="http://purl.org/dc/elements/1.1/" xmlns:t="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
      <c:lastModifiedBy>${fixtureSecret}</c:lastModifiedBy><d:title>${fixtureSecret}</d:title><d:subject>${fixtureSecret}</d:subject><d:creator>${fixtureSecret}</d:creator>
      <d:description>${fixtureSecret}</d:description><c:keywords>${fixtureSecret}</c:keywords><c:revision>7</c:revision><c:category>${fixtureSecret}</c:category><c:contentStatus>${fixtureSecret}</c:contentStatus>
      <c:lastPrinted>2020-01-01T00:00:00Z</c:lastPrinted><t:created xsi:type="t:W3CDTF">2020-01-01T00:00:00Z</t:created><t:modified xsi:type="t:W3CDTF">2021-01-01T00:00:00Z</t:modified>
      <d:identifier>${fixtureSecret}</d:identifier></c:coreProperties>`,
    'docProps/app.xml': `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
      <Application>${fixtureSecret}</Application><AppVersion>16.0000</AppVersion><Company>${fixtureSecret}</Company><Manager>${fixtureSecret}</Manager><HyperlinkBase>https://example.com/base/</HyperlinkBase>
      <Pages>2</Pages><Words>4</Words><HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Parts</vt:lpstr></vt:variant><vt:variant><vt:i4>1</vt:i4></vt:variant></vt:vector></HeadingPairs>
      <TitlesOfParts><vt:vector size="1" baseType="lpstr"><vt:lpstr>Visible part</vt:lpstr></vt:vector></TitlesOfParts></Properties>`,
    'docProps/custom.xml': `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
      <property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="Owner"><vt:lpwstr>${fixtureSecret}</vt:lpwstr></property>
      <property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="3" name="Project"><vt:i4>42</vt:i4></property></Properties>`,
  }
}

function officeZip(main: string, parts: Record<string, string | Uint8Array>, types: Record<string, string>): Uint8Array {
  return zipFixture({
    ...parts,
    ...officeProperties(),
    '[Content_Types].xml': `<Types xmlns="${CT}"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/>
      ${Object.entries({ ...types, ...propertyTypes }).map(([path, type]) => `<Override PartName="/${path}" ContentType="${type}"/>`).join('')}</Types>`,
    '_rels/.rels': `<Relationships xmlns="${REL}"><Relationship Id="document" Type="${R}/officeDocument" Target="${main}"/>${propertyRelations}</Relationships>`,
  })
}

export function fixtureDocx(): Uint8Array {
  return officeZip('word/document.xml', {
    'word/document.xml': `<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>
      <w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>${fixtureText}</w:t></w:r></w:p>
      <w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="2400"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="2400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Table value</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
      <w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
        <wp:extent cx="952500" cy="952500"/><wp:docPr id="1" name="Picture"/><a:graphic xmlns:a="${A}"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
          <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="pixel.png"/><pic:cNvPicPr/></pic:nvPicPr>
          <pic:blipFill><a:blip r:embed="image"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
          <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="952500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>
        </a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>
      <w:p><w:commentRangeStart w:id="0"/><w:r><w:t>Comment anchor</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r></w:p>
      <w:p><w:ins w:id="1" w:author="Revision author preserved" w:date="2020-01-01T00:00:00Z"><w:r><w:t>Tracked insertion</w:t></w:r></w:ins></w:p>
      <w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/></w:rPr></w:style></w:styles>`,
    'word/comments.xml': `<w:comments xmlns:w="${W}"><w:comment w:id="0" w:author="Comment author preserved"><w:p><w:r><w:t>Comment text preserved</w:t></w:r></w:p></w:comment></w:comments>`,
    'word/_rels/document.xml.rels': `<Relationships xmlns="${REL}"><Relationship Id="styles" Type="${R}/styles" Target="styles.xml"/><Relationship Id="image" Type="${R}/image" Target="media/pixel.png"/><Relationship Id="comments" Type="${R}/comments" Target="comments.xml"/></Relationships>`,
    'word/media/pixel.png': fixturePng,
  }, {
    'word/document.xml': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml',
    'word/styles.xml': 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml',
    'word/comments.xml': 'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml',
  })
}

export function fixtureXlsx(): Uint8Array {
  const book = XLSX.utils.book_new()
  const sheet = XLSX.utils.aoa_to_sheet([['Value', 'Formula'], [42, 84], ['Visible text', true]])
  sheet.B2!.f = 'A2*2'
  sheet.A2!.c = [{ a: 'Comment author preserved', t: 'Comment text preserved' }]
  XLSX.utils.book_append_sheet(book, sheet, 'Main')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Hidden content preserved', 7]]), 'Hidden')
  book.Workbook = { Sheets: [{ name: 'Main', Hidden: 0 }, { name: 'Hidden', Hidden: 1 }] }
  book.Props = {
    Author: fixtureSecret, LastAuthor: fixtureSecret, Title: fixtureSecret, Subject: fixtureSecret,
    Keywords: fixtureSecret, Comments: fixtureSecret, Company: fixtureSecret, Manager: fixtureSecret,
    CreatedDate: new Date('2020-01-01T00:00:00Z'),
  }
  book.Custprops = { Owner: fixtureSecret, Project: 42 }
  return new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: false }))
}

const groupShape = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`
const colorMap = `<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>`
const theme = `<a:theme xmlns:a="${A}" name="Fixture"><a:themeElements>
  <a:clrScheme name="Fixture">${['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'].map((name, i) => `<a:${name}><a:srgbClr val="${i % 2 ? 'FFFFFF' : '224466'}"/></a:${name}>`).join('')}</a:clrScheme>
  <a:fontScheme name="Fixture"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>
  <a:fmtScheme name="Fixture"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst>
  <a:lnStyleLst>${'<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>'.repeat(3)}</a:lnStyleLst>
  <a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements></a:theme>`

export function fixturePptx(): Uint8Array {
  return officeZip('ppt/presentation.xml', {
    'ppt/presentation.xml': `<p:presentation xmlns:p="${P}" xmlns:r="${R}"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="master"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="slide"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000" type="screen4x3"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': `<Relationships xmlns="${REL}"><Relationship Id="slide" Type="${R}/slide" Target="slides/slide1.xml"/><Relationship Id="master" Type="${R}/slideMaster" Target="slideMasters/slideMaster1.xml"/></Relationships>`,
    'ppt/slides/slide1.xml': `<p:sld xmlns:p="${P}" xmlns:a="${A}" xmlns:r="${R}"><p:cSld><p:spTree>${groupShape}
      <p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="400000" y="400000"/><a:ext cx="6000000" cy="1000000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>${fixtureText}</a:t></a:r></a:p></p:txBody></p:sp>
      <p:pic><p:nvPicPr><p:cNvPr id="3" name="Picture"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="image"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="400000" y="2000000"/><a:ext cx="1000000" cy="1000000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>
      </p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`,
    'ppt/slides/_rels/slide1.xml.rels': `<Relationships xmlns="${REL}"><Relationship Id="layout" Type="${R}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="image" Type="${R}/image" Target="../media/pixel.png"/></Relationships>`,
    'ppt/slideLayouts/slideLayout1.xml': `<p:sldLayout xmlns:p="${P}" xmlns:a="${A}" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${groupShape}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': `<Relationships xmlns="${REL}"><Relationship Id="master" Type="${R}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
    'ppt/slideMasters/slideMaster1.xml': `<p:sldMaster xmlns:p="${P}" xmlns:a="${A}" xmlns:r="${R}"><p:cSld><p:spTree>${groupShape}</p:spTree></p:cSld>${colorMap}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="layout"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': `<Relationships xmlns="${REL}"><Relationship Id="layout" Type="${R}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="theme" Type="${R}/theme" Target="../theme/theme1.xml"/></Relationships>`,
    'ppt/theme/theme1.xml': theme,
    'ppt/media/pixel.png': fixturePng,
  }, {
    'ppt/presentation.xml': 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml',
    'ppt/slides/slide1.xml': 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml',
    'ppt/slideLayouts/slideLayout1.xml': 'application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml',
    'ppt/slideMasters/slideMaster1.xml': 'application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml',
    'ppt/theme/theme1.xml': 'application/vnd.openxmlformats-officedocument.theme+xml',
  })
}
