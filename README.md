# 多用户管理交易系统
多用户管理交易系统

简介
此系统是在cbb开发商 的基础上 开发的一个多用户管理系统，cbb多种优秀的交易策略，并支持传统的马丁，网格，还有更好的结构化交易策略模板并能获取到稳定的下单的信号和毫秒级响应下单速度，本系统只解决个人多交易账号的情况。本系统可以支持不同的开发商，只需要替换信号api即可。  
## 
架构
本系统nodejs编写， Nest API + 管理端 
手机端 Expo（SDK 57）+ React Native
 
开发环节搭建
1 Windows只编译 
1.1 服务端源码编译
   本机只要能编译。现成的就是：
   打开 powershell，进入仓库里的 scripts\deploy-windows，执行 .\build.ps1
   没有 Node 20+ 时，它会下便携 Node 再编。不用 MySQL、不用 .env.dev。
   编完得到 dist-release\（管理端静态资源 + API 的 dist）。
1.2 发布流程（推荐：GitHub 一键）
   服务器系统选择 linux centos9。仓库需已有 GitHub Release（tag=dist，资产名 dist-release.zip；
   推 main 时 Actions 会自动编包，或本机 build.ps1 生成 zip 后手动挂到 Release）。

   下面三条命令里的账号、密码、地址都是占位，换成自己的再执行，不要把真密码写进仓库。

   服务器安装 / 更新（CentOS 9，一条命令。只装后台和管理端，不含 H5）：
   curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/install-env/remote-bootstrap.sh | sudo bash -s -- --db-user=users_flow --db-pass='你的密码' --mysql-root-pass='你的root密码'
   库名可加 --db-name=users_manager（默认即此）。私有仓先 export GH_TOKEN=你的PAT。
   --db-pass 是业务库 users_flow 的密码。--mysql-root-pass 是 MariaDB 的 root 密码，必须自己填，脚本不自动生成。
   装完：管理端 http://服务器IP/ ，接口 http://服务器IP/api 。H5 不在这条命令里。

   H5（另一台机器，先检测并安装 Nginx，再下载已编译的页面包）：
   curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/h5-nginx/remote-install.sh | sudo bash -s -- --api-host=后台IP --api-port=80 --site-host=这台Nginx的IP --port=80
   公共包里的请求地址是占位，打包时不知道谁来装。用户在命令里填自己的地址，脚本解压后写进编译文件。
   --api-host / --api-port 是后台那台。同一局域网 --api-host 填后台内网 IP，不要带 http:// 和 /api。
   --site-host / --port 是这台 Nginx。浏览器打开 http://这台Nginx的IP:端口/ ，编译文件里的请求地址改成 http://这台Nginx的IP:端口/api 。
   和后台同一台机器时，80 已被后台占用：--api-host=127.0.0.1 --api-port=80 --site-host=这台Nginx的IP --port=8080
   Nginx 再把 /api 转到后台那台的 --api-host:--api-port。
   管理员见服务器 apps/api/.env 的 ADMIN_EMAIL / ADMIN_PASSWORD（模板默认 admin / 1234567，只在首次写入）。
   更新再跑同一条命令，密码填同一组。新发布包会盖上后台和管理端；不安装、不覆盖 H5。.env 里的私钥、助记词、JWT、ENC_KEY、管理员密码保持不变。

   代理（GOST，CentOS 9，端口默认 1080）：
   curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/gost/install-gost-centos9.sh | sudo bash -s -- --user='你的账号' --pass='你的密码'

   手机 APK（在已经打开的 PowerShell 里粘贴，不要再套一层 powershell -Command）：
   Set-ExecutionPolicy Bypass -Scope Process -Force; $d = Join-Path $env:TEMP 'fo-app.ps1'; irm 'https://raw.githubusercontent.com/sg756/fo/main/scripts/mobile/remote-one-click.ps1' -OutFile $d; & $d -ApiBase 'http://这台Nginx的IP:端口/api' -AppName '你的应用名' -PackageName 'com.example.app'

   也可以只拉包、不重装环境：
   sudo bash /opt/dist-release/scripts/install-env/fetch-dist.sh

   ---手工分步（与一键等价）---
   改 scripts/install-env/floworder.conf（APP_ROOT / 库密码等），把 dist-release 内容放到 APP_ROOT，然后：
   sudo bash scripts/install-env/install.sh
   sudo bash scripts/install-env/configure.sh
   sudo bash scripts/install-env/apply-dist.sh

   ---本机发版---
   本机 build.ps1 → 生成 dist-release\ 与 dist-release.zip → 上传 zip 到 Release tag=dist，
   或把 dist-release\ 内容覆盖到服务器 APP_ROOT 后再 apply-dist / fetch-dist。
