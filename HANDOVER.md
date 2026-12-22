# 个人网站 · 项目交接文档

- 最后更新：2026-12-09
- 本地项目目录：`C:\Users\liuji\Desktop\个人网站`
- 线上预览：http://59.110.42.67:8080/
- 当前状态：**首页视觉已定稿并上线（构成主义骨架 + 像素风），文字与作品内容仍是占位**

---

## 1. 项目是什么

个人网站，用于展示：

- 项目作品（Projects）
- 博客文章（Blog）
- 创作作品（Creative）
- 后续可扩展：给个人使用的小工具 / 服务

技术方案：**Astro 静态站点**。内容用 Markdown 编写，本地构建成纯静态 HTML 后上传服务器，由 Nginx 托管。服务器上不需要 Node 运行时，资源占用极低。

---

## 2. 服务器信息

| 项目 | 值 |
|---|---|
| 云厂商 | 阿里云 ECS |
| 地域 | 华北2（北京） |
| 实例 ID | i-2ze2evk1gyzyeqhluwp0 |
| 规格 | ecs.e-c1m1.large（2 vCPU / 2 GiB） |
| 操作系统 | Ubuntu 22.04.5 LTS（x86_64） |
| 公网 IP | 59.110.42.67 |
| 内网 IP | 172.24.130.47 |
| 带宽 | 5 Mbps 峰值，按使用流量计费 |
| 系统盘 | 40 GiB ESSD Entry |
| 到期时间 | 2027-12-01 |

---

## 3. 账号与权限（请线下交接）

- **SSH 登录**：用户 `root`，密码登录已开启
- **root 密码**：出于安全考虑**未写入本文档**，请原站长线下告知
- **交接后请立即**：在阿里云控制台「重置实例密码」修改 root 密码
- **阿里云控制台**：建议在「访问控制 RAM」为接手人创建子账号并授予 ECS 权限，或按双方约定移交主账号。控制台账号密码同样不要写入任何文档。

安全加固建议（按需做）：配置 SSH 密钥登录并关闭密码登录、新建非 root 的 sudo 用户、安装 fail2ban、设置快照自动备份。

---

## 4. 服务器上已完成的配置

- 已安装 **Nginx 1.18.0**（Ubuntu 官方源），运行中，已设置开机自启
- 站点根目录：`/var/www/personal-site`（属主 root:root，目录 755 / 文件 644）
- 站点配置：`/etc/nginx/sites-available/personal-site`（软链到 `sites-enabled/`），监听 **8080**
- 已移除 Nginx 默认站点（`sites-enabled/default`）
- 服务器防火墙 ufw 未启用（inactive）；公网访问由阿里云**安全组**控制
- 安全组入方向规则：`允许 TCP 22/22（默认）`、`允许 TCP 8080/8080，来源 0.0.0.0/0`
- 服务器上**未安装** Node.js（构建在本地完成）

Nginx 站点配置内容：

```nginx
server {
    listen 8080;
    server_name _;
    root /var/www/personal-site;
    index index.html;
    location / { try_files $uri $uri/ =404; }
}
```

修改配置后：`nginx -t && systemctl reload nginx`

---

## 5. 本地项目结构

| 路径 | 说明 |
|---|---|
| `package.json` | 依赖与脚本（`dev` / `build` / `preview`），依赖 astro ^7.4.14 |
| `astro.config.mjs` | Astro 配置（目前为空配置） |
| `src/pages/index.astro` | 首页（首屏 + 项目 / 博客 / 创作 / 关于四块，内容为占位数据） |
| `src/layouts/Base.astro` | 页面骨架：导航、页脚、入场动画脚本 |
| `src/components/PixelIcon.astro` | 12×12 像素图标（导航、按钮箭头），图案写在前端数组里 |
| `src/components/PixelArt.astro` | 首屏像素插画（红色斜杠 + 白色圆环），按网格计算后输出方块 |
| `src/components/Poster.astro` | 「创作」卡片：像素图 + 高清矢量图两层叠放 |
| `src/styles/global.css` | 全部样式（设计变量、板块样式、动效、响应式） |
| `public/fonts/` | 缝合像素字体 woff2 及其授权文件 |
| `public/works/` | 「创作」板块的像素占位图 `poster-N-px.png` |
| `scripts/make-posters.py` | 重新生成 `public/works/poster-N-px.png`（纯标准库，无需装依赖） |
| `scripts/shoot.mjs` | 无头 Edge 截图工具，改完页面自测用 |
| `scripts/ssh.py` | 远程运维小工具，支持 `run / put / get`（基于 paramiko） |
| `.gitignore` | 忽略 node_modules、dist、.astro |
| `dist/` | 构建产物（本地生成，不提交） |

