#!/usr/bin/env node
// 本地工具单元测试：直接调用 handler 与纯函数，不依赖 MCP 传输、不访问网络。
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { PNG } from 'pngjs';
import { TOOLS, TOOL_COUNT } from '../src/tools/index.js';
import { TOOL_ANNOTATIONS } from '../src/server.js';
import { pickExifFields } from '../src/lib/exifUtils.js';

const byName = Object.fromEntries(TOOLS.map((t) => [t.name, t]));
const call = (name, args) => byName[name].handler(args);

const SAMPLE_JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vLXVzZXIiLCJuYW1lIjoi5byg5LiJIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzk3ODQwMDAwLCJleHAiOjE4OTc4NDAwMDB9.GeNmyG4xrPmJH4tfd_y02X6vz5ztU8cUdY6P3aUynco';
const PNG_1X1 = (() => {
  const png = new PNG({ width: 1, height: 1 });
  png.data.fill(255);
  return PNG.sync.write(png).toString('base64');
})();

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('工具清单：22 个唯一工具、schema/handler/注解齐全', async () => {
  assert.equal(TOOL_COUNT, 22);
  assert.equal(new Set(TOOLS.map((t) => t.name)).size, TOOL_COUNT);
  for (const t of TOOLS) {
    assert.ok(t.title && t.description, `${t.name} 缺少标题/描述`);
    assert.equal(t.inputSchema.type, 'object');
    assert.equal(t.outputSchema.type, 'object');
    assert.equal(typeof t.zodSchema.safeParse, 'function');
    assert.equal(typeof t.handler, 'function');
    const ann = TOOL_ANNOTATIONS[t.name];
    assert.equal(ann.readOnlyHint, true);
    assert.equal(ann.destructiveHint, false);
    assert.equal(ann.openWorldHint, false);
    assert.equal(ann.idempotentHint, t.name !== 'generate_password');
  }
});

test('analyze_text / clean_text：统计与清理口径与 02 页面一致', async () => {
  const s = await call('analyze_text', { text: '你好 world\n\n第二行 test 123' });
  assert.equal(s.cjk, 5);
  assert.equal(s.latinWords, 3);
  assert.equal(s.words, 8);
  assert.equal(s.lines, 3);
  assert.equal(s.nonEmptyLines, 2);
  assert.equal(s.paragraphs, 2);
  assert.equal(s.readingMinutes, 1);
  assert.ok(s.bytes > s.chars);

  const cleaned = await call('clean_text', {
    text: '  B  \nA\nA\n\n  b  ',
    trimLines: true,
    removeEmpty: true,
    dedupe: true,
    sort: 'asc',
  });
  assert.equal(cleaned.text, 'A\nb\nB');
  assert.equal(cleaned.after.chars, 5);

  const punct = await call('clean_text', { text: 'Hello, 世界!', removePunctuation: true, trimLines: true });
  assert.equal(punct.text, 'Hello 世界');
  const full = await call('clean_text', { text: 'ＡＢＣ１２３　！', fullwidthToHalfwidth: true, trimLines: true });
  assert.equal(full.text, 'ABC123 !');
  assert.equal((await call('analyze_text', { text: '' })).lines, 0);
});

test('diff_text：行/字符对比统计与 unified patch', async () => {
  const r = await call('diff_text', {
    left: '订单：A-1001\n金额：128.00 元\n',
    right: '订单：A-1001\n金额：138.00 元\n备注：含运费\n',
    mode: 'lines',
    includePatch: true,
    leftName: 'old.txt',
    rightName: 'new.txt',
  });
  assert.equal(r.mode, 'lines');
  assert.equal(r.stats.addedLines, 2);
  assert.equal(r.stats.removedLines, 1);
  assert.ok(r.stats.addedChars > 0 && r.stats.removedChars > 0);
  assert.ok(r.parts.some((p) => p.added) && r.parts.some((p) => p.removed));
  assert.match(r.patch, /--- old\.txt/);
  assert.match(r.patch, /\+\+\+ new\.txt/);
  const same = await call('diff_text', { left: '你好世界', right: '你好世界', mode: 'chars' });
  assert.equal(same.stats.addedChars, 0);
  assert.equal(same.stats.removedChars, 0);
  const changed = await call('diff_text', { left: '价格 100 元', right: '价格 120 元', mode: 'chars' });
  assert.ok(changed.stats.addedChars > 0 && changed.stats.removedChars > 0);
});

