# Feastables Chocolate Snake on Shopify

The game runs in an iframe on a store page. Players, scores and prizes live in
the leaderboard service, which the game reaches through one script tag. See
`README.md`.

## Update the game

1. Build the Shopify copies:

   ```bash
   npm run build
   ```

2. In **Shopify Admin**, open **Content**, then **Files**, and upload
   `snake-game.js` and `snake-game.css` from `shopify-build/`. Upload the font
   and the pictures too if they changed.
3. The links of uploaded files end in `?v=` and a number, which makes browsers
   drop their old copy. Put the newest number in `VERSION` in
   `shopify-build/build.mjs`, and build again.
4. Go to **Online Store**, then **Pages**, and open the game's page.
5. Click **`<>` (Show HTML)**, paste all of `shopify-build/page-body.html` and
   save.

`embed-test.html` is the same page body on an empty page, to look at before the
upload. With `npm start` it is at
<http://localhost:8000/shopify-build/embed-test.html>, and it loads the files that
are on Shopify, not the ones here.

`snake-game-embed.js` is another way to do step 5: a script that puts the game
into `<div id="snake-game-embed"></div>`.

A change of the game's rules has its own time to go live. See "Change the rules"
in `README.md`.
