# PP5 Mobile · Primer Premier 5 风格的离线引物设计网页

一个**单文件、可离线运行**的引物设计工具（HTML5），界面布局与操作流程参考经典桌面软件 Primer Premier 5：搜索引物、看产物、看结构（二聚体/发夹/错配）、酶切、基序、多重 PCR、引物编辑、数据库与订购单，手机 / 平板 / 电脑自适应。

> ⚠️ 非官方项目，与 Premier Biosoft 无任何关联。详见文末「免责声明」。

## 功能

- **搜索**：正/反向引物、产物长度、引物长度、GC%、Tm、3' 端稳定性等条件；默认 80–220 bp / 18–22 nt / GC 40–70%
- **结果**：逐条引物评分（Rating）、ΔG、Tm、Activity，配对详情、上下游引物列表
- **逐碱基挑选**：上一个 / 下一个按 1 bp 滑动窗口（如 1–20 → 2–21 → 3–22），支持键盘 ←/→、PgUp/PgDn、S/A 切链、跳转位置
- **结构分析**：Most Stable Site、错配产物、发夹、二聚体、交叉二聚体、错配矩阵（点格子看内联详情）
- **工具**：序列查看 / 翻译、限制性内切酶、基序扫描、Edit Primer、Multiplex、Database、Order 订购单、曲线与报告
- **NCBI Primer-BLAST 一键验证**：带上模板与两条引物、产物 80–200、物种预设跳转
- **偏好设置**：搜索参数、Tm/GC 规则、NCBI 预设
- **应用内更新**：检查 `update.json` → 下载进度 → SHA-256 校验 → 暂存 → 一键重启升级
- **安装到手机（PWA）**：顶栏下载图标 / 帮助菜单 / 关于页均可「安装到手机」，安卓 Chrome 一键安装、iPhone 用 Safari 添加到主屏幕，桌面图标、全屏独立运行、离线可用；也可下载单文件离线版 HTML
- **响应式**：手机单列、平板双列、桌面宽屏两栏，窗口可最小化/最大化/关闭与还原

## 直接使用

- 在线版（推荐，可安装到手机）：`https://bigsea-cpu.github.io/pp5-mobile/`
- 离线版：下载 `PrimerPremier5-Mobile.html`，双击用浏览器打开即可（完全离线，不依赖网络）。
- 安装到手机：在线版点顶栏的下载图标（或 关于页 →「安装到手机」），按提示操作即可；装好后断网也能用。

## 发布到 GitHub Pages

1. 在 GitHub 新建仓库（例如 `pp5-mobile`），**不要**勾选添加 README。
2. 在本目录执行：

```bash
git init -b main
git add .
git commit -m "feat: PP5 Mobile initial public release"
git remote add origin https://github.com/<你的用户名>/pp5-mobile.git
git push -u origin main
```

3. 仓库 **Settings → Pages → Build and deployment**：Source 选 `Deploy from a branch`，Branch 选 `main` / `/ (root)`，保存。
4. 一两分钟后访问 `https://<你的用户名>.github.io/pp5-mobile/`（入口为 `index.html`；单文件版为 `.../PrimerPremier5-Mobile.html`）。

### 更新功能怎么配

- 修改源码后执行 `python bundle.py`，会重新生成单文件 `PrimerPremier5-Mobile.html`。
- 版本号写在 `index.html` 的 `<meta name="pp5-version" ...>`、`pp5-build`、`pp5-notes`；发布新版时请同步修改 `sw.js` 顶部的 `VER`（离线缓存按它分版本清理）。
- 把新单文件与清单 `update.json` 放到同一站点目录下（例如仓库根目录或 `docs/`），清单格式：

```json
{
  "version": "1.1.0",
  "build": "2026-12-24",
  "channel": "stable",
  "url": "https://<你的用户名>.github.io/pp5-mobile/PrimerPremier5-Mobile.html",
  "size": 123456,
  "sha256": "<安装包字节的 SHA-256，小写十六进制>",
  "minVersion": "1.0.0",
  "notes": "更新说明"
}
```

- 应用「关于 → 更新设置」里填写 `update.json` 的完整地址即可检查更新。清单里的 `size` 与 `sha256` 必须和下载到的文件**逐字节**一致（注意 Windows 下避免 CRLF 改写）。

## 目录结构

```
index.html                  页面与样式（开发入口）
app.js                      主界面、搜索流程、逐碱基导航、窗口管理
engine.js                   热力学/评分/结构分析核心算法
primers.js                  结果详情、结构面板、报告
tools.js                    酶切、基序、Edit、Multiplex、数据库、订购、更新、安装到手机
data.js                     演示序列、酶表、基序表（由原软件数据文件提取）
bundle.py                   把上述文件合并为一个离线 HTML
manifest.webmanifest        PWA 清单（应用名、图标、独立窗口）
sw.js                       Service Worker：联网优先 + 离线缓存
icons/                      应用图标 180 / 192 / 512 / maskable
make_icons.py               重新生成图标的脚本（需要 Pillow）
PrimerPremier5-Mobile.html  打包产物（可直接分发）
```

## 免责声明

- 本项目为个人学习 / 科研辅助用途的**非官方重写实现**，与 Premier Biosoft 及 Primer Premier 5 的开发商、发行商无关，也未获其授权或认可。
- 仓库**不包含**原软件的安装包、可执行文件、DLL、帮助文件、音频、注册机或任何破解内容。`data.js` 中的限制性内切酶表、基序表、演示序列与部分默认参数来自对原软件数据文件的分析，仅用于保持算法与结果的可比性，相关数据权利归原权利人所有。
- 算法结果为独立实现，可能与原软件存在差异，**不构成任何实验或医疗决策依据**；正式实验请自行验证。
- 若权利人认为本项目侵犯其权益，请通过 Issue 联系，作者会立即移除相关数据或内容。
- 代码部分以 MIT 许可证发布（见 `LICENSE`）；第三方数据不在 MIT 授权范围内。
