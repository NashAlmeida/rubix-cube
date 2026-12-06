# Cube Solver

Interactive 2×2 and 3×3 Rubik’s cube. Paint stickers to match a physical cube, then solve it in the browser. The 3×3 solver is Herbert Kociemba’s two-phase algorithm (cubejs). The 2×2 solver is an optimal search. Nothing leaves the browser.

```bash
python3 -m http.server 4173 --bind 0.0.0.0
```

Open `http://127.0.0.1:4173/`. Drag empty space to orbit, scroll to zoom, and use U D L R F B (Shift for the inverse) to turn faces.

```bash
npm test
```