test('convert_data：JSON/YAML/TOML/CSV/XML 转换、校验、格式化与压缩', async () => {
  const json = '{"name":"张三","age":28,"skills":["React","Node.js"],"active":true}';
  const yaml = await call('convert_data', { input: json, from: 'json', to: 'yaml' });
  assert.match(yaml.output, /name: 张三/);
  const back = await call('convert_data', { input: yaml.output, from: 'yaml', to: 'json' });
  assert.deepEqual(JSON.parse(back.output), JSON.parse(json));

  const toml = await call('convert_data', { input: 'name = "张三"\nage = 28', from: 'toml', to: 'json' });
  assert.deepEqual(JSON.parse(toml.output), { name: '张三', age: 28 });

  const csv = await call('convert_data', {
    input: '[{"姓名":"张三","城市":"北京"},{"姓名":"李四","城市":"上海"}]',
    from: 'json',
    to: 'csv',
  });
  assert.match(csv.output, /姓名,城市/);
  const csvBack = await call('convert_data', { input: csv.output, from: 'csv', to: 'json' });
  assert.deepEqual(JSON.parse(csvBack.output), [
    { 姓名: '张三', 城市: '北京' },
    { 姓名: '李四', 城市: '上海' },
  ]);

  const xml = await call('convert_data', { input: '{"root":{"item":{"#text":"你好","@_id":"1"}}}', from: 'json', to: 'xml' });
  assert.match(xml.output, /<root>/);
  assert.match(xml.output, /id="1"/);

  const validated = await call('convert_data', { input: json, from: 'json' });
  assert.equal(validated.valid, true);
  assert.equal(validated.output, null);
  assert.match(validated.summary, /校验通过/);

  const pretty = await call('convert_data', { input: '{"a":1,"b":[2,3]}', from: 'json', to: 'json' });
  assert.match(pretty.output, /\n  "a": 1/);
  const compact = await call('convert_data', { input: '{"a":1,"b":[2,3]}', from: 'json', to: 'json', compact: true });
  assert.equal(compact.output.trim(), '{"a":1,"b":[2,3]}');

  await assert.rejects(() => call('convert_data', { input: '{bad', from: 'json', to: 'yaml' }), /解析失败/);
  await assert.rejects(() => call('convert_data', { input: 'a = 1', from: 'json', to: 'toml' }), /解析失败/);
});

test('base64_codec / url_codec：编解码与非法输入', async () => {
  const b64 = await call('base64_codec', { text: '你好 free-api', action: 'encode', variant: 'standard' });
  assert.equal((await call('base64_codec', { text: b64.output, action: 'decode', variant: 'standard' })).output, '你好 free-api');
  const b64url = await call('base64_codec', { text: '你好 free-api', action: 'encode', variant: 'url' });
  assert.ok(!b64url.output.includes('+') && !b64url.output.includes('/') && !b64url.output.endsWith('='));
  assert.equal((await call('base64_codec', { text: b64url.output, action: 'decode', variant: 'url' })).output, '你好 free-api');
  await assert.rejects(() => call('base64_codec', { text: '***', action: 'decode' }), /Base64/);

  const enc = await call('url_codec', { text: 'https://a.b/?q=你好 1&x=2', action: 'encode' });
  assert.equal((await call('url_codec', { text: enc.output, action: 'decode' })).output, 'https://a.b/?q=你好 1&x=2');
  await assert.rejects(() => call('url_codec', { text: '%E0%A4%A', action: 'decode' }), /URL 编码/);
});

