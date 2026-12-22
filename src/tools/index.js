// 本地工具注册表：每个工具独立模块，handler 只接收普通对象，不依赖传输层。
import { analyzeTextTool, cleanTextTool } from './text.js';
import { diffTextTool } from './diff.js';
import {
  base64CodecTool,
  convertDataTool,
  hashTextTool,
  regexTestTool,
  timestampConvertTool,
  urlCodecTool,
} from './dev.js';
import { decodeQrTool, generateQrTool } from './qr.js';
import { decodeJwtTool, verifyJwtTool } from './jwt.js';
import { parseCronTool } from './cron.js';
import {
  calculateExpressionTool,
  convertUnitTool,
  programmerBinaryOpTool,
  programmerConvertTool,
} from './calculator.js';
import { checkPasswordStrengthTool, generatePasswordTool } from './password.js';
import { imagesToPdfTool, readExifTool } from './image.js';

export const TOOLS = [
  analyzeTextTool,
  cleanTextTool,
  diffTextTool,
  convertDataTool,
  base64CodecTool,
  urlCodecTool,
  timestampConvertTool,
  regexTestTool,
  hashTextTool,
  generateQrTool,
  decodeQrTool,
  decodeJwtTool,
  verifyJwtTool,
  parseCronTool,
  calculateExpressionTool,
  convertUnitTool,
  programmerConvertTool,
  programmerBinaryOpTool,
  generatePasswordTool,
  checkPasswordStrengthTool,
  imagesToPdfTool,
  readExifTool,
];

export const TOOL_COUNT = TOOLS.length;
