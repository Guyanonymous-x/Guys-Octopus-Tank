# Guy's Octopus Tank

A cel-shaded 3D tank of animals living in your browser, with the octopus at its heart: common, Giant Pacific or mimic.

**[Open the live tank](https://guyanonymous-x.github.io/Guys-Octopus-Tank/)**

The octopus hunts and eats what you drop in, works at puzzles and jar lids, plays with things, reacts when you tap on the
glass, and you can make and save your own octopuses.

It shares the tank with squid, cuttlefish, mantis shrimp, sea urchins, crayfish, snails, shrimp, small fish and live
blackworms, in salt, brackish or fresh water. Rocks and things stack and settle with real physics, algae grows and gets
grazed, hides and plants can be placed, and the tank comes in three sizes. The animals breed and raise young, and ID mode
(key **I**) says what anything in the tank is. A line at the bottom shows the water's temperature and salt and
what suits it.

- Each panel has a **–** button that shrinks it and **+** that brings it back; **Hide all panels** (key **P**) clears the view.
- Press **H**, or the **Help** button, for how to use it.
- Videos recorded in the app have no sound.
- How the octopus reacts to tapping on the glass, how the Giant Pacific and the mimic move, and what the small life in
  the tank does are guesses made while building it, not researched facts.
- The same goes for much of how the newer animals behave and many of the figures (sizes, rates, what eats what,
  breeding numbers): they come from short web searches or are guesses. Do not treat them as facts.

## Keep a copy
The whole app is one file. Download it from **Releases**, or take `releases/v3/Guy's Octopus Tank.html`, and open it in
your browser. Versions 1 and 2 stay in `releases/v1/` and `releases/v2/`.

## Build it
```
npm install
node build.js
```
This writes `Guy's Octopus Tank.html` from `src/`; `index.html` here is a copy of it.

Built with [three.js](https://threejs.org), with physics by [Rapier](https://rapier.rs); see
[THIRD-PARTY.md](THIRD-PARTY.md).

## Licence
Free for personal use and in classrooms. Not for resale, and not to be changed or built into other applications. PolyForm Strict 1.0.0: see [LICENSE.md](LICENSE.md).
