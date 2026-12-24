#!/bin/bash
cd "$(dirname "$0")" || exit 1
fail() {
  echo "$1"
  read -r -p "Enter キーで閉じます"
  exit 1
}
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" 2>/dev/null ||
  fail "Node.js 22.13 以上が必要です。https://nodejs.org/ja/download から LTS 版を入れて、もう一度開いてください。"
echo "準備しています。初回は数分かかります。"
FAILED="起動できませんでした。上に出ている内容を確かめてください。"
npx --yes yarn@1.22.22 install --frozen-lockfile --silent || fail "$FAILED"
npx --yes yarn@1.22.22 --silent build --logLevel warn || fail "$FAILED"
npx --yes yarn@1.22.22 --silent start || fail "$FAILED"
