#!/usr/bin/env bash
#
# Builds public/chyrp.zip: a Chyrp release, installed on SQLite and filled with
# the sample content of Chyrp's own tools/seed.php. The demo unpacks it in the
# visitor's browser.
#
# Usage:
#   tools/build-chyrp.sh [version]
#
# The version (default: the one in chyrp-version) is a tag of the repository in
# $CHYRP_REPO (default: https://github.com/chyrp/chyrp.git; a local path works).
# Needs git, zip, curl and PHP 8.3+ with pdo_sqlite and gd.

set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
version="${1:-$(cat "$root/chyrp-version")}"
repo="${CHYRP_REPO:-https://github.com/chyrp/chyrp.git}"
work="$root/.build"
port="${PORT:-8791}"

rm -rf "$work"
mkdir -p "$work/data"

echo "Fetching Chyrp $version."
[ -d "$repo" ] && repo="file://$(cd "$repo" && pwd)"
git -c advice.detachedHead=false clone -q --depth 1 --branch "v${version#v}" "$repo" "$work/www"
rm -rf "$work/www/.git"

echo "Installing on SQLite."
php -S "127.0.0.1:$port" -t "$work/www" > "$work/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for _ in $(seq 50); do
    curl -s -o /dev/null "http://127.0.0.1:$port/install.php" && break
    sleep 0.2
done

fields=()
for field in adapter=sqlite host= username= password= "database=$work/data/demo.db" prefix= \
             "name=Chyrp Demo" "description=Running entirely in your browser" timezone=UTC \
             login=admin password_1=admin password_2=admin email=admin@example.test; do
    fields+=(--data-urlencode "$field")
done
curl -sf -o "$work/install.html" -H "Origin: http://127.0.0.1:$port" "http://127.0.0.1:$port/install.php" "${fields[@]}"
grep -q "successfully installed" "$work/install.html" || { echo "The installer did not finish." >&2; exit 1; }

kill "$server"
wait "$server" 2>/dev/null || true
trap - EXIT

echo "Adding sample content."
(cd "$work/www" && php tools/seed.php > "$work/seed.log" 2>&1) || { cat "$work/seed.log" >&2; exit 1; }

php "$root/tools/demo-settings.php" "$work/www" "$work/data/demo.db"
printf '%s' "http://127.0.0.1:$port" > "$work/data/build-url.txt"

echo "Packing."
(cd "$work/www" && rm -rf tools tests .github .ddev .vscode .gitattributes .gitignore install.php upgrade.php \
    package.json package-lock.json composer.json composer.lock CONTRIBUTING.md SECURITY.md STYLE triggers_list)
find "$work" -name .DS_Store -delete

mkdir -p "$root/public"
rm -f "$root/public/chyrp.zip"
(cd "$work" && zip -q -r -9 "$root/public/chyrp.zip" www data)

echo "$version" > "$root/public/chyrp-version.txt"
echo "Built public/chyrp.zip ($(du -h "$root/public/chyrp.zip" | cut -f1)) with Chyrp $version."
