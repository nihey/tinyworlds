#!/usr/bin/env bash
# Build the viewer and copy it, for one world (or the front page, or everything), with its
# generated map data, to the web server. The server is a stock nginx serving a directory of
# static files (see deploy/README.md), so nothing restarts: the files are simply replaced.
#
# There are two builds: the maps (every world at once, one page each) and the front page. The maps
# share their scripts, which are served from a folder of their own (site/maps/_next/).
#
#   deploy/deploy.sh tinynyc             build + sync site and data
#   deploy/deploy.sh tinyrao --no-data   skip the tiles (code-only change)
#   deploy/deploy.sh tinynyc --index     site + the small JSON indexes, not the tiles
#   deploy/deploy.sh tinyrao --data      the data only, no build (after a re-render)
#   deploy/deploy.sh tinynyc --walk      the street walk's data only (squares, walk.json, manifest),
#                                        no build, not the tiles
#   deploy/deploy.sh home                the front page that lists the worlds
#
#   deploy/deploy.sh all [--parallel[=N] | --serial] [--no-data | --index | --data | --walk]
#                                        every world in the viewer's registry, then the front
#                                        page; sends the data of 3 worlds at a time
#                                        (--parallel=N: N), or of one with --serial
#   deploy/deploy.sh check               only the checks `all` starts with
#
#   deploy/deploy.sh release [--everything] [--fresh-home]
#                                        what main has and the server does not: the API (when
#                                        tinyworlds-api changed), then every viewer without data
#                                        (when the frontend or deploy/ did). What GitHub Actions
#                                        runs on every push to main. --fresh-home also builds the
#                                        front page again when nothing changed: its hall of fame
#                                        is baked in from what the API says when it is built
#                                        (the daily run does this).
#
# `all` first checks that every world in the registry (tinyworlds-frontend/src/worlds/index.ts)
# is complete: its map data (on the server, for --no-data), its share card, its pipeline city and
# its place in the docs. Then it builds the maps and the front page, and uploads only once both
# have built, so a failing build leaves the site as it was.
#
# Every build runs in a copy of the frontend of its own (node_modules hard-linked, public/data
# left out), so builds can run side by side and the generated data is never moved.
#
# The server is reached with rsync alone (no command runs there), so the key that uploads can be
# one that may do nothing else. Beside the site it keeps which commit its viewers and its API
# were last deployed from (deployed/viewers, deployed/api): a build from a tree that lacks it is
# refused, since it would put older code back.
#
# Where it goes is not in the repository: put DEPLOY_HOST and DEPLOY_DIR in deploy/.env
# (see deploy/.env.example) or in the environment.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$ROOT/deploy/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/deploy/.env"
  set +a
fi

FRONTEND="$ROOT/tinyworlds-frontend"
REGISTRY="$FRONTEND/src/worlds/index.ts"

usage() {
  cat >&2 <<'EOF'
usage: deploy/deploy.sh <world | home> [--no-data | --index | --data | --walk]
       deploy/deploy.sh all [--parallel[=N] | --serial] [--no-data | --index | --data | --walk]
       deploy/deploy.sh check
       deploy/deploy.sh release [--everything] [--fresh-home]
EOF
  exit 2
}

# ---- what there is to deploy ----------------------------------------------------------------

# Every world in the viewer's registry, in the order the front page shows them: the entries of
# `export const WORLDS = { … }` (one per line, as Prettier writes them).
registry_worlds() {
  sed -n '/^export const WORLDS/,/^};/p' "$REGISTRY" |
    sed -nE 's/^[[:space:]]+([a-z][a-z0-9]*)[[:space:]]*[,:].*/\1/p'
}

# Where a world's map data is looked for: the generated folder here or, with SERVER_DATA set (a
# deploy without data), the server's manifests, quizzes and street-walk indexes copied there by
# mirror_server_data.
data_of() {
  if [[ -n "${SERVER_DATA:-}" ]]; then echo "$SERVER_DATA/$1/data"; else echo "$FRONTEND/public/data/$1"; fi
}

