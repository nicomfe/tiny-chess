#!/usr/bin/env bash
# Focused checks for packaging and extracting the production vendor archive.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKDIR="$(mktemp -d "${TMPDIR:-/tmp}/tiny-chess-vendor-archive.XXXXXX")"
trap 'rm -rf "${WORKDIR}"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

pass() {
  echo "PASS: $*"
}

make_bundle() {
  local bundle="$1"
  mkdir -p "${bundle}/vendor/acme" "${bundle}/public"
  printf 'lock-v1\n' > "${bundle}/composer.lock"
  printf '<?php\nreturn true;\n' > "${bundle}/vendor/autoload.php"
  printf 'acme\n' > "${bundle}/vendor/acme/Lib.php"
}

# --- package ---
BUNDLE="${WORKDIR}/bundle"
ARCHIVE="${WORKDIR}/vendor.zip"
HASH_FILE="${WORKDIR}/vendor.sha256"
make_bundle "${BUNDLE}"

"${ROOT}/scripts/package-vendor-archive.sh" "${BUNDLE}" "${ARCHIVE}" "${HASH_FILE}"

[[ -f "${ARCHIVE}" ]] || fail "package script did not write the archive"
[[ -f "${HASH_FILE}" ]] || fail "package script did not write the hash file"
HASH="$(tr -d '[:space:]' < "${HASH_FILE}")"
[[ "${HASH}" =~ ^[a-f0-9]{64}$ ]] || fail "hash is not a sha256 hex digest"
unzip -l "${ARCHIVE}" | grep 'vendor/autoload.php' >/dev/null || fail "archive is missing vendor/autoload.php"
unzip -l "${ARCHIVE}" | grep 'vendor/acme/Lib.php' >/dev/null || fail "archive is missing vendor/acme/Lib.php"
pass "package writes a vendor zip and composer.lock hash"

# --- extract success from public/ ---
SERVER="${WORKDIR}/server-public"
mkdir -p "${SERVER}/public" "${SERVER}/vendor/stale"
printf 'old\n' > "${SERVER}/vendor/stale/Old.php"
cp "${ARCHIVE}" "${SERVER}/vendor-deploy.zip"
TOKEN="test-token-public"
sed \
  -e "s/__TOKEN__/${TOKEN}/g" \
  -e "s/__ZIP_NAME__/vendor-deploy.zip/g" \
  -e "s/__HASH__/${HASH}/g" \
  "${ROOT}/scripts/extract-vendor.php" > "${SERVER}/public/extract-vendor.php"

php "${SERVER}/public/extract-vendor.php" "${TOKEN}" > "${WORKDIR}/extract-public.out"
grep -qx "OK ${HASH}" "${WORKDIR}/extract-public.out" || fail "public extract did not print OK with hash"
[[ -f "${SERVER}/vendor/autoload.php" ]] || fail "extract did not restore vendor/autoload.php"
[[ -f "${SERVER}/vendor/acme/Lib.php" ]] || fail "extract did not restore vendor/acme/Lib.php"
[[ ! -e "${SERVER}/vendor/stale/Old.php" ]] || fail "extract left stale vendor files in place"
[[ "$(tr -d '[:space:]' < "${SERVER}/.vendor-sha256")" == "${HASH}" ]] || fail "extract did not write .vendor-sha256"
[[ ! -e "${SERVER}/vendor-deploy.zip" ]] || fail "extract left the zip on disk"
pass "extract from public/ replaces vendor and records the hash"

# --- extract success from upload root ---
SERVER_ROOT="${WORKDIR}/server-root"
mkdir -p "${SERVER_ROOT}"
cp "${ARCHIVE}" "${SERVER_ROOT}/vendor-deploy.zip"
TOKEN_ROOT="test-token-root"
sed \
  -e "s/__TOKEN__/${TOKEN_ROOT}/g" \
  -e "s/__ZIP_NAME__/vendor-deploy.zip/g" \
  -e "s/__HASH__/${HASH}/g" \
  "${ROOT}/scripts/extract-vendor.php" > "${SERVER_ROOT}/extract-vendor.php"

php "${SERVER_ROOT}/extract-vendor.php" "${TOKEN_ROOT}" > "${WORKDIR}/extract-root.out"
grep -qx "OK ${HASH}" "${WORKDIR}/extract-root.out" || fail "root extract did not print OK with hash"
[[ -f "${SERVER_ROOT}/vendor/autoload.php" ]] || fail "root extract did not restore vendor/autoload.php"
pass "extract from the upload root replaces vendor"

# --- reject bad token ---
SERVER_BAD="${WORKDIR}/server-bad"
mkdir -p "${SERVER_BAD}/public"
cp "${ARCHIVE}" "${SERVER_BAD}/vendor-deploy.zip"
sed \
  -e "s/__TOKEN__/expected-token/g" \
  -e "s/__ZIP_NAME__/vendor-deploy.zip/g" \
  -e "s/__HASH__/${HASH}/g" \
  "${ROOT}/scripts/extract-vendor.php" > "${SERVER_BAD}/public/extract-vendor.php"

