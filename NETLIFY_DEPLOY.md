# 旅途攻略 — 本地预览 & Netlify 部署指南

## 本地预览

项目是纯静态 HTML/CSS/JS，无需构建工具，直接用浏览器打开即可。

```bash
# 方法一：直接在浏览器打开
# 在文件管理器中双击 index.html

# 方法二：用 Python 启动本地服务器（推荐，支持所有路径）
cd ~/travel-guide
python3 -m http.server 8080
# 浏览器访问 http://localhost:8080

# 方法三：用 npx serve（需 Node.js）
cd ~/travel-guide
npx serve .
# 浏览器访问 http://localhost:3000
```

推荐用方法二或方法三，因为 `file://` 协议下某些浏览器可能限制字体加载。

---

## Netlify 部署

### 方法一：拖拽部署（最简单）

1. 打开 [app.netlify.com](https://app.netlify.com)
2. 注册或登录账号
3. 将 `travel-guide` 文件夹**直接拖拽**到 Netlify 页面中的虚线框
4. 等待上传完成，获得 `https://xxx.netlify.app` 地址
5. 点击 "Site settings" → "Change site name" 修改为你喜欢的子域名

> **注意**: 拖拽部署需要每次手动重新拖拽来更新。推荐使用下面的 Git 方式实现自动部署。

### 方法二：Git 自动部署（推荐）

```bash
# 1. 在项目目录初始化 Git
cd ~/travel-guide
git init
git add .
git commit -m "Initial commit: 旅途攻略旅行网站"

# 2. 推送到 GitHub（先创建仓库 https://github.com/new）
git remote add origin https://github.com/你的用户名/travel-guide.git
git branch -M main
git push -u origin main
```

然后：
1. 打开 [app.netlify.com](https://app.netlify.com) → "Add new site" → "Import an existing project"
2. 选择 GitHub → 授权 → 选择 `travel-guide` 仓库
3. 部署设置保持默认：
   - **Build command**: （留空）
   - **Publish directory**: （留空，默认为根目录）
4. 点击 "Deploy site"

之后每次 `git push` 到 main 分支，Netlify 会自动重新部署。

---

## Netlify 联系表单配置

表单已内置 `data-netlify="true"` 属性。部署后：

1. Netlify 自动检测 HTML 中的 `<form data-netlify="true">`
2. 进入 Netlify 后台 → **Forms** 标签页查看提交记录
3. 可在 **Site settings → Forms → Form notifications** 中设置邮件通知
4. 首次部署后需要先手动提交一次表单来激活表单检测

表单字段：
- `name="name"` — 姓名
- `name="email"` — 邮箱
- `name="city"` — 想去的城市
- `name="message"` — 留言内容

---

## 文件结构

```
travel-guide/
├── index.html          # 首页（单页应用，所有板块）
├── styles.css          # 全局样式（3528行）
├── script.js           # 数据 + 交互逻辑（1574行）
├── contact.html        # 独立联系页
├── success.html        # 表单提交成功页
├── my-favorites.html   # 收藏页
├── countries/          # 国家页面（日本、法国等）
├── cities/             # 城市详情页（东京、巴黎等）
└── NETLIFY_DEPLOY.md   # 本文件
```

---

## 技术说明

- **纯静态**: 无框架、无构建工具，直接打开即用
- **响应式**: 适配 480px / 600px / 768px / 968px / 1024px 五个断点
- **暗黑模式**: 支持 light/dark 主题切换，localStorage 存储偏好
- **滚动动画**: IntersectionObserver 驱动的渐显效果
- **图片策略**: Unsplash 真实图片 + CSS 渐变兜底，使用 `background-blend-mode` 融合
- **字体**: Inter（英文）+ Noto Sans SC（中文），Google Fonts CDN 加载
