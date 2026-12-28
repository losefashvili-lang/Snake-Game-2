# Feastables Chocolate Snake

A Snake game in 3D, in plain HTML, CSS and JavaScript, in Georgian. Players, scores and
prizes live in a leaderboard service, which has a repo of its own:
[`pluggable-leaderboard`][service]. The game reaches it through one script tag at
the end of `public/index.html`.

| Where | What |
| --- | --- |
| `public/` | the game, and all that goes online |
| `public/js/game.js` | the engine, with the rules and their version |
| `public/js/scene.js` | the picture, with [three.js][three] from `public/js/vendor/` |
| `public/js/app.js`, `sound.js`, `jokes.js` | menus, keys and swipes, sound, what the game says |
| `prototypes/` | the tests that the game grew out of |
| `wrangler.jsonc` | where it goes online |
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
tests asks for 3. A fourth run within the same minute can fail for that reason.

## Put it online

The game is at <https://feastables.com.ge>, on the owner's Cloudflare account next
to the leaderboard. This puts a new version there:

```bash
read -rs CLOUDFLARE_API_TOKEN && export CLOUDFLARE_API_TOKEN
npm run deploy
```

Paste the Cloudflare token called Deploy at the first line. It does not show. It
is the same one that the service needs, and `HANDOVER.md` in its repo says who
makes it. Commit first, so that what is online can be found again. Players get
the new version when they load the page.

Everything in `public/` goes online, and nothing else. `public/_headers` says what
the page may load, there and with `npm start`.

**Never put the game on the leaderboard's own hostname:** its scripts could then
act as a signed-in admin.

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
node games/snake/record.mjs ../snake-game/public/js/game.js snake-2
```

If that changes the file it writes, the rules did change.

The steps:

1. **Here:** change `public/js/game.js`, and give `RULES` a new name such as `snake-3`.
   Do not put it live yet. The browser tests fail until the service knows the new
   version.
2. **In the service's repo:** add the new version next to the old one, and point
   the game's `rules` at it. Record runs of the new engine, and run the tests here
   against that service on this computer. Then deploy it, but only once somebody
   has played this week: a week keeps the rules of its first run, and the game
   that is live still has the old ones.
3. **Right after the cutoff,** Sunday 24:00 in Tbilisi, put the new game live
   with `npm run deploy`. The new week has the new rules. Until the new game is
   there, players are told that their page is old, and their runs do not count.
4. **In the service's repo:** record runs of the engine that went live, and keep
   them as tests. They show when the game and the service no longer agree.

`RULES` stays in the engine, never in the page. A browser that still has the old
engine then says so, and its runs are not judged by the new rules. The service's
README has the details of steps 2 and 4, and its `spec.md` lists [what a prize
game must do][must].

[three]: https://threejs.org
[service]: https://github.com/losefashvili-lang/pluggable-leaderboard
[must]: https://github.com/losefashvili-lang/pluggable-leaderboard/blob/master/spec.md#what-a-prize-game-must-do
