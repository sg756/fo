h5-nginx/ · 单独安装 H5（Nginx）
============================================================

不随后台安装。另一台机器或同一台机器都可以，都是单独一条命令。
没有 Nginx 时会先安装。页面用 GitHub 上已编译的 h5-release.zip，用户不用自己编译。

公共包里的请求地址是占位 http://API_BASE/api，打包时不知道用户的服务器。
用户执行命令时自己填地址。脚本下载解压后，把编译文件里的占位改成
http://这台Nginx的IP:监听端口/api 。Nginx 再把 /api 转到命令里填的后台。
Android 打包的 -ApiBase 填同一个地址。

另一台机器（监听 80，反代到后台）：
  curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/h5-nginx/remote-install.sh \
    | sudo bash -s -- --api-host=后台IP --api-port=80 --site-host=这台Nginx的IP --port=80

和后台同一台机器（后台已占用 80，Nginx 换端口，反代填本机）：
  curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/h5-nginx/remote-install.sh \
    | sudo bash -s -- --api-host=127.0.0.1 --api-port=80 --site-host=这台Nginx的IP --port=8080

--api-host   后台那台机器的 IP。同一局域网填后台内网 IP。不要带 http://、端口或 /api。
--api-port   后台那台机器上接口的端口。管理端是 http://后台IP/ 时，这个端口是 80。
--site-host  这台 Nginx 的 IP。用户自己填，浏览器打开用它，并写进编译文件。
--port       这台 Nginx 的监听端口。和后台同一台机器时不要用 80。
少填任意一个会列出缺的项并退出。

装完打开 http://H5机IP:监听端口/ 。
更新页面或改后台地址时，再执行同一条命令。

手工只写 Nginx、不下载页面包时：
  改同目录 h5-nginx.conf 的 API_HOST / API_PORT / LISTEN_PORT
  sudo bash scripts/h5-nginx/install.sh


--------------------------------------------------------------------------------
文件
--------------------------------------------------------------------------------

  remote-install.sh  空机器 curl 一键
  install.sh         检测并安装 Nginx，写入反代
  h5-nginx.conf      手工安装时改这个
  README.txt         本说明
