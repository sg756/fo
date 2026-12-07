================================================================================
FlowOrder / users-manager 运维脚本总说明
================================================================================

本机 Windows 编译（或 GitHub Actions），Linux 一键拉包安装。

目录分工（名字一眼秒懂）：

  scripts/install-env/      → 服务器装环境；空机 curl remote-bootstrap 一键
  scripts/deploy/           → Linux 上日常启停（start / restart / stop）
  scripts/deploy-windows/   → Windows：本机编译 → dist-release + zip
  scripts/pack-dist-release.sh → 把 dist-release/ 打成 zip（CI / Linux）
  scripts/mobile/           → App（Expo）打包
  scripts/gost/             → GOST 代理
  scripts/h5-nginx/         → 另一台机 nginx 托管 H5 + /api 反代
  scripts/dev/              → 本机 Windows 开发环境（Node / env / 建库）

下面命令里的账号、密码、地址都是占位。不要把真密码、Token、服务器地址写进仓库。

服务器安装 / 更新（CentOS 9。只装后台和管理端，不含 H5）：
  curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/install-env/remote-bootstrap.sh | sudo bash -s -- --db-user=users_flow --db-pass='你的密码' --mysql-root-pass='你的root密码'
  私有仓先 export GH_TOKEN=你的PAT
  更新再跑同一条，密码填同一组。不安装、不覆盖 H5。不改 .env 里的私钥、助记词、JWT、ENC_KEY、管理员密码。

H5（单独安装，不随后台。另一台机器用 80；同一台机器换一个未被占用的端口）：
  curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/h5-nginx/remote-install.sh | sudo bash -s -- --api-host=后台IP --api-port=80 --site-host=这台Nginx的IP --port=80
  --api-host / --api-port  后台那台。同一局域网 --api-host 填后台内网 IP。
  --site-host / --port     这台 Nginx。用户自己填，写进编译文件的请求地址。
  同一台机器：--api-host=127.0.0.1 --api-port=80 --site-host=这台Nginx的IP --port=8080
  没装 Nginx 会先安装。下载解压后，把编译文件里的 http://API_BASE/api 改成 http://这台Nginx的IP:端口/api，再转到后台那台。

GOST 代理（CentOS 9，端口默认 1080）：
  curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/gost/install-gost-centos9.sh | sudo bash -s -- --user='你的账号' --pass='你的密码'

手机版打包（空 Windows，在已打开的 PowerShell 里粘贴）：
  Set-ExecutionPolicy Bypass -Scope Process -Force; $d = Join-Path $env:TEMP 'fo-app.ps1'; irm 'https://raw.githubusercontent.com/sg756/fo/main/scripts/mobile/remote-one-click.ps1' -OutFile $d; & $d -ApiBase 'http://这台Nginx的IP:端口/api' -AppName '你的应用名' -PackageName 'com.example.app'
  -ApiBase 与 H5 相同，填 http://这台Nginx的IP:端口/api。手机不直连后台。地址变了就改这个参数，不用改脚本。
  换 Expo 账号只在这一次加上 -sw，下次不要加：
  Set-ExecutionPolicy Bypass -Scope Process -Force; $d = Join-Path $env:TEMP 'fo-app.ps1'; irm 'https://raw.githubusercontent.com/sg756/fo/main/scripts/mobile/remote-one-click.ps1' -OutFile $d; & $d -sw -ApiBase 'http://这台Nginx的IP:端口/api' -AppName '你的应用名' -PackageName 'com.example.app'
  私有仓加 -GhToken '你的PAT'。已有 Token 再加 -ExpoToken "你的ExpoToken"

配置文件（脚本执行前先改）：
  服务器：install-env/floworder.conf
  本地开发 API：apps/api/.env.dev（Nest 非 production 读取；从 .env.example 复制）
  服务器 API：apps/api/.env（configure 生成/改写；发布包勿带本机密文）
  Windows 本机：deploy-windows/build.conf
  App：mobile/mobile.conf
  本机开发：dev/dev.conf


--------------------------------------------------------------------------------
执行前必改配置
--------------------------------------------------------------------------------

  编辑：scripts/install-env/floworder.conf

  一键安装不用先改这个文件。业务库账号、业务库密码、MariaDB root 密码都在命令里传。

  手工分步时至少确认：
    APP_ROOT              代码最终目录（上传必须进这里）
    PORT                  对外端口（常用 80）
    DB_USER / DB_PASS     业务库账号和密码
    MYSQL_ROOT_PASSWORD   MariaDB root 密码，命令行用 --mysql-root-pass，脚本不自动生成

  本机 Windows 再改：deploy-windows/build.conf
    SOURCE_ROOT（本机源码）、RELEASE_DIR（上传包，默认 dist-release）、NODE_HOME


--------------------------------------------------------------------------------
完整顺序
--------------------------------------------------------------------------------

  —— 服务器（首次）——
  1) 改 install-env/floworder.conf
  2) sudo bash scripts/install-env/install.sh
  3) 把代码放到服务器 APP_ROOT（上传整仓或至少后续 configure 所需文件）
  4) sudo bash scripts/install-env/configure.sh
     改 apps/api/.env 生产密钥
     （HD_MNEMONIC 由 configure 首次自动生成并保留，勿改、勿用本机 .env.dev 覆盖）
     管理员账号：configure 只写入 ADMIN_*；首次 apply-dist 会自动 seed 进库

  —— 本机 Windows（每次发版）——
  5) 改 deploy-windows/build.conf（如需要）
  6) powershell -ExecutionPolicy Bypass -File scripts\deploy-windows\build.ps1
     → 生成 dist-release\（与服务器 APP_ROOT 同结构）

  —— 再回服务器 ——
  7) 将 dist-release\ 内容覆盖到 APP_ROOT（勿传 node_modules）
  8) sudo bash scripts/install-env/apply-dist.sh

  细节：scripts/deploy-windows/README.txt


--------------------------------------------------------------------------------
日常运维速查
--------------------------------------------------------------------------------

  场景                              执行
  --------------------------------  ------------------------------------------
  装服务器环境                       sudo bash scripts/install-env/install.sh
  写业务配置                         sudo bash scripts/install-env/configure.sh
  Windows 本机编译                   scripts\deploy-windows\build.ps1
  Windows 产物上线                   sudo bash scripts/install-env/apply-dist.sh
  Linux 启停                         scripts/deploy/run/start|restart|stop.sh
  导出线上库到本机测试               sudo bash scripts/install-env/export-db.sh
                                     再 scripts\dev\import-linux-db.ps1 -Dump <sql>
  备份本机库                         scripts\dev\backup-db.cmd


--------------------------------------------------------------------------------
别搞混
--------------------------------------------------------------------------------

  install.sh     只装环境，不要代码也可以
  configure.sh   有代码后写 .env + systemd
  build.ps1      本机编译，生成 dist-release\
  apply-dist.sh  产物在 Linux 上装依赖并重启（与 install 同目录，读同级 floworder.conf）
  start/restart/stop.sh  Linux 上日常启停
================================================================================
