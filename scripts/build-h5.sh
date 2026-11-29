#!/usr/bin/env bash
# 导出 H5 到 apps/mobile/dist。
# 页面挂在 Nginx 站点根目录，接口写相对路径 /api。
# 浏览器会请求「打开页面的这台 Nginx」的 /api，由 Nginx 反代到后台。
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
if grep -R -E -q "https?://[^\"']+/api" dist; then
  echo "H5 包里仍有写死的后台地址，应只使用 /api" >&2
  exit 1
fi
echo "H5 已导出: ${MOBILE}/dist"
