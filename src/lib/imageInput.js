// Base64 / Data URL 图片输入解析（纯本地，不写盘）。
export const MB = 1024 * 1024;

export function detectImageMime(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 6 && (buf.toString('ascii', 0, 6) === 'GIF87a' || buf.toString('ascii', 0, 6) === 'GIF89a')) return 'image/gif';
  if (buf.length >= 4 && ((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00)
    || (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a))) return 'image/tiff';
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') return 'image/heic';
  return null;
}

export function parseBase64Buffer(input, { maxBytes = 20 * MB, allowedMimes = null, label = '图片' } = {}) {
  const s = String(input ?? '').trim();
  if (!s) throw new Error(`请输入${label} Base64 或 Data URL`);
  let mime = null;
  let b64 = s;
  const m = /^data:([^;,]*)(?:;[^,]*)?,(.*)$/is.exec(s);
  if (m) {
    const meta = s.slice(0, s.indexOf(','));
    if (!/;base64/i.test(meta)) throw new Error(`${label} Data URL 需使用 base64 编码`);
    mime = (m[1] || '').toLowerCase() || null;
    b64 = m[2];
  }
  const clean = b64.replace(/\s+/g, '');
  if (!clean) throw new Error(`${label} Base64 为空`);
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(clean)) throw new Error(`${label} Base64 含有非法字符`);
  let buffer;
  try {
    buffer = Buffer.from(clean.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  } catch {
    throw new Error(`${label} Base64 解码失败`);
  }
  if (!buffer.length) throw new Error(`${label} Base64 解码结果为空`);
  if (buffer.length > maxBytes) {
    throw new Error(`${label}超过 ${Math.round(maxBytes / MB)}MB 上限（解码后 ${(buffer.length / MB).toFixed(1)}MB）`);
  }
  const detected = detectImageMime(buffer);
  const finalMime = detected || mime;
  if (allowedMimes && !allowedMimes.includes(finalMime)) {
    throw new Error(`不支持的图片格式${finalMime ? `：${finalMime}` : ''}；仅支持 ${allowedMimes.map((x) => x.replace('image/', '').toUpperCase()).join(' / ')}`);
  }
  return { buffer, mime: finalMime };
}
