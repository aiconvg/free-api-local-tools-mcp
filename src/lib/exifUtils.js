// 图片 EXIF 字段整理（查看元数据用）

function formatDate(value) {
  if (!value) return ''
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ''
    const pad = (n) => String(n).padStart(2, '0')
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`
  }
  return String(value)
}

function formatExposure(value) {
  if (value == null || value === '') return ''
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return String(value)
  if (n >= 1) return `${Number(n.toFixed(2))} 秒`
  const denom = Math.round(1 / n)
  return `1/${denom} 秒`
}

function formatNumber(value, suffix = '') {
  const n = Number(value)
  if (!Number.isFinite(n)) return ''
  return `${Number(n.toFixed(2))}${suffix}`
}

export function pickExifFields(data) {
  if (!data || typeof data !== 'object') return { rows: [], latitude: null, longitude: null, hasLocation: false }
  const rows = []
  const pick = (...keys) => {
    for (const key of keys) {
      if (data[key] != null && data[key] !== '') return data[key]
    }
    return undefined
  }
  const add = (label, value) => {
    if (value == null || value === '') return
    rows.push({ label, value: String(value) })
  }
  add('相机品牌', pick('Make', 271))
  add('相机型号', pick('Model', 272))
  add('镜头型号', pick('LensModel', 'Lens'))
  add('拍摄时间', formatDate(pick('DateTimeOriginal', 36867, 'CreateDate', 'ModifyDate')))
  add('修改时间', formatDate(data.ModifyDate) !== formatDate(pick('DateTimeOriginal', 36867)) ? formatDate(data.ModifyDate) : '')
  add('曝光时间', formatExposure(pick('ExposureTime', 33434)))
  const fNumber = pick('FNumber', 33437)
  add('光圈', fNumber != null ? `f/${Number(fNumber).toFixed(1).replace(/\.0$/, '')}` : '')
  const iso = pick('ISO', 34855)
  add('ISO', iso != null ? String(iso) : '')
  const focal = pick('FocalLength', 37386)
  add('焦距', focal != null ? formatNumber(focal, ' mm') : '')
  add('等效焦距', data.FocalLengthIn35mmFormat != null ? `${data.FocalLengthIn35mmFormat} mm` : '')
  add('方向', data.Orientation)
  add('软件', data.Software)
  add('色彩空间', data.ColorSpace)
  add('闪光灯', data.Flash)
  add('白平衡', data.WhiteBalance)
  add('曝光模式', data.ExposureMode)
  add('图像尺寸', data.ExifImageWidth && data.ExifImageHeight ? `${data.ExifImageWidth} × ${data.ExifImageHeight}` : (data.ImageWidth && data.ImageHeight ? `${data.ImageWidth} × ${data.ImageHeight}` : ''))
  const lat = Number(data.latitude ?? data.GPSLatitude)
  const lon = Number(data.longitude ?? data.GPSLongitude)
  const hasLocation = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0)
  if (hasLocation) {
    rows.push({ label: 'GPS 定位', value: `${lat.toFixed(6)}, ${lon.toFixed(6)}` })
  }
  return { rows, latitude: hasLocation ? lat : null, longitude: hasLocation ? lon : null, hasLocation }
}

export function baseName(name) {
  const n = String(name || 'image')
  const i = n.lastIndexOf('.')
  return i > 0 ? n.slice(0, i) : n
}

export function cleanOutputMeta(file) {
  const type = String(file?.type || '').toLowerCase()
  const name = String(file?.name || '').toLowerCase()
  if (type === 'image/png' || /\.png$/.test(name)) return { mime: 'image/png', ext: 'png' }
  if (type === 'image/webp' || /\.webp$/.test(name)) return { mime: 'image/webp', ext: 'webp' }
  return { mime: 'image/jpeg', ext: 'jpg' }
}
