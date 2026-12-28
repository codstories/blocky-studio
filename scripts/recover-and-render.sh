#!/usr/bin/env bash
# One-command recovery: push the film and launch the full render.
#
#   scripts/recover-and-render.sh
#
# Use this the moment GitHub answers again. It refuses to do anything if the repository still
# 404s, so it is safe to run on a schedule. Nothing here needs editing; the token is read from
# /workspace/.gh/ghtoken and the props file is the generated film.
set -euo pipefail

REPO=codstories/blocky-studio
TOKEN_FILE=${TOKEN_FILE:-/workspace/.gh/ghtoken}
CLONE=${CLONE:-/workspace/blocky/studio}
TOKEN=$(cat "$TOKEN_FILE")
api() { curl -sS -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" "$@"; }

# 1. is the repository back?
code=$(api -o /dev/null -w '%{http_code}' "https://api.github.com/repos/$REPO")
if [ "$code" != "200" ]; then
  echo "repo is $code, not 200 - nothing done"; exit 2
fi

# 2. the film must still total 18,000 frames before anything is pushed
cd "$CLONE"
python3 scripts/build-film.py
npx tsx scripts/check-props.ts projects/scenes/film.json

# 3. push the commits
GIT_ASKPASS=/tmp/askpass.sh GIT_TERMINAL_PROMPT=0 git push "https://github.com/$REPO.git" main:main

# 4. dispatch the full render (see docs/RENDER_RUNBOOK.md)
api -o /dev/null -w 'dispatch: %{http_code}\n' -X POST \
  "https://api.github.com/repos/$REPO/actions/workflows/render-sharded.yml/dispatches" \
  -d '{"ref":"main","inputs":{"props":"projects/scenes/film.json","shards":"20","start_frame":"0","end_frame":"17999","concurrency":"2","min_frames":"8","max_frames":"600"}}'

# 5. prove it started: the run id, its status, and the plan's frame count
sleep 25
run=$(api "https://api.github.com/repos/$REPO/actions/runs?per_page=1" | python3 -c 'import json,sys; r=json.load(sys.stdin)["workflow_runs"][0]; print(r["id"], r["status"], r["html_url"])')
echo "run: $run"
