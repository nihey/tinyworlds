#!/usr/bin/env bash
# Runs `deploy.sh release` against a server, an API and builds that are all pretend, and checks
# the order things happen in: what reaches main goes live by itself, so a mistake here would
# first be seen in production. Nothing leaves the machine. (.github/workflows/check.yml)
#
#   deploy/release-test.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# ---- the pretend commands, first on the PATH -------------------------------------------------

mkdir -p "$TMP/bin"
# "server:<path>" is a folder here; each upload into the site is a line in the log ("replace" when
# it also deletes what the server has beyond it)
cat >"$TMP/bin/rsync" <<'STUB'
#!/usr/bin/env bash
args=()
for arg in "$@"; do args+=("${arg#server:}"); done
if [[ "${!#}" == server:*/site/* ]]; then
  how=upload
  [[ " $* " == *" --delete "* ]] && how=replace
  echo "$how ${!###*/site/}" >>"$LOG"
fi
exec "$REAL_RSYNC" "${args[@]}"
STUB
# the deploy webhook, and the API: a new process answers API_TAKES seconds after it was asked for
cat >"$TMP/bin/curl" <<'STUB'
#!/usr/bin/env bash
if [[ "$*" == *example.com/hook* ]]; then
  echo "api asked" >>"$LOG"
  date +%s >"$STATE/asked"
  printf '%s' "${HOOK_ANSWER:-200}"
else
  up=$(($(date +%s) - $(<"$STATE/asked") - API_TAKES))
  if ((up < 0)); then up=99999; elif [[ ! -f "$STATE/up" ]]; then echo "api up" >>"$LOG"; touch "$STATE/up"; fi
  echo "{\"data\":{\"uptime\":$up}}"
fi
STUB
cat >"$TMP/bin/npm" <<'STUB'
#!/usr/bin/env bash
[[ "$1 $2" == "run build" ]] || exit 0
[[ "${FAIL_BUILD:-}" == "$NEXT_PUBLIC_TARGET" ]] && exit 1
echo "built $NEXT_PUBLIC_TARGET" >>"$LOG"
mkdir -p out/_next out/og
echo new >"out/_next/$NEXT_PUBLIC_TARGET-new.js"
if [[ "$NEXT_PUBLIC_TARGET" == home ]]; then echo new >out/index.html; exit; fi
for world in $SITE_WORLDS; do
  mkdir -p "out/$world" && echo new >"out/$world/index.html" && echo card >"out/og/$world.jpg"
done
STUB
printf '#!/usr/bin/env bash\nexit 0\n' >"$TMP/bin/ssh"
chmod +x "$TMP/bin/"*
REAL_RSYNC="$(command -v rsync)"
export REAL_RSYNC

SITE_WORLDS="$(sed -n '/^export const WORLDS/,/^};/p' "$ROOT/tinyworlds-frontend/src/worlds/index.ts" |
  sed -nE 's/^ +([a-z0-9]+),$/\1/p' | tr '\n' ' ')"
export SITE_WORLDS

# ---- a scenario: <name> <what changed since the server's commit: api, viewers> <VAR=value>... --
# COMMAND is what deploy.sh is asked for, "release" unless it says otherwise.

