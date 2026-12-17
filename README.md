# BioTriage Local · 文献记忆（Phase 1B）

独立 React Native（Expo SDK 58，TypeScript）App：**端侧、离线的「文献记忆」**。导入自己的笔记（.txt / .md / .json）建立本地索引；提问时从「我的记忆」和/或内置「站点语料」（503 篇 bioTriage 论文）检索，返回**抽取式回答 + 可展开的引用卡片**。运行期不联网、不调用云端 LLM、无遥测。

> 与站点区分：本 App 的「文献记忆」是端侧、离线、只引用你库里的资料；与 biotriage 网站上的云端「证据评估助手」不是同一个东西（本 App 不做云端证据评估）。

## v1 已实现

- **首页**：区分说明 + 「我的记忆（本地 · 端侧）」与「站点语料（503 篇 bioTriage 论文）」两个入口 + 问答入口；另有占位行「端侧 LLM 生成：实验性（在「问答」页选择 .gguf 模型后启用）」。
- **端侧 LLM（Phase 1C，实验）**：见下文。
- **我的记忆（导入）**：
  - expo-document-picker 选择 .txt / .md / .json（可多选）。
  - .txt/.md：文件名作标题、全文作内容；.json：``{title, content}`` 或它们的数组，无效条目跳过并提示。
  - 切分与建索引走 core 的 `MemoryIndex` → `toCorpusDocs` → `chunkText` 路径（约 800 字 / 重叠 120）；导入页只保存原文，检索时由 `MemoryIndex` 切分。
  - 持久化到应用文档目录的单个 JSON 文件（expo-file-system；Web 端退回 localStorage），列表展示与删除（两段确认）。
- **问答**：
  - 范围：全部 / 我的记忆 / 站点语料；我的记忆为空而检索站点语料时明确提示（「我的记忆为空，本次仅检索站点语料（503 篇 bioTriage 论文）」）。
  - 记忆用 `MemoryIndex`（CJK bigram + 英文分词），站点语料用内置 `RagIndex.searchWithFallback`；回答由 `buildExtractiveAnswer` 生成。
  - 引用卡片：排名、标题、片段、来源/领域/期刊/年份/URL（有则显示）；点击卡片可就地展开完整摘要/片段。
  - 无命中显示「暂无相关资料」；空输入提示「请输入问题。」。
- **内置语料**：data/corpus 的 10 个语料 JSON（503 篇；meta.json 不打包）拷入 `assets/corpus/`，首次需要时惰性构建一次 `RagIndex`（`src/data/corpus.ts`）。
- 类型检查与纯数据层测试（node --test）。

## Phase 1C：端侧 LLM 生成（实验）

- 运行时：**llama.rn 0.13.0**（MIT，llama.cpp 的 RN 绑定）；`app.json` 已加 `llama.rn` 与 `expo-build-properties` 插件（CNG prebuild 用）。
- 入口：**问答页** → 「端侧 LLM 生成（实验，可选）」面板 →「选择 GGUF 模型」（如 Qwen3-0.6B Q4_K_M，自行从 HuggingFace 下载后通过文件选择器导入；文件保存在设备本地）→「启用端侧生成」。
- 流程：端侧检索（同抽取式）→ 取前 4 条引用片段（每条 ≤900 字）拼 prompt（`src/llm/prompt.ts`：中文问题用中文 system，英文问题用英文）→ `llama.rn` `initLlama` + `completion`（n_ctx 2048，n_predict 256，温度 0.3，n_gpu_layers 99）→ 流式 token 更新答案；**失败或未加载模型时自动回退抽取式**。
- 平台：`src/llm/provider.ts`（原生，导入 llama.rn）；`src/llm/provider.web.ts`（Web stub，`isSupported=false`）；QAScreen 用无扩展名 import，由 Metro 平台扩展解析——web 导出包中不含 llama.rn（已验证 `grep -l llama dist/... = 0`）。
- 设置持久化：`src/storage/settings.ts`（modelPath / modelName / llmEnabled；与 memoryStore 一样的 JSON 文件 + web localStorage）。
- 本地验证：`npx tsc --noEmit` 通过；`node --test tests/logic.test.ts tests/llm.test.ts` → **15/15**；web 导出成功并在浏览器验证（Web 版显示「当前为 Web 版：端侧 LLM 仅在 iOS / Android 独立 App 构建中可用」，问答仍走抽取式）。
- 模型获取（App 不联网下载）：推荐 `unsloth/Qwen3-0.6B-GGUF` 的 `Qwen3-0.6B-Q4_K_M.gguf`（约 378 MB）；官方 `Qwen/Qwen3-0.6B-GGUF` 只有 `Qwen3-0.6B-Q8_0.gguf`（约 610 MB）。把 .gguf 放到手机后用「选择 GGUF 模型」选中；选中后会复制到应用文档目录 `models/` 持久化（不依赖缓存 URI）。
- prebuild 已验证：`CI=1 npx expo prebuild --platform android --no-install` 通过，applicationId `com.biotriagelocal.app`，`llama.rn` 插件生效（`enableOpenCLAndHexagon: true`），`android/` 在 .gitignore 内。
- **未在本机做的**：Android/iOS 原生构建（无 SDK）→ 已加 `.github/workflows/android.yml`（ubuntu，Expo prebuild + `./gradlew assembleDebug`，上传 debug APK）。