1.2.1 手机版一键打包
    方式：Expo EAS 云构建。空 Windows 不用先装 Node、不用先下代码、不用 Android SDK。
    必填缺一个就退出，不开始打包：-ApiBase -AppName -PackageName
    一条命令（第一次没登录会打开浏览器）：
      Set-ExecutionPolicy Bypass -Scope Process -Force; $d = Join-Path $env:TEMP 'fo-app.ps1'; irm 'https://raw.githubusercontent.com/sg756/fo/main/scripts/mobile/remote-one-click.ps1' -OutFile $d; & $d -ApiBase 'http://这台Nginx的IP:端口/api' -AppName '你的应用名' -PackageName 'com.example.app'
    私有仓再加 -GhToken '你的PAT'。图标可不填，要换图再加 -Icon D:\你的图标.png
    -ExpoToken 可不填；已有 Token 再加 -ExpoToken "你的ExpoToken"
    -ApiBase 与 H5 相同，填 http://这台Nginx的IP:端口/api。手机不直连后台，请求先到这台 Nginx，再转到后台。地址变了就改这个参数。
    换 Expo 账号只在这一次、在 -ApiBase 前加 -sw。下次不要加。
    本机已经有仓库时，也可以：
      powershell -ExecutionPolicy Bypass -File scripts\mobile\one-click.ps1 `
        -ApiBase http://这台Nginx的IP:端口/api `
        -AppName "你的应用名" `
        -PackageName com.example.app
    -Icon 可不填，用仓库默认图标。要换图再加 -Icon D:\你的图标.png（必须是已存在的 .png）
    -ExpoToken 可不填。没登录会打开浏览器；已有 Token 再加 -ExpoToken "你的ExpoToken"
    换 Expo 账号加 -sw（仍要带上面三个必填，浏览器里登录新账号）：
      powershell -ExecutionPolicy Bypass -File scripts\mobile\one-click.ps1 -sw `
        -ApiBase http://这台Nginx的IP:端口/api -AppName "你的应用名" -PackageName com.example.app
    内测加 -Profile preview；上架加 -Profile store
    热更新：powershell -ExecutionPolicy Bypass -File scripts\mobile\one-click.ps1 -Action update -ApiBase http://这台Nginx的IP:端口/api
    菜单版：scripts\mobile\C\build.ps1

   改应用名 / 包名 / 图标（都在 apps\mobile）
   没有 app.json 时，把 app.json.example 复制为 app.json（打包脚本也会自动复制）。
   app.json 只留在本机，不要提交（含 Expo 账号、应用名、包名）。
   打开 apps\mobile\app.json，改完必须重新打 APK（热更新改不了名字、包名、图标）。

   应用程序名（手机桌面上看到的名字）：
     "name": "您的名称"
     android 里再改 "label": "您的名称"   （和 name 保持一样）
     slug 是 Expo 项目短名（英文小写、无空格），例如 "myapp"。换 slug 后要再跑一次 npx eas-cli init。

   包名（Android 唯一标识，已装的旧包无法覆盖升级）：
     android.package ，格式 com.公司或项目.应用 ，只能小写字母、数字、点，例如 com.mycompany.app
     改过包名等于一个新应用，必须重新 eas build，不能只发热更新。

   图标（替换文件，路径不用改）：
     apps\mobile\assets\icon.png                         主图标，建议 1024×1024 PNG
     apps\mobile\assets\android-icon-foreground.png      自适应图标前景
     apps\mobile\assets\android-icon-background.png      自适应图标背景
     apps\mobile\assets\android-icon-monochrome.png      单色图标
     apps\mobile\assets\favicon.png                      H5 网页图标
     换图后重新 .\build.ps1 打 APK。只改 JS 的热更新不会换图标。

