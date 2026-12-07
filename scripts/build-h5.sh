#!/usr/bin/env bash
# 导出 H5 到 apps/mobile/dist。
# 包里接口地址固定写成 http://API_BASE/api。
# 安装时在编译后的文件里把这段换成这台 Nginx 的 http://IP:端口/api。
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
 * H5 发布包占位。安装脚本在编译文件里把 http://API_BASE/api 换成这台 Nginx 的地址。
 * 只写一份地址。两份相同字符串挨在一起时，安装脚本会把中间的变量名一起换掉，网页取值变成未定义的 n。
 */
const packagedBase = 'http://API_BASE/api';
export const PACKAGED_API_BASE = packagedBase;
export const PACKAGED_WEB_API_BASE = packagedBase;
EOF

npm ci
npx expo export --platform web --output-dir dist
test -f dist/index.html
if ! grep -R --include='*.js' -q 'http://API_BASE/api' dist; then
  echo "H5 包里没有可替换的 API_BASE" >&2
  exit 1
fi
if grep -R --include='*.js' -E -o 'https?://[^"'\''[:space:]]+/api' dist | grep -v 'http://API_BASE/api' | grep -v '://exp.host/' | grep -q .; then
  echo "H5 包里仍有写死的后台地址" >&2
  exit 1
fi
echo "H5 已导出: ${MOBILE}/dist"
