// 二维码生成与识别（对应页面：二维码工具）
import { z } from 'zod';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import {
  QR_ECC_LEVELS,
  QR_MAX_CHARS,
  buildQrMatrix,
  decodeQrRgba,
  qrToPngDataUrl,
  renderQrSvg,
} from '../lib/qrUtils.js';
import { MB, parseBase64Buffer } from '../lib/imageInput.js';

const MAX_DECODE_IMAGE_BYTES = 10 * MB;
const MAX_DECODE_SIDE = 1600;
const MAX_DECODE_PIXELS = 25_000_000;

function readPngDimensions(buf) {
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function scaleRgba(data, width, height, maxSide) {
  const max = Math.max(width, height);
  if (max <= maxSide) {
    return { data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), width, height };
  }
  const scale = maxSide / max;
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(height - 1, Math.floor((y * height) / h));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(width - 1, Math.floor((x * width) / w));
      const si = (sy * width + sx) * 4;
      const di = (y * w + x) * 4;
      out[di] = data[si];
      out[di + 1] = data[si + 1];
      out[di + 2] = data[si + 2];
      out[di + 3] = data[si + 3];
    }
  }
  return { data: out, width: w, height: h };
}

export const generateQrTool = {
  name: 'generate_qr',
  title: '生成二维码（SVG / PNG）',
  description: '纯本地把文本或 URL 生成二维码：返回 SVG 矢量字符串或 PNG Data URL。支持 L/M/Q/H 容错等级、边距与 PNG 尺寸；文本最多 1200 字符。不访问网络。',
  inputSchema: {
    type: 'object',
    properties: {
      text: { type: 'string', minLength: 1, maxLength: QR_MAX_CHARS, description: '二维码内容（文本/URL，≤1200 字符）' },
      ecc: { type: 'string', enum: QR_ECC_LEVELS.map((x) => x.value), default: 'M', description: '容错等级 L/M/Q/H' },
      format: { type: 'string', enum: ['svg', 'png'], default: 'svg', description: '返回格式：SVG 矢量字符串或 PNG Data URL' },
      margin: { type: 'integer', minimum: 0, maximum: 20, default: 4, description: '四周留白模块数' },
      size: { type: 'integer', minimum: 128, maximum: 1024, default: 512, description: 'PNG 目标宽度（像素），仅 format=png 有效' },
    },
    required: ['text'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      text: { type: 'string' },
      ecc: { type: 'string' },
      format: { type: 'string' },
      version: { type: 'number' },
      matrixSize: { type: 'number' },
      svg: { type: 'string' },
      dataUrl: { type: 'string' },
      mime: { type: 'string' },
    },
  },
  zodSchema: z.object({
    text: z.string().min(1).max(QR_MAX_CHARS),
    ecc: z.enum(['L', 'M', 'Q', 'H']).optional(),
    format: z.enum(['svg', 'png']).optional(),
    margin: z.number().int().min(0).max(20).optional(),
    size: z.number().int().min(128).max(1024).optional(),
  }),
  async handler(args) {
    const ecc = args.ecc ?? 'M';
    const format = args.format ?? 'svg';
    const margin = args.margin ?? 4;
    const matrix = buildQrMatrix(args.text, ecc);
    const base = {
      text: args.text,
      ecc,
      format,
      version: matrix.version,
      matrixSize: matrix.size,
    };
    if (format === 'png') {
      const size = args.size ?? 512;
      const dataUrl = await qrToPngDataUrl(args.text, { ecc, size, margin });
      return {
        ...base,
        size,
        margin,
        mime: 'image/png',
        dataUrl,
        bytes: Buffer.from(String(dataUrl).split(',')[1] || '', 'base64').length,
      };
    }
    return {
      ...base,
      margin,
      mime: 'image/svg+xml',
      svg: renderQrSvg(args.text, { ecc, margin }),
    };
  },
};

export const decodeQrTool = {
  name: 'decode_qr',
  title: '识别图片中的二维码',
  description: '纯本地识别 PNG / JPEG 图片中的二维码，输入为 Base64 或 Data URL（≤10MB）。返回二维码文本、版本与定位信息；图中没有二维码时返回 found=false。不上传图片、不扣额度。',
  inputSchema: {
    type: 'object',
    properties: {
      imageBase64: { type: 'string', description: 'PNG / JPEG 图片的 Base64 或 data:image/...;base64,... Data URL（解码后 ≤10MB）' },
    },
    required: ['imageBase64'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      found: { type: 'boolean' },
      text: { type: ['string', 'null'] },
      version: { type: ['number', 'null'] },
      location: { type: ['object', 'null'], additionalProperties: true },
      imageWidth: { type: 'number' },
      imageHeight: { type: 'number' },
      note: { type: 'string' },
    },
  },
  zodSchema: z.object({
    imageBase64: z.string().min(1).max(15_000_000),
  }),
  async handler({ imageBase64 }) {
    const { buffer, mime } = parseBase64Buffer(imageBase64, {
      maxBytes: MAX_DECODE_IMAGE_BYTES,
      allowedMimes: ['image/png', 'image/jpeg'],
      label: '图片',
    });
    let width;
    let height;
    let rgba;
    if (mime === 'image/png') {
      const dims = readPngDimensions(buffer);
      if (dims && (dims.width * dims.height > MAX_DECODE_PIXELS || dims.width > 20000 || dims.height > 20000)) {
        throw new Error(`PNG 尺寸过大（${dims.width}×${dims.height}），二维码识别最多支持 ${MAX_DECODE_PIXELS} 像素`);
      }
      let png;
      try {
        png = PNG.sync.read(buffer);
      } catch (e) {
        throw new Error(`PNG 解码失败：${e?.message || '文件可能损坏'}`);
      }
      width = png.width;
      height = png.height;
      rgba = png.data;
    } else {
      let img;
      try {
        img = jpeg.decode(buffer, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 128 });
      } catch (e) {
        throw new Error(`JPEG 解码失败：${e?.message || '文件可能损坏'}`);
      }
      width = img.width;
      height = img.height;
      rgba = img.data;
    }
    if (!width || !height) throw new Error('图片尺寸无效');
    if (width * height > MAX_DECODE_PIXELS) {
      throw new Error(`图片像素过大（${width}×${height}），二维码识别最多支持 ${MAX_DECODE_PIXELS} 像素`);
    }
    const scaled = scaleRgba(rgba, width, height, MAX_DECODE_SIDE);
    const found = decodeQrRgba(scaled.data, scaled.width, scaled.height);
    if (!found) {
      return {
        found: false,
        text: null,
        version: null,
        location: null,
        imageWidth: width,
        imageHeight: height,
        note: '未在图片中识别到二维码，请确保二维码完整、清晰且对比度足够',
      };
    }
    return {
      found: true,
      text: found.text,
      version: found.version ?? null,
      location: found.location || null,
      imageWidth: width,
      imageHeight: height,
    };
  },
};