scenario() {
  local changed="$2" dir="$TMP/$1" world status=0
  shift 2
  mkdir -p "$dir/state" "$dir/server/deployed"
  git clone -q --no-hardlinks --depth 1 "file://$ROOT" "$dir/repo"
  # this checkout's scripts, committed or not
  cp "$ROOT"/deploy/*.sh "$ROOT/deploy/walk-check.mjs" "$ROOT/deploy/nginx.conf" "$dir/repo/deploy/"
  (
    cd "$dir/repo"
    # the pictures only have to be there: each build copies them
    find tinyworlds-frontend/public tinyworlds-videos -type f -size +8k -exec truncate -s 0 {} +
    git config user.email test@example.com
    git config user.name test
    git add -A && git commit -q --allow-empty -m deployed
    git rev-parse HEAD | tee "$dir/server/deployed/api" >"$dir/server/deployed/viewers"
    [[ "$changed" == *api* ]] && echo >>tinyworlds-api/package.json
    [[ "$changed" == *viewers* ]] && echo >>tinyworlds-frontend/package.json
    git commit -q -am change
    git update-ref refs/remotes/origin/main HEAD
    mkdir -p tinyworlds-frontend/node_modules
  )
  # the site as the last deploy left it, from when each world still had scripts of its own
  mkdir -p "$dir/server/site/"{_next,maps/_next}
  touch "$dir/server/site/_next/home-old.js" "$dir/server/site/maps/_next/maps-old.js"
  for world in $SITE_WORLDS; do
    mkdir -p "$dir/server/site/$world/"{_next,data/walk,data/grid}
    echo "the old one" | tee "$dir/server/site/$world/index.html" >"$dir/server/site/$world/_next/old.js"
    touch "$dir/server/site/$world/data/"{manifest.json,quiz.en-US.json,walk/walk.json,grid/manifest.json}
  done
  env PATH="$TMP/bin:$PATH" LOG="$dir/log" STATE="$dir/state" API_TAKES=4 API_POLL=1 \
    DEPLOY_HOST=server DEPLOY_DIR="$dir/server" DEPLOY_URL=https://example.com API_URL=/api/graphql \
    API_DEPLOY_WEBHOOK=https://example.com/hook ANNOUNCE_HOST=server COMMAND=release "$@" \
    bash -c '"$0/repo/deploy/deploy.sh" $COMMAND' "$dir" >"$dir/out" 2>&1 || status=$?
  echo "$status" >"$dir/status"
}

# ---- what each must have done -----------------------------------------------------------------

FAILED=0
expect() {
  local name="$1" what="$2"
  shift 2
  if "$@"; then echo "ok   $name: $what"; else
    echo "FAIL $name: $what" >&2
    FAILED=1
  fi
}
# the line of the first (or last) log entry that starts with <text>; 0 when there is none
first() { grep -n -m1 "^$2" "$TMP/$1/log" 2>/dev/null | cut -d: -f1 | grep . || echo 0; }
last() { grep -n "^$2" "$TMP/$1/log" 2>/dev/null | tail -n1 | cut -d: -f1 | grep . || echo 0; }
before() { (($2 > 0 && $3 > 0 && $2 < $3)); }
exits() { [[ "$(<"$TMP/$1/status")" == "$2" ]]; }
fails() { ! exits "$1" 0; }
recorded() { [[ "$(<"$TMP/$1/server/deployed/$2")" == "$(git -C "$TMP/$1/repo" rev-parse HEAD)" ]]; }
unrecorded() { ! recorded "$@"; }
none() { [[ "$(first "$1" "$2")" == 0 ]]; }
nothing_sent() { none "$1" upload && none "$1" replace; }
has() { [[ -f "$TMP/$1/server/site/$2" ]]; }
lacks() { ! has "$@"; }
page_is() { [[ "$(<"$TMP/$1/server/site/$2/index.html")" == "$3" ]]; }
every_page_is_new() {
  local world
  for world in $SITE_WORLDS; do
    page_is "$1" "$world" new && has "$1" "$world/og/$world.jpg" && has "$1" "$world/data/manifest.json" &&
      lacks "$1" "$world/_next/old.js" || return
  done
}

scenario both "api viewers" &
scenario api-refused "api viewers" HOOK_ANSWER=500 &
scenario build-fails "api viewers" FAIL_BUILD=maps &
scenario viewers-only "viewers" &
scenario api-only "api" &
scenario one-world "viewers" COMMAND="tinyrao --no-data" &
wait

expect both "succeeds" exits both 0
expect both "builds the maps while the API is on its way" before both "$(last both 'built maps')" "$(first both 'api up')"
expect both "builds the front page once the new API answers" before both "$(first both 'api up')" "$(first both 'built home')"
expect both "uploads nothing before the new API answers" before both "$(first both 'api up')" "$(first both 'upload')"
expect both "sends the maps' scripts before their pages" before both "$(first both 'upload maps/_next')" "$(first both 'replace $')"
expect both "sweeps the maps' old scripts after their pages" before both "$(first both 'replace $')" "$(first both 'replace maps/_next')"
expect both "sends the front page last" before both "$(first both 'replace maps/_next')" "$(first both 'upload $')"
expect both "sweeps the front page's old scripts after it" before both "$(first both 'upload $')" "$(first both 'replace _next')"
expect both "leaves every world its new page, its card and its data" every_page_is_new both
expect both "keeps the new scripts" has both maps/_next/maps-new.js
expect both "keeps no old script" lacks both maps/_next/maps-old.js
expect both "records the API" recorded both api
expect both "records the viewers" recorded both viewers

expect api-refused "fails" fails api-refused
expect api-refused "uploads no viewer" nothing_sent api-refused
expect api-refused "does not record the API" unrecorded api-refused api
expect api-refused "does not record the viewers" unrecorded api-refused viewers

expect build-fails "fails" fails build-fails
expect build-fails "uploads no viewer" nothing_sent build-fails
expect build-fails "still records the API, which did go up" recorded build-fails api
expect build-fails "does not record the viewers" unrecorded build-fails viewers

expect viewers-only "succeeds" exits viewers-only 0
expect viewers-only "leaves the API alone" none viewers-only "api asked"
expect viewers-only "records the viewers" recorded viewers-only viewers

expect api-only "succeeds" exits api-only 0
expect api-only "builds nothing" none api-only built
expect api-only "records the API" recorded api-only api

expect one-world "succeeds" exits one-world 0
expect one-world "sends that world's page" page_is one-world tinyrao new
expect one-world "leaves the others' pages" page_is one-world tinynyc "the old one"
expect one-world "leaves the scripts the others run on" has one-world maps/_next/maps-old.js
expect one-world "leaves the front page's scripts" has one-world _next/home-old.js

if ((FAILED)); then
  for out in "$TMP"/*/out; do echo "---- $out" && tail -n 25 "$out"; done >&2
  exit 1
fi