1.4 linux 代理一键安装（GOST，CentOS 9）
      命令见上面 1.2。换端口再加 --port=1080。云安全组也要放行这个端口。
      装完屏幕会打印局域网地址和端口（填中间件 proxyIP）以及公网地址（填交易所白名单）。

 1.5 开发环境搭建
   本机 Windows 改代码调试用这一节。和上面 1.1 / 1.2 的「只编译再上传 Linux」不是同一条路。
   不要跑 scripts/install-env/ 里的 Linux 脚本。脚本不会自动安装 MySQL 软件。

   前置：本机先装好 MySQL 或 MariaDB，服务要启动（默认端口 3306）。
   没有的话可自行安装，例如：winget install MariaDB.Server
   或官网：https://mariadb.org/download/   https://dev.mysql.com/downloads/mysql/
   装完把 mysql 的 bin 加到 PATH（能在 powershell 里打出 mysql 命令更好）。

   第一步：装 Node、依赖、复制 env
   打开 powershell，进入仓库根目录（有 apps\api、apps\admin 的那一层），执行：
   powershell -ExecutionPolicy Bypass -File scripts\dev\install-dev.ps1
   没有 Node 20+ 时会下载便携版（目录见 scripts\dev\dev.conf 的 NODE_HOME）。
   会给 apps\api 、 apps\admin 执行 npm 安装依赖。
   没有 apps\api\.env.dev 时，从 apps\api\.env.example 复制一份。
   没有 apps\api\.env 时，再从 .env.dev 复制一份（已有文件不覆盖）。
   .env 和 .env.dev  。

   第二步：改数据库连接（两份都要改，保持一样）
   打开这两个文件：
   apps\api\.env.dev     ← Nest 开发启动（npm run start:dev）只读这个
   apps\api\.env         ← Prisma 建表、npm run seed 读这个
   改 DATABASE_URL，格式：
   mysql://用户名:密码@127.0.0.1:3306/数据库名
   前面是连接用户，最后 / 后面是库名。例如：
   DATABASE_URL="mysql://users_manager:你的密码@127.0.0.1:3306/users_manager"
   管理员账号也可在这两份里改 ADMIN_EMAIL / ADMIN_PASSWORD（seed 用，库里已有该管理员则不改密）。

   第三步：建库、建表、写入管理员
   powershell -ExecutionPolicy Bypass -File scripts\dev\setup-dev-db.ps1
   脚本只读 .env 里的 DATABASE_URL，不会再问你一套应用账号。
   · 本机没有 MySQL / 3306 连不上：提示去装，脚本到此结束。
   · .env 里的用户已经能登录：跳过建用户，直接 prisma generate、db push、seed。
   · 用户还不存在：询问是否用本机 root 按 .env 建库、建用户并授权；同意后再输入 root 密码（空密码直接回车）。
   找不到 mysql.exe 时，把 MariaDB/MySQL 的 bin 加到 PATH 再跑一次。

   第四步：启动（开两个 powershell 窗口）
   窗口1：
   cd apps\api
   npm run start:dev
   API 默认 http://localhost:3000
   窗口2：
   cd apps\admin
   npm run dev
   管理端 Vite，接口会代理到 localhost:3000。浏览器打开终端里提示的本地地址。

   手机 App 本地调试（可选）：
   cd apps\mobile
   npm install
   确认 apps\mobile\src\api\api.endpoint.ts 指向本机 API（或改 scripts\mobile\mobile.conf 的 API_BASE 后再用打包脚本写入）。
   npx expo start
   真下单还要本机中间件（.env.dev 里 TRADE_MIDDLEWARE_BASE，默认 http://127.0.0.1:1820），只改页面可以先不装。

   脚本和可选配置：
   scripts\dev\install-dev.ps1
   scripts\dev\setup-dev-db.ps1
   scripts\dev\dev.conf
   细节：scripts\dev\README.txt

## 目录分工

| 目录 | 用途 |
|------|------|
| `scripts/install-env/` | 服务器先装环境，再 apply-dist |
| `scripts/deploy/` | Linux 上日常启停（start / restart / stop） |
| `scripts/deploy-windows/` | 本机编译 |
| `scripts/mobile/` | App（Expo）打包 |
| `scripts/gost/` | GOST 代理 |
| `scripts/dev/` | 本机 Windows 开发环境（Node / env / 建库） |

## 配置文件（脚本执行前先改）

| 用途 | 文件 |
|------|------|
| 服务器 | `install-env/floworder.conf` |
| 本地开发 API | `apps/api/.env.dev`（Nest 非 production 读取；从 `.env.example` 复制） |
| 服务器 API | `apps/api/.env`（configure 生成/改写；发布包勿带本机密文） |
| Windows 本机 | `deploy-windows/build.conf` |
| App | `mobile/mobile.conf`（本机，从 `mobile.conf.example` 复制） |
| 本机开发 | `scripts/dev/dev.conf` |

## 执行前必改配置

编辑：`scripts/install-env/floworder.conf`

一键安装不用先改这个文件。业务库账号、业务库密码、MariaDB root 密码都在命令里传。

手工分步时至少确认：

- `APP_ROOT` — 代码最终目录（上传必须进这里）
- `PORT` — 对外端口（常用 80）
- `DB_USER` / `DB_PASS` — 业务库账号和密码
- `MYSQL_ROOT_PASSWORD` — MariaDB root 密码。留空时安装脚本不会自动生成，命令里要带 `--mysql-root-pass`

本机 Windows 再改：`scripts/deploy-windows/build.conf`  
`SOURCE_ROOT`（本机源码）、`RELEASE_DIR`（上传包，默认 `dist-release`）、`NODE_HOME`

 
## 日常运维速查

| 场景 | 执行 |
|------|------|
| 装服务器环境 | `sudo bash scripts/install-env/install.sh` |
| 写业务配置 | `sudo bash scripts/install-env/configure.sh` |
| Windows 本机编译 | `scripts\deploy-windows\build.ps1` |
| Windows 产物上线 | `sudo bash scripts/install-env/apply-dist.sh` |
| Linux 启停 | `scripts/deploy/run/start.sh` / `restart.sh` / `stop.sh` |
| 本机开发 Node/依赖/env | `scripts\dev\install-dev.ps1` |
| 本机开发建库/prisma | `scripts\dev\setup-dev-db.ps1` |

## 别搞混

| 脚本 | 作用 |
|------|------|
| `install.sh` | 只装环境，不要代码也可以 |
| `configure.sh` | 有代码后写 `.env` + systemd |
| `build.ps1` | 本机编译，生成 `dist-release\` |
| `apply-dist.sh` | 产物在 Linux 上装依赖并重启（与 install 同目录，读同级 `floworder.conf`） |
| `start.sh` / `restart.sh` / `stop.sh` | Linux 上日常启停服务 |
