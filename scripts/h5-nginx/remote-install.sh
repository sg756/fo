#!/usr/bin/env bash
# ============================================================
#  空 Linux 单独安装 H5（Nginx）。不随后台安装。
#  必须自己填：后台 IP、后台端口、这台 Nginx 的 IP、这台 Nginx 的监听端口。
#  公共包里的请求地址是打包时写死的。解压后改成用户填的 http://这台Nginx的IP:端口/api。
#  另一台机器：
#    curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/h5-nginx/remote-install.sh \
#      | sudo bash -s -- --api-host=后台IP --api-port=80 --site-host=这台Nginx的IP --port=80
#  和后台同一台机器时，80 已被后台占用，Nginx 换端口，反代填本机：
#    curl ... | sudo bash -s -- --api-host=127.0.0.1 --api-port=80 --site-host=这台Nginx的IP --port=8080
#  同一局域网时 --api-host 填后台内网地址。--site-host 填浏览器打开这台 H5 用的地址。
# ============================================================
set -euo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "请用 root 执行：curl ... | sudo bash -s -- --api-host=后台IP --api-port=80 --site-host=这台Nginx的IP --port=80" >&2
  exit 1
fi

FO_API_HOST="${FO_API_HOST:-}"
FO_API_PORT="${FO_API_PORT:-}"
FO_SITE_HOST="${FO_SITE_HOST:-}"
FO_LISTEN_PORT="${FO_LISTEN_PORT:-}"
FO_GH_TOKEN="${FO_GH_TOKEN:-${GH_TOKEN:-${GITHUB_TOKEN:-}}}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --api-host=*) FO_API_HOST="${1#*=}" ;;
    --api-port=*) FO_API_PORT="${1#*=}" ;;
    --site-host=*) FO_SITE_HOST="${1#*=}" ;;
    --port=*) FO_LISTEN_PORT="${1#*=}" ;;
    --gh-token=*) FO_GH_TOKEN="${1#*=}" ;;
    --api-host) shift; FO_API_HOST="${1:-}" ;;
    --api-port) shift; FO_API_PORT="${1:-}" ;;
    --site-host) shift; FO_SITE_HOST="${1:-}" ;;
    --port) shift; FO_LISTEN_PORT="${1:-}" ;;
    --gh-token) shift; FO_GH_TOKEN="${1:-}" ;;
    -h|--help)
      echo "用法: curl ... | sudo bash -s -- --api-host=后台IP --api-port=后台端口 --site-host=这台Nginx的IP --port=监听端口"
      echo "  --api-host   后台那台机器的 IP。同一局域网填后台内网 IP。不要带 http:// 和 /api。"
      echo "  --api-port   后台那台机器上接口的端口。管理端是 http://后台IP/ 时填 80。"
      echo "  --site-host  这台 Nginx 的 IP。浏览器打开页面用它，并写进编译文件的请求地址。"
      echo "  --port       这台 Nginx 的监听端口。和后台同一台机器时不要用 80。"
      exit 0
      ;;
    *)
      echo "未知参数: $1（需要 --api-host / --api-port / --site-host / --port）" >&2
      exit 1
      ;;
  esac
  shift
done

