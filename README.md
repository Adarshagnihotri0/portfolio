# Portfolio

The world moves fast. I build so everyone can keep up.

A scroll-driven film about three apps: [Bhavishya](https://bhavishya.site/), [Bhavishya Shield](https://github.com/Adarshagnihotri0/bhavishya-shield) and [Hopper](https://github.com/hopper-social/hopper). The recordings on the screens are real. The city behind the desk is an AI-made picture.

## Run it

```
npm install
npm run build          # src/*.js -> app.js
python3 -m http.server 8000
```

Open http://localhost:8000. Add `#fps` to the address for a frame-rate readout.

## Where things are

- `index.html`: all markup and CSS. Captions for every beat live in `#beats` with `data-a` / `data-b` (film time).
- `src/main.js`: the one loop. Lenis smooths the wheel, then the loop reads the scroll, works out film time `T`, moves the 3D film and the captions in the same frame.
- `src/film.js`: the 3D scene, camera keys, Mac chapter beats, lights and interactions.
- `src/util.js`: helpers, and the film clock. The Mac chapter sits inside the Shield chapter at `T = 2.68` and lasts `D = 2`; `old(t)` gives the time the rest of the film was written in, `S(x)` moves an old time past the Mac chapter.
- `src/guard.js`: the Shield demo checks. `src/sound.js`: rain and city sound, off until the visitor turns it on.
