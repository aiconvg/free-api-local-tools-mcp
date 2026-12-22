// 图片工具：图片转 PDF / 读取 EXIF（纯本地处理）
import { z } from 'zod';
import * as exifrMod from 'exifr';
import { buildImagesPdf } from '../lib/imagePdfUtils.js';
import { pickExifFields } from '../lib/exifUtils.js';
import { MB, parseBase64Buffer } from '../lib/imageInput.js';

const exifr = exifrMod.default || exifrMod;
const MAX_IMAGE_BYTES = 10 * MB;
const MAX_TOTAL_BYTES = 24 * MB;
const MAX_IMAGES = 20;
const MAX_EXIF_BYTES = 30 * MB;

export const imagesToPdfTool = {
  name: 'images_to_pdf',
  title: '多张图片合并为 PDF',
  description: '纯本地把多张 JPG / PNG 图片合并生成 PDF：支持 A4（按图片方向自动横竖）或与图片同尺寸（fit）页面，可设置页边距。输入为每张图的 Base64 或 Data URL，返回 PDF 的 Base64。不访问网络、不扣额度。',
  inputSchema: {
    type: 'object',
    properties: {
      images: {
        type: 'array',
        minItems: 1,
        maxItems: MAX_IMAGES,
        description: '图片列表，按顺序生成 PDF 页（最多 20 张、单张 ≤10MB、总计 ≤24MB）',
        items: {
          type: 'object',
          properties: {
            imageBase64: { type: 'string', description: 'JPG / PNG 的 Base64 或 Data URL' },
            name: { type: 'string', maxLength: 200, description: '可选图片名称（仅说明用途）' },
          },
          required: ['imageBase64'],
        },
      },
      pageSize: { type: 'string', enum: ['a4', 'fit'], default: 'a4', description: 'a4：A4 纸张自动横竖；fit：页面与图片同尺寸' },
      margin: { type: 'number', minimum: 0, maximum: 120, default: 24, description: '页边距（PDF 点，0–120）' },
    },
    required: ['images'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      pages: { type: 'number' },
      pageSize: { type: 'string' },
      margin: { type: 'number' },
      bytes: { type: 'number' },
      fileName: { type: 'string' },
      mime: { type: 'string' },
      pdfBase64: { type: 'string' },
    },
  },
  zodSchema: z.object({
    images: z.array(z.object({
      imageBase64: z.string().min(1).max(14_500_000),
      name: z.string().max(200).optional(),
    })).min(1).max(MAX_IMAGES),
    pageSize: z.enum(['a4', 'fit']).optional(),
    margin: z.number().min(0).max(120).optional(),
  }),
  async handler(args) {
    let total = 0;
    const items = args.images.map((img, idx) => {
      const { buffer, mime } = parseBase64Buffer(img.imageBase64, {
        maxBytes: MAX_IMAGE_BYTES,
        allowedMimes: ['image/png', 'image/jpeg'],
        label: `第 ${idx + 1} 张图片`,
      });
      total += buffer.length;
      if (total > MAX_TOTAL_BYTES) {
        throw new Error(`图片总大小超过 ${Math.round(MAX_TOTAL_BYTES / MB)}MB 上限，请减少图片数量或压缩后再试`);
      }
      return { bytes: new Uint8Array(buffer), mime };
    });
    const pageSize = args.pageSize ?? 'a4';
    const margin = args.margin ?? 24;
    const pdfBytes = await buildImagesPdf(items, { pageSize, margin });
    return {
      pages: items.length,
      pageSize,
      margin,
      bytes: pdfBytes.length,
      fileName: 'images.pdf',
      mime: 'application/pdf',
      pdfBase64: Buffer.from(pdfBytes).toString('base64'),
    };
  },
};

export const readExifTool = {
  name: 'read_exif',
  title: '读取图片 EXIF 元数据',
  description: '纯本地读取 JPG / PNG / WebP / TIFF / HEIC 图片的 EXIF：相机品牌/型号、镜头、拍摄与修改时间、曝光/光圈/ISO/焦距、方向、图像尺寸与 GPS 定位。输入为 Base64 或 Data URL（≤30MB）。不上传图片、不扣额度。',
  inputSchema: {
    type: 'object',
    properties: {
      imageBase64: { type: 'string', description: '图片的 Base64 或 data:image/...;base64,... Data URL（≤30MB）' },
    },
    required: ['imageBase64'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      found: { type: 'boolean' },
      rows: { type: 'array', items: { type: 'object', additionalProperties: true } },
      latitude: { type: ['number', 'null'] },
      longitude: { type: ['number', 'null'] },
      hasLocation: { type: 'boolean' },
      note: { type: 'string' },
    },
  },
  zodSchema: z.object({
    imageBase64: z.string().min(1).max(42_000_000),
  }),
  async handler({ imageBase64 }) {
    const { buffer } = parseBase64Buffer(imageBase64, {
      maxBytes: MAX_EXIF_BYTES,
      label: '图片',
    });
    let data = null;
    try {
      data = await exifr.parse(buffer, {
        tiff: true,
        ifd0: true,
        exif: true,
        gps: true,
        translateValues: true,
        reviveValues: true,
        mergeOutput: true,
      });
    } catch {
      data = null;
    }
    const info = pickExifFields(data);
    const found = info.rows.length > 0 || info.hasLocation;
    return {
      found,
      ...info,
      note: found ? '' : '未发现 EXIF 元数据（可能图片已被处理、无 EXIF，或当前格式不支持解析）',
    };
  },
};