# What a world needs before it is deployed; prints one line per thing missing.
world_problems() {
  local world="$1" data
  data="$(data_of "$world")"
  [[ -f "$FRONTEND/src/worlds/$world.ts" ]] || echo "no viewer config (tinyworlds-frontend/src/worlds/$world.ts)"
  if [[ ! -f "$data/manifest.json" ]]; then
    if [[ -n "${SERVER_DATA:-}" ]]; then
      echo "no map data on the server (send it first: 'deploy/deploy.sh $world --data')"
    else
      echo "no map data (run 'npm run all -- --city $world' in tinyworlds-pipeline)"
    fi
  fi
  [[ -f "$FRONTEND/public/og/$world.jpg" ]] ||
    echo "no share card (run 'npm run cli -- --city $world card' in tinyworlds-pipeline)"
  [[ -f "$ROOT/tinyworlds-pipeline/src/cities/$world.ts" ]] ||
    echo "no pipeline city (tinyworlds-pipeline/src/cities/$world.ts)"
  grep -q "\`$world\`" "$ROOT/CLAUDE.md" || echo "not in the worlds table of CLAUDE.md"
  grep -q "$world" "$ROOT/README.md" || echo "not in README.md"
  grep -q "\`$world\`" "$FRONTEND/CLAUDE.md" || echo "not in tinyworlds-frontend/CLAUDE.md"
  # a world drawn both ways (`turn: "grid"`) has its street-grid view in grid/: the compass
  # turns the map to it
  if grep -q 'turn: "grid"' "$FRONTEND/src/worlds/$world.ts" 2>/dev/null &&
    [[ -f "$data/manifest.json" && ! -f "$data/grid/manifest.json" ]]; then
    if [[ -n "${SERVER_DATA:-}" ]]; then
      echo "no street-grid view on the server (send it: 'deploy/deploy.sh $world --data')"
    else
      echo "no street-grid view (run 'npm run all -- --city $world --view grid' in tinyworlds-pipeline)"
    fi
  fi
  if grep -q "quiz: true" "$FRONTEND/src/worlds/$world.ts" 2>/dev/null &&
    [[ ! -f "$data/quiz.en-US.json" ]]; then
    if [[ -n "${SERVER_DATA:-}" ]]; then
      echo "no quiz on the server (send it: 'deploy/deploy.sh $world --index')"
    else
      echo "no quiz (run 'npm run cli -- --city $world quiz' in tinyworlds-pipeline)"
    fi
  fi
  # an index upload sends no walk (and deletes none): a checkout without one may still send it
  if [[ "${INDEX_ONLY:-}" != 1 ]] &&
    grep -q "walk: true" "$FRONTEND/src/worlds/$world.ts" 2>/dev/null &&
    [[ ! -f "$data/walk/walk.json" ]]; then
    if [[ -n "${SERVER_DATA:-}" ]]; then
      echo "no street walk on the server (send it: 'deploy/deploy.sh $world --walk')"
    else
      echo "no street walk (run 'npm run cli -- --city $world walk' in tinyworlds-pipeline)"
    fi
  fi
}

# Checks every world in the registry; lists everything missing at once, and fails if anything is.
check_all() {
  local worlds world problems failed=0
  worlds="$(registry_worlds)"
  if [[ -z "$worlds" ]]; then
    echo "Found no worlds in $REGISTRY: has the WORLDS registry changed shape?" >&2
    return 1
  fi
  for world in $worlds; do
    problems="$(world_problems "$world")"
    if [[ -n "$problems" ]]; then
      failed=1
      echo "$world:" >&2
      sed 's/^/  - /' <<<"$problems" >&2
    elif [[ ! -f "$FRONTEND/public/loops/$world.mp4" ]]; then
      # not a failure: without a loop the world's card on the front page simply stays still
      echo "$world: ok (no front-page loop yet: its card stays still)"
    elif [[ ! -f "$FRONTEND/public/loops/hero-$world.jpg" && "$world" != "tinynyc" ]]; then
      # nor is this: the front page's hero goes round the worlds that have a film (the first
      # world's is hero.jpg)
      echo "$world: ok (no hero film yet: it is left out of the front page's hero)"
    else
      echo "$world: ok"
    fi
  done
  if ((failed)); then
    echo "Not deploying: some worlds are incomplete (see above)." >&2
    return 1
  fi
}

# ---- the server -----------------------------------------------------------------------------

# Prints a file on the server (a path under DEPLOY_DIR), or nothing when it is not there; fails
# only when the server could not be reached.
server_cat() {
  local tmp errors status=0
  tmp="$(mktemp)"
  errors="$(mktemp)"
  rsync -q "$DEPLOY_HOST:$DEPLOY_DIR/$1" "$tmp" 2>"$errors" || status=$?
  if ((status == 0)); then
    cat "$tmp"
  # a missing file is an answer too; rsync says so as "link_stat … failed", rrsync (the
  # restricted key's) as "open failed", and either exit code may mean anything
  elif ! grep -qE '(link_stat|open failed).*No such file or directory' "$errors"; then
    echo "Could not read $1 from the server (rsync exit $status)." >&2
    status=-1
  fi
  rm -f "$tmp" "$errors"
  ((status != -1))
}

# Copies every world's manifest, quiz and street walk's index, and its street-grid view's
# manifest, from the server into <dir>/<world>/data/: what a deploy without data counts on
# finding there.
mirror_server_data() {
  mkdir -p "$1"
  rsync -r --prune-empty-dirs --include='/*/' --include='/*/data/' \
    --include='/*/data/manifest.json' --include='/*/data/quiz.en-US.json' \
    --include='/*/data/walk/' --include='/*/data/walk/walk.json' \
    --include='/*/data/grid/' --include='/*/data/grid/manifest.json' --exclude='*' \
    "$DEPLOY_HOST:$DEPLOY_DIR/site/" "$1/"
}

# The commit the server's viewers (or its API) were deployed from: `deployed_commit viewers`
# or `deployed_commit api`. Empty when it is not known.
deployed_commit() {
  local text
  text="$(server_cat "deployed/$1")" || return
  head -n 1 <<<"$text" | tr -dc '0-9a-f'
}

# Records the commit (or, empty, that it is not known) the server's viewers or API come from.
# Like every file sent, it goes into its folder under its own name: the restricted key's rrsync
# cannot rename a file on the way.
set_deployed() {
  local dir status=0
  dir="$(mktemp -d)"
  printf '%s\n' "$2" >"$dir/$1"
  rsync -q --mkpath "$dir/$1" "$DEPLOY_HOST:$DEPLOY_DIR/deployed/" || status=$?
  rm -rf "$dir"
  return "$status"
}

