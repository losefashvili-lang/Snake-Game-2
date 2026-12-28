# Chocolate Snake

The Snake game that players see and play. Runs, scores, boards and prizes are the leaderboard's words, and its own glossary in `pluggable-leaderboard` defines them.

## Language

**Bar**:
A real chocolate bar on the grid. Eating one earns points and makes the snake grow.
_Avoid_: Food, fruit, candy

**Decoy**:
A false bar that is on the grid only at night. Touching one costs points, and the snake neither grows nor dies.
_Avoid_: Fake, trap, bad bar

**Night**:
A recurring stretch of a run in which the player sees only what the headlights show.
_Avoid_: Dark mode, night mode

**Dusk**:
The short warning just before night.
_Avoid_: Transition, countdown

**Headlights**:
The light from the snake's eyes at night: a circle around its head and a beam ahead of it. Only in it can a decoy be told from a bar.
_Avoid_: Torch, spotlight, vision