test('timestamp_convert：秒/毫秒时间戳与日期字符串', async () => {
  const sec = await call('timestamp_convert', { input: 1700000000 });
  assert.equal(sec.seconds, 1700000000);
  assert.equal(sec.ms, 1700000000000);
  assert.equal(sec.iso, '2023-11-14T22:13:20.000Z');
  const ms = await call('timestamp_convert', { input: 1700000000000 });
  assert.equal(ms.seconds, 1700000000);
  const date = await call('timestamp_convert', { input: '2023-11-14T22:13:20Z' });
  assert.equal(date.ms, 1700000000000);
  await assert.rejects(() => call('timestamp_convert', { input: 'not-a-date' }), /无法识别/);
});

test('regex_test：全局匹配、捕获组与非法正则', async () => {
  const r = await call('regex_test', {
    pattern: '(?<word>[A-Za-z]+)-(\\d+)',
    flags: 'g',
    text: 'a-12 b-34 c-56',
    limit: 2,
  });
  assert.equal(r.count, 2);
  assert.equal(r.truncated, true);
  assert.equal(r.matches[0].text, 'a-12');
  assert.deepEqual(r.matches[0].groups, ['a', '12']);
  assert.equal(r.matches[0].named.word, 'a');
  assert.equal(r.matches[0].index, 0);
  const noG = await call('regex_test', { pattern: '\\d+', flags: 'i', text: 'a12 b34' });
  assert.equal(noG.count, 1);
  assert.equal(noG.matches[0].text, '12');
  await assert.rejects(() => call('regex_test', { pattern: '([', text: 'x' }), /Invalid regular expression|Invalid/);
  await assert.rejects(() => call('regex_test', { pattern: '', text: 'x' }), /正则/);
});

test('hash_text：MD5/SHA 系列与 Node crypto 对齐', async () => {
  const text = '你好，free-api 2026';
  const r = await call('hash_text', { text });
  for (const [key, algo] of [
    ['md5', 'md5'],
    ['sha1', 'sha1'],
    ['sha256', 'sha256'],
    ['sha384', 'sha384'],
    ['sha512', 'sha512'],
  ]) {
    assert.equal(r[key], crypto.createHash(algo).update(text, 'utf8').digest('hex'), key);
  }
});