# Whether this tree is a commit of origin/main, unchanged: nothing edited or added in the
# viewer or in deploy/.
tree_is_main() {
  git -C "$ROOT" merge-base --is-ancestor HEAD origin/main 2>/dev/null &&
    [[ -z "$(git -C "$ROOT" status --porcelain -- tinyworlds-frontend deploy)" ]]
}

# Refuses (before anything is built) a tree without the commit the server's viewers come from:
# deploying it would put older code back.
guard_tree() {
  local deployed
  deployed="$(deployed_commit viewers)" || return
  [[ -z "$deployed" ]] && return 0
  git -C "$ROOT" merge-base --is-ancestor "$deployed" HEAD 2>/dev/null && return 0
  echo "Not deploying: the site's viewers come from ${deployed:0:12}, which this tree does not have." \
    "Fetch, and rebase onto origin/main." >&2
  return 1
}

# Asks Dokploy to redeploy one application through its deploy webhook (the application's
# Deployments → Webhook URL, a secret that can do nothing else), saying what GitHub says of a
# push to main. <message> becomes the deployment's title.
dokploy_deploy() {
  local url="$1" message="$2" commit answer status=0 code
  commit="$(git -C "$ROOT" rev-parse HEAD)"
  answer="$(mktemp)"
  # no curl errors on screen: they would name the host
  code="$(curl -s --max-time 30 -o "$answer" -w '%{http_code}' -X POST \
    -H 'content-type: application/json' -H 'x-github-event: push' \
    --data "{\"ref\":\"refs/heads/main\",\"after\":\"$commit\",\"head_commit\":{\"id\":\"$commit\",\"message\":\"$message\"},\"commits\":[]}" \
    "$url")" || status=$?
  if ((status)) || [[ "$code" != 200 ]]; then
    echo "Dokploy did not take the deploy (curl exit $status, HTTP ${code:-none}): $(head -c 200 "$answer")" >&2
    rm -f "$answer"
    return 1
  fi
  rm -f "$answer"
}

# ---- building -------------------------------------------------------------------------------

base_path_of() { [[ "$1" == "home" ]] && echo "" || echo "/$1"; }

# Builds "maps" (every world) or "home" in a copy of the frontend of its own, at <dir>; the site
# ends up in <dir>/out. The copy leaves public/data out (the export would copy every tile, and the
# data is synced separately) and hard-links node_modules, which takes a second. The maps' build is
# then read: each page must have its own world's words (npm run check-maps).
build_in() {
  local target="$1" dir="$2"
  # each step checked: this runs inside an `if`, where `set -e` does not reach
  mkdir -p "$dir" || return
  rsync -a --exclude '/node_modules/' --exclude '/.next/' --exclude '/out/' \
    --exclude '/public/data/' --exclude '/.data-stash.*/' "$FRONTEND/" "$dir/" || return
  cp -al "$FRONTEND/node_modules" "$dir/node_modules" || return
  (cd "$dir" && NEXT_PUBLIC_TARGET="$target" NEXT_PUBLIC_BASE_PATH="" \
    NEXT_PUBLIC_DATA_BASE="/{world}/data" NEXT_PUBLIC_SITE_URL="${DEPLOY_URL:-}" \
    NEXT_PUBLIC_API_URL="${API_URL:-}" \
    NEXT_PUBLIC_DATA_CDN="${DATA_CDN:-}" NEXT_PUBLIC_DATA_CDN_NAME="${DATA_CDN_NAME:-}" \
    NEXT_PUBLIC_ANALYTICS_SRC="${ANALYTICS_SRC:-}" NEXT_PUBLIC_ANALYTICS_SITE_ID="${ANALYTICS_SITE_ID:-}" \
    NEXT_PUBLIC_GTM_ID="${GTM_ID:-}" \
    NEXT_PUBLIC_DONATE_URL="${DONATE_URL:-}" NEXT_PUBLIC_DONATE_URL_PT="${DONATE_URL_PT:-}" \
    NEXT_PUBLIC_DONATE_URL_ES="${DONATE_URL_ES:-}" \
    npm run build) || return
  [[ "$target" != "maps" ]] || (cd "$dir" && npm run check-maps)
}

