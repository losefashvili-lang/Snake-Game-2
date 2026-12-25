# Feastables Chocolate Snake

A Snake game in plain HTML, CSS and JavaScript, in Georgian. Players, scores and
prizes live in a leaderboard service, which has a repo of its own:
[`pluggable-leaderboard`][service]. The game reaches it through one script tag at
the end of `index.html`.

| Where | What |
| --- | --- |
| `index.html`, `styles.css`, `assets/` | the page |
| `js/game.js` | the engine, with the rules and their version |
| `js/app.js`, `js/audio.js` | menus and keys, sound |
| `shopify-build/` | the copy for the Shopify store, made by a script |
| `serve.mjs` | the local server |
| `test/` | the tests, most of them in a real browser |

## Run it

It needs Node 22.19 or newer, and nothing has to be installed to play.

```bash
npm start    # http://localhost:8000, with the live leaderboard
```

**Runs played this way are real.** They land on the board that players see. To
play without that, start the service on this computer: `npm run dev` in its repo.
Then tell the game where it is:

```bash
SERVICE=http://localhost:8787 npm start
```

`PORT=8001 npm start` uses another port. Open the game as `localhost`, because
signing in does not work on `127.0.0.1`.

## Test it

```bash
npm install
npm test                                  # with the service on port 8787
SERVICE=http://127.0.0.1:8800 npm test    # with the service on another port
BROWSER=brave npm test                    # in Brave instead of Chrome
```

The browser tests play against a service that runs on this computer, so start
`npm run dev` in its repo first. They refuse the live one. They also need the
internet, because starting a run asks Cloudflare whether a person is there.

The service takes 10 new guests a minute from one address, and a full run of the
tests makes 5. A third run within the same minute can fail for that reason.

## The two copies

The store gets its own copy of the game, in `shopify-build/`. After any change
to the game, make it again:

```bash
npm run build
```

Never edit the copy by hand. A test compares it with the game, so it fails if the
build was forgotten. `SHOPIFY_SETUP.md` says how the files get to the store.

## Change the rules

The service re-plays every run with its own copy of the rules, and prizes depend
on that. So a change of rules goes out in both repos, in this order.

A change of rules is anything that could give the same turns another score: the
size of the board, where the snake starts, the speeds, the points, or the order
in which the engine calls `run.random()`. Looks, sounds and texts are not rules,
and can go live at any time.

Not sure whether a change to the engine touched the rules? Record its runs again
in the service's repo, under the version that is there now:

```bash
node games/snake/record.mjs ../snake-game/js/game.js snake-1
```

If that changes the file it writes, the rules did change.

The steps:

1. **Here:** change `js/game.js`, give `RULES` a new name such as `snake-2`, and
   run `npm run build`. Do not put it live yet. The browser tests fail until the
   service knows the new version.
2. **In the service's repo:** add the new version next to the old one, and point
   the game's `rules` at it. Record runs of the new engine, and run the tests here
   against that service on this computer. Then deploy it, but only once somebody
   has played this week: a week keeps the rules of its first run, and the game
   that is live still has the old ones.
3. **Right after the cutoff,** Sunday 24:00 in Tbilisi, put the new game live.
   The new week has the new rules. Until the new game is there, players are told
   that their page is old, and their runs do not count.
4. **In the service's repo:** record runs of the engine that went live, and keep
   them as tests. They show when the game and the service no longer agree.

`RULES` stays in the engine, never in the page. A browser that still has the old
engine then says so, and its runs are not judged by the new rules. The service's
README has the details of steps 2 and 4, and its `spec.md` lists [what a prize
game must do][must].

[service]: https://github.com/losefashvili-lang/pluggable-leaderboard
[must]: https://github.com/losefashvili-lang/pluggable-leaderboard/blob/master/spec.md#what-a-prize-game-must-do
