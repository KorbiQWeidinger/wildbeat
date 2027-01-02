# Claws of Blood

A 3D action game in the browser, written in [Blood](https://github.com/anomalyco/blood).
`DESIGN.md` describes the game it is meant to become, and what of it is built now. How creatures, worlds and everything else are
made is in `docs/`; `CLAUDE.md` and `.claude/skills/` turn that into steps for Claude.

The game is being rebuilt in small steps. Right now there is one creature, Hoozap, five biomes that lie beside each other, Voltwood, Coralmere, Cinderscar, Rimefall and Echospire, and flying.
The first version, with its world, nine creatures and menus, is on the branch
[`existing-game`](https://github.com/KorbiQWeidinger/clawsofblood/tree/existing-game).

Build with Blood 0.0.26 and Node.js, which only runs the TypeScript compiler:

    ./check.sh
    ./build.sh

`check.sh` checks, lints and tests every package and checks the types of the browser side. `./check.sh quick` does only what the
files changed since `origin/main` can affect, and `JOBS` says how many things may run at the same time. `build.sh` writes the whole site into `dist/`, which is not committed.
To play it, serve `dist/` and open http://localhost:8000:

    python3 -m http.server -d dist

While you work on one page, build only that, by its folder in `site/pages.txt`. `./build.sh play` builds the game and leaves the
rest of `dist/` as it is. The server can go on running; load the page again. Without a folder everything is built, also the index.

## Pages and addresses

`site/pages.txt` is the one list of all pages: which folder is served at which address, its name, and the old addresses that
lead there. The start page is the game, and `/assets/` lists everything else, made from the same file. To add a page, give its
folder a `build.sh` and add a line; folders never have to move when an address changes.

`build.sh` in a folder below `creatures/` or `biomes/`, in `play/` or in `sounds/` gets the output folder as its argument and is
run from its own folder. It writes an `index.html` as if the page were served at the path of its folder; the site's build corrects
the way to the icons, the look and `sounds/sound.js`. It gets its modules and scripts from `modules.sh`. The site's build makes
the modules of all pages first and then the pages, each side by side, so a `build.sh` writes only into its output folder and, if it has to, into one of its own in `build/`. A `package.blood` there is checked and tested as its own package.

`site/look.css` and `engine/look.ts` are the look of all menus, buttons and pages, see `docs/menus.md`. `site/list.awk` writes the index of creatures, biomes and assets, `site/moved.html` is what an
old address answers and `site/404.html` what a wrong one does.

## Blood and the browser

The game is Blood. Only what the browser itself has to be told, such as drawing calls, buttons and input, is TypeScript.
There is no framework and no bundler: each `.ts` file becomes one plain script at the same path below `build/js/`, and a page
takes its scripts from there. What a file declares outside of any function is known in every other file.

The types of a module's exports are made from its Blood code on every `./check.sh`. A page loads its module as `HoozapModule`
for the package `hoozap`, so a call that no longer fits the Blood function is an error. `engine/blood.d.ts` holds what all
modules share. `biomes/voltwood/forest.d.ts` says what the scripts around the forest expect of each other.

## Deploys and previews

Every push to `main` is tested, built and put online at https://clawsofblood.com by `.github/workflows/pages.yml`. When a
test or the build fails, the site stays as it was.

Every open pull request is online at `https://clawsofblood.com/pr-preview/pr-<number>/` until it is closed. The top of its
description shows the link and whether it is ready. A preview is the pull request merged with `main`, and it is built again
when either changes. Pull requests from forks get no preview, and those with "do not merge" in the title are not
built again when `main` changes.

A preview lives in a folder, not at the root, so pages may only use relative addresses: `claws.png` or `../../claws.png`,
never `/claws.png`.

## Files

- `modules.sh`: compiles the modules of the packages it is given into `build/`, and all scripts; `side.sh` runs things side by side for it and for `build.sh`
- `scripts.sh`: compiles the TypeScript of all pages into `build/js/`, or checks its types
- `site/`: the list of all pages and what the text pages are made from, see above. `site/facts/` prints the base values and attacks that the index shows.
- `public/`: files copied as they are, such as the icons
- `creatures/<name>/`: one Blood package per creature. `creatures/hoozap/` is Hoozap from triangles in a comic style: `shape/` grows one skin
  over the whole bird with feathers on it, in a mirrored rest pose; `look/` holds the shaders and `rig/` the joints, as the graphics card moves them.
- `creatures/hoovolt/`: what Hoozap becomes. `creatures/evolutions/`: how one form turns into the next, one file for each step, and the pages of the later forms, see `docs/creatures.md`.
- `creatures/puddrake/`: the water dragon in all its three forms; `creatures/wavern/` and `creatures/tsunagon/` only build the pages of the later ones. Its moves and attacks are in `creatures/puddrake/moves/`.
- `creatures/coralray/`: Coralray, the manta ray of Coralmere. Its moves are in `creatures/coralray/moves/` and share three attacks with the water dragon.
- `creatures/slizzle/`: the fire snake, all three forms from one package. `creatures/scorchiss/` and `creatures/infernaconda/` hold only their pages.
- `creatures/pebbleat/`: the stone ram, both forms from one package. `creatures/ramolith/` holds only its page.
- `creatures/joltlynx/`: the lightning lynx of Voltwood. How it runs, climbs and fights is in `creatures/joltlynx/moves/`, which takes the attacks it shares from Hoozap's.
- `creatures/flurrup/`: the ice wolf, all three forms from one package, and `creatures/flurrup/moves/` how they move and fight. `creatures/fenrime/` and `creatures/howlstice/` hold only their pages.
- `creatures/preysicle/`: the ice mantis of Rimefall. How it walks, hides and fights is in `creatures/preysicle/moves/`.
- `site/live.ts` with `creatures/live.ts` and `biomes/voltwood/parts/tiles.ts`: draws everything in the index live, see `docs/menus.md`.
- `creatures/<name>/moves/`: how a creature moves, as its own package, and the page that shows every move alone. In `creatures/hoozap/moves/`, `flight.blood` holds the rules of
  flying and knows nothing of the world, so any land can use it: it is told how the air moves, how high the ground is and what lies
  ahead (`Around`). `pose.blood` turns the flight into joints, `camera.blood` follows him.
  `book.blood` lists his attacks with their type, level and numbers. `attack.blood` holds what all of them share and the rules of the first four, each later one has its own file; `bolt.blood` and `bolt.ts` their light, `target.blood` the crystals to practise on.
  A new move for the page needs one arm in `part` in `show.blood` and one line in `LIST` in `moves.ts`.
- `biomes/border/`, `biomes/world.sh` and `biomes/lands.ts`: how the biomes make one world in the game, see `docs/worlds.md`, "The one world".
- `biomes/<name>/`: one package per biome and the page of its endless land, drawn by its `host.ts`. `biomes/voltwood/parts/` shows each plant, tree and
  rock alone or six versions side by side. A version is a number: `?fern=4821` always grows the same fern with the forest's own code.
  What there is to see is listed in `gallery.blood`; a new plant needs one line in `ASSETS` and one in `grow` there, and then also stands in the index. `island/` is a small piece of the land.
- `play/`: the game, at `/`, and the same page again to test him in the empty forest. `land.blood` is where creature and biome meet: it fills `Around`
  from Voltwood and keeps him out of rock and trees. `controls.ts` reads controller, touch, keyboard and mouse and lists every move for the menu;
  attack combos go into its `COMBOS`, and `attacks.ts` holds which attack of each type the player has chosen. The forest's own host draws the picture and asks `window.Flyer`, made in `host.ts`, for the camera and the bird.
  `families.blood` lists the creatures that are in the game, `beasts.blood` asks each for its own rules, `limbs.blood` moves those without wings, `feet.blood` what all on feet share, `kin.blood` the one list of families and `creatures/` the folder of each plugged creature (the owls, the water dragons, the fire snakes, Joltlynx), and `flames.blood` hands a long body such as a snake's to the drawing, see `docs/creatures.md`. `wild.blood` steers the wild ones. Most live in families at the nests: `nests.blood` says from the nest and the time of day who hatches when, so
  every player sees the same. Its `Pilot` also flies the player's bird while the menu is open. `friends` tells who belongs together, and `Flock.beaten` is the one place that
  says how one is won. `hold.blood` keeps the player's target in a fight and helps him toward it. `fight.blood` holds the rules of a fight for everybody in it, player or not: health, whom somebody
  goes for, when he strikes, dodges or flees. `fights.ts` tells the rest of the page whether the player is in one.
  `kept.blood` holds what a player keeps: collection, experience and points, what a death takes, and the note all this is written as; `powers.blood` how experience becomes levels and strength;
  `collection.ts` holds that note for the page, `chain.ts` has other players sign it and keeps it. `flock.ts` draws every Hoozap in the picture.
  `title.ts` is the title screen and the way into the world, `title.blood` what each moment of them looks like and where each creature is shown (`PERCHES`), `letters.ts` the name as outlines, `drip.blood` the blood on it, `drop.ts` the drop of blood that is severed there, `spawn.blood` where a
  player appears. `birth.ts` and `birth.blood` draw how somebody is born at a place in the world; `Births.begin` takes only a place, a time, a
  number, a species and a colour, so it can show others too. Its light on the forest is `ARRIVAL` in the forest's shaders. `menu.ts` is the menu, `rings.ts` the drops of blood for stamina and the like.
  `play/build.sh FOLDER BASE` writes only a page that loads the files from `BASE`. `window.flight` flies by fixed controls for pictures.
  `?practise` puts crystals ahead of him to try attacks on. `?level=30` begins as somebody of level 30 with all attacks: only in previews and on your own computer, in a world of its own, and nothing of it is kept.
  `together.ts` connects to other players and `player.ts` holds the player's key, `words.ts` its twelve words, `campaign.ts` brings the campaign to the player's other devices; `others.blood` moves the others smoothly. `rivals.blood` says what players do to each other in a fight, `duels.ts` carries it between them, and `pledge.ts` sees to it that nobody gets out of a fight by leaving. See `docs/together.md`.
  `left.ts` and `again.blood` write down where the player is, so that loading the page again leads back into the game and into a fight. `news.ts` is the button for a newer version; `build.sh` writes its number into `version.txt` and puts its files into `v/<number>/`.
- `net/`: the rules of the network between players, and a simulation of thousands of them. It knows nothing of creatures or worlds.
- `helper/`: the small program that is always online, on Cloudflare: `worker.ts`, its settings, and `build.sh`, which gathers it with the game's own rules. See `docs/together.md`.
- `workspace.blood`: the Blood packages that use each other. A package that is a member names no `toolchain` of its own.
- `engine/rules/`: what all creatures, attacks and biomes have in common: their records, numbers and elements. See `docs/creatures.md`.
- `engine/drops/`: blood as a drop: `flow.blood` how it hangs, tears and springs back, `vessel.blood` how a small one fills, sways and drips, `look.blood` how it is drawn. See `docs/menus.md`.
- `engine/inspect/`: the page every creature and biome asset can use to be looked at alone. `inspect.ts` says what it needs.
- `sounds/sound.ts`: how every page plays sounds. It becomes `/assets/sounds/sound.js`, holds the one list of what is heard when, and its top says how
  to use it. A page needs a full `./build.sh` to have it next to it; without it the page has to stay silent, not break.
- `sounds/`: the page to try sounds on, at `/assets/sounds/`, and the code that makes them. `kit.blood` is the workshop (noise, filters,
  a voice made of harmonics, the hall), `lightning.blood`, `music.blood` and `hoot.blood` hold three sounds each,
  `charge.blood` the one of Hoozap charging up, `water.blood` the waterfall, `leaves.blood` the wind in the leaves, `shore.blood` the sea and the lava, `jump.blood` the Thunder Jump, `attacks.blood` Hoozap's other attacks, `fire.blood` those of the fire snakes, `tide.blood` those of the water dragon, `stone.blood` those of Magmole, `manta.blood` those of Coralray, `lynx.blood` those only Joltlynx has, `frost.blood` those of Preysicle, `ram.blood` those of the stone ram, `wolf.blood` those of the ice wolf, `crystal.blood` those of Scorpyst, `hits.blood` a strong and a weak hit, `canyon.blood` the wind and the crystals of Echospire, `fjord.blood` the wind and the ice of Rimefall. `root.blood` is the
  door: one call calculates a sound for a given strength, distance and seed, so the game can ask for each strike as it happens.
  `LEVELS` there makes the options equally loud. Measured over any 0.4 s at the page's first settings, a strike peaks near -11 LUFS
  and a hoot near -16; music averages about -19. Measure again after changing how something sounds.