test('generate_qr / decode_qr：SVG、PNG 往返与错误路径', async () => {
  const svg = await call('generate_qr', { text: 'https://www.free-api.aiconvg.xin/tool/qr', ecc: 'M' });
  assert.equal(svg.format, 'svg');
  assert.ok(svg.svg.startsWith('<svg '));
  assert.match(svg.svg, /<path d="M/);
  assert.ok(!svg.svg.includes('free-api'));
  assert.ok(svg.version >= 1);
  assert.equal(svg.matrixSize, 21 + (svg.version - 1) * 4);

  const png = await call('generate_qr', { text: 'hello-二维码-2026', format: 'png', size: 256, ecc: 'M' });
  assert.ok(png.dataUrl.startsWith('data:image/png;base64,'));
  assert.equal(Buffer.from(png.dataUrl.split(',')[1], 'base64').subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.ok(png.bytes > 200);

  const decoded = await call('decode_qr', { imageBase64: png.dataUrl });
  assert.equal(decoded.found, true);
  assert.equal(decoded.text, 'hello-二维码-2026');
  assert.equal(decoded.imageWidth, 256);

  const none = await call('decode_qr', { imageBase64: `data:image/png;base64,${PNG_1X1}` });
  assert.equal(none.found, false);
  assert.match(none.note, /未在图片中识别到二维码/);

  await assert.rejects(() => call('generate_qr', { text: '   ' }), /请输入/);
  await assert.rejects(() => call('generate_qr', { text: 'a'.repeat(1201) }), /1200 字符/);
  await assert.rejects(() => call('decode_qr', { imageBase64: 'not-base64***' }), /Base64/);
  await assert.rejects(() => call('decode_qr', { imageBase64: Buffer.from('GIF89a').toString('base64') }), /不支持/);
  const hugePng = Buffer.alloc(24);
  Buffer.from('89504e470d0a1a0a', 'hex').copy(hugePng, 0);
  hugePng.write('IHDR', 12, 'ascii');
  hugePng.writeUInt32BE(20000, 16);
  hugePng.writeUInt32BE(20000, 20);
  await assert.rejects(() => call('decode_qr', { imageBase64: hugePng.toString('base64') }), /尺寸过大/);
});

test('decode_jwt / verify_jwt：解析、过期/时间字段、HS256 验签', async () => {
  const decoded = await call('decode_jwt', { token: `Bearer ${SAMPLE_JWT}` });
  assert.equal(decoded.header.alg, 'HS256');
  assert.equal(decoded.payload.sub, 'demo-user');
  assert.equal(decoded.payload.name, '张三');
  assert.equal(decoded.times.exp, 1897840000);
  assert.equal(decoded.signature, SAMPLE_JWT.split('.')[2]);
  await assert.rejects(() => call('decode_jwt', { token: 'a.b' }), /三段式/);
  await assert.rejects(() => call('decode_jwt', { token: 'a.b.c' }), /header/);

  const ok = await call('verify_jwt', { token: SAMPLE_JWT, key: 'secret' });
  assert.equal(ok.ok, true);
  assert.equal(ok.alg, 'HS256');
  const bad = await call('verify_jwt', { token: SAMPLE_JWT, key: 'wrong-secret' });
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /签名不匹配/);
  const jwkMismatch = await call('verify_jwt', { token: SAMPLE_JWT, key: '{"kty":"EC"}' });
  assert.equal(jwkMismatch.ok, false);
});

test('parse_cron：5/6 段表达式、时区与未来执行时间', async () => {
  const r = await call('parse_cron', {
    expression: '*/5 * * * *',
    timezone: 'Asia/Shanghai',
    count: 3,
    from: '2026-12-21T08:00:00Z',
  });
  assert.equal(r.fields, 5);
  assert.match(r.description, /每隔 5 分钟/);
  assert.equal(r.next.length, 3);
  assert.equal(r.next[0], '2026-12-21T08:05:00.000Z');
  assert.match(r.nextLocal[0], /2026-12-21 16:05:00/);

  const r6 = await call('parse_cron', {
    expression: '0 30 8 * * *',
    timezone: 'Asia/Shanghai',
    count: 2,
    from: '2026-12-21T08:00:00Z',
  });
  assert.equal(r6.fields, 6);
  assert.equal(r6.next[0], '2026-12-22T00:30:00.000Z');

  await assert.rejects(() => call('parse_cron', { expression: '* * *' }), /5 段/);
  await assert.rejects(() => call('parse_cron', { expression: '99 99 99 99 99' }), /无效|无法解析/);
  await assert.rejects(() => call('parse_cron', { expression: '* * * * *', from: 'bad-date' }), /from/);
});

test('calculate_expression / convert_unit / programmer_*：计算口径', async () => {
  assert.equal((await call('calculate_expression', { expression: '2+3*4' })).result, '14');
  assert.equal((await call('calculate_expression', { expression: 'sin(pi/6)' })).result, '0.5');
  assert.equal((await call('calculate_expression', { expression: 'sin(30)', angleMode: 'deg' })).result, '0.5');
  assert.equal((await call('calculate_expression', { expression: '2×（3+4）÷2' })).result, '7');
  assert.equal((await call('calculate_expression', { expression: '√(9)+π' })).normalized, 'sqrt(9)+pi');
  assert.equal((await call('calculate_expression', { expression: '√(9)' })).result, '3');
  await assert.rejects(() => call('calculate_expression', { expression: 'foo(1)' }), /未定义/);
  await assert.rejects(() => call('calculate_expression', { expression: '' }), /请输入算式/);

  const km = await call('convert_unit', { category: 'length', value: 1, from: 'km', to: 'm' });
  assert.equal(km.result, 1000);
  assert.equal(km.formatted, '1000');
  assert.match(km.toLabel, /米/);
  assert.equal((await call('convert_unit', { category: 'data', value: 1, from: 'mib', to: 'b' })).result, 1048576);
  assert.equal((await call('convert_unit', { category: 'temperature', value: 0, from: 'c', to: 'f' })).result, 32);
  assert.equal((await call('convert_unit', { category: 'temperature', value: 212, from: 'f', to: 'c' })).result, 100);
  await assert.rejects(() => call('convert_unit', { category: 'length', value: 1, from: 'm', to: 'nope' }), /可用单位/);
  await assert.rejects(() => call('convert_unit', { category: 'length', value: Number.NaN, from: 'm', to: 'km' }), /有效数字/);

  const conv = await call('programmer_convert', { input: '255', radix: 10 });
  assert.deepEqual({ dec: conv.dec, hex: conv.hex, bin: conv.bin, oct: conv.oct }, {
    dec: '255', hex: 'FF', bin: '11111111', oct: '377',
  });
  assert.equal((await call('programmer_convert', { input: '0xFF', radix: 16 })).dec, '255');
  assert.equal((await call('programmer_convert', { input: '-1010', radix: 2 })).dec, '-10');
  await assert.rejects(() => call('programmer_convert', { input: '102', radix: 2 }), /二进制/);

  assert.equal((await call('programmer_binary_op', { a: 'FF', radixA: 16, b: '0F', radixB: 16, op: 'and' })).dec, '15');
  assert.equal((await call('programmer_binary_op', { a: '1', radixA: 10, b: '3', radixB: 10, op: 'shl' })).dec, '8');
  assert.equal((await call('programmer_binary_op', { a: '10', radixA: 10, b: '3', radixB: 10, op: 'xor' })).dec, '9');
  assert.equal((await call('programmer_binary_op', { a: '7', radixA: 10, b: '2', radixB: 10, op: 'div' })).dec, '3');
  await assert.rejects(() => call('programmer_binary_op', { a: '1', radixA: 10, b: '0', radixB: 10, op: 'div' }), /除数不能为 0/);
  await assert.rejects(() => call('programmer_binary_op', { a: '1', radixA: 10, b: '2048', radixB: 10, op: 'shl' }), /移位位数/);
});

test('generate_password / check_password_strength：安全随机、字符集与本地强度', async () => {
  const g = await call('generate_password', { length: 32, excludeAmbiguous: true });
  assert.equal(g.password.length, 32);
  assert.equal(g.length, 32);
  assert.equal(g.poolSize, 77);
  assert.match(g.password, /[a-z]/);
  assert.match(g.password, /[A-Z]/);
  assert.match(g.password, /[0-9]/);
  assert.match(g.password, /[^a-zA-Z0-9]/);
  for (const ch of '0Oo1lI|`\'",;:.') assert.ok(!g.password.includes(ch));
  const g2 = await call('generate_password', { length: 32, excludeAmbiguous: true });
  assert.notEqual(g2.password, g.password);
  const digits = await call('generate_password', { length: 8, lowercase: false, uppercase: false, digits: true, symbols: false });
  assert.match(digits.password, /^\d{8}$/);
  await assert.rejects(() => call('generate_password', { length: 2 }), /4–256/);
  await assert.rejects(() => call('generate_password', { lowercase: false, uppercase: false, digits: false, symbols: false }), /至少选择/);

  const weak = await call('check_password_strength', { password: 'password' });
  assert.ok(weak.score <= 1);
  assert.equal(typeof weak.label, 'string');
  assert.equal(typeof weak.warning, 'string');
  assert.ok(Array.isArray(weak.suggestions));
  assert.ok(weak.suggestions.length >= 1);
  assert.ok(weak.crackTimes.onlineThrottlingXPerHour);
  assert.equal(Object.hasOwn(weak, 'password'), false);
  assert.ok(!JSON.stringify(weak).includes('"password"'));
  const strong = await call('check_password_strength', { password: 'vK9$pQ2!mZ7@xL4#nR8&tY6^' });
  assert.ok(strong.score >= 3);
  assert.equal(strong.passwordLength, 24);
});

test('images_to_pdf / read_exif：图片合并 PDF、EXIF 字段与错误路径', async () => {
  const one = await call('images_to_pdf', {
    images: [{ imageBase64: `data:image/png;base64,${PNG_1X1}` }, { imageBase64: PNG_1X1 }],
    pageSize: 'a4',
    margin: 24,
  });
  assert.equal(one.pages, 2);
  assert.equal(one.mime, 'application/pdf');
  assert.ok(one.bytes > 200);
  const pdf = await PDFDocument.load(Buffer.from(one.pdfBase64, 'base64'));
  assert.equal(pdf.getPageCount(), 2);
  assert.ok(Math.abs(pdf.getPage(0).getWidth() - 841.89) < 0.1);
  assert.ok(Math.abs(pdf.getPage(0).getHeight() - 595.28) < 0.1);

  const fit = await call('images_to_pdf', {
    images: [{ imageBase64: PNG_1X1 }],
    pageSize: 'fit',
    margin: 10,
  });
  const fitPdf = await PDFDocument.load(Buffer.from(fit.pdfBase64, 'base64'));
  assert.equal(fitPdf.getPage(0).getWidth(), 21);
  assert.equal(fitPdf.getPage(0).getHeight(), 21);

  await assert.rejects(() => call('images_to_pdf', { images: [] }), /至少一张/);
  await assert.rejects(() => call('images_to_pdf', { images: [{ imageBase64: Buffer.from('GIF89a').toString('base64') }] }), /不支持/);

  const exif = await call('read_exif', { imageBase64: `data:image/png;base64,${PNG_1X1}` });
  assert.equal(exif.hasLocation, false);
  assert.ok(Array.isArray(exif.rows));
  assert.ok(exif.rows.some((r) => r.label === '图像尺寸' && r.value === '1 × 1'));
  const emptyExif = pickExifFields({});
  assert.deepEqual(emptyExif.rows, []);
  assert.equal(emptyExif.hasLocation, false);

  const picked = pickExifFields({
    Make: 'TestCam',
    Model: 'X1',
    LensModel: '50mm',
    DateTimeOriginal: new Date('2026-12-21T08:00:00Z'),
    ExposureTime: 0.01,
    FNumber: 2.8,
    ISO: 100,
    FocalLength: 50,
    latitude: 39.9042,
    longitude: 116.4074,
  });
  assert.equal(picked.hasLocation, true);
  assert.equal(picked.latitude, 39.9042);
  assert.match(picked.rows.find((r) => r.label === '相机品牌').value, /TestCam/);
  assert.match(picked.rows.find((r) => r.label === '曝光时间').value, /1\/100/);
  await assert.rejects(() => call('read_exif', { imageBase64: 'bad***' }), /Base64/);
});

let failed = 0;
for (const t of tests) {
  try {
    await t.fn();
    process.stdout.write(`PASS ${t.name}\n`);
  } catch (e) {
    failed += 1;
    process.stdout.write(`FAIL ${t.name} — ${e?.stack || e}\n`);
  }
}
process.stdout.write(`\n${tests.length - failed}/${tests.length} passed\n`);
process.exit(failed ? 1 : 0);
