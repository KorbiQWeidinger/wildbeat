# Claws of Blood design

Claws of Blood is a 3D action game played in the browser. You are an animal in an endless world, fight wild creatures in real time, and become the ones you beat. The world lives only as long as someone is playing: when the last player leaves, everything starts from scratch.

The name carries the idea behind the game, wild animals that fight, and it is built with [Bloodlang](https://github.com/anomalyco/blood).

## How to read this document

Korbi is the architect and makes the game decisions. Claude proposes and builds. The next section says what is built now. **Everything after it is direction: it is designed and built step by step, when Korbi asks for it.**

- **Decided**: Korbi chose it. It changes only when Korbi says so, and the newest decision wins.
- **Proposed**: Claude's suggestion, or Claude's reading of something Korbi said. Korbi can overrule it at any time.
- **Open**: needs an answer from Korbi, once its turn comes. See [the table](#open-questions).

Last updated: 30 December 2026. How things are built is in `docs/`, not here.

## Now

**Decided** at first: one creature, one biome, some basic moves. Since then Korbi has asked for more creatures and biomes; they join the game one after the other.

- **Creatures**: Hoozap, the thunder owl, Puddrake, the water dragon, and Slizzle, the fire snake, each with its evolutions, and Joltlynx, the lightning lynx of Voltwood. A new player begins as one of the first three, by chance; the others are met and won. Every single one looks a little different, and a few are rare.
- **Biomes**: Voltwood, an endless magical forest on islands of rock above a sea of mist; Coralmere, a lagoon at first light; Cinderscar, steps of basalt with rivers of lava. They lie beside each other in one world, and ground, plants, light and sound change gradually over about 300 m (Korbi agreed, 31 December 2026).
- **Frost biome**: Rimefall, a frozen fjord under northern lights, home of the frost creatures. Korbi said yes to its picture on 31 December 2026.
- **Stone biome**: Echospire, canyons of banded stone where violet crystals hold rocks in the air, home of the stone creatures. Korbi said yes to its picture on 31 December 2026.
- **Moves**: flying, landing, walking, running and jumping back into the air. No hovering in place. Beating the wings costs a little stamina, much more with an enemy near, gliding sinks slowly, and rising wind lifts. Gliding close to the ground lands.
- **Controls**: controller, touch, keyboard and mouse, with as few keys as possible. The screen stays as free as possible and never explains the controls. They are in the menu, for the device last used. In the air up and down work as in a plane: pushing forward dives, pulling back climbs, on every device. A switch in the menu turns that round. Touch controls are invisible.
- **One look for all menus and buttons**: thin see-through glass over the living world, in the colours of your creature. How it is built stands in `docs/menus.md`.
- **Every asset has its own page**, and one list leads to all of them.
- In the game, the frame rate is off by default and can be turned on in the menu.

**Being added now**, on Korbi's word of 30 December:

- the shared menu look, in the game and on all pages
- the [title screen and spawning](#title-screen-and-spawning)
- [flying together](#playing-together) with other players and [accounts](#how-online-progress-survives) whose progress the players keep for each other, and fights between players online
- landing, walking and running
- the [attacks](#fighting), one after the other, the Thunder Jump first, and four more that come with levels
- [fighting](#fighting) wild Hoozaps, with health for both sides
- collecting wild Hoozaps: you get the one you beat. Wild ones live in families at the nests. Those of one nest are friends, different nests are not, and players are never friends with anyone. Eggs lie in the nests and hatch, and each family is of one kind: about half are of the level of the players around, a quarter are young ones 2 to 4 levels below, one in seven is strong, 3 to 5 above, and one in twenty is ancient, 6 to 10 above. Strong ones are larger, young ones smaller, and everyone is hit as big as he looks. (The numbers are Claude's.)
- [evolutions](#levelling-up): Hoozap becomes Hoovolt, then Thunderhoo, and you choose the form to play in
- a second creature to start with, asked for by Korbi on 30 December 2026: a water dragon in three forms, playable and wild in Coralmere, its home. The first cannot fly, the second flies up to about 25 metres, the last flies like a bird. **Proposed**: the names Puddrake, Wavern and Tsunagon, their looks and their six attacks
- a second starter: a fire snake in three forms, playable since 31 December 2026, and wild in Cinderscar, its home. **Decided**: it can't fly, and water puts it out. **Proposed**: the names Slizzle, Scorchiss and Infernaconda, a fire portal of 25 metres from the second form on, and the other six attacks
- a wild creature for Voltwood: Joltlynx, the lightning lynx. **Decided**: its picture and which moves it has, three of its own and four shared with Hoozap. **Proposed**, to be seen on pages of its own: all numbers, its four rare looks and its sounds. In the game since 31 December 2026
- a creature for Coralmere: Coralray, a manta ray. Korbi liked its picture and its moves on 31 December 2026. It glides under water and sails through the air for a moment. **Proposed**: all its numbers. Not in the game yet
- a creature for Rimefall: Preysicle, the ice mantis, of the type Frost. **Decided**: its picture, that it has one form, and its six moves by name and idea. **Proposed**, to be seen on pages of its own: all numbers, the levels of the two later moves, its four rare looks and its sounds. In the game since 31 December 2026
- an ice wolf in three forms, picked by Korbi as a picture on 31 December 2026, of the type Frost and at home in Rimefall. **Proposed**, to be seen on pages of its own: the names Flurrup, Fenrime and Howlstice, evolving at levels 15 and 40, and the numbers of its six attacks. In the game since 31 December 2026

Korbi tests each step on a preview before it goes live, one at a time. **Proposed** order: flying (done), title screen with spawning and menu, landing and running, attacks, collecting, the whole fight with health and levels, flying together, accounts.

**The larger order**, decided: the creature and the biome right, each alone; the rig with flying and landing; both together; physics and fighting; then evolutions.

## Rare looks

**Decided**: a number decides how your Hoozap looks. Differences are subtle, and some features are rarer than others. They change looks only, never strength. Players see the kind of rarity, never the odds.

**Proposed**, and built:

| Look | One in |
|---|---|
| Violet | 20 |
| Long ear tufts | 20 |
| Black with red lightning | 100 |
| Second pair of chest bolts | 100 |
| White with golden lightning | 1,000 |

## The game loop

```mermaid
flowchart LR
  T[Title screen] --> S[Spawn as an animal]
  S --> E[Explore]
  E --> F[Fight]
  F -->|win| L[Gain experience, and a life for that species]
  L --> E
  F -->|defeat| D[Lose one life of that species]
  D --> S
```

**Decided**

- You start as a randomly selected animal, once there is more than one.
- Beating a creature unlocks its species as one you can play.
- **Lives are counted per species.** Each enemy you defeat gives you one life for its species, and each death costs one. Whoever has defeated 10 Hoozaps may die 10 times as Hoozap.
- **The variants you beat are your collection, and the collection is your lives.** Beating a white Hoozap with golden lightning adds exactly that one. You can change to the look of any you have.
- **Dying removes a random one** from the collection of that species. Rarity plays a part in which one; how is [open](#open-questions) (question 2).
- The number a look grows from is not shown to players.
- Your other animals keep their levels when one dies.
- Computer-controlled creatures live around you. They fight you and each other, and their level is random, close to that of the players nearby. They come in the form their level opens, so evolved ones live in the world too (Korbi, 31 December 2026); the young from an egg have the first form.
- Wild Hoozaps are not spread at random. Some live near nests and are friendly with each other. Nests have eggs that hatch. Players are never friendly with anyone. They keep about 60 m apart, and now and then they land, walk about and take off again; when a stranger comes close they leap up.
- The game should be something to play forever, and the best in its category.
- **After a defeat you say goodbye and come back to the home screen** (Korbi, 31 December 2026: "You should see the blood drop with your lost one inside pop and then a new one animate and the game go back to the title screen. This would make it feel full circle."). The world shrinks into a drop on a black screen, and the one you lost is in it. Below it stands "You lost a <its name>" (Korbi the same evening, instead of "<its name> is ready to depart"), "<its kind> x left" and "A total of y left". It is gone already; a click, a slice, a key or a button lets the drop fall, which says that you have understood. The next drop swells with the one you are now, the name comes back, and you start again.

**Proposed**

- Common variants are lost more often than rare ones, as often as they are met in the wild. It is one number in the code, `COMMON_FIRST`.
- The one you begin with is a life too. If you still have the look you wore, you come back as it, otherwise as a random one of yours.
- When a species has no lives left, you carry on as a random one that still has some. If there is none, you start again as a random new one at level 1.
- After a defeat, starting again from the home screen brings you to a new place, at least 500 metres from the old one.

## Title screen and spawning

**Decided**

- **The title screen is a drop of blood in the dark** (Korbi's own picture, 31 December 2026). The name stands on the left. On the right a claw reaches down, and from it hangs a drop in the colour of your creature's blood. Inside it your creature lives in its own biome. On an upright phone the drop hangs above the name.
- **The drop is severed** with the finger, the mouse, a key or a button of the controller, and behaves like real blood. The next one holds another creature of yours, drawn by chance and as far grown as it can be. During the game creatures are changed in the menu, not by the drop.
- **The name is liquid blood too**: letters like claw cuts, clear as glass, in the colour of the creature, and the world in the drop shows through them (Korbi picked them from three pictures). The logo, a claw mark of three drops, is the same glass. It gives way to finger and mouse, tears, splashes and flows back. On a controller X sweeps a claw across the whole screen.
- While the world loads, the drop grows. Below the name are two choices, **Campaign** and **Multiplayer**, and a claw in the colour of the blood points at the selected one. At the top right is the profile with the twelve words, to log in and out. Multiplayer is public or private (Korbi, 2 January 2027): a private game is found only through its link, and can be friendly, so that nobody hurts each other and you come back next to your friends. Clans may come later. At the start one falls into the drop.
- A press on Campaign, Public or Play starts the game right away, with a touch, a mouse, the keyboard or a controller. Only then does the spawning begin.
- **The drop bursts and you spawn** (Korbi, 31 December 2026: "can we just pop the blood drop and spawn in with animation? No more warp animation"). Its blood covers the screen while the world around your place loads, then runs off, and your animal comes into the world there in the way of its kind: lightning for the Hoozap, a pillar of fire for the snake, a ball of water that bursts for the dragon. Other players see it too.
- The entrance depends on the species, and its colour on the creature about to spawn: the one you used last, or a random one on your first visit. How rare the looks are counts there too.
- You start at level 1.
- **You always start close to other players, but at least about 500 metres away.** With a friend's link it is about 50 metres, in a friendly game about 10.
- The title screen shows in its upper left corner how many players are online in total. In the game you see only how many are close, and how many metres it is to the closest.
- People have a name they choose and a yellow level above them, Hoozaps of the computer only a grey level.

**Proposed**

- The first input also starts the sound, because browsers keep a page silent until the player interacts with it.
- The world loads behind the title, and the land around your place behind the blood of the drop, so there is no separate loading screen.
- You start in a random biome. After a defeat you come back in the same kind of biome you were beaten in, at least 500 metres away (Korbi, 31 December 2026).
- You start facing the other players.
- You start at most 800 metres from the nearest player, or as little farther away as the biome allows. "Close" means within 1 kilometre.

## Health, stamina and level

**Decided**:

- Three drops of blood at the top right, in the look of the drop on the title, in this order: **level** (gold), **stamina** (green), **health** (red). What is lost drips out below, falls a little way and dissolves (Korbi, 31 December 2026).
- Each drop has a number in it and above that a small sign: an arrow up for the level, a flash for stamina, a cross for health. (The signs and the colours are Claude's choice.) How full it is shows how much is there: experience towards the next level, stamina left, health left.
- The drops show the health and stamina that are left as real numbers, such as 14, never "x of y" (Korbi, 30 December 2026). The most there can be is in the menu.
- **The menu is dark, with blood in it** (Korbi, 31 December 2026), in the look of the title: opening it pulls the world into the large drop, with your creature in it. Beside it stand its values as drops of blood, and rarity, look and attacks, which each go on to the next on a press. While you play, your creature looks out of a small drop at the top right with level, stamina and health around it; a press on it opens the menu. Settings is one way in, to controls, multiplayer, what beats what and the assets.
- **The page Creatures shows every creature there is**, made for hundreds (Korbi, 31 December 2026): yours in colour, those you have come across grey, the unknown ones as shadows. A creature counts as come across once its drop stood above it. (That moment is Claude's choice.)
- The menu does not pause the game. While it is open the computer flies your creature by the rules of the wild ones, and in a fight it mostly loses, see [Fighting](#fighting).
- Online a slight, steady light in the yellow of the level on a short piece of the picture's edge shows the way to the closest player. A switch in the menu turns it off.
- A flying enemy that comes near shows its level and health in a small drop of blood above it for about three seconds, one enemy at a time, and again when it is hit. It lights up white and red while its owner glows before a strike, and an enemy who is not your target gets a drop for that moment. The drop of one that comes for you is there from 130 metres on, at the edge on his side. The drop of the enemy you fight stays: when he is out of the picture it waits at the screen's edge on his side. The further away he is, the smaller it is, so whoever runs away sees whether he gains ground.

This replaces the two curved particle bars.

## Switching animals

**Decided**, and not built yet:

- You switch only in the menu, and only outside a fight. A fight is when an enemy is close.
- Your animal turns into the next one through particles.

This replaces the wheel and switching in the middle of a fight.

**Proposed**: each species keeps its own health, and resting animals heal slowly. Otherwise switching would be a free way to heal.

## Levelling up

**Decided**

- **Each species has one level, one health and one stamina, shared by all its variants.** Every Hoozap you have is equally strong, and a look stays only a look.
- At a level-up you choose what grows: health, stamina, how fast health recovers, how fast stamina recovers, speed, or attack. Speed grows only slightly: everyone begins at about 60% of the speed from before levels existed and ends at about 75% (Korbi, 30 December 2026).
- **Everyone begins with the same small values. Each level gives two points to spend, health and stamina end at 100, and the highest level is 100** (Korbi, 30 December 2026). The menu shows the speed too.
- **Attack is a value like the others, and each attack does a fixed percentage of it** (Korbi, 30 December 2026: "attack is also something one should be able to increase"). Points pile up until you spend them in the menu, whenever you like.
- **Beating higher levels gives a multiplier on the experience, and level 100 takes about 1,000 fights** (Korbi, 30 December 2026).
- An animal evolves at a few big milestones.
- Hoozap evolves into Hoovolt and then Thunderhoo. Their design is approved. Korbi had them built on 30 December 2026, on a page of their own first, then in the game.
- **You can change into any form you have reached, whenever you like. What a form adds is lost with it, so whoever stays in the base form does without** (Korbi, 30 December 2026).

**Proposed**

- The values at level 1 are 20 health, 20 stamina, 20 health recovery, 20 stamina recovery, 20 attack and 60 speed, 160 together. One point adds one. Speed ends at 75, the others at 100, so level 100 has 358 of the 575 there are, and nobody is the best in everything.
- 20 and not 5, so that one point is a twentieth more at first and not a fifth: with 5, somebody of level 3 would already be almost twice as strong as a beginner.
- Feather Volley does 18% of the attack value, Thunder Jump 25%, Storm Burst 30% and Lightning Strike 55%. With attack 20 against health 20, four Thunder Jumps win.
- Speed is in percent of the speed from before levels existed. A slower Hoozap beats its wings, climbs and turns just as before and only covers less ground, in the air and running. Attacks begin a little sooner the quicker it is.
- Beating an enemy gives 10 times its level as experience, and a fifth more for each level it is above yours, up to three times as much at 10 levels above. One win lifts you by at most three levels.
- The first levels are quick and the last ones long: about 23 fights to level 15, 110 to level 40 and 1,000 to level 100.
- Wild creatures have the points of their level too, spread at random.
- New attacks come with levels, next to the six values: Static Feather at level 5, Storm Dive at 10, Static Shield at 20 and Chain Lightning at 30, see [Fighting](#fighting).
- You choose on the first screen of the menu, when you are ready. The game's screen shows nothing but the new level in its drop, so a fight is never interrupted.
- An animal evolves at levels 15 and 40. It happens by itself in the world, as soon as a fight is over, and takes about ten seconds in which nobody can attack you and you cannot steer.
- Whoever is past these levels already evolves soon after coming into the world, one step after the other.
- The second form adds 5 to health, stamina and attack and the third 10, still at most 100 each. Speed and recovery stay as they are.
- The switch between the forms is in the menu, under the name, and not in a fight. Whoever stays in an earlier form keeps it at the next level too.

## Fighting

**Decided**

- Fights are real-time. You move, dodge and aim live, and stamina limits how often you can act.
- Stamina follows the same rules for every creature (Korbi, 31 December 2026): what an attack costs and what comes back are both parts of all the stamina one has, it comes back after a short pause without spending, a little faster while standing still, and nobody can attack without end.
- Each move costs its own amount of stamina. There is no separate counter of uses for a move.
- Whoever is out of stamina sees and hears it: the move is tried and fails, the stamina drop turns red and shakes, and there is a sound. That counts for attacks and for beating the wings.
- **A combination is one attack, stronger than its parts**, not several in a row (Korbi, 30 December 2026). It costs what that one attack costs.
- **An attack comes after a slight delay**, in which a combination can go on. The quicker your creature, the shorter the delay.
- **Whoever is idle loses four of five fights** (Korbi, 30 December 2026), at every level, so that nobody rises by leaving the game alone.
- **In a fight you never lose the enemy.** The view turns to him by itself, and soon again after you looked around by hand.
- Hoozap gets four attacks. Among them are one that evades and attacks at once, the Thunder Jump, one from a distance, and one direct hit with a lot of damage.
- **Attacks are short combinations of two buttons**, common and easy to remember. Korbi's example: Q, QQ, QQE and E.
- **A new attack only takes the place of one of its own type** (Korbi, 30 December 2026). There are four types: shot, dash, burst and strike. You have one attack of each, so the buttons never change.
- **Four more attacks**, one of each type, among them one that paralyzes (Korbi, 30 December 2026): Static Feather, Storm Dive, Static Shield and Chain Lightning.
- Attacks aim by themselves. They can hit or miss, and evading raises the chance of a miss. A hit looks like a hit, and a miss passes clearly beside. What spreads out, Storm Burst, Heat Wave, Ring Wave, Whirlpool and Tsunami, hits everybody it reaches. Heat Wave, Ring Wave and Tsunami run over the ground and pass below whoever flies above them. Only a Thunder Jump of his own at that moment saves him.
- Real physics: every object can be destroyed, and attacks leave marks on the ground.
- **Leaving does not end a fight** (Korbi, 30 December 2026). Flying away from one is always allowed. Whoever reloads or closes the page while an enemy he fights is near, or while a wild one is after him, stays in the world, played by the computer. It fights on and flees only with little health. If it is beaten you lose a life; if it gets away the fight is over and nobody has won or lost. Coming back during the fight puts you back into it, with the health that is left. With no enemy near and none after you, you are simply gone. Offline nobody can play on for you, so the fight waits until you are back. Whether you won or lost counts even while you were away, and other players' devices keep the result.
- **Teaming up should be hard: a ranged attack hits the closest enemy.** That is the closest one in your picture, wherever the beak points.
- **There are five types** (Korbi, 31 December 2026): storm, water, fire, frost and stone. Each beats two others and loses to two, so none is the best:

| Type | Beats | Because |
|---|---|---|
| Storm | Water, frost | water conducts, ice shatters |
| Water | Fire, stone | it puts out the fire and wears down the rock |
| Fire | Storm, frost | it burns through the wind and melts the ice |
| Stone | Storm, fire | it grounds the lightning and smothers the flames |
| Frost | Water, stone | it freezes the water and cracks the rock |

- **The advantage is small** (Korbi, 31 December 2026): a strong hit takes 1.25 times as much, a weak one 0.8 times.
- **A hit shows it** (Korbi, 31 December 2026): the drop of whoever was hit has `1.25×` or `0.8×` in place of the level for a moment, green when it is good for you and red when it is bad. An ordinary hit shows nothing.
- **A miss shows too** (Korbi, 31 December 2026): whoever strikes at somebody and hits nobody shakes his head, and the drop of the one he missed has a small `miss` in place of the level for a moment, green when it is good for you and red when it is bad. It counts for every creature and every attack.
- **A page shows what beats what** (Korbi, 31 December 2026): pick a type, and light flows between it and those it is strong or weak against.
- **Attacks depend on where you are** (Korbi, 31 December 2026): on the place right now, such as under water or high in the air, not on the biome's name. An attack that can't work there is tried and fails for all to see, and costs only a little stamina. Each attack has rules for that which can be put together (Korbi, 1 January 2027: "Not all attacks must work everywhere and we should be able to register an alternate animation"): in a place it works, works with another look, or fails. It is no longer a rule that every creature always has one that works: a fire creature under water may have none. A biome gives no bonus of its own. The first is Tsunami: under water he pulls, the water only wobbles and a few bubbles rise.
- **Everybody can go everywhere, and places do something to you** (Korbi, 2 January 2027: "They should generally be able to enter all places instead of being blocked", "ice starts melting in warm water and he takes damage over time", "when a water animal goes on lava in the fire land, steam should come up and it should lose some health over time"). Nobody is thrown out of a place any more. What a place does follows from the element, the kind of ground and the heat. Claude's picks, by element: **Storm** sparks away in water and struggles there. **Water** heals twice as fast in warm water, and not at all where it is hot or the water icy. **Fire** heals twice as fast in lava, and water puts it out. **Frost** melts in warm water and in lava, does not heal where it is hot, and heals twice as fast on snow and ice. **Stone** walks along the bottom of the water and can hold its breath for 12 seconds. A place never takes the last tenth of somebody's health. While health can't come back, the plus on its drop is crossed out.
- **There is a floor everywhere** (Korbi, 2 January 2027: "I think the forest is the only place where we have „sky“. Make it such that there is always a floor (deep floor in fog)"). Under the islands of Voltwood it lies about 18 metres deep in the mist.

**Proposed**

- A creature and all its attacks have one type, and nothing is added for an attack of one's own type.
- A failed attack costs a quarter of its stamina. Tsunami fails deeper than 1 metre under water and from 6 metres above the ground or the water. Every other attack works everywhere today.
- Players can fight each other online, and a friend beside you counts as an enemy too. Beating a player gives you the Hoozap they were wearing as one more life, and twice the experience of a wild one. How it works between two devices: `docs/together.md`.
- Next to the Thunder Jump: Feather Volley from a distance, Lightning Strike as the direct hit, and Storm Burst, a ring that pushes.
- The four that come with levels. Damage is in percent of the attack value, stamina out of the 20 at level 1:

| Attack | Type | From level | Stamina | What it does |
|---|---|---|---|---|
| Static Feather | Shot | 5 | 4 | One large feather, 6% damage, paralyzes for 2 seconds |
| Storm Dive | Dash | 10 | 6 | He plunges on an enemy below: 15% on the same height, up to 60% from 15 metres above. He can be hit meanwhile |
| Static Shield | Burst | 20 | 4.8 | A shell for 5 seconds. Half of the next hit goes back to whoever did it |
| Chain Lightning | Strike | 30 | 8.4 | Up to three enemies, 40%, 26% and 16%. A miss ends the chain |

- **Leaping instead of climbing walls** (Korbi, 31 December 2026): the dash of a creature that can't fly goes up into the air too and can be chained to reach up to 50 m above the land it began over, at most 12 m with each dash (Korbi, 2 January 2027), and then it falls. Each further leap in the air costs twice as much stamina as the one before, ×2, ×4, ×8; the ground makes it cheap again. That holds for every creature that can't fly in the biome it is in, not for birds. In the air the stick steers it, as the bird's (Korbi, the same day). Since 1 January 2027 that is one rule for every dash of every creature that can't fly (Korbi: "All dashes should follow the same rules"; the rule itself is Claude's, told to Korbi that day): it goes on level where the stick points, the flap button leads steeply up, the dive button leads down. Before, it went steeply up without the stick and flatter the further the stick was pushed. Built for the fire snakes, whose dash is Blaze Lunge, and for the water dragons, whose Wave Dash turns them into water while they fly
- **A few metres of wall are climbed** (Korbi, 2 January 2027: "climb vertically a few meters when it makes sense and use the dash to get up walls"). Everybody on feet pulls himself up 2.8 metres, also at the end of a dash. **Some run up higher walls, fall off backwards, land on their back and struggle up again** (Korbi, the same day, for the scorpion). Claude's picks: Scorpyst 2.2 seconds, Scorpeak 2.6, Preysicle 1.4, Joltlynx 0.9. An attack gets him out of it at once.
- **Small walls are part of the way** (Korbi, 31 December 2026): a snake goes up and down small edges by itself. Up to 1.2 m that costs nothing, up to 3 m it climbs and pays stamina for each metre beyond, and higher it has to leap. It goes down edges of up to 5 m, as high as it can spring back up, and stops before deeper ones.
- **Roots are solid** for everybody. A snake slithers over them.
- Whoever is paralyzed can't attack, dash or steer, but keeps gliding. Afterwards nobody can paralyze him for 4 seconds. A shield does not stop it.
- You choose your attacks in the menu, on the page Attacks. Those of a higher level are there too and say from which one on they can be had.
- Wild ones, and the computer when it flies for you, only use the first four attacks.
- The two attack buttons are Q and E, the left and right mouse button, X and Y on a controller, and a tap and a flick up of the right thumb. Two alone is the Thunder Jump, because evading can't wait for a second press. One is Feather Volley, one-one Storm Burst, and one-one-two ends in Lightning Strike, the strongest. After the first press Hoozap raises his wings and waits 0.3 seconds for the next one, and with much speed a quarter of a second. The Thunder Jump and the Lightning Strike begin right at their press.
- Of the 20 stamina at level 1 Feather Volley costs 3, Storm Burst 4.8, Thunder Jump 5.6 and Lightning Strike 7.6. These prices stay the same when the stamina grows. **An attack of a player that hits gives half of its price back**, once, however many it hits, so aiming well pays and the strong attacks come into play. (Claude's choice, after agents had played.)
- The Thunder Jump goes 10.5 metres, takes 0.9 seconds from coming apart to being whole again and does 25% of the attack value as damage. It hits a still target close by 19 times out of 20, and less often the further away it is and the faster it crosses. Nothing can hit Hoozap during the jump.
- **Both are well in the picture in a fight.** The camera then goes back and looks through a longer lens, the further away the enemy, the longer. So he looks about half again as large, and your own creature stays as large as it was. Wild creatures always have a soft light behind them, so that they stand out against dark trees.
- **Beating the wings costs a twelfth of the usual while no enemy is near**, and about a third of it with one beside you. So you come into a fight rested.
- **Running away is a real way out.** Steer away from the enemy for a fifth of a second and neither view nor wings turn back to him, until you turn to him again. Whoever flies away without striking is let go after about 6 seconds, sooner with 24 metres between them. After a fight no wild one comes for him for 30 seconds, unless he strikes. Running gives no experience.
- Creatures the computer steers always glow before they strike, for 0.6 seconds and a third longer before the Lightning Strike. That is your cue: during the Thunder Jump nothing can hit you.
- A little more than half of the wild Hoozaps are bold and go for strangers by themselves, other families as well as you. The others keep their distance and fight back when they are hit. Below a quarter of its health one may lose heart and flee for a few seconds.
- **The first enemies are easy.** At level 1 a wild one has 60% of its health and never dodges or flees. Until you are level 3, those of a higher level than yours only fight back. From level 4 on a wild one has all its health, and it dodges and flees more often with each level.
- **In a fight you keep one enemy as your target**: the one you strike at, else the one that goes for you. Its drop stays on, the camera looks toward it, also up and down, Hoozap turns toward it by himself, and attacks find it further to the side. Standing on the ground he turns to face it. Your hand always wins: while you steer nothing helps, and steering away from it still dodges. Whoever steers away for more than half a second gets away: for 4 seconds nothing turns him or his view back, unless he strikes.
- **Only those who are a match for you come for you.** Young families and ancient ones only fight back, and so do the small ones in the first 100 seconds after hatching, so you choose whether to take on an ancient one, and it is worth up to three times the experience. Beginners meet nobody more than two levels above them, and that grows with their level.
- **A soft shaft of light stands over every nest where somebody is at home**, in the colour of the lightning of one who lives there, taller and brighter over strong families. So there is always somewhere to go. It is not there in a fight and fades when you are near.
- When nobody has fought you for 9 seconds and you have not just run away, the nearest bold one within 160 metres comes for you, and where nobody can come, after 14 seconds somebody new does who is at home there, from 125 metres ahead of you. One without wings comes from 80 metres away, from behind when you are on the ground. Whoever comes is faster than you until he has met you, and when he is not there after 20 seconds, it is somebody else's turn. Whoever only flew past you without a blow has not been in a fight, so the next one may come after 6 seconds. Whoever has just come into the world is left alone for 4 seconds.
- At most two go for the same one, below level 3 only one goes for a player and leaves more time between its strikes, and never do two strike at the same moment. A wild one that is hit strikes back within 2 seconds. Between its strikes, 4 to 6 seconds, an enemy flies calmly on 7 to 8 metres ahead of you, swinging from side to side, so that you get your chance. They fight about 12 metres above the ground, so that nobody has to beat his wings all the time. To somebody on the ground they come down to about 4 metres.
- Health comes back by itself, 10 seconds after the last hit for you and 40 seconds after it for the wild ones.
- While the menu is open the computer fights for you. Four of five wild ones win against it, always the same ones, so opening the menu again changes nothing. Against those it flies on calmly, does not dodge, gets no health back, and the hit that could finish the other one misses. Against the fifth it is the other way round. If you only let go of the controls Hoozap never strikes, so he never wins. Fights between players have no such rule.
- Whoever loses all health is struck by lightning and falls apart into light. The one you beat joins your collection. One beaten by another wild one is nobody's.

## Creatures

**Decided**

- Korbi signs off every creature design before it is built. The nine below are approved as designs. Only Hoozap is being built.
- The names Hoozap, Serpyre, Tortree, Splotter, Zapray, Shadeleon and Glowlotl are final. New names follow the same taste: short, playful and clear at once.
- Each animal moves in its own way: some fly, some run, some swim.

**Proposed**: the names Chillynx and Flambat, and the element and movement of every creature.

| | | |
|---|---|---|
| ![Hoozap, a dark blue owl with gold-edged wings](design/images/creature-hoozap.jpg) **Hoozap**<br>Thunder owl. Storm, flies. | ![Serpyre, a bronze snake with a frill like a burning sun](design/images/creature-serpyre.jpg) **Serpyre**<br>Fire snake. Fire, slithers. | ![Tortree, a tortoise with a glowing forest on its shell](design/images/creature-tortree.jpg) **Tortree**<br>Forest turtle. Nature, walks. |
| ![Splotter, a teal otter holding a ball of water](design/images/creature-splotter.jpg) **Splotter**<br>Water otter. Water, runs and swims. | ![Zapray, a dark ray with lightning in its fins](design/images/creature-zapray.jpg) **Zapray**<br>Volt ray. Storm, swims. | ![Chillynx, a dark lynx with a mane of ice](design/images/creature-chillynx.jpg) **Chillynx** (working name)<br>Ice lynx. Ice, runs. |
| ![Flambat, a black bat with cracked lava wings](design/images/creature-flambat.jpg) **Flambat** (working name)<br>Lava bat. Fire, flies. | ![Shadeleon, a black chameleon trailing purple smoke](design/images/creature-shadeleon.jpg) **Shadeleon**<br>Shadow chameleon. Shadow, walks. | ![Glowlotl, a glowing axolotl](design/images/creature-glowlotl.jpg) **Glowlotl**<br>Light axolotl. Light, glides through water and air. |

Hoozap's picture is the older particle version, the other eight are concept images. The first versions of all nine, made of particles, are on the branch [`existing-game`](https://github.com/KorbiQWeidinger/clawsofblood/tree/existing-game).

### Legendaries

**Decided**: there is only one of each legendary in the world. One player at a time can be it, and when that player falls, it roams free again for others to hunt.

No legendary has been designed yet. **Open**: [what happens while its player is offline](#open-questions) (question 10).

## The world

**Decided**

- The world is infinite and has many regions, not one style. Voltwood was the first; a player begins in a random one.
- It should feel magical, look like a big-budget game or better, and run extremely fast.
- The look is a dark, cinematic storm in a painted, comic-like style. Shapes are bold and simple.
- Things are built from triangles. Particles are for mist, spray, sparks, lightning and transformations. This replaces a world made only of particles.
- The world follows its own rules: water runs down, trees stand on something, and nothing changes its shape when you come closer.

**Proposed**: later regions, each with its own weather and light.

| Region | Land | At home here |
|---|---|---|
| Forest | hills, meadows, distant peaks | Tortree, Splotter in its lakes and coasts |
| Desert | dunes and table mountains | Serpyre, Flambat |
| Ice | sharp peaks and snow drifts | Chillynx |
| Storm coast | stepped cliffs, islands and inlets | Hoozap, Zapray |

Every player's device grows the same world from the same starting number, so no map is ever downloaded.

## Playing together

**Decided**

- Multiplayer works without a game server. One small helper is always online: it introduces players, keeps their newest progress and signs it while hardly anybody is there. The game goes on without it. A first version is being built now; it no longer waits for a finished single-player game.
- There is one connected world for everyone. Players connect directly to each other, and only when they are close.
- A free public service introduces players to each other.
- A friend's link brings you together.
- It should work for 1,000 players and more, each with only a few direct connections.
- A player can use the same account on several devices, but cannot be logged in twice.
- Cheating should be hard, not impossible: progress is a chain of signed steps, somewhat like a blockchain, and other players check and sign each step.
- The devices of other players hold your progress and give it back when you return. Your own device keeps a copy that is worthless if changed.
- An account is a secret key, made on your device when you first enter. **Twelve words** bring it to another device.
- The newest login wins: the older device stops as soon as it hears of it.
- Offline and online are independent: each has its own Hoozaps, level and lives, and nothing goes from one to the other.

**Proposed**

- Everyone has about 8 direct connections, at most about 11, and hears of the others through them. Simulated with 3,000 players, see `docs/together.md`; not yet tried with many real devices.

### How online progress survives

How it is built, what it prevents and what not: `docs/together.md`.

1. Your key, the twelve words, proves who you are.
2. When something changes, a few players check that it can be true and sign it.
3. About 40 other players each keep a copy of your signed record, and so does your device.
4. When you return, your device asks for the copies and takes the newest one that carries valid signatures.
5. If nobody answers, the copy on your own device counts.

### What Korbi's rules lead to

- **What you win online while nobody else is there is lost when you close the page.** Nobody has signed it.
- **The campaign is shared across your devices** (Korbi, 2 January 2027). The twelve words bring it along. If it went on on two devices at once, you choose which one is kept.
- **"Only connect when close" cannot hold for saved progress.** If only neighbours held your copies, walking away from them would strand your progress. So each player also has two connections to distant players.
- **Without your twelve words, losing your browser data loses your character.** Nobody can reset them, and whoever knows them can play as you.
- **The world can split.** Two groups that cannot reach each other would each believe they are the only world. When they meet, the older world decides who holds each legendary, and each player keeps their own record. The land is the same in both.
- **Two players could briefly be the same legendary**, for the same reason. The one who won it first keeps it.
- **Cheating can be made harder, not impossible.** Other players' devices can reject impossible jumps, but no referee exists.
- **With nobody near, a fight goes on only when you are back.** The computer plays for you on the device of the player you fight. A fight with wild ones is written down on your own device. Online, up to half a minute of it is played by the computer the moment you return; offline it waits. Whoever deletes the browser's data, or opens another device, gets out of a fight with wild ones.
- **Some networks block direct connections.** Without a relay server, those players can only play alone.
- **Players who connect can see each other's internet address (IP).** That matters more with strangers than with friends, so the game should say so before connecting.

## Sound

**Decided**

- All sounds are calculated in Blood, without recordings.
- Claude makes and picks each sound itself, when the thing it belongs to is built (Korbi, 31 December 2026).

**Proposed**: the world has a heartbeat you can hear and see. It is strong when many people play and faint when few are left.

## Open questions

None of these blocks what is being built now.

| | Question | Default until answered |
|---|---|---|
| 1 | How close is an enemy when a fight begins, and when is it over? | Within 40 metres; over when nobody has been that close for 5 seconds |
| 2 | Which variant is lost at a death? Korbi said both "more likely a less common one" and "same chances as spawn rates", which point in opposite directions. | Common ones more often, by the spawn rates |
| 3 | What happens to a species' level when its lives run out? | With one species: a new start at level 1. With several: open |
| 4 | How many lives does the species you start with have? | One |
| 5 | At which levels do further attacks come? | Those at 5, 10, 20 and 30 are built; each later one is designed when its attack is |
| 7 | How do evolutions appear in the menu? | As a switch under the name, from the second form on |
| 8 | What must the starting area guarantee? Korbi's sentence "we must ensure" was cut off. | A few creatures nearby, all at your level or below |
| 9 | What do swimmers such as Zapray do on land? | They glide just above the ground, slower than in water |
| 10 | What happens to a legendary while its player is offline? | After 10 minutes away it roams free again |
| 11 | Are the names Chillynx and Flambat final? | Used as working names |
| 12 | Should the world's heartbeat change with the number of players? | Not until multiplayer |
| 13 | Can players fight each other, and does beating one give you anything? | Yes, online; it gives the Hoozap the other one was wearing, as one more life, and twice the experience of a wild one |

## Decision log

All decisions were made by Korbi on 29 and 30 December 2026. A struck-out line was replaced by a later one.

| Topic | Decision | Not chosen |
|---|---|---|
| Name | Claws of Blood | ~~Wildbeat~~; "Heartbeat of the Wild" as name or subtitle, and many others |
| Starting over | Empty page, small steps, earlier version kept on a branch | Fixing the earlier version |
| Scope now | One creature, one biome, some basic moves; then also menus, title screen, spawning, flying together, collecting | |
| Building method | Triangles, particles only for effects | ~~Everything made of particles~~ |
| Hoozap's style | Bold, simple and comic-like | Realistic feathers |
| Rest pose | Straight and symmetric, for the rig | The pose of the picture |
| Flying | Flap, glide, rising wind; no hovering | |
| Controls on the screen | None, on any device; only in the menu, for the device last used | |
| Keys | As few as possible; attacks as combinations of two buttons | A key for each attack |
| Names of others | No name that another monster game uses, and that game is never named in ours or its advertising | ~~Thunder Shock~~, now Storm Burst |
| New attacks | Come with levels; each only replaces one of its own type | Any attack on any button |
| Hitting | Aims by itself, can miss, evading helps | |
| Fights | Real-time action | Turn-based; real-time with slow motion |
| Players | Multiplayer without a game server, with one small helper that is always online | ~~Without any server~~; ~~single-player first~~; single-player only |
| Start in the world | Close to others but at least about 500 m away, about 50 m with a friend's link | |
| Player count | Players close in the game, the total only on the title screen | ~~Total in the game~~ |
| Accounts | One account on several devices, never logged in twice | |
| Leaving during a fight | The computer plays on for you, and the result counts | Escaping by reloading the page |
| Teaming up | Made hard: ranged attacks hit the closest enemy | |
| World | Many regions | One stormy or one bright style |
| Levelling | Per species, shared by all its variants; you choose what grows: health, stamina, how fast either recovers, speed or attack; evolution at milestones | Only abilities; only evolution |
| Cost of moves | Stamina, a different amount for each move | PP, a number of uses for each move |
| Movement | Each animal in its own way | Everyone flies; flight as a reward |
| Joining friends | By link | Swapping long invite codes |
| Types | Storm, water, fire, frost and stone; each beats two and loses to two | ~~Seven: fire, ice, water, nature, storm, shadow and light~~; types for style only; none |
| How much types matter | Little: 1.25 times and 0.8 times | 1.5 times and two thirds |
| Attacks and places | An attack that can't work where you are fails and costs little | A bonus for each biome |
| Defeat | Lives per species, one for each defeated enemy of it | ~~The animal that died is lost until you beat one again~~; keep only the unlocked animals; restart at half your level; respawn as the same animal; start over completely |
| Variants | A collection of exactly those you beat; each is a life, and a death removes a random one | |
| Switching animals | Only in the menu and only outside fights | ~~Any time, even mid-fight, for stamina~~; only after a defeat |
| Switching control | The menu | ~~[Wheel, opened by holding a button](design/images/look-switching.jpg)~~; ring of animals in the world; row of portraits |
| Health and stamina | Three drops of blood with level, stamina and health | ~~Three circles~~; ~~[Two curved particle bars](design/images/look-bars.jpg)~~; heart ring; heartbeat line |
| Overall look | [Cinematic storm](design/images/look-gameplay.jpg) | Bright storybook; world of light points |
| Title screen | The name as claw cuts of clear glass blood, and your creature in its biome inside a drop of blood that can be severed | ~~Eye to eye in front of a name of bleeding glass letters~~; ~~Brushed letters~~; ~~Dark metal letters~~; ~~[Red lightning that spreads through the ground like blood vessels](design/images/look-title.jpg)~~; Pulse through a valley; beating heart; lightning that becomes animals; red veins; red river; falling drop |
| Level and abilities screen | [Abilities circling your animal](design/images/look-level.jpg), to be looked at again with the new menus | Menus with panels; veins of light; swirling orbs; lightning tree |
| Speed readout in the game | A switch in the menu, off by default | ~~Always visible during development~~; shown with a key |
| Browser code | TypeScript, the game stays in Blood | JavaScript |
| Beaten creatures | You can become them | Only fight them; they fight beside you |
| Legendaries | One of each in the world | Rare bosses for everyone; group events |
| Offline and online | Two separate states with their own Hoozaps, level and lives | |
| Saved progress online | Signed by other players and held by them and by your own device; hard to cheat, not impossible | Only with other players, never on your own device |
| Creatures | Owl, snake, turtle, otter, volt ray, lynx, bat, chameleon, axolotl | Fox, ram, moth, hare, pangolin, stag, octopus, wolf, lemur, beetle |