环境要求（本机已具备）：

- Node.js 20.3+（本机 v24.22.1）
- Python 3.10+ 且安装 paramiko（本机 Python 3.14.2 + paramiko 5.1.0）
- 截图自测需要本机装有 Edge（`scripts/shoot.mjs` 里写的是默认安装路径）

**注意：项目目前尚未初始化 git 仓库**，建议接手后 `git init` 并建立远端仓库。

---

## 6. 本地开发

```bash
cd C:\Users\liuji\Desktop\个人网站
npm install
npm run dev -- --port 5173
```

浏览器访问 http://localhost:5173

> 不要用默认的 4321 端口：该端口落在 Windows（Hyper-V）TCP 保留区间 4311–4410 内，会报 `EACCES: permission denied`。查看保留区间：`netsh interface ipv4 show excludedportrange protocol=tcp`

---

## 7. 部署流程

### 7.1 构建

```bash
cd C:\Users\liuji\Desktop\个人网站
npm run build
tar -czf site.tgz -C dist .
```

### 7.2 上传与发布

方式 A：用项目自带脚本（Git Bash 环境）：

```bash
export MSYS_NO_PATHCONV=1
SSH_PASS='<root密码>' python scripts/ssh.py put site.tgz /root/site.tgz
SSH_PASS='<root密码>' python scripts/ssh.py run "mkdir -p /var/www/personal-site && tar -xzf /root/site.tgz -C /var/www/personal-site && rm /root/site.tgz && chown -R root:root /var/www/personal-site"
```

> Git Bash 下的 `python` 可能不是装了 paramiko 的那个解释器。本机要用：`"C:/Users/liuji/AppData/Local/Programs/Python/Python314/python.exe" scripts/ssh.py ...`

方式 B：直接用 scp（密码交互输入）：

```bash
scp site.tgz root@59.110.42.67:/root/
ssh root@59.110.42.67 "tar -xzf /root/site.tgz -C /var/www/personal-site && rm /root/site.tgz && chown -R root:root /var/www/personal-site"
```

发布后验证：`curl -s -o /dev/null -w "%{http_code}" http://59.110.42.67:8080/`（应为 200）。

---

## 8. 视觉与动效（首页定稿）

风格：**构成主义骨架 + 像素层**。黑底、粗边框、红色、大标题不变，像素只出现在「插画 + 标注」上，正文仍是思源黑体 17px，保证长文可读。

配色（定义在 `src/styles/global.css` 的 `:root`）：背景 `#0e0e0e`、卡片底 `#171717`、文字 `#f2efe9`、次要文字 `#a39d95`、强调红 `#e02b20`（文字用更亮的 `#ff4a3d`）。

字体分工：

- 大标题：站酷庆科黄油体（中文）+ Anton（英文数字）
- 正文：思源黑体；首屏强调句：思源宋体 900
- **像素层：缝合像素字体 Fusion Pixel 12px**，只用在导航、按钮、编号、日期、标签、页脚等短标注上，尺寸只用 12px 和 24px（12 的整数倍才清晰）

动效统一用一条缓动曲线 `--ease: cubic-bezier(0.16, 1, 0.3, 1)`：

- 板块滚到视野时，底部分隔线从左「画」出来，标题与内容随后上浮淡入（IntersectionObserver，3 秒兜底全部显示）
- 按钮 / 卡片 / 导航悬停：位移 + 变色，箭头图标跟着滑动
- 「创作」卡片：默认显示像素图，鼠标移上去交叉淡入高清图并轻微放大；触屏设备点一下切换
- 开了系统「减少动态效果」时，所有动画与过渡全部关闭，内容直接完整显示

