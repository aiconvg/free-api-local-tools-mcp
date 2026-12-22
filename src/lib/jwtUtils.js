// JWT 解析与本地签名校验（浏览器 WebCrypto，不上传 token）
function base64UrlToBytes(part) {
  const s = String(part || '').replace(/-/g, '+').replace(/_/g, '/')
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4))
  const bin = atob(s + pad)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToBase64Url(bytes) {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function decodePart(part) {
  const text = new TextDecoder().decode(base64UrlToBytes(part))
  return JSON.parse(text)
}

export function decodeJwt(token) {
  const raw = String(token || '').trim().replace(/^Bearer\s+/i, '')
  if (!raw) throw new Error('请输入 JWT')
  const parts = raw.split('.')
  if (parts.length !== 3) throw new Error('JWT 需为 header.payload.signature 三段式')
  let header
  let payload
  try { header = decodePart(parts[0]) } catch { throw new Error('JWT header 不是有效的 Base64URL JSON') }
  try { payload = decodePart(parts[1]) } catch { throw new Error('JWT payload 不是有效的 Base64URL JSON') }
  const now = Math.floor(Date.now() / 1000)
  const exp = Number.isFinite(Number(payload.exp)) ? Number(payload.exp) : null
  const nbf = Number.isFinite(Number(payload.nbf)) ? Number(payload.nbf) : null
  const iat = Number.isFinite(Number(payload.iat)) ? Number(payload.iat) : null
  const expired = exp != null && exp <= now
  const notBefore = nbf != null && nbf > now
  return {
    raw, header, payload, signature: parts[2],
    signingInput: `${parts[0]}.${parts[1]}`,
    signatureBytes: base64UrlToBytes(parts[2]),
    times: { iat, exp, nbf, now, expired, notBefore },
  }
}

function algParams(alg) {
  if (alg === 'HS256') return { hash: 'SHA-256', keyAlg: { name: 'HMAC', hash: 'SHA-256' }, verifyAlg: { name: 'HMAC' } }
  if (alg === 'HS384') return { hash: 'SHA-384', keyAlg: { name: 'HMAC', hash: 'SHA-384' }, verifyAlg: { name: 'HMAC' } }
  if (alg === 'HS512') return { hash: 'SHA-512', keyAlg: { name: 'HMAC', hash: 'SHA-512' }, verifyAlg: { name: 'HMAC' } }
  if (alg === 'RS256') return { hash: 'SHA-256', keyAlg: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, verifyAlg: { name: 'RSASSA-PKCS1-v1_5' } }
  if (alg === 'RS384') return { hash: 'SHA-384', keyAlg: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' }, verifyAlg: { name: 'RSASSA-PKCS1-v1_5' } }
  if (alg === 'RS512') return { hash: 'SHA-512', keyAlg: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' }, verifyAlg: { name: 'RSASSA-PKCS1-v1_5' } }
  if (alg === 'ES256') return { hash: 'SHA-256', keyAlg: { name: 'ECDSA', namedCurve: 'P-256' }, verifyAlg: { name: 'ECDSA', hash: 'SHA-256' } }
  if (alg === 'ES384') return { hash: 'SHA-384', keyAlg: { name: 'ECDSA', namedCurve: 'P-384' }, verifyAlg: { name: 'ECDSA', hash: 'SHA-384' } }
  if (alg === 'ES512') return { hash: 'SHA-512', keyAlg: { name: 'ECDSA', namedCurve: 'P-521' }, verifyAlg: { name: 'ECDSA', hash: 'SHA-512' } }
  return null
}

export function parseJwkInput(input) {
  const text = String(input || '').trim()
  if (!text) throw new Error('请输入 HMAC 密钥或 JWK JSON')
  if (text.startsWith('{')) {
    try { return { kind: 'jwk', jwk: JSON.parse(text) } } catch { throw new Error('JWK 不是有效的 JSON') }
  }
  return { kind: 'secret', secret: text }
}

/** 本地校验签名：HMAC 支持 HS256/384/512；非对称支持粘贴 JWK 校验 RS/ES 系列。 */
export async function verifyJwtSignature(decoded, keyInput) {
  const alg = decoded.header?.alg
  const params = algParams(alg)
  if (!params) return { ok: false, reason: `不支持或无签名算法：${alg || '未知'}` }
  const key = parseJwkInput(keyInput)
  const subtle = globalThis.crypto?.subtle
  if (!subtle) return { ok: false, reason: '当前环境不支持 WebCrypto，无法本地校验签名' }
  try {
    let cryptoKey
    if (key.kind === 'secret') {
      if (!String(alg).startsWith('HS')) return { ok: false, reason: `${alg} 需要粘贴公钥 JWK，不能使用 HMAC 密钥` }
      cryptoKey = await subtle.importKey('raw', new TextEncoder().encode(key.secret), params.keyAlg, false, ['verify'])
    } else {
      if (String(alg).startsWith('HS')) return { ok: false, reason: `${alg} 使用 HMAC 密钥，不需要 JWK` }
      const jwk = { ...key.jwk }
      if (jwk.alg && jwk.alg !== alg) return { ok: false, reason: `JWK alg=${jwk.alg} 与 token alg=${alg} 不一致` }
      delete jwk.use
      delete jwk.key_ops
      delete jwk.ext
      delete jwk.alg
      cryptoKey = await subtle.importKey('jwk', jwk, params.keyAlg, false, ['verify'])
    }
    const data = new TextEncoder().encode(decoded.signingInput)
    const ok = await subtle.verify(params.verifyAlg, cryptoKey, decoded.signatureBytes, data)
    return { ok, reason: ok ? '签名校验通过' : '签名不匹配（密钥/JWK 不对或 token 被改动）' }
  } catch (e) {
    return { ok: false, reason: `签名校验失败：${e?.message || '密钥格式无效'}` }
  }
}

export { bytesToBase64Url }
