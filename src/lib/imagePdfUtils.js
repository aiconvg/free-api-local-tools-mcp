// 图片转 PDF：pdf-lib 纯前端生成，支持 JPG/PNG 及浏览器可解码的 WebP/GIF/BMP
import { PDFDocument } from 'pdf-lib'

export const PDF_PAGE_SIZES = [
  { value: 'a4', label: 'A4 纸张（自动适配方向）' },
  { value: 'fit', label: '与图片同尺寸' },
]

function fitRect(imgW, imgH, pageW, pageH, margin) {
  const availW = Math.max(1, pageW - margin * 2)
  const availH = Math.max(1, pageH - margin * 2)
  const scale = Math.min(availW / imgW, availH / imgH)
  const w = imgW * scale
  const h = imgH * scale
  return { x: (pageW - w) / 2, y: (pageH - h) / 2, width: w, height: h }
}

/**
 * @param {Array<{bytes: Uint8Array, mime: string, width?: number, height?: number}>} items
 * @param {{pageSize?: 'a4'|'fit', margin?: number}} opts
 */
export async function buildImagesPdf(items, { pageSize = 'a4', margin = 24 } = {}) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('请先选择至少一张图片')
  const pdf = await PDFDocument.create()
  const m = Math.max(0, Math.min(120, Number(margin) || 0))
  for (const item of items) {
    const bytes = item.bytes instanceof Uint8Array ? item.bytes : new Uint8Array(item.bytes)
    let image
    if (item.mime === 'image/png') image = await pdf.embedPng(bytes)
    else if (item.mime === 'image/jpeg' || item.mime === 'image/jpg') image = await pdf.embedJpg(bytes)
    else throw new Error('仅支持 JPG / PNG 图片直接嵌入 PDF')
    const imgW = image.width
    const imgH = image.height
    let pageW
    let pageH
    if (pageSize === 'fit') {
      pageW = imgW + m * 2
      pageH = imgH + m * 2
    } else {
      // A4 72dpi：595.28 × 841.89；按图片方向自动选横竖
      const short = 595.28
      const long = 841.89
      if (imgW >= imgH) { pageW = long; pageH = short } else { pageW = short; pageH = long }
    }
    const page = pdf.addPage([pageW, pageH])
    const rect = pageSize === 'fit'
      ? { x: m, y: m, width: imgW, height: imgH }
      : fitRect(imgW, imgH, pageW, pageH, m)
    page.drawImage(image, rect)
  }
  pdf.setProducer('free-api 图片转 PDF（浏览器本地生成）')
  pdf.setCreator('free-api.aiconvg.xin')
  return pdf.save()
}

export function bytesToBlob(bytes, mime = 'application/pdf') {
  return new Blob([bytes], { type: mime })
}

export function baseName(fileName) {
  const n = String(fileName || 'image')
  const i = n.lastIndexOf('.')
  return i > 0 ? n.slice(0, i) : n
}
