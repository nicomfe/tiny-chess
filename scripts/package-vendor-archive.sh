#!/usr/bin/env bash
# Zips dist/vendor into one archive and records the composer.lock hash.
set -euo pipefail

BUNDLE="${1:-}"
ARCHIVE="${2:-}"
HASH_FILE="${3:-}"

if [[ -z "${BUNDLE}" || -z "${ARCHIVE}" || -z "${HASH_FILE}" ]]; then
  echo "Usage: $0 <bundle-dir> <archive-path> <hash-file>" >&2
  exit 1
fi

if [[ ! -d "${BUNDLE}/vendor" ]]; then
  echo "Missing ${BUNDLE}/vendor" >&2
  exit 1
fi

if [[ ! -f "${BUNDLE}/composer.lock" ]]; then
  echo "Missing ${BUNDLE}/composer.lock" >&2
  exit 1
fi

mkdir -p "$(dirname "${ARCHIVE}")" "$(dirname "${HASH_FILE}")"
rm -f "${ARCHIVE}"

(
  cd "${BUNDLE}"
  zip -qr "${ARCHIVE}" vendor
)

if command -v shasum >/dev/null 2>&1; then
  HASH="$(shasum -a 256 "${BUNDLE}/composer.lock" | awk '{print $1}')"
elif command -v sha256sum >/dev/null 2>&1; then
  HASH="$(sha256sum "${BUNDLE}/composer.lock" | awk '{print $1}')"
else
  echo "Need shasum or sha256sum to hash composer.lock" >&2
  exit 1
fi

printf '%s\n' "${HASH}" > "${HASH_FILE}"
echo "Packed vendor archive ${ARCHIVE} (${HASH})"