# Builds every target, <jobs> at a time, each with its own log; fails if any build did, after
# printing the end of its log.
build_all() {
  local max="$1" target failed=()
  shift
  echo "Building $*"
  for target in "$@"; do
    while (($(jobs -rp | wc -l) >= max)); do wait -n || true; done
    (
      started=$SECONDS
      if build_in "$target" "$WORK/$target" >"$WORK/$target.log" 2>&1; then
        touch "$WORK/$target.built"
        echo "  built $target ($((SECONDS - started))s)"
      else
        echo "  FAILED $target ($((SECONDS - started))s)"
      fi
    ) &
  done
  wait
  for target in "$@"; do
    [[ -f "$WORK/$target.built" ]] || failed+=("$target")
  done
  if ((${#failed[@]})); then
    for target in "${failed[@]}"; do
      echo "---- $target: the end of its build log" >&2
      tail -n 30 "$WORK/$target.log" >&2
    done
    echo "Not deploying anything: ${failed[*]} failed to build." >&2
    return 1
  fi
}

# ---- uploading ------------------------------------------------------------------------------

# The `build` a manifest names (read from stdin): which render it describes.
build_of() { { grep -o '"build":"[^"]*"' || true; } | head -n 1 | cut -d '"' -f 4; }

# An index-only (or walk-only) upload sends the manifest too (it names the indexes', or the walk's,
# version), and a manifest also describes the tiles and the other indexes: it may only replace
# one that differs from it in <field> alone (`indexes` or `walk`), or it would point the viewer at
# files that are not on the server (and an immutable cache would keep the wrong ones under the new
# version). <server manifest> is its path under the deploy folder: a view inside a world's data
# folder (grid/) is checked against its own. Says what differs and fails otherwise.
same_manifest() {
  local target="$1" here="$2" remote="$3" field="$4" there problems status=0
  there="$(mktemp)"
  server_cat "$remote" >"$there" || status=$?
  if ((status == 0)); then
    problems="$(node "$ROOT/deploy/walk-check.mjs" manifest "$here" "$there" "$field")" || status=$?
  fi
  rm -f "$there"
  ((status == 0)) || return "$status"
  if [[ -n "$problems" ]]; then
    echo "Not sending $target's ${field}: $problems. Deploy its data first (without --index or --walk)." >&2
    return 1
  fi
}

# Refuses a street walk that is not whole or not stamped (see deploy/walk-check.mjs): the last
# --delete pass would empty the server's squares, and a manifest naming an old version would
# serve new squares under the old ?v=, which visitors' caches keep for a year.
walk_ready() {
  local target="$1" data="$2" problems
  problems="$(node "$ROOT/deploy/walk-check.mjs" walk "$data")" || return
  [[ -z "$problems" ]] && return 0
  echo "Not sending $target's street walk:" >&2
  sed "s/^/  - /; s/<world>/$target/g" <<<"$problems" >&2
  return 1
}

# Sends one view's indexes (a world's data folder, or the grid/ inside it) to <remote dir>: the
# sights with their texts and pictures where it has them (the pictures first: sights.json points
# at them), Guess the building's questions, then the manifest, which names the indexes' version,
# so visitors ask for them anew.
upload_indexes() {
  local data="$1" remote="$2" indexes sight
  if [[ -d "$data/sights" ]]; then
    rsync -az --mkpath --delete "$data/sights/" "$DEPLOY_HOST:$remote/sights/" || return
  fi
  indexes=("$data/places.json" "$data/hoods.json" "$data/life.json")
  for sight in "$data"/sights*.json "$data"/quiz*.json; do [[ -e "$sight" ]] && indexes+=("$sight"); done
  rsync -az --mkpath "${indexes[@]}" "$DEPLOY_HOST:$remote/" || return
  rsync -a "$data/manifest.json" "$DEPLOY_HOST:$remote/" || return
}

# Sends the pages of the given worlds from the maps' build, all in one go. The scripts first: a
# page never names one that is not there. The old scripts stay for now (sweep_maps): until its own
# page is replaced, another world still runs on them. A world's folder is its page and its share
# card, beside the data this leaves alone.
upload_maps() {
  local out="$WORK/maps/out" pages="$WORK/pages" world folders=()
  for world in "$@"; do
    mkdir -p "$pages/$world/og" || return
    cp -al "$out/$world/." "$pages/$world/" || return
    ln "$out/og/$world.jpg" "$pages/$world/og/$world.jpg" || return
    folders+=("$pages/$world")
  done
  rsync -az --mkpath "$out/_next/" "$DEPLOY_HOST:$DEPLOY_DIR/site/maps/_next/" || return
  rsync -az --delete --exclude '/*/data/' "${folders[@]}" "$DEPLOY_HOST:$DEPLOY_DIR/site/" || return
  echo "Sent the pages of $*"
}

# Removes the maps' scripts that no page names any more: only once every world runs on this build.
sweep_maps() {
  rsync -az --delete "$WORK/maps/out/_next/" "$DEPLOY_HOST:$DEPLOY_DIR/site/maps/_next/"
}

# Copies to the server what one target has beside the maps' pages (upload_maps): a world's map
# data, as the mode says, or the front page's build. Every step is checked: uploads side by side
# run inside an `if`, where `set -e` does not reach. --mkpath makes the folders a new world needs.
upload() {
  local target="$1" mode="$2" base_path site data out="$WORK/home/out" progress="--info=stats1"
  base_path="$(base_path_of "$target")"
  site="$DEPLOY_DIR/site$base_path"
  data="$FRONTEND/public/data/$target"
  [[ -t 1 ]] && progress="--info=progress2"
  if [[ "$mode" == "--walk" && ! -f "$data/walk/walk.json" ]]; then
    # `all --walk` passes by the worlds that have no walk; named alone, a world must have one
    if [[ "$target" == "home" || "${WALK_OPTIONAL:-}" == 1 ]]; then return 0; fi
    echo "No street walk for $target: run 'npm run cli -- --city $target walk' in tinyworlds-pipeline first." >&2
    return 1
  fi
  # before anything is sent, so a refusal leaves the site as it was
  if [[ "$mode" == "--index" && "$target" != "home" ]]; then
    same_manifest "$target" "$data/manifest.json" "site$base_path/data/manifest.json" indexes || return
    if [[ -f "$data/grid/manifest.json" ]]; then
      same_manifest "$target (street grid)" "$data/grid/manifest.json" \
        "site$base_path/data/grid/manifest.json" indexes || return
    fi
  fi
  # a world drawn both ways sends its street-grid view with its data: without it here, --delete
  # would empty the server's grid/ and leave its manifest pointing at tiles that are gone (a walk
  # alone sends nothing of grid/: the walk is the world's own, whichever way the map is turned)
  if [[ "$target" != "home" && "$mode" != "--no-data" && "$mode" != "--index" && "$mode" != "--walk" ]] &&
    grep -q 'turn: "grid"' "$FRONTEND/src/worlds/$target.ts" 2>/dev/null &&
    [[ ! -f "$data/grid/manifest.json" ]]; then
    echo "Not sending $target's data: it is drawn both ways, and its street-grid view is not" \
      "here ($data/grid/). Draw it first: 'npm run all -- --city $target --view grid'" \
      "in tinyworlds-pipeline." >&2
    return 1
  fi
  if [[ "$mode" == "--walk" ]]; then
    walk_ready "$target" "$data" || return
    same_manifest "$target" "$data/manifest.json" "site$base_path/data/manifest.json" walk || return
  fi
  # a full data upload carries the walk with it (and --deletes what the server has beyond it)
  if [[ ( -z "$mode" || "$mode" == "--data" ) && "$target" != "home" && -d "$data/walk" ]]; then
    walk_ready "$target" "$data" || return
  fi
  if [[ "$target" == "home" && "$mode" != "--data" && "$mode" != "--walk" ]]; then
    # the worlds live in folders beside the front page: replace its own files, delete nothing
    # else. Its scripts before its pages, and the old ones out once no page names them
    rsync -az --mkpath "$out/_next/" "$DEPLOY_HOST:$site/_next/" || return
    rsync -az --exclude '/_next/' "$out/" "$DEPLOY_HOST:$site/" || return
    rsync -az --delete "$out/_next/" "$DEPLOY_HOST:$site/_next/" || return
  fi
  if [[ "$target" != "home" ]]; then
    case "$mode" in
      --no-data) ;;
      --walk)
        # the new squares first (a walk.json of the new version never points at a square not
        # there; a square both versions have is replaced in place, so a visitor still on the old
        # version may get the new one under the old ?v=, unless their cache has it), then
        # walk.json, then the manifest, which names the walk's version so visitors ask anew;
        # only then the squares the new walk no longer has are removed
        rsync -a --mkpath "$progress" "$data/walk/cells/" "$DEPLOY_HOST:$site/data/walk/cells/" || return
        rsync -a --mkpath "$data/walk/walk.json" "$DEPLOY_HOST:$site/data/walk/" || return
        rsync -a "$data/manifest.json" "$DEPLOY_HOST:$site/data/" || return
        rsync -a --delete "$data/walk/cells/" "$DEPLOY_HOST:$site/data/walk/cells/" || return
        ;;
      --index)
        if [[ -f "$data/grid/manifest.json" ]]; then
          upload_indexes "$data/grid" "$site/data/grid" || return
        fi
        upload_indexes "$data" "$site/data" || return
        ;;
      *)
        # tiles first, manifests last (the street-grid view's, then the world's own): visitors
        # never see a manifest that points at tiles not yet there
        rsync -a --mkpath --delete --exclude '/manifest.json' --exclude '/grid/manifest.json' \
          "$progress" "$data/" "$DEPLOY_HOST:$site/data/" || return
        if [[ -f "$data/grid/manifest.json" ]]; then
          rsync -a "$data/grid/manifest.json" "$DEPLOY_HOST:$site/data/grid/" || return
        fi
        rsync -a "$data/manifest.json" "$DEPLOY_HOST:$site/data/" || return
        ;;
    esac
  fi
  echo "Deployed $target${DEPLOY_URL:+ to $DEPLOY_URL$base_path/}"
}

