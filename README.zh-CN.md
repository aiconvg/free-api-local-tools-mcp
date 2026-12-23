# free-api-local-tools-mcp

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-aiconvg-free-api-local-tools-mcp-89a7fea2/badge.svg)](https://www.tensorblock.co/mcp/servers/github-aiconvg-free-api-local-tools-mcp-89a7fea2)

02 前端工具页里**可纯本地完成**的工具的 MCP 封装：22 个独立工具、stdio + Streamable HTTP 双入口、零令牌、零额度、零外呼。
独立于现有 `../mcp_server/`（TTS/ASR/OCR 等 13 个托管工具），不触碰 02 生产 gate、nginx 和计费链路。

- 包名：`free-api-local-tools-mcp` `0.1.0`
- 入口：`src/index.js`（`MCP_TRANSPORT=stdio|http`，默认 `stdio`）
- HTTP：`POST /mcp`（Streamable HTTP，仅 POST）、`GET /healthz`、`GET /version`
- 默认监听：`127.0.0.1:8421`（仅回环，不对外暴露；需要对外时由反代承接）
- 工具目录：`src/tools/*.js`（handler 与 MCP SDK 解耦），算法文件在 `src/lib/`（复制自 02 前端 `src/src/utils/`）
- Skill：`skill/free-api-local-tools/SKILL.md` + `scripts/local-tools-mcp.mjs`

## 为什么单独一个包

现有托管 MCP 只覆盖需要 02 开放 API、令牌和额度的 TTS/ASR/OCR/配音/视频转写，其握手、鉴权、额度错误码与本地纯计算工具完全不同。把 22 个离线工具放进独立进程：

1. 不改 `mcp_server/` 生产服务（`mcp-free-api`，`127.0.0.1:8420`）与其 13 个工具；
2. 本地工具无需令牌、不会产生计费/额度歧义，也不会把大 Base64（图片/PDF）打到现有托管端点；
3. 后续可单独部署，或按需在网关侧合并暴露。

完整盘点与拆解决策见 `../docs/页面工具MCP化规划-20261222.md`。

## 快速开始

要求 Node.js ≥ 20（当前验证环境 Node v24.22.3）。

```bash
cd local_tools_mcp
npm install
npm run verify
```

以 stdio 启动（本地客户端直接拉起）：

```bash
MCP_TRANSPORT=stdio node src/index.js
```

以 HTTP 启动：

```bash
MCP_TRANSPORT=http MCP_HTTP_HOST=127.0.0.1 MCP_HTTP_PORT=8421 node src/index.js
# 探活
curl -s http://127.0.0.1:8421/healthz
```

MCP 客户端（Claude Code / Codex / Cursor 等）配置示例：

```json
{
  "mcpServers": {
    "free-api-local-tools": {
      "command": "node",
      "args": ["/opt/repos/17_tts_asr_ocr_and_other_api_dev_mcp_skill_provider/local_tools_mcp/src/index.js"],
      "env": { "MCP_TRANSPORT": "stdio", "LOG_LEVEL": "error" }
    }
  }
}
```

Skill 零依赖脚本（自动拉起 stdio 服务，或设置 `LOCAL_TOOLS_MCP_URL` 走 HTTP）：

```bash
node skill/free-api-local-tools/scripts/local-tools-mcp.mjs list
node skill/free-api-local-tools/scripts/local-tools-mcp.mjs call analyze_text '{"text":"你好 world"}'
node skill/free-api-local-tools/scripts/local-tools-mcp.mjs call hash_text '{"text":"hello"}'
```

## 22 个工具

| 分组 | 工具 | 对应 02 页面 | 说明 |
|---|---|---|---|
| 文本 | `analyze_text` | 字数统计与文本清理 | 字符/中文字/英文词/行/段落/字节/阅读时长 |
| 文本 | `clean_text` | 字数统计与文本清理 | 去空白/空行/去重/排序/合并空格/全半角/大小写/去标点，返回清理前后统计 |
| 文本 | `diff_text` | 文本对比 | 行/词/字符 diff + 增删统计 + 可选 unified patch |
| 开发 | `convert_data` | 开发小工具 | JSON/YAML/TOML/CSV/XML 校验、格式化、压缩、互转 |
| 开发 | `base64_codec` | 开发小工具 | UTF-8 文本标准 Base64 / Base64URL 编解码 |
| 开发 | `url_codec` | 开发小工具 | `encodeURIComponent` 编解码 |
| 开发 | `timestamp_convert` | 开发小工具 | 秒/毫秒时间戳与日期字符串互转 |
| 开发 | `regex_test` | 开发小工具 | JavaScript 正则匹配、捕获组/命名组/位置 |
| 开发 | `hash_text` | 开发小工具 | MD5 / SHA-1 / SHA-256 / SHA-384 / SHA-512 |
| 二维码 | `generate_qr` | 二维码工具 | 文本/URL 生成 SVG 或 PNG Data URL（≤1200 字符） |
| 二维码 | `decode_qr` | 二维码工具 | 本地识别 PNG/JPEG 中的二维码（≤10MB） |
| JWT | `decode_jwt` | JWT 解析 | 解析 header/payload/signature 与时间字段（不验签） |
| JWT | `verify_jwt` | JWT 解析 | 本地校验 HS256/384/512、RS/ES（公钥 JWK）签名 |
| Cron | `parse_cron` | Cron 表达式解析 | 5/6 段表达式中文描述 + 时区 + 未来执行时间 |
| 计算器 | `calculate_expression` | 计算器 | mathjs 科学计算，支持中文符号与角度模式 |
| 计算器 | `convert_unit` | 计算器 | 长度/重量/面积/体积/温度/数据/时间/速度 8 类单位 |
| 计算器 | `programmer_convert` | 计算器 | BigInt 2/8/10/16 进制互转 |
| 计算器 | `programmer_binary_op` | 计算器 | BigInt 位运算与算术 |
| 密码 | `generate_password` | 密码生成/强度检测 | Web Crypto 安全随机密码，4–256 位，可排除易混字符 |
| 密码 | `check_password_strength` | 密码生成/强度检测 | zxcvbn-ts 中英文词典评分、建议与破解耗时 |
| 图片 | `images_to_pdf` | 图片转 PDF | 多张 JPG/PNG 合并 PDF（A4 自动横竖或 fit） |
| 图片 | `read_exif` | 图片 EXIF 查看 | 读取 EXIF/GPS/尺寸（JPG/PNG/WebP/TIFF/HEIC） |

### 输出与错误约定

- 成功：`content[0].text` 是**纯 JSON**；同时返回 `structuredContent`（与 `outputSchema` 对应）。
- 失败：`isError: true`，`content[0].text` 以 `[INVALID_PARAM]` 开头，后接具体原因（如缺字段、非法 Base64、超限）。
- 所有工具带 `annotations`：`readOnlyHint: true`、`destructiveHint: false`、`openWorldHint: false`；`generate_password` 的 `idempotentHint: false`，其余为 `true`。
- 日志只写 stderr，仅记录工具名/耗时/是否成功，不记录入参和结果；`verify_jwt` 不回显密钥，`check_password_strength` 不回显密码。

### 解耦拆分

遵循 `../docs/工具拆分说明.md` 的「一次调用 → 一个 JSON」原则：

- 开发小工具页拆成 6 个工具（格式转换、Base64、URL、时间戳、正则、哈希），输入语义互斥；
- 计算器页拆成 4 个（科学计算、单位换算、进制转换、程序员二元运算）；
- 密码页拆成生成与强度检测；JWT 拆成解析与验签；二维码拆成生成与识别；
- 仅强关联操作合并：文本清理的「清理 + 前后统计」、diff 的「差异片段 + 统计 + patch」、格式转换的「校验 + 转换/格式化/压缩」。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `MCP_TRANSPORT` | `stdio` | `stdio` 或 `http` |
| `MCP_HTTP_HOST` | `127.0.0.1` | HTTP 监听地址（默认仅回环） |
| `MCP_HTTP_PORT` | `8421` | HTTP 端口 |
| `LOCAL_MCP_JSON_LIMIT` | `20mb` | Express JSON 请求体上限（图片/PDF Base64 用） |
| `MCP_ALLOWED_ORIGINS` | 空（不校验） | 可选 Origin 白名单，逗号分隔；支持 `https://*.example.com` |
| `LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error`；stdio 下所有日志走 stderr |

HTTP 端行为与现有托管 MCP 一致：`POST /mcp`、`GET /healthz`、`GET /version`；`GET /mcp` → `405 Allow: POST`；`/sse` → `404`；非法 JSON → `400` JSON；请求体过大 → `413`。无鉴权、无会话、无外呼，因此**默认只绑定回环**。

## 安全与边界

- **不联网**：22 个工具均为本地纯计算/本地解析；不读取环境变量中的令牌，不调用 02/09 或简云。
- **不写盘**：输入与产物只存在进程内存；图片/PDF 以 Base64 进出。
- **大小上限**：文本类 ≤50 万字符，数据格式 ≤200 万字符；`decode_qr` ≤10MB 且 ≤2500 万像素、`images_to_pdf` 单张 ≤10MB/总计 ≤24MB、`read_exif` ≤30MB；`generate_qr` 文本 ≤1200 字符。
- **不含**：TTS/ASR/OCR/配音/视频转写（继续用 `../mcp_server/`）；需要 02 gate/简云的外部服务类工具（PDF/文档/字幕/简繁/表格/图片转换/证件照/去背景/音视频）；实时流与浏览器交互类（实时 ASR/同传、白板、简历、签名等）。见规划文档。
- **算法来源**：`src/lib/` 直接复制自 02 前端 `frontend/src/src/utils/`（`textToolsUtils.js`、`diffUtils.js`、`devToolsUtils.js`、`cronUtils.js`、`jwtUtils.js`、`qrUtils.js`、`p1ToolsUtils.js`、`imagePdfUtils.js`、`exifUtils.js`），并对齐 Node 20+ 运行环境；若 02 侧算法调整需同步并重跑本包回归。

## 测试与验收

```bash
npm run verify
```

步骤（全部离线，无真实上游）：

1. `syntax`：`src/`、`test/`、`skill/` 下 JS/MJS 逐个 `node --check`
2. `local-tools-unit`：`test/localTools.test.js`（14 组，正常/边界/错误路径）
3. `smoke:stdio`：真实拉起 MCP 子进程，走 SDK `initialize` → `tools/list` → `tools/call`
4. `smoke:http`：真实拉起 HTTP 服务，走 Streamable HTTP 客户端 + `/healthz` / `/version` / 405 / 404 / 400
5. `smoke:skill`：真实执行 Skill 兜底脚本（stdio 自动拉起 + HTTP 模式，含错误路径）

最近一次验收结果保存在 `verify-results/latest.json`（已在 `.gitignore` 中，不入库）。

## 目录结构

```
local_tools_mcp/
  src/index.js                 # 入口：stdio | http
  src/server.js                # MCP 注册、zod 校验、错误与 annotations
  src/http.js                  # Express + Streamable HTTP
  src/stdio.js                 # stdio 传输
  src/logger.js                # stderr JSON 日志
  src/tools/                   # 22 个工具定义（schema + handler）
  src/lib/                     # 从 02 复用的纯函数算法 + 图片 Base64 解析
  skill/free-api-local-tools/  # SKILL.md + 零依赖 MCP 调用脚本
  test/                        # 单测 + stdio/http/skill 冒烟
  scripts/verify.mjs           # 统一验收入口
```