## 未实现 / 明确不做（v1 边界）

- **端侧 LLM 受平台限制**：仅 iOS / Android 原生构建可用（Web 版是 stub，显示提示）；未在真机验证（本机无 Android SDK / Xcode）；不会自动下载模型（需用户自己准备 .gguf）。不接云端。
- 不做云端证据评估、不做网络请求、不上传用户资料、不微调、无遥测。
- 未实现跨设备同步、向量检索/嵌入、PDF/docx 导入。引用卡片可就地展开原文；有 http(s) 链接时可点「打开原文」由系统浏览器打开（仅用户点击触发）。
- 未做 Android/iOS 原生构建（本机无 Android SDK / Xcode）；已 prebuild-ready，但未运行 `expo prebuild`。
- 未在真机/模拟器上做 UI 视觉验证；已验证范围为 `tsc`、`node --test` 纯逻辑测试、Metro web export。

## 环境

- Node 24（本机 v24.16.0）、npm 11（11.13.0）
- Expo SDK 58（~58.1.3）、React Native 0.88.2、React 19.3、TypeScript 6.0（由模板锁定）

## 安装与运行

```bash
cd biotriage-mobile/app
npm install
npx expo start          # 扫码用 Expo Go，或按 a / i / w
npm run web             # 可选：Web 开发服务器
```

依赖中的 expo-document-picker、expo-file-system、react-native-safe-area-context 均在 Expo Go 内置模块范围内，可直接用 Expo Go 打开。

### 类型检查与测试

```bash
npx tsc --noEmit                    # 类型检查（通过，无输出）
npm test                            # node --test：logic / llm / polish 三个文件（22/22 通过）
```

### prebuild（本机未执行原生构建）

```bash
npx expo prebuild          # 生成 ios/ 与 android/（CNG；生成目录已在 .gitignore）
npx expo run:android       # 需要 Android SDK；本机没有，改用 CI / EAS
npx expo run:ios           # 需要 macOS + Xcode
```

### 可选 Web 导出（已在本机验证通过）

```bash
npx expo export --platform web      # 输出到 dist/（已在 .gitignore）
```

## 目录结构

```
app/
├─ App.tsx                       # SafeArea + 底部三 Tab（首页 / 我的记忆 / 问答）+ 记忆状态
├─ index.ts                      # registerRootComponent
├─ app.json / tsconfig.json / package.json
├─ src/
│  ├─ core/                      # 从 core/src 逐字复制的 5 个文件（首行标注来源）
│  ├─ logic/importParser.ts      # 纯函数：文件名+文本 → MemoryDoc[]（校验、跳过、错误）
│  ├─ logic/qa.ts                # 纯函数：范围选择、记忆/语料合并、抽取式回答+引用增强
│  ├─ data/corpus.ts             # Metro：require 10 个语料 JSON，getCorpusIndex() 惰性构建一次
│  ├─ storage/memoryStore.ts     # expo-file-system 持久化（web: localStorage）
│  ├─ ui/theme.ts + ui/screens/{Home,Import,QA}Screen.tsx
│  └─ constants.ts               # 语料篇数 503、区分说明、占位文案
├─ assets/corpus/*.json          # 10 个语料 JSON（503 篇；不含 meta.json）
├─ tests/{logic,llm,polish}.test.ts  # node --test（22 个用例）
└─ README.md
```

## 与 core 的关系

- `app/src/core/{retrieval,memory,answer,types,lexicon}.ts` 是从 `core/src/` **逐字复制**，仅在首行加了一条注释标明 `core/src is the source of truth`。
- 采用复制而非 Metro watchFolders 方案：避免 tsc/Metro 对 `.ts` 扩展名导入与 monorepo watchFolders 的兼容性风险。复制后 `npx tsc --noEmit` 与 `expo export --platform web` 均通过。
- `tests/logic.test.ts` 含同步检查：去掉首行后必须与 `core/src/` 对应文件完全一致。改 core 后请重新复制。
- 需要改 core 接口时，先改 `core/src/` 再复制；不要在 app 内单独改 core 逻辑。

## 数据与持久化

- 用户导入的原始文档（`MemoryDoc[]`）保存在应用文档目录的 `biotriage-memory-docs.json`；Web 端存 localStorage（key `biotriage.local.memoryDocs.v1`）。
- 切分在每次检索时由 `MemoryIndex` 对原文执行（v1 简化：索引不落盘）。
- 站点语料拷自 `data/corpus/`（503 篇；`meta.json` 不打包）。语料版权/许可见仓库根文档（bioTriage 仓库未声明 LICENSE；仅用于研究辅助，不构成医疗建议）。

## 离线保证

- 应用源码中没有 `fetch` / `XMLHttpRequest` / `axios` / 任何服务器 URL；运行时只读取内置资源与本地文件。
- 端侧 LLM 仅用 llama.rn 在本机推理（不联网下载模型）；无遥测 SDK。唯一的外部跳转是用户点击引用链接时的 `Linking.openURL`。
