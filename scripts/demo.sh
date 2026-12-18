#!/bin/sh
# Run scripts/browser.py --screens first. Frames contain only the built-in demo.
set -eu
ffmpeg -v error -y -framerate 1/2 -i .artifacts/frame%d.png \
  -filter_complex 'scale=990:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4' \
  -loop 0 docs/images/demo.gif