换成真实作品图时：把高清图和像素图都放进 `public/works/`，像素图用任意工具缩到约 48×60 即可（CSS 里已设 `image-rendering: pixelated`），然后改 `src/components/Poster.astro`。

---

## 9. 已知的坑（踩过的，别重复踩）

1. **Git Bash 路径转换**：传给 Windows 程序的 `/root/xxx` 参数会被转成 `C:/Program Files/Git/root/xxx`。解决：`export MSYS_NO_PATHCONV=1`，或干脆用 scp/ssh（见 7.2 方式 B）。
2. **本地 4321 端口不可用**：Windows 保留区间问题，开发统一用 5173。
3. **tar 包属主污染**：Git Bash 打的包会带本机 uid（197609），解包后必须 `chown -R root:root`，否则 Nginx 可能读不到文件。
4. **大陆机房 80/443 与备案**：未备案域名不能绑定大陆服务器，直接改 IP 访问 80 端口的站点也会被拦截。预览用 8080 端口没问题。正式上线需要 ICP 备案（周期数周，阿里云控制台可在线提交），或考虑换海外/香港节点。
5. **SFTP 子系统**：paramiko 的 sftp 通道在该服务器上不可用（openssh 限制），`scripts/ssh.py` 已改为管道传输，不用改。

---

## 10. 后续待办（Roadmap）

1. **内容替换**：网站名字、自我介绍、联系方式、真实项目 / 文章 / 作品图（当前全是占位）
2. **内容体系**：使用 Astro Content Collections 管理 Markdown（博客、项目、创作各一个集合），并做列表页与详情页
3. **正式上线**：域名购买 + ICP 备案 + HTTPS（备案通过后 80/443 + certbot 或阿里云证书）
4. **工程化**：git 仓库、一键部署脚本（可改为 GitHub Actions / 宝塔替代方案）
5. **运维**：云盘自动快照/备份策略、日志轮转确认、安全加固（见第 3 节）

---

## 11. 交接清单

- [ ] 阿里云控制台访问权限（RAM 子账号或主账号）
- [ ] root 密码（线下口头/私下告知，不写文档）
- [ ] 项目目录 `C:\Users\liuji\Desktop\个人网站`（含本份文档）
- [ ] 确认：接手人已能 SSH 登录、能打开 http://59.110.42.67:8080/

---

## 12. 字体与授权

字体全部自托管（不走 Google Fonts CDN，国内访问正常），均为 SIL OFL 1.1 授权：可商用、可嵌入网页、无署名要求。

| 用途 | 字体 | 来源 |
|---|---|---|
| 大标题（中文） | 站酷庆科黄油体 ZCOOL QingKe HuangYou | npm `@fontsource/zcool-qingke-huangyou` |
| 大标题（英文 / 数字） | Anton | npm `@fontsource/anton` |
| 正文 | 思源黑体 Noto Sans SC 400 / 700 | npm `@fontsource/noto-sans-sc` |
| 首屏强调句 | 思源宋体 Noto Serif SC 900 | npm `@fontsource/noto-serif-sc` |
| 英文等宽（旧标注用） | Space Mono 400 / 700 | npm `@fontsource/space-mono` |
| **像素标注 / 按钮 / 导航** | **缝合像素字体 Fusion Pixel 12px（简体中文）** | GitHub `TakWolf/fusion-pixel-font` 官方 Release，文件放在 `public/fonts/fusion-pixel-12px.woff2` |

缝合像素字体由 Ark Pixel、Cubic 11、Galmuri 三个开源像素字体合并而成，授权文件一并放在 `public/fonts/`：`FusionPixel-OFL.txt`（缝合字体本体）与 `LICENSES/`（三个来源字体各自的授权）。若日后升级字体版本，请把授权文件一起替换。

中文字体按 unicode-range 切片，浏览器只下载页面用到的字块，所以 `dist/` 约 25 MB 属正常现象（其中绝大部分是字体切片）。若日后要瘦身，可对字体做子集化处理。