# Uploads every target: the maps' pages together, then the worlds' data, <max> at a time (each with
# its own log), and the front page last, once every world is up: its links lead to them. Stops
# before the front page if a world failed, after printing the end of its log.
upload_all() {
  local max="$1" mode="$2" target failed=()
  shift 2
  if [[ "$mode" != "--data" && "$mode" != "--walk" ]]; then
    upload_maps "${WORLDS[@]}" || return
    sweep_maps || return
  fi
  for target in "$@"; do
    # without data there is nothing more of a world to send
    [[ "$target" == "home" || "$mode" == "--no-data" ]] && continue
    if ((max == 1)); then
      # one at a time: straight to the terminal, progress bar and all
      upload "$target" "$mode"
      continue
    fi
    while (($(jobs -rp | wc -l) >= max)); do wait -n || true; done
    (
      if upload "$target" "$mode" >"$WORK/$target.upload.log" 2>&1; then
        touch "$WORK/$target.uploaded"
        tail -n 1 "$WORK/$target.upload.log"
      else
        echo "  FAILED to upload $target"
      fi
    ) &
  done
  wait
  if ((max > 1)) && [[ "$mode" != "--no-data" ]]; then
    for target in "$@"; do
      [[ "$target" == "home" || -f "$WORK/$target.uploaded" ]] || failed+=("$target")
    done
    if ((${#failed[@]})); then
      for target in "${failed[@]}"; do
        echo "---- $target: the end of its upload log" >&2
        tail -n 30 "$WORK/$target.upload.log" >&2
      done
      echo "Stopped before the front page: ${failed[*]} failed to upload." >&2
      return 1
    fi
  fi
  for target in "$@"; do
    [[ "$target" == "home" ]] && upload home "$mode"
  done
  return 0
}

# ---- announcing ------------------------------------------------------------------------------

# Tells the donors of the given worlds' cities, by mail, that they are built: the API's announce
# command, run once for all of them in its container. The command sends once per city, so it is
# safe on every deploy. It never fails the deploy: a problem is a warning. It goes one of two ways:
# - ANNOUNCE_HOST: an ssh target whose key may run nothing but deploy/announce-command.sh (its
#   forced command, which knows the container): what GitHub Actions uses, as its upload key runs
#   nothing at all;
# - otherwise a shell on DEPLOY_HOST, in the container API_SERVICE names, or the Swarm service
#   whose task runs it (<service>.1.<task>).
announce_built() {
  local world worlds=() status=0
  for world in "$@"; do
    if [[ "$world" =~ ^[a-z0-9]{3,20}$ ]]; then
      worlds+=("$world")
    else
      echo "Not announcing '$world': not a world id." >&2
    fi
  done
  ((${#worlds[@]})) || return 0
  if [[ -n "${ANNOUNCE_HOST:-}" ]]; then
    # the forced command reads the world ids from the command asked for, and checks them again
    ssh "$ANNOUNCE_HOST" "${worlds[*]}" </dev/null || status=$?
    if ((status)); then
      echo "Warning: telling the donors of ${worlds[*]} that their city is built did not fully work (exit $status, see above). The deploy itself is done." >&2
    fi
    return 0
  fi
  if [[ -z "${API_SERVICE:-}" ]]; then
    echo "Not telling the donors of ${worlds[*]} that their city is built: set ANNOUNCE_HOST or API_SERVICE in deploy/.env (see deploy/README.md)."
    return 0
  fi
  if [[ ! "$API_SERVICE" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]*$ ]]; then
    echo "Warning: API_SERVICE is not a container or service name; nobody was told a city is built." >&2
    return 0
  fi
  # the remote command, each word quoted for the remote shell; the script comes on stdin
  ssh "$DEPLOY_HOST" "$(printf '%q ' sh -s -- "$API_SERVICE" "${worlds[@]}")" <<'REMOTE' || status=$?
service="$1"
shift
container="$(docker ps --format '{{.Names}}' | awk -v s="$service" '$0 == s || index($0, s ".") == 1' | head -n 1)"
if [ -z "$container" ]; then
  echo "No running container is named $service, nor runs a service of that name." >&2
  exit 3
fi
exec docker exec "$container" node dist/benefactors/announce-cli.js "$@"
REMOTE
  if ((status)); then
    echo "Warning: telling the donors of ${worlds[*]} that their city is built did not fully work (exit $status, see above). The deploy itself is done." >&2
  fi
  return 0
}

# Sends nginx.conf, in place: the container bind-mounts this one file, and a renamed copy would
# leave it reading the old one. nginx only reads it when it starts, so when it changed, the site's
# Dokploy application is redeployed (SITE_DEPLOY_WEBHOOK): a new container starts before the old
# one stops, and Dokploy rolls back if the new one fails.
sync_nginx() {
  local changes
  changes="$(rsync -c --inplace --itemize-changes "$ROOT/deploy/nginx.conf" "$DEPLOY_HOST:$DEPLOY_DIR/")"
  # "<f…": the contents were sent; anything else is at most a change of times or mode
  [[ "$changes" == "<"* ]] || return 0
  if [[ -n "${SITE_DEPLOY_WEBHOOK:-}" ]]; then
    dokploy_deploy "$SITE_DEPLOY_WEBHOOK" "nginx.conf changed"
    echo "nginx.conf changed: the web server is restarting with it"
  else
    echo "nginx.conf changed: reload nginx in its container (nginx -s reload), or set SITE_DEPLOY_WEBHOOK" >&2
  fi
}

# ---- release: what main has and the server does not -----------------------------------------

# Whether anything under the given paths changed between <commit> and HEAD; always, when the
# commit is not known.
changed_since() {
  local since="$1"
  shift
  [[ -z "$since" ]] && return 0
  ! git -C "$ROOT" diff --quiet "$since" HEAD -- "$@"
}

# The API's GraphQL endpoint: API_URL, on the site's origin when it is a path.
api_endpoint() {
  case "${API_URL:-}" in
    http://* | https://*) echo "$API_URL" ;;
    /*) [[ -n "${DEPLOY_URL:-}" ]] && echo "$DEPLOY_URL$API_URL" ;;
    *) return 1 ;;
  esac
}

# Seconds the API's process has been up, or nothing while it does not answer.
api_uptime() {
  { curl -s --max-time 10 -X POST -H 'content-type: application/json' \
    --data '{"query":"{ uptime }"}' "$1" || true; } | sed -nE 's/.*"uptime":([0-9]+).*/\1/p'
}

# Redeploys the API and waits for the new one: answers from a process started since the deploy
# was asked for, twice in a row (the old container answers for a moment after the new one is
# up). Fails after 15 minutes.
deploy_api() {
  local endpoint asked=$SECONDS up fresh=0
  endpoint="$(api_endpoint)" || {
    echo "API_URL (and DEPLOY_URL, for a path) must say where the API answers." >&2
    return 1
  }
  dokploy_deploy "$API_DEPLOY_WEBHOOK" "deploy/deploy.sh release $(git -C "$ROOT" rev-parse --short HEAD)" || return
  echo "API: redeploying; waiting for the new one to answer"
  while ((SECONDS - asked < 900)); do
    sleep "${API_POLL:-10}"
    up="$(api_uptime "$endpoint")"
    if [[ -n "$up" ]] && ((up < SECONDS - asked)); then
      fresh=$((fresh + 1))
      if ((fresh == 2)); then
        echo "API: the new one is up ($((SECONDS - asked))s)"
        return 0
      fi
    else
      fresh=0
    fi
  done
  echo "The new API did not answer within 15 minutes: see its deployment in Dokploy." >&2
  return 1
}

install_frontend() {
  [[ -d "$FRONTEND/node_modules" ]] || (cd "$FRONTEND" && npm ci --no-audit --no-fund)
}

# Waits for the API deploy that API_GATE names, when there is one (release_both): a file that
# says "ok" once the new API answers, or "failed". Fails when the API did.
wait_for_api() {
  [[ -n "${API_GATE:-}" ]] || return 0
  [[ -s "$API_GATE" ]] || echo "Waiting for the API before the front page is built"
  while [[ ! -s "$API_GATE" ]]; do sleep 1; done
  [[ "$(<"$API_GATE")" == ok ]] && return 0
  echo "The API was not deployed, so nor are the viewers, which may count on it." >&2
  return 1
}

# Deploys the API and the viewers of <commit> together: the maps are built while the API is on
# its way (its host may keep it waiting for minutes), and what may count on the new API waits for
# it (wait_for_api): the front page's build, which bakes in what the API says, and every upload.
# Whatever becomes of the viewers, the API's own deploy is seen to its end and recorded.
release_both() {
  local head="$1" gate api_job status=0
  gate="$(mktemp -d)"
  (
    # set -e does not reach inside an `if`: each step is checked
    result=failed
    if deploy_api && set_deployed api "$head"; then result=ok; fi
    # whole or not there: the other side reads it as soon as it has something in it
    echo "$result" >"$gate/result.tmp"
    mv "$gate/result.tmp" "$gate/result"
  ) &
  api_job=$!
  { install_frontend && API_GATE="$gate/result" "$ROOT/deploy/deploy.sh" all --no-data; } || status=$?
  wait "$api_job" || status=$?
  [[ "$(<"$gate/result")" == ok ]] || status=1
  rm -rf "$gate"
  return "$status"
}

# Deploys what this tree (a commit of main) has and the server does not, as deployed/api and
# deployed/viewers say. The viewers may count on the API, so they never go up before it. A part
# whose deploy fails keeps its old record, so the next release tries it again.
release() {
  local everything="$1" fresh_home="$2" head api_at viewers_at at api=0 viewers=0
  if ! tree_is_main; then
    echo "Not releasing: this tree is not a commit of origin/main as it is" \
      "(fetch, check out main, and leave the viewer and deploy/ unchanged)." >&2
    return 1
  fi
  head="$(git -C "$ROOT" rev-parse HEAD)"
  api_at="$(deployed_commit api)" || return
  viewers_at="$(deployed_commit viewers)" || return
  for at in "$api_at" "$viewers_at"; do
    if [[ -n "$at" ]] && ! git -C "$ROOT" merge-base --is-ancestor "$at" HEAD 2>/dev/null; then
      echo "Not releasing ${head:0:12}: the server has ${at:0:12}, which is newer or not on main." >&2
      return 1
    fi
  done
  if [[ -n "$everything" ]] || changed_since "$api_at" tinyworlds-api ':!*.md'; then api=1; fi
  if [[ -n "$everything" ]] || changed_since "$viewers_at" tinyworlds-frontend deploy ':!*.md'; then viewers=1; fi
  echo "Releasing ${head:0:12}"
  if ((api)); then echo "  API: to deploy (the server's is from ${api_at:-an unknown commit})"; else echo "  API: up to date"; fi
  if ((viewers)); then echo "  viewers: to deploy (the server's are from ${viewers_at:-an unknown commit})"; else echo "  viewers: up to date"; fi

  if ((api)) && [[ -z "${API_DEPLOY_WEBHOOK:-}" ]]; then
    echo "The API changed but API_DEPLOY_WEBHOOK is not set: not deploying it, nor the viewers." >&2
    return 1
  fi
  if ((api && viewers)); then
    release_both "$head"
    return
  fi
  if ((api)); then
    deploy_api
    set_deployed api "$head"
  fi
  if ((viewers)); then
    install_frontend
    # it records deployed/viewers itself, once every viewer is up
    "$ROOT/deploy/deploy.sh" all --no-data
  elif [[ -n "$fresh_home" ]]; then
    # the hall of fame is baked into the front page from what the API says when it is built: a
    # name or a link added since is on the page at once (it asks the API when it opens), and in
    # its HTML, for what reads a page without running it, once the front page is built again
    install_frontend
    echo "  front page: built again, so its hall of fame is today's"
    "$ROOT/deploy/deploy.sh" home
  fi
}

# ---- the command line -----------------------------------------------------------------------

TARGET="${1:-}"
[[ -z "$TARGET" || "$TARGET" == -* ]] && usage
shift

if [[ "$TARGET" == "check" ]]; then
  check_all
  exit
fi

: "${DEPLOY_HOST:?set DEPLOY_HOST (ssh target) in deploy/.env}"
: "${DEPLOY_DIR:?set DEPLOY_DIR (directory on the server) in deploy/.env}"

if [[ "$TARGET" == "release" ]]; then
  EVERYTHING=""
  FRESH_HOME=""
  for arg in "$@"; do
    case "$arg" in
      --everything) EVERYTHING=1 ;;
      --fresh-home) FRESH_HOME=1 ;;
      *) usage ;;
    esac
  done
  release "$EVERYTHING" "$FRESH_HOME"
  exit
fi

JOBS=""
MODE=""
for arg in "$@"; do
  case "$arg" in
    --parallel) JOBS=3 ;;
    --parallel=*) JOBS="${arg#--parallel=}" ;;
    --serial) JOBS=1 ;;
    --no-data | --index | --data | --walk) MODE="$arg" ;;
    *) usage ;;
  esac
