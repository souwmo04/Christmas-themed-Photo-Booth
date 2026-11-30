// "Stepping into the booth": the curtains part, the view glides into the doorway,
// warm light blooms out and covers the screen, then the next screen arrives from it.
//
//   const t = await enterBooth(booth);  // resolves once the screen is fully covered
//   go('setup');
//   t.reveal();                         // fades the cover away, new screen settles in
//
// Smoothness rules: only transform and opacity are animated (both run on the GPU),
// the welcome screen is promoted to its own layer before it moves, the booth's own
// looping animations are paused so they don't repaint the moving layer, and every
// animation starts on a fresh frame (never in the same frame as heavy DOM work).

import '../styles/enter.css';

const SAFETY_MS = 4000; // remove the cover even if reveal() is never called

const EASE_GLIDE = 'cubic-bezier(0.65, 0, 0.35, 1)'; // smooth in-out, no speed jumps
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'; // soft landing
const EASE_IN = 'cubic-bezier(0.5, 0, 0.75, 0)';

let current = null; // the transition in progress (guards double clicks)

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Promise for an animation that never rejects (a cancelled animation just resolves).
const done = (anim) => anim.finished.catch(() => {});

// Wait for n fresh frames so the browser has painted (and promoted layers) first.
const frames = (n = 2) =>
  new Promise((resolve) => {
    const step = () => (--n <= 0 ? resolve() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  });

function centreOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
}

function buildCover(x, y, sparkles) {
  const cover = document.createElement('div');
  cover.className = 'enter-cover';
  cover.setAttribute('aria-hidden', 'true');
  cover.style.setProperty('--x', `${x}px`);
  cover.style.setProperty('--y', `${y}px`);
  cover.innerHTML = `
    <div class="enter-cover__glow"></div>
    ${'<span class="enter-spark"></span>'.repeat(sparkles)}
    <div class="enter-cover__flash"></div>
    <div class="enter-cover__veil"></div>`;
  document.body.append(cover);
  return {
    el: cover,
    glow: cover.querySelector('.enter-cover__glow'),
    flash: cover.querySelector('.enter-cover__flash'),
    veil: cover.querySelector('.enter-cover__veil'),
    sparks: [...cover.querySelectorAll('.enter-spark')],
  };
}

// Twinkles drift outward from the doorway; purely decorative, not awaited.
function playSparkles(sparks, delay) {
  const reach = Math.max(innerWidth, innerHeight) * 0.42;
  sparks.forEach((s, i) => {
    const angle = (i / sparks.length) * Math.PI * 2 + Math.random() * 0.5;
    const dist = reach * (0.4 + Math.random() * 0.6);
    s.style.setProperty('--s', `${5 + Math.random() * 6}px`);
    s.animate(
      [
        { opacity: 0, transform: 'translate(0, 0) scale(0.4)' },
        { opacity: 1, offset: 0.3 },
        { opacity: 0, transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist}px) scale(1.1)` },
      ],
      { duration: 1100 + Math.random() * 300, delay: delay + Math.random() * 200, easing: EASE_OUT, fill: 'both' },
    );
  });
}

// How much to scale so the doorway fills the viewport (capped: the light covers the rest).
function zoomFactor(door) {
  const k = Math.max(innerWidth / door.w, innerHeight / door.h);
  return Math.min(Math.max(k, 2.2), 6);
}

/**
 * Plays the "walk into the booth" animation on the welcome screen.
 * booth: the #booth element. Resolves when it's time to mount the next screen (screen fully covered).
 * Returns { reveal() }: call it right after the next screen is mounted.
 */
export async function enterBooth(booth) {
  if (current) return current.ready;

  const root = document.documentElement;
  const screen = booth.closest('.screen') ?? booth.parentElement;
  const door = booth.querySelector('.booth__door') ?? booth;
  const reduce = reducedMotion();
  const running = []; // animations on the welcome screen, cancelled on cleanup

  let safety;
  let finished = false;
  let cover = null;
  const cleanup = () => {
    if (finished) return;
    finished = true;
    clearTimeout(safety);
    running.forEach((a) => a.cancel());
    screen.style.transformOrigin = '';
    screen.style.willChange = '';
    cover?.el.remove();
    root.classList.remove('is-entering-booth', 'is-arriving');
    current = null;
  };

  const reveal = async () => {
    if (finished) return;
    clearTimeout(safety);
    const next = document.querySelector('#app > .screen');
    if (next) next.style.willChange = 'transform, opacity';
    // Let the new screen lay out and paint once before anything moves.
    await frames(2);
    const fade = cover.el.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: reduce ? 250 : 700,
      easing: 'ease-out',
      fill: 'forwards',
    });
    const arrive =
      next && !reduce
        ? next.animate(
            [
              { opacity: 0, transform: 'translateY(14px) scale(0.985)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 800, easing: EASE_OUT, fill: 'backwards' },
          )
        : null;
    await Promise.all([done(fade), arrive && done(arrive)]);
    if (next) next.style.willChange = '';
    cleanup();
  };

  const run = async () => {
    // Pause the booth's looping lights and promote the screen to its own GPU layer, then wait
    // for that to be painted so the first frame of the glide isn't a dropped one.
    root.classList.add('is-entering-booth', 'is-arriving');
    const d = centreOf(door);
    cover = buildCover(d.x, d.y, reduce ? 0 : 16);

    if (reduce) {
      booth.classList.add('is-open');
      await done(cover.veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: 'forwards' }));
      return;
    }

    const s = screen.getBoundingClientRect();
    screen.style.transformOrigin = `${d.x - s.left}px ${d.y - s.top}px`;
    screen.style.willChange = 'transform';
    await frames(2);

    // 1. Curtains part; everything around the booth fades away.
    booth.classList.add('is-open');
    const others = [...screen.children].filter((el) => el !== booth && !el.contains(booth));
    others.push(...[...booth.children].filter((el) => !el.contains(door)));
    others.forEach((el) => {
      running.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease-out', fill: 'forwards' }));
    });

    // 2. One continuous glide into the doorway (a single ease, so the speed never jumps).
    const push = screen.animate([{ transform: 'scale(1)' }, { transform: `scale(${zoomFactor(d)})` }], {
      duration: 1700,
      delay: 350,
      easing: EASE_GLIDE,
      fill: 'forwards',
    });
    running.push(push);

    // 3. Warm light blooms from the doorway, a soft flash, then the page colour settles over it.
    const glow = cover.glow.animate(
      [
        { opacity: 0, transform: 'scale(0.3)' },
        { opacity: 1, transform: 'scale(1.4)', offset: 0.55 },
        { opacity: 1, transform: 'scale(3)' },
      ],
      { duration: 1300, delay: 800, easing: 'ease-in-out', fill: 'forwards' },
    );
    playSparkles(cover.sparks, 850);
    const flash = cover.flash.animate([{ opacity: 0 }, { opacity: 0.85 }], {
      duration: 450,
      delay: 1550,
      easing: EASE_IN,
      fill: 'forwards',
    });
    const veil = cover.veil.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 550,
      delay: 1850,
      easing: 'ease-in-out',
      fill: 'forwards',
    });

    await Promise.all([done(push), done(glow), done(flash), done(veil)]);
  };

  const ready = run().then(() => {
    // Safety net: if nobody calls reveal(), don't leave the page covered or frozen.
    safety = setTimeout(cleanup, SAFETY_MS);
    return { reveal };
  });
  current = { ready };
  return ready;
}
