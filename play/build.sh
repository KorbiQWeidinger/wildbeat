#!/bin/sh
# Builds the game page into the folder given as the first argument. With a second argument only the page itself is written;
# it loads everything else from there, so that two addresses share one game: build.sh OUTPUT_FOLDER [WAY_TO_THE_OTHER_PAGE]
set -eu
out=${1:?usage: build.sh OUTPUT_FOLDER [BASE]}
base=${2:-./}
cd "$(dirname "$0")"
build=$(cd .. && pwd)/build/play
mkdir -p "$out" "$build"
# The plugged creatures: every folder in creatures/ here is one, see plugs.ts. Its plug.ts names the packages in ../creatures that draw its forms.
plugs=$(ls creatures 2>/dev/null || true)
packages=$(for name in $plugs; do sed -n "s/.*from: '\([a-z]*\)'.*/\1/p" "creatures/$name/plug.ts"; done | sort -u)
# In the game the biomes lie beside each other, so the game and the biomes are built from the one world, see biomes/world.sh.
world="border voltwood coralmere cinderscar rimefall echospire"
../modules.sh build/world/play $(printf 'build/world/biomes/%s ' $world) net engine/drops creatures/evolutions sounds $(printf 'creatures/%s ' $packages)
for name in play $world; do cp "../build/world/$name.wasm" "$build/"; done
for name in net drops evolutions sounds $packages; do cp "../build/$name.wasm" "$build/"; done
js=../build/js
cp "$js/play/controls.js" "$js/play/fights.js" "$js/play/collection.js" "$js/play/attacks.js" "$js/play/forms.js" "$js/play/left.js" "$js/play/flock.js" "$js/play/evolve.js" "$js/play/rings.js" "$js/engine/drops/drops.js" "$js/play/drop.js" "$js/play/menu.js" "$js/play/words.js" "$js/play/player.js" "$js/play/chain.js" "$js/play/pledge.js" "$js/play/news.js" "$js/play/helper.js" "$js/play/together.js" "$js/play/campaign.js" "$js/play/duels.js" "$js/play/birth.js" "$js/play/letters.js" "$js/play/title.js" "$js/creatures/hoozap/looks.js" "$build/"
cp "$js/play/host.js" "$build/play.js"
# One script for all plugged creatures: the list, then for each the scripts its plug.ts names in a reference line and the plug.
# A script the page loads by itself, such as looks.js, must not be named there.
cp "$js/play/plugs.js" "$build/plugs.js"
bundled=
for name in $plugs; do
  for used in $(sed -n 's|^/// <reference path="\(.*\)\.ts" />.*|\1|p' "creatures/$name/plug.ts"); do
    # Each script once, whoever names it: twice the same names would stop the page.
    script=$(cd "$js/play/creatures/$name" && realpath "$used.js")
    case " $bundled " in *" $script "*) ;; *) bundled="$bundled $script"; cat "$script" >> "$build/plugs.js" ;; esac
  done
  cat "$js/play/creatures/$name/plug.js" >> "$build/plugs.js"
done
cp "$js/biomes/voltwood/host.js" "$build/forest.js"
cp "$js/biomes/coralmere/host.js" "$build/reef.js"
cp "$js/biomes/cinderscar/draw.js" "$build/cinder.js"
cp "$js/biomes/rimefall/host.js" "$build/fjord.js"
cp "$js/biomes/echospire/draw.js" "$build/canyon.js"
cp "$js/biomes/lands.js" "$build/"
files="play.wasm net.wasm drops.wasm border.wasm voltwood.wasm coralmere.wasm cinderscar.wasm rimefall.wasm echospire.wasm evolutions.wasm looks.js plugs.js controls.js fights.js collection.js attacks.js forms.js left.js flock.js evolve.js rings.js drops.js drop.js menu.js words.js player.js chain.js pledge.js news.js helper.js together.js campaign.js duels.js birth.js letters.js title.js play.js reef.js cinder.js fjord.js canyon.js lands.js forest.js"
for name in $packages; do files="$files $name.wasm"; done
# The number of this version: of everything a page takes from here. `version.txt` tells pages that are already open that there
# is a newer one, see news.ts, and whether it still meets them online.
# Written to a file first, because a missing one stops the build only outside a pipe.
(cd "$build" && cat $files) > "$build/all"
cat page.html ../site/look.css "$js/engine/look.js" "$js/sounds/sound.js" "$build/sounds.wasm" >> "$build/all"
mark=$(cksum < "$build/all" | cut -d' ' -f1)
net=$(sed -n 's/^pub const VERSION: u32 = \([0-9]*\).*/\1/p' ../net/words.blood)
rules=$(sed -n 's/^pub const RULES: u32 = \([0-9]*\).*/\1/p' kept.blood)
# Everything a page takes from here lies in a folder named after the version. So no page ever mixes files of two versions:
# one that is older than the website finds its folder gone and loads itself again, see `again` in page.html.
# The page with an address of its own is the game; the other one is an empty forest to try moves in.
if [ "$base" = ./ ]; then wild=true; rm -rf "$out/v"; mkdir -p "$out/v/$mark"; (cd "$build" && cp $files "$out/v/$mark/"); echo "$mark $net" > "$out/version.txt"; else wild=false; fi
sed -e "s|@@MARK@@|$mark|g" -e "s|@@NET@@|$net|g" -e "s|@@RULES@@|$rules|g" -e "s|@@BASE@@|$base|g" -e "s|@@WILD@@|$wild|g" page.html > "$out/index.html"