done
if [[ "$TARGET" == "home" && "$MODE" == "--walk" ]]; then
  echo "--walk is a world's street walk: the front page has none." >&2
  exit 2
fi
if [[ "$TARGET" != "all" && -n "$JOBS" ]]; then
  echo "--parallel and --serial are for 'all': one target is one build." >&2
  exit 2
fi
JOBS="${JOBS:-3}"
[[ "$JOBS" =~ ^[1-9][0-9]*$ ]] || usage

# the builds' copies live beside the frontend, on its disk (hard links cannot cross disks)
WORK="$(mktemp -d "$ROOT/.deploy-work.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

# without data, what counts is the data on the server
if [[ "$MODE" == "--no-data" ]]; then
  SERVER_DATA="$WORK/server-data"
  mirror_server_data "$SERVER_DATA"
fi

[[ "$MODE" == "--index" ]] && export INDEX_ONLY=1

if [[ "$TARGET" == "all" ]]; then
  check_all
  # shellcheck disable=SC2207
  WORLDS=($(registry_worlds))
  TARGETS=("${WORLDS[@]}")
  [[ "$MODE" != "--data" && "$MODE" != "--walk" ]] && TARGETS+=(home)
  # worlds with no walk are passed by, not refused
  [[ "$MODE" == "--walk" ]] && export WALK_OPTIONAL=1