if php "${SERVER_BAD}/public/extract-vendor.php" "wrong-token" > "${WORKDIR}/extract-bad.out" 2> "${WORKDIR}/extract-bad.err"; then
  fail "extract accepted a wrong token"
fi
[[ ! -e "${SERVER_BAD}/vendor/autoload.php" ]] || fail "wrong token still extracted vendor"
pass "extract rejects a wrong token"

# --- reject zip slip ---
SLIP_DIR="${WORKDIR}/slip"
mkdir -p "${SLIP_DIR}/public" "${SLIP_DIR}/payload"
printf 'nope\n' > "${SLIP_DIR}/payload/outside.php"
(
  cd "${SLIP_DIR}/payload"
  zip -q "${SLIP_DIR}/vendor-deploy.zip" ../payload/outside.php
)
# Recreate a traversal entry: vendor/../../outside.php
python3 - <<PY
import zipfile
from pathlib import Path
slip = Path("${SLIP_DIR}")
with zipfile.ZipFile(slip / "vendor-deploy.zip", "w") as zf:
    zf.writestr("vendor/../../outside.php", "pwned\\n")
    zf.writestr("vendor/autoload.php", "<?php\\n")
PY
sed \
  -e "s/__TOKEN__/slip-token/g" \
  -e "s/__ZIP_NAME__/vendor-deploy.zip/g" \
  -e "s/__HASH__/${HASH}/g" \
  "${ROOT}/scripts/extract-vendor.php" > "${SLIP_DIR}/public/extract-vendor.php"

if php "${SLIP_DIR}/public/extract-vendor.php" "slip-token" > "${WORKDIR}/extract-slip.out" 2> "${WORKDIR}/extract-slip.err"; then
  fail "extract accepted a zip-slip archive"
fi
[[ ! -e "${WORKDIR}/outside.php" ]] || fail "zip-slip wrote outside the server root"
[[ ! -e "${SLIP_DIR}/outside.php" ]] || fail "zip-slip wrote outside vendor/"
pass "extract rejects zip-slip paths"

# --- HTTP extract ---
HTTP_DIR="${WORKDIR}/http"
mkdir -p "${HTTP_DIR}/public"
cp "${ARCHIVE}" "${HTTP_DIR}/vendor-deploy.zip"
TOKEN_HTTP="http-token"
sed \
  -e "s/__TOKEN__/${TOKEN_HTTP}/g" \
  -e "s/__ZIP_NAME__/vendor-deploy.zip/g" \
  -e "s/__HASH__/${HASH}/g" \
  "${ROOT}/scripts/extract-vendor.php" > "${HTTP_DIR}/public/extract-vendor.php"

php -S 127.0.0.1:8099 -t "${HTTP_DIR}/public" > "${WORKDIR}/php-s.log" 2>&1 &
PHP_PID=$!
trap 'kill "${PHP_PID}" >/dev/null 2>&1 || true; rm -rf "${WORKDIR}"' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if curl -sS -o /dev/null "http://127.0.0.1:8099/extract-vendor.php?token=wrong"; then
    break
  fi
  sleep 0.1
done

HTTP_BAD_CODE="$(curl -sS -o "${WORKDIR}/http-bad.out" -w '%{http_code}' "http://127.0.0.1:8099/extract-vendor.php?token=wrong")"
[[ "${HTTP_BAD_CODE}" == "403" ]] || fail "HTTP wrong token status was ${HTTP_BAD_CODE}"
grep -qx 'Forbidden.' "${WORKDIR}/http-bad.out" || fail "HTTP wrong token body was not Forbidden."
[[ ! -e "${HTTP_DIR}/vendor/autoload.php" ]] || fail "HTTP wrong token extracted vendor"
pass "HTTP extract rejects a wrong token"

HTTP_OK="$(curl -fsS "http://127.0.0.1:8099/extract-vendor.php?token=${TOKEN_HTTP}")"
[[ "${HTTP_OK}" == "OK ${HASH}" ]] || fail "HTTP extract did not return OK with hash"
[[ -f "${HTTP_DIR}/vendor/autoload.php" ]] || fail "HTTP extract did not restore vendor/autoload.php"
pass "HTTP extract succeeds with a valid token"
kill "${PHP_PID}" >/dev/null 2>&1 || true

# --- FTP exclude must keep Chessground and skip Composer vendor ---
python3 - <<PY
from pathlib import Path
text = Path("${ROOT}/.github/workflows/deploy.yml").read_text()
if "**/vendor/**" in text or "            **/vendor\n" in text or "            vendor\n" in text:
    raise SystemExit("FAIL: FTP exclude still uses a vendor glob that can match public/assets/vendor")
if "            vendor/**\n" not in text:
    raise SystemExit("FAIL: FTP exclude is missing root vendor/**")
print("PASS: FTP exclude targets Composer vendor only")
PY

echo "All vendor archive checks passed."
