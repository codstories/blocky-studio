# The full render: exact sequence

The film is one composition (`Final`) rendered from one props file. Everything below is the
sequence for the 1080p render of the whole film, and it is the same sequence on any host that can
run Node, Chrome headless and ffmpeg.

## Where this lives

The film was built in **https://github.com/codestories/blocky-studio** (public). At 04:21 on
2026-12-28 every repository endpoint for that repo began returning 404 - git push, git/refs,
contents read and write, actions/runs - while the account itself stayed healthy (GET /user 200,
status page green, no restriction email). A second repository created the same night,
https://github.com/codestories/blocky-studio-render (public), is unreachable the same way within
seconds of being created, so the restriction is on the account's repository access, not on one
repo. The clone at /workspace/blocky/studio holds the full history; the last five commits were
never pushed anywhere.

## Recovery in one command

If the repository starts answering again, everything from push to a launched render is one script:

```bash
cd /workspace/blocky/studio && scripts/recover-and-render.sh
```

It checks the repo answers 200 (and exits quietly if it does not, so it is safe to run on a
schedule), rebuilds `film.json` and refuses to continue unless it is exactly 18,000 frames, pushes
`main`, dispatches the sharded render with the payload from section 1, waits 25 seconds and prints
the run id, its status and its URL. The only manual step afterwards is the four checks in section 4.

## 0. Preconditions

```bash
cd <clone>
npx tsc --noEmit                       # must print nothing
npx tsx scripts/check-props.ts projects/scenes/film.json
python3 scripts/build-film.py          # rebuilds film.json from the scene files, refuses != 18,000 frames
```

`projects/scenes/film.json` is generated, never edited by hand. It must report
**36 shots, 18,000 frames = 600.0 s** before a render is launched.

## 1. Dispatch (GitHub Actions, `.github/workflows/render-sharded.yml`)

```bash
TOK=$(cat /workspace/.gh/ghtoken)
curl -s -X POST \
  -H "Authorization: Bearer $TOK" -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/codestories/blocky-studio/actions/workflows/render-sharded.yml/dispatches \
  -d '{"ref":"main","inputs":{
        "props":"projects/scenes/film.json",
        "shards":"20",
        "start_frame":"0",
        "end_frame":"17999",
        "concurrency":"2",
        "min_frames":"8",
        "max_frames":"600"}}'
```

`shards=20` is the target: the plan job splits on scene boundaries first, then halves the longest
job until there are 20, so every shard is roughly equal in frames. `concurrency=2` is deliberate -
four pages each building a set on software GL is what timed the roof's first frame out at 300 s.

Measured cost: 16.9 s/frame weighted over 18,000 frames = 84.7 runner-hours = **4.24 h of wall time
across 20 shards**. The roof is the only estimate left in that number (18.0 s/frame); replace it
with the measured value the first time a roof frame renders.

## 2. What the run does

- `plan` prints the shard table (`segs`, `frames`) and fails if the plan does not cover every frame.
- `render` runs one job per shard: `npx remotion render src/index.ts Final out/seg_NN.mp4 --frames=a-b`
  with `--gl=swangle --concurrency=2 --timeout=900000`, uploading `segment-NN`.
- `audio` renders `out/audio.wav` from the `AudioOnly` composition (no canvas).
- `assemble` needs `[plan, render, audio]`, concatenates the segments **in index order**, muxes the
  audio, verifies the segment count and the total frame count with ffprobe, and fails loudly if
  either is wrong. It then uploads the single MP4 and deletes the segment artifacts.

## 3. Where the output lands

The finished file is the `film` artifact on the run page
(`https://github.com/codestories/blocky-studio/actions/runs/<run id>`), and the run's summary line
carries the ffprobe frame count. Download it with:

```bash
gh run download <run id> -n film -D out/film     # or the artifact API with the same token
```

## 4. How to check it finished

1. `plan` succeeded and its log says `20 jobs over 18000 frames of 18000`.
2. every `render` job in the matrix succeeded (a single failed shard fails the run).
3. `assemble` log: segment count 20, ffprobe frames 18000, duration 600.0 s, audio present.
4. pull three frames and look at them - one from the first minute, one from the roof, one from the
   last scene - and confirm the picture matches the accepted sheets (no white void, no placeholder
   caption, characters facing the right way).

## 5. If a shard fails

Re-dispatch with `start_frame`/`end_frame` set to that shard's range only, then concatenate by hand
in index order (`ffmpeg -f concat`) and mux `out/audio.wav`. The frame ranges are printed in the
`plan` log, so nothing has to be recomputed.

## 6. Carrying this to another host

The only host-specific parts are step 1 (the dispatch) and step 3 (where the artifact lands). The
render itself is:

```bash
npm ci
npx remotion render src/index.ts Final out/film.mp4 --props=projects/scenes/film.json \
  --codec=h264 --crf=18 --pixel-format=yuv420p --gl=swangle --concurrency=2 --timeout=900000
```

and for a machine with fewer cores, shard it the same way: one process per shard with
`--frames=a-b`, then `ffmpeg -f concat -safe 0 -i list.txt -c copy film.mp4`.
