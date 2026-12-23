# free-api-local-tools-mcp

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-aiconvg-free-api-local-tools-mcp-89a7fea2/badge.svg)](https://www.tensorblock.co/mcp/servers/github-aiconvg-free-api-local-tools-mcp-89a7fea2)

22 **offline local tools** from [free-api.aiconvg.xin](https://www.free-api.aiconvg.xin) packaged as standard MCP tools: text analysis/cleaning/diff, JSON/YAML/TOML/CSV/XML conversion, Base64/URL codecs, timestamps, regex, hashing, QR generate/decode, JWT decode/verify, Cron parsing, calculators, password generation/strength, images-to-PDF, and EXIF reading.

- **Fully local**: no API token, no quota, no external requests, no disk writes.
- **Independent**: separate from `free-api-mcp-server` (the 13 hosted TTS/ASR/OCR/dubbing/video tools).
- **Two transports**: `stdio` (default) and Streamable HTTP (`POST /mcp`, loopback `127.0.0.1:8421` by default).
- **Structured output**: every tool returns pure JSON in `content[0].text` plus matching `structuredContent`; errors return `isError: true` with `[INVALID_PARAM] ...`.
- **Annotations**: all tools declare `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`; only `generate_password` sets `idempotentHint: false`.

## Distribution

- npm: https://www.npmjs.com/package/free-api-local-tools-mcp (`npx -y free-api-local-tools-mcp`)
- GitHub: https://github.com/aiconvg/free-api-local-tools-mcp
- Official MCP Registry: `io.github.aiconvg/free-api-local-tools`
- ModelScope Skill: https://www.modelscope.cn/skills/aihuimt/free-api-local-tools
- Glama: https://glama.ai/mcp/servers/aiconvg/free-api-local-tools-mcp

## Glama listing

Browse the 22 tools, check the quality score, and try the server online with MCP Inspector on [Glama](https://glama.ai/mcp/servers/aiconvg/free-api-local-tools-mcp).

## Quick start (stdio, recommended)

```bash
npx -y free-api-local-tools-mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "free-api-local-tools": {
      "command": "npx",
      "args": ["-y", "free-api-local-tools-mcp"],
      "env": { "MCP_TRANSPORT": "stdio", "LOG_LEVEL": "error" }
    }
  }
}
```

Or run from source:

```bash
npm install
npm run verify
node src/index.js
```

Optional HTTP mode (bound to loopback only; put a reverse proxy in front before exposing it):

```bash
MCP_TRANSPORT=http MCP_HTTP_HOST=127.0.0.1 MCP_HTTP_PORT=8421 node src/index.js
curl -s http://127.0.0.1:8421/healthz
```

HTTP endpoints: `POST /mcp` (Streamable HTTP), `GET /healthz`, `GET /version`. `GET /mcp` returns `405 Allow: POST`; `/sse` returns `404`.

## Tools (22)

| Group | Tool | What it does |
|---|---|---|
| Text | `analyze_text` | Characters, Chinese chars, English words, lines, paragraphs, UTF-8 bytes, reading time |
| Text | `clean_text` | Trim, drop blank lines, dedupe, sort, collapse spaces, full/half width, case, strip punctuation; returns before/after stats |
| Text | `diff_text` | Line/word/char diff, change stats, optional unified patch |
| Dev | `convert_data` | Validate, format, minify and convert JSON/YAML/TOML/CSV/XML |
| Dev | `base64_codec` | UTF-8 standard Base64 and Base64URL encode/decode |
| Dev | `url_codec` | `encodeURIComponent` encode/decode |
| Dev | `timestamp_convert` | Seconds/milliseconds timestamps <-> date strings |
| Dev | `regex_test` | JavaScript regex matches, capture groups, named groups, positions |
| Dev | `hash_text` | MD5 / SHA-1 / SHA-256 / SHA-384 / SHA-512 |
| QR | `generate_qr` | Text/URL to SVG or PNG Data URL (<=1200 chars) |
| QR | `decode_qr` | Decode QR codes from PNG/JPEG images (<=10 MB) |
| JWT | `decode_jwt` | Parse header/payload/signature and time claims (does not verify) |
| JWT | `verify_jwt` | Verify HS256/384/512 or RS/ES signatures (public JWK) locally |
| Cron | `parse_cron` | 5/6-field Cron description, timezone and upcoming runs |
| Calculator | `calculate_expression` | mathjs scientific calculator with Chinese symbols and angle mode |
| Calculator | `convert_unit` | Length, weight, area, volume, temperature, data, time, speed |
| Calculator | `programmer_convert` | BigInt base 2/8/10/16 conversion |
| Calculator | `programmer_binary_op` | BigInt bitwise and arithmetic operations |
| Password | `generate_password` | Web Crypto secure random password, 4-256 chars |
| Password | `check_password_strength` | zxcvbn-ts English/Chinese scoring, warnings, suggestions |
| Image | `images_to_pdf` | Merge JPG/PNG images into a PDF (A4 auto or fit), returns PDF Base64 |
| Image | `read_exif` | Read EXIF/GPS/dimensions from JPG/PNG/WebP/TIFF/HEIC |

Full parameter tables, limits and Chinese documentation: [README.zh-CN.md](./README.zh-CN.md).

## Security and limits

- **No network, no token**: all 22 tools are local computation or local parsing; no environment token is read and no free-api/other service is called.
- **No disk writes**: inputs and outputs stay in process memory; images/PDF are passed as Base64.
- **Input limits**: text <=500k chars, data formats <=2M chars, `decode_qr` <=10 MB and <=25M pixels, `images_to_pdf` <=10 MB per image and <=24 MB total (<=20 images), `read_exif` <=30 MB, `generate_qr` <=1200 chars.
- **Logging**: stderr only; tool name, duration and success flag only — never arguments or results. `verify_jwt` never echoes the key; `check_password_strength` never echoes the password.

## Skill

The companion skill lives at `skill/free-api-local-tools/SKILL.md` with a zero-dependency MCP caller at `skill/free-api-local-tools/scripts/local-tools-mcp.mjs`.

## Verify

```bash
npm run verify
```

Runs syntax checks, 14 unit test groups, stdio MCP smoke, Streamable HTTP smoke, and Skill script smoke — all offline. Last result is stored in `verify-results/latest.json` (gitignored).

## License

MIT
