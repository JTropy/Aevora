#!/bin/zsh
set -eu
cd -- "${0:A:h}"
if [[ ! -f Aevora.html ]]; then
  if [[ ! -d node_modules ]]; then
    npm ci --ignore-scripts --no-audit --no-fund
  fi
  npm run build
fi
/usr/bin/open -a 'Google Chrome' "$PWD/Aevora.html"
