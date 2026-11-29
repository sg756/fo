#!/usr/bin/env bash
# 导出 H5 到 apps/mobile/dist。
# 公共包不写用户的 IP。页面优先读 window.__FO_API_BASE__，
# 安装脚本把它写成「浏览器正在打开的这台 Nginx」+ /api。
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MOBILE="${ROOT}/apps/mobile"
cd "${MOBILE}"

if [[ ! -f app.json ]]; then
  cp app.json.example app.json
fi

endpoint="src/api/api.endpoint.ts"
endpoint_bak="$(mktemp)"
app_bak="$(mktemp)"
cp "${endpoint}" "${endpoint_bak}"
cp app.json "${app_bak}"
restore_sources() {
  cp "${endpoint_bak}" "${endpoint}"
  cp "${app_bak}" app.json
  rm -f "${endpoint_bak}" "${app_bak}"
}
trap restore_sources EXIT

node <<'EOF'
const fs = require('fs');
const p = 'app.json';
const j = JSON.parse(fs.readFileSync(p, 'utf8'));
j.expo.experiments = j.expo.experiments || {};
j.expo.experiments.baseUrl = '/';
fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
EOF

cat > "${endpoint}" <<'EOF'
/**
 * H5 发布包接口用相对路径。浏览器请求当前 Nginx 的 /api。
 */
export const PACKAGED_API_BASE = '/api';
export const PACKAGED_WEB_API_BASE = '/api';
EOF

npm ci
npx expo export --platform web --output-dir dist
test -f dist/index.html
if ! grep -R --include='*.js' -q '__FO_API_BASE__' dist; then
  echo "H5 包没有读取安装时写入的接口地址" >&2
  exit 1
fi
if grep -R --include='*.js' -E -q "https?://[^\"']+/api" dist; then
  echo "H5 包里仍有写死的后台地址" >&2
  exit 1
fi
echo "H5 已导出: ${MOBILE}/dist"