else
  if [[ "$TARGET" != "home" && ! -f "$(data_of "$TARGET")/manifest.json" ]]; then
    if [[ -n "${SERVER_DATA:-}" ]]; then
      echo "No map data for $TARGET on the server: send it first ('deploy/deploy.sh $TARGET --data')." >&2
    else
      echo "No map data for $TARGET: run 'npm run all -- --city $TARGET' in tinyworlds-pipeline first." >&2
    fi
    exit 1
  fi
  # one world is checked as `all` checks each: a data upload --deletes what the server has
  # beyond it, so a checkout without the world's walk would take the server's away
  if [[ "$TARGET" != "home" ]]; then
    PROBLEMS="$(world_problems "$TARGET")"
    if [[ -n "$PROBLEMS" ]]; then
      echo "Not deploying $TARGET:" >&2
      sed 's/^/  - /' <<<"$PROBLEMS" >&2
      exit 1
    fi
  fi
  TARGETS=("$TARGET")
fi

if [[ "$MODE" != "--data" && "$MODE" != "--walk" ]]; then
  guard_tree
  # what goes up is not main's: until a release puts main back, the server does not know what
  # its viewers come from (and the next release rebuilds them all)
  tree_is_main || set_deployed viewers ""
  if [[ "$TARGET" == "all" ]]; then
    if [[ -n "${API_GATE:-}" ]]; then
      # the maps ask the API nothing as they are built; the front page bakes in what it says
      build_all 1 maps
      wait_for_api
      build_all 1 home
    else
      build_all 2 maps home
    fi
  else
    # one target: its build log goes straight to the terminal. A world comes with all the others,
    # and only its own page is sent
    if [[ "$TARGET" == "home" ]]; then build_in home "$WORK/home"; else build_in maps "$WORK/maps"; fi
  fi
fi

# the worlds first, the front page last, and the server's nginx config once
if [[ "$TARGET" == "all" ]]; then
  upload_all "$JOBS" "$MODE" "${TARGETS[@]}"
else
  if [[ "$TARGET" != "home" && "$MODE" != "--data" && "$MODE" != "--walk" ]]; then upload_maps "$TARGET"; fi
  upload "$TARGET" "$MODE"
fi
if [[ "$MODE" != "--data" && "$MODE" != "--walk" ]]; then
  sync_nginx
  # every viewer, from a commit of main: that is what the site now runs
  if [[ "$TARGET" == "all" ]] && tree_is_main; then
    set_deployed viewers "$(git -C "$ROOT" rev-parse HEAD)"
  fi
fi

# the worlds are up: the donors of a city that has just been built hear of it (a walk's data
# changes nothing about that)
if [[ "$MODE" == "--walk" ]]; then
  :
elif [[ "$TARGET" == "all" ]]; then
  announce_built "${WORLDS[@]}"
elif [[ "$TARGET" != "home" ]]; then
  announce_built "$TARGET"
fi

if [[ "$TARGET" == "all" ]]; then
  echo "Deployed ${#TARGETS[@]} targets: ${TARGETS[*]}"
fi
