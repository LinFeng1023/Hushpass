#!/bin/zsh
# Launch the local demo from Finder on macOS.
set -eu
cd -- "${0:A:h}"
if [[ -s "$HOME/.nvm/nvm.sh" ]] && ! command -v node >/dev/null; then
  source "$HOME/.nvm/nvm.sh"
fi
if ! command -v node >/dev/null; then
  print "Install Node.js 24 or 26, then reopen this file."
  exit 1
fi
export PORT="${PORT:-4174}"
url="http://127.0.0.1:$PORT"
is_ready() {
  curl --noproxy '*' -sf --max-time 1 "$url" | grep -q '<title>Hushpass'
}
if is_ready; then
  open "$url"
  exit 0
fi
if [[ ! -d node_modules || ! -d proof/node_modules || ! -d court/node_modules ]]; then
  npm run setup
fi
npm run build
(
  for attempt in {1..60}; do
    if is_ready; then
      open "$url"
      break
    fi
    sleep 0.5
  done
) &
exec node server/main.mjs
