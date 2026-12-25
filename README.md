# Guy's Octopus Tank

A cel-shaded 3D octopus living in a tank in your browser: common, Giant Pacific or mimic.

**[Open the live tank](https://guyanonymous-x.github.io/Guys-Octopus-Tank/)**

It hunts and eats what you drop in, works at puzzles and jar lids, plays with things, reacts when you tap on the glass,
and you can make and save your own octopuses.

- Each panel has a **–** button that shrinks it and **+** that brings it back; **Hide all panels** (key **P**) clears the view.
- Press **H**, or the **Help** button, for how to use it.
- Videos recorded in the app have no sound.
- How the octopus reacts to tapping on the glass, how the Giant Pacific and the mimic move, and what the small life in
  the tank does are guesses made while building it, not researched facts.

## Keep a copy
The whole app is one file. Download it from **Releases**, or take `releases/v1/Guy's Octopus Tank.html`, and open it in
your browser.

## Build it
```
npm install
node build.js
```
This writes `Guy's Octopus Tank.html` from `src/`; `index.html` here is a copy of it.

Built with [three.js](https://threejs.org); see [THIRD-PARTY.md](THIRD-PARTY.md).

## Licence
Free for personal use and in classrooms. Not for resale, and not to be changed or built into other applications. PolyForm Strict 1.0.0: see [LICENSE.md](LICENSE.md).
