// JWT 解析与本地签名校验（对应页面：JWT 解析）
import { z } from 'zod';
import { decodeJwt, verifyJwtSignature } from '../lib/jwtUtils.js';

const MAX_TOKEN_CHARS = 16_384;
const MAX_KEY_CHARS = 32_768;

function shapeDecoded(decoded) {
  return {
    header: decoded.header,
    payload: decoded.payload,
    signature: decoded.signature,
    times: decoded.times,
  };
}

export const decodeJwtTool = {
  name: 'decode_jwt',
  title: '解析 JWT（不验签）',
  description: '纯本地解析 JWT 的 header / payload / signature，并给出 iat / exp / nbf 对应时间与是否已过期；不校验签名，不访问网络。',
  inputSchema: {
    type: 'object',
    properties: {
      token: { type: 'string', maxLength: MAX_TOKEN_CHARS, description: 'JWT 字符串（可带 Bearer 前缀）' },
    },
    required: ['token'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      header: { type: 'object', additionalProperties: true },
      payload: { type: 'object', additionalProperties: true },
      signature: { type: 'string' },
      times: { type: 'object', additionalProperties: true },
    },
  },
  zodSchema: z.object({
    token: z.string().min(1).max(MAX_TOKEN_CHARS),
  }),
  async handler({ token }) {
    return shapeDecoded(decodeJwt(token));
  },
};

export const verifyJwtTool = {
  name: 'verify_jwt',
  title: '本地校验 JWT 签名',
  description: '纯本地校验 JWT 签名：HS256/384/512 使用 HMAC 密钥字符串；RS256/384/512、ES256/384/512 需传公钥 JWK JSON。不访问网络、不回显密钥。',
  inputSchema: {
    type: 'object',
    properties: {
      token: { type: 'string', maxLength: MAX_TOKEN_CHARS, description: 'JWT 字符串（可带 Bearer 前缀）' },
      key: { type: 'string', maxLength: MAX_KEY_CHARS, description: 'HS 系列填 HMAC 密钥；RS/ES 系列填公钥 JWK JSON' },
    },
    required: ['token', 'key'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      ok: { type: 'boolean' },
      reason: { type: 'string' },
      alg: { type: ['string', 'null'] },
      times: { type: 'object', additionalProperties: true },
    },
  },
  zodSchema: z.object({
    token: z.string().min(1).max(MAX_TOKEN_CHARS),
    key: z.string().min(1).max(MAX_KEY_CHARS),
  }),
  async handler({ token, key }) {
    const decoded = decodeJwt(token);
    const result = await verifyJwtSignature(decoded, key);
    return {
      ok: !!result.ok,
      reason: result.reason || '',
      alg: decoded.header?.alg ?? null,
      times: decoded.times,
    };
  },
};
