# Playing together

Players see each other fly in Voltwood, fight each other, and keep each other's progress. There is no game server: browsers connect directly, each to a few others, and pass the news on. One small helper is always online for what players cannot do for each other while hardly anybody is there.

## Rules

- **Nothing is contacted before the player agrees.** Other players and the services that introduce them (the helper and the public ones) can see the internet address, and the page says so (`Together.words`) on the title. Pressing "Multiplayer" on the title is the yes. The device remembers it and then connects while the forest loads; "Campaign" on the title takes it back.
- **People can be told from the computer's Hoozaps** (Korbi, 30 December 2026): within 60 m a person has the name they chose and a yellow level above them, a wild one shows a grey level for a moment. The blood in the drop round the level is the health that is left. The name is typed in the profile and can be left empty. It is no proof of who somebody is; the level is what their own page says.
- **In the game you see how many are close** (within 1 km) and how many metres it is to the closest. The number stands in a drop with a player sign at the top right (Korbi, 31 December 2026): grey and full with nobody, green with somebody, and then the fuller the nearer the closest one is ("fill by distance": a little at a kilometre, full within 50 m). How many are online in total is only for the title screen: `Together.total`.
- **A slight yellow light on a short piece of the picture's edge shows the way to the closest person** (Korbi, 30 December 2026: "to make hunting easier", "a slight highlight of the edge", in the yellow of the level; it stays steady and never flickers), as on a compass: at the top they are ahead, at the bottom behind. It goes once their name stands in the picture. "Closest player" in the menu turns it off (`point` in `play/host.ts`).
- **Two who enter at the same moment still appear at least 500 m apart.** Each tells the others where he is heading as soon as he has chosen, and waits a second behind the blood. If somebody else is heading there, the one with the larger number chooses again (`Node.contested`). It fails only when the two have not heard of each other before both are born. Whoever follows a friend's link is left out of this.
- **Multiplayer is public or private** (Korbi, 2 January 2027: "private gives you a link to share with your friends. Make this impossible to attack so nobody can join without the link"). See [Private games](#private-games).
- **The lasting key of a player never goes to the public service.** There he is known by an id that is new on every visit. Among the players his key travels with his progress.
- Whatever comes from another player can be wrong or hostile. Every message is read with limits and thrown away if it does not fit; `net/node_tests.blood` feeds noise to the reader.

## How it works

| Part | Where |
|---|---|
| Who connects to whom, what is passed on, how many are online | `net/node.blood`, the messages in `net/words.blood` |
| A crowd without graphics to test this | `net/crowd.blood` |
| Connections, the public service, the menu page and the dot | `play/together.ts` |
| The player's key and its twelve words | `play/player.ts`, `play/words.ts` |
| Progress: writing, signing and checking it | `play/chain.ts`, what a step may contain: `fair` in `play/kept.blood` |
| Name and level, metres to the closest | `net/tag.blood` |
| Who keeps whose progress, and how it is found again | `net/keep.blood` |
| The helper that is always online, and how the page talks to it | `helper/worker.ts`, `play/helper.ts` |
| The campaign on several devices | `play/campaign.ts` |
| The others' flight, steps, form, health and level, packed into 16 bytes and smoothed | `play/others.blood`, drawn by `play/flock.ts` |
| What players do to each other | `play/rivals.blood`; the messages are carried by `net/deed.blood` and `play/duels.ts` |
| Who leaves a fight: pledges, the computer in his place, how it ended | `play/pledge.ts`, `play/duels.ts`, `Flock.haunt` in `play/wild.blood`, `net/end.blood` |

`net/` knows nothing about creatures or worlds. A flight is four numbers it carries and never looks into.

1. **The door.** To find a first player, the page asks public MQTT services (three at once, any one is enough) and sends sealed letters there with what WebRTC needs. A few players, 6 and one more for every 150 online, stay at the door to receive newcomers. Everyone else leaves it as soon as he is connected.
2. **Neighbours.** Everyone keeps about 5 connections to the nearest and 2 to anyone, at most 10. New ones are introduced by players both already know, not by the door. The far ones hold the world together when groups fly apart.
3. **News.** Once a second everyone passes on where the players he knows of are. Those within 400 m send how they fly, up to 10 times a second, directly or through one player in between.
4. **Counting.** The player who has been there longest is the root of a tree over all connections; each adds up those below him and the total goes back down. It takes about 10 s to settle and is an estimate.

## Private games

- **The link is the game.** It holds 128 random bits behind the `#` (`#private=...` or `#friendly=...`), which browsers never send to a server. There is no host and no list: whoever has the link gets in, also days later and while nobody else is there. "New game" makes another link; the old one goes on for those who have it.
- **Nobody gets in without it.** The topic at the public service and a key are derived from the secret (`derive` in `play/together.ts`, HKDF). Everything said at the door, also who says it, is sealed with that key (AES-GCM). Services and listeners see that somebody with an internet address uses a topic that says nothing, but can't read, answer, or connect. Each letter carries its time and counts once, so sending a recorded one again does nothing to those who are there. Whoever runs the service can only keep letters back. The direct connections begin only with such letters, so they hold only people with the link.
- **What it does not prevent:** whoever has the link can pass it on, and those who play together can see each other's internet address, as in the public game. The page takes the link out of the address bar at once. The device remembers the last private game, so its player finds it again.
- **Friendly or not goes into both derived values**, so a changed link leads to another, empty game, never into the same one under other rules. Once a link was shared its rules can't be changed.
- **In a friendly game nobody can hurt anybody** (`Others.friendly`). Each device sees to that for its own player, whatever the others tell. Wild creatures still bite. Whoever joins, also after a defeat, appears about 10 m from the nearest friend (`play_beside`). In other private games one joins about 50 m from a friend, and after a defeat the usual rules hold.
- **While nobody is there, everybody begins at the same place** (`Together.begins`), another one each day, so that friends who start at the same moment find each other.
- Progress is the one of multiplayer, signed in the same way. So a fight one has left is settled in the game it was in: for ten minutes the title leads back there first (`Together.owed`).

## Fights

Korbi, 30 December 2026: players are never friends with anyone; whoever leaves or reloads during a fight is steered by the computer until the fight is over, and the result counts and reaches him when he returns; each defeated enemy gives a life, a defeat takes one.

- **Who is hit is decided on his own device.** Only there is it known whether he was just jumping aside. The attacker tells an attack once, when it begins: whom it is aimed at, whether it misses, and how many feathers find him. Both sides throw the same dice from the attacker's number, so in most cases what one sees hit is hit. The attacker sees his hit at once; if after 0.6 s the other one says he has more health, that counts.
- **A shield** stands on both screens from the news of its attack. What it throws back is taken on the attacker's own device, when he sees his hit.
- **How he stands** (health, level, whether he is paralyzed) travels with his flight, 10 times a second. More health than his level and its highest form allow, a level above the highest, or a form his level does not open is cut off (`stand_of` in `play/others.blood`). Attacks and defeats are sent so that they arrive (`Node.did`), directly or through one player in between.
- **What an attacker says is checked**: he must be able to have the stamina for it, have the level that opens it and be close enough on the other's screen, and a dive hits no harder than its way there leads down. The winner is named by the one who is beaten, and counts only if he has struck at him.
- **For seven seconds after coming into the world** nobody can fight him, unless he strikes first.
- **What is won:** the look the other one was wearing, as one more life, also when one has the same look already, and twice the experience of a wild one. Nobody gets experience for more than 10 levels above his own, and one win lifts by at most 3 levels.
- **Flying away is allowed, leaving is not** (Korbi, 30 December 2026). Whoever disappears within 15 s of a blow and less than 26 m from the other one (`NOTICE`) has left the fight. Further away he is simply gone.
- **Leaving.** As soon as two fight, each signs a pledge for the other with the number of his newest stone. When one of them has left, the computer flies on in his place on the other one's device, with his health and his level, among the wild ones there. It fights, and with less than a quarter of his health it tries to get away (`Mind.careful`). The other one's device writes under the pledge how it ends, many players keep that, and whoever left gets it when he is back. If the computer gets away or finds nobody to fight for 5 s, nobody has won or lost.
- **Coming back** while the fight goes on, he takes over where the computer has flown him, with the health he has left, without being born and without the seven seconds of rest. If the one who stayed loads his page again, the computer goes on there for the one who left (`Duels.saved`).
- **Behind another tab** the computer flies the player on, so that nobody is safe there. A phone that is locked falls silent, which is leaving.

What is not solved:

- Every device calculates its own wild ones, so two players near each other fight different ones.
- A fight with wild ones is known only to the own device (`play/left.ts`). Whoever deletes what the browser has stored, or goes on with his twelve words on another device, gets out of it.
- If both leave a fight at the same time and stay away, nobody plays on for them and nobody loses. If one of them is back first, it goes on there.
- The one the computer plays on is seen only by the one who fought him, not by others around.
- A pledge needs a direct connection, which players this close to each other nearly always have. Without one the computer plays on, but the result does not reach the one who left.
- If everybody who knew the result has gone before he is back, it is lost.
- A changed page can ignore hits, or claim that somebody who fought it has left and lost. For the latter it needs a fresh pledge of his.

## The campaign on several devices

Korbi, 2 January 2027: "campaign progress is also stored and somehow shared across devices". It belongs to the account, so the twelve words bring it along (`play/campaign.ts`).

- **The device plays, the helper keeps a copy.** The campaign needs no connection. The copy is sealed with a key made from the bits of the twelve words, so the helper can't read it, and signed by the account, so nobody else can replace it. No other player is contacted. The campaign asks the helper without the yes that multiplayer needs: only our own helper sees the internet address, as our website does.
- **When:** the page asks when it opens and when it is seen again. It stores a minute after something has changed, when it is hidden, and on the way back to the title. While nothing has happened in a campaign, nothing is stored.
- **Every copy has a number**, and whoever stores says on which one he builds, so no device writes over what another has done. A device with nothing new takes the newer copy by itself. If the campaign went on on both, the player chooses at the title, never in the middle of the game. Two windows of one browser share what is on the device: the one where he plays last goes on, the other one goes back to the title.
- **Logging out takes the campaign off the device**, after it has been stored. If it can't be stored, he is asked whether he wants to leave all the same. Whoever logs in on a device whose own words he was never asked to keep takes its campaign along.
- It is as easy to change as before: it counts for nobody else.

## Loading the page again

- **A refresh leads back into the running game**: same side, creature, place, health and stamina, without the title. The window remembers that until it is closed (`play/left.ts`), also what others have not signed yet. A window opened anew begins with the title.
- **A fight** is remembered by the device, one offline and one online, twice a second and when the page closes. Offline it waits. Online the computer plays up to half a minute of it at the moment he returns (`pass` in `play/host.ts`), unless another player's device has done so.
- **All files of a version lie in a folder of their own**, `v/<number>/`, and a page takes all it needs when it opens, so it never mixes two versions. A page the browser had kept from before an update finds its folder gone and loads itself again, once (`again` in `play/page.html`).
- **A newer version** (`play/news.ts`): every page looks at `version.txt` when it opens and every five minutes, and tells everybody it is connected to which version is out. Whoever hears of one he does not know looks himself, at most every 20 s, so nobody can invent one. The button never shows in a fight. If the new version has another `VERSION`, old and new players don't meet, so only the five minutes bring the news; the button then says "Update to meet others".

## Accounts and progress

Korbi, 30 December 2026: a code of twelve words, one account on several devices but never logged in twice, progress held by the other players, kept on the own device as well only if cheating stays hard: "let us say make it hard to cheat". And: "The offline state and progress is independent and isolated from the online state and levels".

- **Offline and online are two separate states** (`Collection.online` in `play/collection.ts`): the creatures, each species with its level and points, and the lives. Nothing goes from one to the other. Players know the offline one as **Campaign** (Korbi, 2 January 2027; the campaign itself comes later). Which one counts follows from the choice on the title, not from whether the connection works at the moment. "Leave campaign" and "Leave multiplayer" in the settings lead back there. Both begin with the same first creature. Everything below is about the online one.
- **Offline** is written down on this device (`wildbeat.offline`), at every change, and its copy goes to the player's other devices, see [The campaign on several devices](#the-campaign-on-several-devices). Nobody checks it, so it can be edited, and it never counts online.

- **The key** is made on the first visit from 128 random bits. The twelve words in the profile are those bits (BIP 39). Whoever has the words is that player; nobody can give them back.
- **Asked on the first visit** (Korbi, 30 December 2026: "Users should be asked to store their twelve words on first visit and to share one account across devices and browsers"). Whoever goes online for the first time sees his words before the game begins, and can type in those he already has (`Account` in `play/together.ts`). Offline needs no account. Safari deletes what a page has stored after seven days without a visit, unless the game is on the Home Screen, so on an iPhone the words are what brings an account back.
- **Logging in and out** (Korbi, 2 January 2027): typing in twelve words makes this browser that player, and logging out makes it somebody new with words of his own. Both load the page again. Nobody is logged in anywhere: whoever has the words is the player.
- **A stone** is everything a player has at one moment (`Collection.note`), numbered, with the mark of the stone before, signed by him. So each player has a small chain of his own. Only its newest stone is kept, because each one holds everything.
- **Others vouch.** At most every 8 seconds, when something has changed, the page asks up to 6 neighbours to sign the new stone. They sign only if every signature is right, its time is close to their own clock, they know no newer one, and it can honestly follow the last one in the time between. One signature of somebody else is enough, up to 3 are kept. The friend from an invite is asked last.
- **Every win costs time** (`WIN` in `play/kept.blood`): 15 seconds for one over a wild creature, 30 when the experience can only come from another player, 5 for a death. The note says until when all of it is paid for, and nobody signs a note that is paid for only in the future. A minute from before the last stone counts too. Whoever wins quicker for a while loses nothing: he has it all on his own page, and the others sign a little later.
- **At most 840 creatures** (`HELD`), because two stones have to fit into one message. A win after that still counts as experience.
- **Keeping.** A finished stone goes to about 40 players and to the player's own device. Everyone keeps up to 1,000, passes one on now and then, and gives some to every new neighbour, so that copies outlive those who leave.
- **Coming back.** The device's own stone counts at once, also alone. In the network the page asks everybody; the longest chain wins. So putting back an older copy does not undo a defeat, as long as somebody who knows better is online.
- **The newest login wins.** The same question carries the signed moment of the login. The older window goes back to the title and says so (Korbi, 30 December 2026); it connects again only when its player presses "Multiplayer" (`Left.replace` in `play/left.ts`).
- **What nobody has seen is not saved.** The helper counts as somebody. Without it, whoever chose online while nobody else is there keeps the progress for that visit only. If others come online during it, they sign it as soon as the time since the last stone is enough for it. A new player's first stone is only laid when somebody is there, so what he has won before that waits longer.
- **Each preview is a world of its own** (Korbi, 30 December 2026). Its number is part of the topic at the public service (`Saved.world`), so its players meet only each other, never the live game or another preview. Connections, invites and signatures all begin there, so none of them cross either.
- **A preview never changes the live progress.** Both have the same storage in the browser, so a preview begins with a copy of the progress there and keeps its own (`Saved` in `play/collection.ts`). A note from a later version, in a way of writing or with a creature this page does not know, is left as it is: the page says so on the title, and keeps nothing over it (`newer` in `play/kept.blood`). For others it signs notes with any creature that will ever be, but not a later way of writing. So an update can be taken back without costing anybody his progress. When a note gets a new form, raise `VERSION` in `net/words.blood`, so that old and new pages don't meet and refuse each other's steps.

### The helper

Korbi, 30 December 2026: "one small helper", on Cloudflare, and "can we not only rely on Cloudflare if we reach under 5 players". `helper/worker.ts` is a small program there with one store for the live game and one for each preview. It is no game server, and everything goes on without it.

- **It introduces players**, like the public services, which stay as well.
- **It knows the newest stone of an account.** So the twelve words bring it back when nobody who has it is online.
- **It knows where an account came in last** and tells the older window at once.
- **It signs new stones** while fewer than 5 players are online (`FEW` in `play/chain.ts`), or when nobody else has signed for 20 seconds. It then gets the finished stone at most once a minute, otherwise every ten minutes, and when the player leaves.
- It asks `fair` like every player does (`helper/rules.blood`), and always from the newest stone it knows itself. So two accounts of one person can't sign something for each other that it then keeps. It only judges pages with the `RULES` it was built with: **raise `RULES` in `play/kept.blood` and put the helper online again whenever `fair`, `starts`, the note or the numbers of levels and experience change.** A new `VERSION` alone doesn't touch it, and neither does another species in the game: it accepts all that will ever be.
- **It keeps the sealed copy of every campaign**, at most 32 KB each, and can't read it. One address brings at most 30 new ones a day, and at most 100,000 are kept in all, so that it stays free.
- An account proves itself by signing a random number. The twelve words and the key never leave the device. The helper does get the lasting key's public half and the progress; the public services never do.
- `helper/build.sh` gathers it in `build/helper/`, where `wrangler dev` runs it on your own computer. `?helper=8787` in the address of the game uses it at that port.

### What this does not prevent

Editing what the browser has stored does nothing, and a changed page gets no signature for an impossible step. But:

- **Somebody who writes a program with two keys can sign for himself** and invent a whole chain. Others see only that the signatures are right. Recomputing fights from their number and the recorded inputs would close most of this; it needs fights that come out the same on every device, and is a project of its own (roughly as large as this whole part).
- `fair` allows what a very good player could do, one win every 15 seconds. A changed page can claim that pace all the time, always against somebody far above it, and also for all the time it was not there. Without waiting it needs more than an hour for level 100 instead of 14 minutes. Nobody checks whom it has beaten, so it can also choose how its creatures look.
- A program that plays by itself looks like a player.
- The device remembers a defeat that nobody has signed yet and counts it at the next visit (`wildbeat.defeats`). Whoever deletes that within the first 10 seconds gets away with it.
- When everybody who knew the newer chain is gone and the helper has not got it yet, an older copy counts again.
- What a player begins with is his own word, so he can choose which of the starters he is and how he looks.

## What the simulation says

`blood run --release net.main` in `net/`, or `-- 1 3` for single scenes. Players come and go, a quarter of them have difficult internet, and 5 % can't connect to anyone directly.

| Scene | In one piece | Direct connections, average and most | Sends, average and most | Online number typically off by | Sees of his 4 nearest within 200 m |
|---|---|---|---|---|---|
| 100 players | all | 8.5 / 10 | 10 / 17 kB/s | 1 % | 100 % |
| 1,000, each staying 5 minutes | all | 7.7 / 11 | 20 / 32 kB/s | 1 to 5 % | 77 to 83 % |
| 1,000, a third vanishes at once | all | 8.1 / 10 | 11 / 19 kB/s | 43 % after 11 s, 1 % after 30 s | 70 %, then 89 % |
| 1,000 within 160 m | all | 5.7 / 11 | 12 / 26 kB/s | 12 to 16 % | **20 to 33 %** |
| Two halves that could not find each other | one after 50 s | 8.2 / 11 | 11 / 20 kB/s | 3 to 6 % | 81 to 86 % |
| 3,000, each staying 5 minutes | all | 7.7 / 11 | 38 / 55 kB/s | 6 % | 82 % |

Coming and going costs more than being there: everyone who comes is announced to all, so that an older login hears of it.

Progress, when half of those who arrive have played before and bring nothing but their key:

| Scene | Came back | Got their progress | After, typically and slowest 5 % | Sends, average and most |
|---|---|---|---|---|
| 10 players, 10 minutes | 22 | all | 2 / 3 s | 12 / 14 kB/s |
| 300 players, 15 minutes | 377 | all | 5 / 8 s | 17 / 29 kB/s |
| 1,000 players, 7 minutes | 558 | all | 4 / 9 s | 26 / 41 kB/s |

The weak spot is a very dense crowd: everyone still sees some around him, but not all. The 5 % without any direct connection are not part of these numbers. They would need a relay server; without one they play alone and the menu says "No connection to other players".

Run it again after every change in `net/` and correct the table.

## What it costs to draw

Triangles in one view, others within 60 m: phone 265,000 alone, 291,000 with 3 others, 361,000 with 10, 515,000 with 25. Computer 366,000, 444,000, 625,000, 782,000. At most 24 others are drawn, up to 450 m away.

## Trying it

- `?door=local` in the address finds other windows of the same browser without any internet service. Those are the same player, so the older one stops; a second player needs another browser or a private window, and those find each other only through a service. `?door=9001` uses an MQTT service at that port of your own computer.
- `Together` in the console: `total`, `near`, `links`, `who()`.
- With `#hold` nobody joins by himself, use `Together.join()`.
- Test by hand in two windows: agree, see each other, invite, arrive next to the friend, fight until one is beaten, reload in a fight and come back during it and after it, leave.
