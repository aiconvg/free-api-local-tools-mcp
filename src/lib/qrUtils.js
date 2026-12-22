import QRCode from 'qrcode'
import jsQR from 'jsqr'

export const QR_ECC_LEVELS = [
  { value: 'L', label: 'L（约 7% 容错，容量最大）' },
  { value: 'M', label: 'M（约 15% 容错，推荐）' },
  { value: 'Q', label: 'Q（约 25% 容错）' },
  { value: 'H', label: 'H（约 30% 容错）' },
]

export const QR_SIZES = [256, 384, 512, 768]
export const QR_MAX_CHARS = 1200

/** 生成二维码矩阵（同步，供 SVG 预览与测试使用）。 */
export function buildQrMatrix(text, ecc = 'M') {
  const content = String(text ?? '')
  if (!content.trim()) throw new Error('请输入要生成二维码的内容')
  if (content.length > QR_MAX_CHARS) throw new Error(`内容超过 ${QR_MAX_CHARS} 字符上限，请缩短后再生成`)
  let qr
  try {
    qr = QRCode.create(content, { errorCorrectionLevel: ecc })
  } catch {
    throw new Error('内容过长，无法生成二维码（请缩短内容或降低容错等级）')
  }
  const size = qr.modules.size
  const data = qr.modules.data
  const modules = []
  for (let y = 0; y < size; y++) {
    const row = new Array(size)
    for (let x = 0; x < size; x++) row[x] = data[y * size + x] === 1
    modules.push(row)
  }
  return { size, version: qr.version, ecc: qr.errorCorrectionLevel || ecc, modules }
}

/** 同步生成 SVG 字符串（无需 canvas，可直接预览/下载）。 */
export function renderQrSvg(text, { ecc = 'M', margin = 4, dark = '#111827', light = '#ffffff' } = {}) {
  const { size, modules } = buildQrMatrix(text, ecc)
  const total = size + margin * 2
  const parts = []
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (modules[y][x]) parts.push(`M${x + margin} ${y + margin}h1v1h-1z`)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${total * 8}" height="${total * 8}" shape-rendering="crispEdges" role="img" aria-label="二维码"><rect width="${total}" height="${total}" fill="${light}"/><path d="${parts.join('')}" fill="${dark}"/></svg>`
}

/** 生成 PNG data URL（浏览器下载用，按目标像素宽度渲染）。 */
export async function qrToPngDataUrl(text, { ecc = 'M', size = 512, margin = 4 } = {}) {
  const content = String(text ?? '')
  if (!content.trim()) throw new Error('请输入要生成二维码的内容')
  return QRCode.toDataURL(content, {
    errorCorrectionLevel: ecc,
    width: size,
    margin,
    color: { dark: '#111827ff', light: '#ffffffff' },
  })
}

/** 识别 RGBA 像素里的二维码（jsQR，纯本地）。未识别返回 null。 */
export function decodeQrRgba(data, width, height) {
  if (!data || !width || !height) return null
  const res = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' })
  if (!res || !res.data) return null
  return { text: res.data, version: res.version ?? null, location: res.location || null }
}
