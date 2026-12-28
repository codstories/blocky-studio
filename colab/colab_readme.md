# Colab GPU shard worker — what it is, what it measured, what it still needs

`blocky_shard.ipynb` renders one frame range of the `Final` composition on a free Colab T4 and
leaves an MP4 segment in `/content/out/`. Open it from the repo:

```
https://colab.research.google.com/github/codstories/blocky-studio/blob/main/colab/blocky_shard.ipynb
```

Colab shows a "this notebook was not authored by Google" warning for GitHub-hosted notebooks.
Click **Run anyway**; with that dialog open, "Run all" silently does nothing.

## Why it exists

On GitHub Actions the render is bound by the software rasteriser, not by core count: 8.1 s/frame
on 4 cores and 8.2 s/frame on 2 cores. A GPU removes exactly that bottleneck.

## Measured, on a free Colab T4 (Chrome 159, driver 580.82.07)

| what | frames | wall time | output |
| --- | --- | --- | --- |
| `projects/example/final.json`, scene 2_every_one (88-144) | 57 | 73.6 s cold (install + clone + npm ci + render) | 879 kB |
| `projects/example-ar/final_highkey_1080.json` (48-87) | 40 | 69.4 s render only | 1.9 MB |
| same props forced to 720x960 (48-87) | 40 | 46.0 s render only | 822 kB |

- 1080p: 1.74 s/frame. 720x960: 1.15 s/frame. 1080p-to-720 ratio 1.51x (GitHub measures 2.4x).
- Install cost separately: `npm ci` 15 s on an existing clone, about 90 s cold; apt for Chrome and
  the NVIDIA driver about 2 min.
- Chrome's `UNMASKED_RENDERER_WEBGL` on that box:
  `ANGLE (NVIDIA, Vulkan 1.4.312 (NVIDIA Tesla T4 (0x00001EB8)), NVIDIA)` — real hardware WebGL,
  not SwiftShader. With `--gl=swangle` on the same machine the same project could not finish 3
  frames in 7 minutes (over 140 s/frame), so the GPU is doing the work.

## The flags, and why each one is needed

```
--chrome-mode=chrome-for-testing --gl=vulkan --bundle-cache=false
```

- `--chrome-mode=chrome-for-testing` uses full Chrome instead of headless shell; Remotion documents
  it as the way to use GPU drivers on Linux. Without it there is no WebGL context at all.
- `--gl=vulkan` expands to `--use-angle=vulkan --use-vulkan=native
  --disable-vulkan-fallback-to-gl-for-testing --disable-vulkan-surface --ignore-gpu-blocklist
  --enable-gpu` (see `packages/renderer/src/open-browser.ts` in Remotion).
- `--bundle-cache=false` is required on Colab. Without it the render dies after bundling with
  `Error: Cannot find module '../../package.json'`.
- `--concurrency` cannot exceed the CPU count: Remotion's `validateConcurrency` throws, and a free
  Colab runtime has 2 vCPU, so `--concurrency=4` is impossible there. The notebook clamps it.

## What it still needs before it can be handed to an unattended run

**The segment does not come back.** It is written to `/content/out` on an ephemeral VM and nothing
collects it. The notebook is proven to run end to end, but a run nobody is watching loses its own
output. The three ways to fix it, with their costs:

1. **Mount the user's Google Drive and write the segment there.** One interactive Drive
   authorisation per notebook, so not unattended; otherwise cheap.
2. **Upload to a destination with a token** (a GitHub release asset, an object store). Needs a
   token created once and stored as a Colab secret. Fully unattended afterwards.
3. **Leave it in `/content/out` and pull it through the browser file browser.** Works today, needs
   a person at the page, so not unattended.

Whichever is chosen, the notebook is otherwise ready: it fails loudly when the segment is missing
or under 5 kB instead of passing silently.

## Provenance

Verified end to end against commit `881bad4`. The engine has moved since; the notebook itself is
unchanged and the flags still apply, but it needs one re-run after later engine changes before
anyone trusts it for a long unattended job.

## Where Colab sits in the plan

It is a fallback, not the main path. One free Colab account gives one GPU session at a time, so a
10-minute film (about 18,000 frames at 1.74 s/frame) is about 8.7 hours of wall time there.
GitHub Actions on a public repo gives 20 concurrent jobs and unlimited minutes, which wins end to
end despite being slower per frame.
