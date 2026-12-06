# Draw the Cutest Puppy

[[![make.fun](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[[![Rank](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/rizalarkana77/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/rank.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[[![Reward](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/rizalarkana77/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/reward.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)

Entry for the [make.fun](https://make.fun) competition
[u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8):
one image of a cute puppy, drawn entirely with code.

## The image

`entry.png` is a 1024×1024 illustration of a golden puppy sitting in a
flower meadow:

- A big chibi head with long floppy ears, oversized glossy eyes with
  double highlights and lash flicks, a shiny nose, a smiling mouth with
  its tongue out, and pink blush on both cheeks.
- A red collar with a gold heart tag, a white daisy tucked by one ear,
  and a wagging tail with a pale tip.
- A warm pastel sky with soft clouds and sun glow, rolling hills, and a
  meadow foreground with seeded flowers, grass tufts, floating hearts,
  sparkles and one small butterfly.

Everything is procedural: shaded ellipses, polygons, polylines and a
parametric heart, rendered at 2× and box-downsampled for smooth edges.
No photos, no assets, no network.

## How it runs

`main.ts` (Node 22+, standard library only) draws the puppy into a
framebuffer, encodes it with a hand-written PNG encoder built on
`node:zlib`, and writes the result to `$MAKEFUN_OUTPUT_DIR/entry.png`
(falling back to `/output/entry.png`). A fixed-seed PRNG places the
sparkles and flowers, so every run produces byte-identical output.

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`. By entering, the entrant grants make.fun the free,
perpetual, worldwide, non-exclusive licence described in the competition
rules to show and publish the image.