missing=()
[[ -z "${FO_API_HOST}" ]] && missing+=("--api-host")
[[ -z "${FO_API_PORT}" ]] && missing+=("--api-port")
[[ -z "${FO_SITE_HOST}" ]] && missing+=("--site-host")
[[ -z "${FO_LISTEN_PORT}" ]] && missing+=("--port")
if [[ ${#missing[@]} -gt 0 ]]; then
  echo "H5 安装缺少: ${missing[*]}" >&2
  echo "--api-host / --api-port 是后台那台。--site-host / --port 是这台 Nginx，会写进编译文件的请求地址。" >&2
  echo "示例: curl -fsSL https://raw.githubusercontent.com/sg756/fo/main/scripts/h5-nginx/remote-install.sh | sudo bash -s -- --api-host=后台IP --api-port=80 --site-host=这台Nginx的IP --port=80" >&2
  echo "同一台机器: --api-host=127.0.0.1 --api-port=80 --site-host=这台Nginx的IP --port=8080" >&2
  exit 1
fi
for h in FO_API_HOST FO_SITE_HOST; do
  v="${!h}"
  if [[ "${v}" == */* || "${v}" == *:* || "${v}" == http* ]]; then
    echo "${h} 只填 IP 或域名，不要带 http://、端口或 /api。当前=${v}" >&2
    exit 1
  fi
done
for n in FO_API_PORT FO_LISTEN_PORT; do
  v="${!n}"
  if ! [[ "${v}" =~ ^[0-9]+$ ]] || [[ "${v}" -lt 1 || "${v}" -gt 65535 ]]; then
    echo "${n} 必须是 1 到 65535 的端口，当前=${v}" >&2
    exit 1
  fi
done
if [[ ( "${FO_API_HOST}" == "127.0.0.1" || "${FO_API_HOST}" == "localhost" ) && "${FO_API_PORT}" == "${FO_LISTEN_PORT}" ]]; then
  echo "监听端口与后台端口相同，且反代指向本机。请把 --port 换成未被后台占用的端口，例如 8080。" >&2
  exit 1
fi

if [[ -n "${FO_GH_TOKEN}" ]]; then
  export GH_TOKEN="${FO_GH_TOKEN}"
  export GITHUB_TOKEN="${FO_GH_TOKEN}"
fi

REPO="${GITHUB_REPO:-sg756/fo}"
BRANCH="${GITHUB_BRANCH:-main}"
TAG="${GITHUB_RELEASE_TAG:-dist}"
BASE="https://raw.githubusercontent.com/${REPO}/${BRANCH}/scripts/h5-nginx"
ZIP_URL="https://github.com/${REPO}/releases/download/${TAG}/h5-release.zip"
WORKDIR="$(mktemp -d /tmp/fo-h5-XXXX)"
WEB_ROOT="${FO_WEB_ROOT:-/var/www/floworder-h5}"

echo "==> 下载 H5 安装脚本 ${REPO}@${BRANCH}"
if ! command -v curl >/dev/null 2>&1; then
  if command -v dnf >/dev/null 2>&1; then
    dnf -y install curl ca-certificates
  elif command -v yum >/dev/null 2>&1; then
    yum -y install curl ca-certificates
  elif command -v apt-get >/dev/null 2>&1; then
    apt-get update -y
    DEBIAN_FRONTEND=noninteractive apt-get install -y curl ca-certificates
  else
    echo "需要 curl" >&2
    exit 1
  fi
fi

curl_raw() {
  local url=$1
  local out=$2
  local args=(-fsSL --retry 3 -o "$out")
  if [[ -n "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ]]; then
    args+=(-H "Authorization: Bearer ${GH_TOKEN:-${GITHUB_TOKEN}}")
  fi
  curl "${args[@]}" "$url"
}

curl_raw "${BASE}/h5-nginx.conf" "${WORKDIR}/h5-nginx.conf"
curl_raw "${BASE}/install.sh" "${WORKDIR}/install.sh"
sed -i 's/\r$//' "${WORKDIR}/h5-nginx.conf" "${WORKDIR}/install.sh" 2>/dev/null || true
chmod +x "${WORKDIR}/install.sh"

echo "==> 检测并安装 Nginx，写入反代 ${FO_API_HOST}:${FO_API_PORT}，监听 ${FO_LISTEN_PORT}"
export FO_API_HOST FO_API_PORT FO_LISTEN_PORT FO_WEB_ROOT="${WEB_ROOT}"
bash "${WORKDIR}/install.sh"

if ! command -v unzip >/dev/null 2>&1; then
  if command -v dnf >/dev/null 2>&1; then
    dnf -y install unzip
  elif command -v yum >/dev/null 2>&1; then
    yum -y install unzip
  elif command -v apt-get >/dev/null 2>&1; then
    DEBIAN_FRONTEND=noninteractive apt-get install -y unzip
  else
    echo "需要 unzip" >&2
    exit 1
  fi
fi

echo "==> 下载 H5 发布包 ${ZIP_URL}"
ZIP="${WORKDIR}/h5-release.zip"
zip_args=(-fL --retry 3 -o "${ZIP}")
if [[ -n "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ]]; then
  zip_args+=(-H "Authorization: Bearer ${GH_TOKEN:-${GITHUB_TOKEN}}")
fi
if ! curl "${zip_args[@]}" "${ZIP_URL}"; then
  echo "无法下载 h5-release.zip。请确认 GitHub Release tag=${TAG} 已有该文件。" >&2
  exit 1
fi

echo "==> 覆盖静态页到 ${WEB_ROOT}"
mkdir -p "${WEB_ROOT}"
find "${WEB_ROOT}" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
unzip -qo "${ZIP}" -d "${WEB_ROOT}"
if [[ ! -f "${WEB_ROOT}/index.html" ]]; then
  inner="$(find "${WEB_ROOT}" -mindepth 2 -maxdepth 2 -type f -name index.html | head -n 1 || true)"
  if [[ -n "${inner}" ]]; then
    src="$(dirname "${inner}")"
    cp -a "${src}/." "${WEB_ROOT}/"
  fi
fi
if [[ ! -f "${WEB_ROOT}/index.html" ]]; then
  echo "H5 包里没有 index.html" >&2
  exit 1
fi

SITE_API="http://${FO_SITE_HOST}:${FO_LISTEN_PORT}/api"
echo "==> 把编译文件里的请求地址改成 ${SITE_API}"
mapfile -t old_urls < <(grep -R -h -o -E --binary-files=without-match 'https?://[^"'\''[:space:]]+/api' "${WEB_ROOT}" | grep -v '://exp.host/' | sort -u || true)
if [[ ${#old_urls[@]} -eq 0 ]]; then
  echo "编译文件里找不到写死的请求地址（http://某地址/api）。" >&2
  exit 1
fi
for old in "${old_urls[@]}"; do
  [[ -n "$old" ]] || continue
  echo "  替换 ${old}"
  mapfile -d '' api_files < <(grep -R -l -Z -F --binary-files=without-match "$old" "${WEB_ROOT}" || true)
  for f in "${api_files[@]}"; do
    [[ -n "$f" && -f "$f" ]] || continue
    sed -i "s#${old}#${SITE_API}#g" "$f"
  done
done
if grep -R -h -o -E --binary-files=without-match 'https?://[^"'\''[:space:]]+/api' "${WEB_ROOT}" | grep -v '://exp.host/' | grep -v -F "${SITE_API}" | grep -q .; then
  echo "编译文件里的请求地址没有改完。" >&2
  exit 1
fi
if ! grep -R -q -F --binary-files=without-match "${SITE_API}" "${WEB_ROOT}"; then
  echo "编译文件里没有写成 ${SITE_API}。" >&2
  exit 1
fi
if command -v restorecon >/dev/null 2>&1; then
  restorecon -RF "${WEB_ROOT}" >/dev/null 2>&1 || true
fi
nginx -t
systemctl reload nginx || systemctl restart nginx

echo
echo "【H5】安装完成。"
echo "  页面: http://${FO_SITE_HOST}:${FO_LISTEN_PORT}/"
echo "  API_BASE: ${SITE_API}"
echo "  反代到后台: http://${FO_API_HOST}:${FO_API_PORT}/api/"
echo "  静态目录: ${WEB_ROOT}"
echo "  更新页面或改地址时，再执行同一条命令。"
