#!/bin/bash
# Compresses generated pictures for the graphics card: encode.sh <kind> <output folder> <files...>
# With SHRINK=0.5 the result is smaller by this factor and gets the prefix of the pages of the two puzzles: desk.<name>.ktx2
# SCALE=0.5 only makes it smaller
# Colour maps and occlusion/roughness maps become ETC1S, normal maps UASTC, light UASTC HDR; all in KTX2 files.
set -euo pipefail
kind=$1 out=$2; shift 2
mkdir -p "$out"
for f in "$@"; do
  name=${SHRINK:+desk.}$(basename "${f%.*}")
  case "$kind" in
    color)  options=(-etc1s -linear -mipmap -comp_level 4 -q 240) ;;
    orm)    options=(-etc1s -linear -mipmap -comp_level 4 -q 160) ;;
    normal) options=(-uastc -uastc_level 2 -uastc_rdo_l 3.0 -linear -mipmap -renorm -ktx2_zstandard_level 18) ;;
    # Pictures of people and of scanned things, in the colours of a photograph.
    photo)  options=(-etc1s -srgb -mipmap -comp_level 4 -q 230) ;;
    # Cut-out leaves: compressed finely, because the edge of the picture decides about the shape.
    leafcolor)  options=(-uastc -uastc_level 2 -uastc_rdo_l 1.5 -srgb -mipmap -y_flip -ktx2_zstandard_level 18) ;;
    leafnormal) options=(-uastc -uastc_level 2 -uastc_rdo_l 1.5 -linear -mipmap -renorm -y_flip -ktx2_zstandard_level 18) ;;
    # Heights and slopes: no smaller versions, little loss.
    vat)    options=(-uastc -uastc_level 3 -uastc_rdo_l 2.0 -linear -ktx2_zstandard_level 18) ;;
    light)  options=(-hdr_4x4 -uastc_level 3 -y_flip -ktx2_zstandard_level 18) ;;
    *) echo "Unknown kind: $kind"; exit 1 ;;
  esac
  # Light that was baked at twice the size (see FINE in lightmap.mjs) also stays as it is, under a name of its own.
  half=
  case "$name" in office.light|sorting.light|suite.light|dispatch.light|studio.light|canteen.light)
    half=0.5
    "${BASISU:-basisu}" -quiet -ktx2 "${options[@]}" -file "$f" -output_file "$out/${name%.light}.fine.light.ktx2" ;;
  esac
  "${BASISU:-basisu}" -quiet -ktx2 "${options[@]}" ${SHRINK:+-resample_factor $SHRINK} ${SCALE:+-resample_factor $SCALE} ${half:+-resample_factor $half} -file "$f" -output_file "$out/$name.ktx2"
  ls -l "$out/$name.ktx2" | awk '{ print $5, $9 }'
done
