// "Stepping into the booth": the curtains part, the camera pushes into the doorway,
// warm light blooms out and covers the screen, then the next screen arrives from it.
//
//   const t = await enterBooth(booth);  // resolves once the screen is fully covered
//   go('setup');
//   t.reveal();                         // fades the cover away, new screen settles in

import '../styles/enter.css';

const SAFETY_MS = 4000; // remove the cover even if reveal() is never called

// Ease curves (no linear motion anywhere).
const EASE_PUSH = 'cubic-bezier(0.7, 0, 0.3, 1)'; // slow start, glides into the doorway
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'; // soft landing
const EASE_IN = 'cubic-bezier(0.55, 0, 0.75, 0.2)';

let current = null; // the transition in progress (guards double clicks)

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Promise for an animation that never rejects (a cancelled animation just resolves).
const done = (anim) => anim.finished.catch(() => {});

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

// Twinkles fly outward from the doorway; purely decorative, not awaited.
function playSparkles(sparks, delay) {
  const reach = Math.max(innerWidth, innerHeight) * 0.45;
  sparks.forEach((s, i) => {
    const angle = (i / sparks.length) * Math.PI * 2 + Math.random() * 0.6;
    const dist = reach * (0.35 + Math.random() * 0.65);
    s.style.setProperty('--s', `${4 + Math.random() * 6}px`);
    s.animate(
      [
        { opacity: 0, transform: 'translate(0, 0) scale(0.4)' },
        { opacity: 1, offset: 0.25 },
        { opacity: 0, transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist}px) scale(1.2)` },
      ],
      { duration: 900 + Math.random() * 400, delay: delay + Math.random() * 250, easing: EASE_OUT, fill: 'both' },
    );
  });
}

// How much to scale so the doorway (plus a little margin) fills the whole viewport.
function zoomFactor(door) {
  const k = Math.max(innerWidth / door.w, innerHeight / door.h) * 1.15;
  return Math.min(Math.max(k, 2.5), 14);
}

/**
 * Plays the "walk into the booth" animation on the welcome screen.
 * booth: the #booth element. Resolves when it's time to mount the next screen (screen fully covered).
 * Returns { reveal() } — call reveal() right after the next screen is mounted; it fades the cover away
 * and plays a gentle arrival animation on the new screen, then removes itself.
 */
export async function enterBooth(booth) {
  if (current) return current.ready;

  const root = document.documentElement;
  const screen = booth.closest('.screen') ?? booth.parentElement;
  const door = booth.querySelector('.booth__door') ?? booth;
  const reduce = reducedMotion();
  const running = []; // animations on the welcome screen, cancelled by the safety net

  root.classList.add('is-entering-booth');
  booth.classList.add('is-open');

  const d = centreOf(door);
  const cover = buildCover(d.x, d.y, reduce ? 0 : 14);

  let safety;
  let finished = false;
  const cleanup = () => {
    if (finished) return;
    finished = true;
    clearTimeout(safety);
    running.forEach((a) => a.cancel());
    screen.style.transformOrigin = '';
    cover.el.remove();
    root.classList.remove('is-entering-booth');
    current = null;
  };

  const reveal = async () => {
    if (finished) return;
    clearTimeout(safety);
    const next = document.querySelector('#app > .screen');
    const fade = cover.el.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: reduce ? 250 : 650,
      easing: EASE_OUT,
      fill: 'forwards',
    });
    const arrive =
      next && !reduce
        ? next.animate(
            [
              { opacity: 0, transform: 'scale(1.04)', filter: 'blur(6px)' },
              { opacity: 1, transform: 'none', filter: 'blur(0)' },
            ],
            { duration: 750, easing: EASE_OUT },
          )
        : null;
    await Promise.all([done(fade), arrive && done(arrive)]);
    cleanup();
  };

  const run = async () => {
    if (reduce) {
      // Just a quick cross-fade to the page colour.
      await done(cover.veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: 'forwards' }));
      return;
    }

    // 1. Everything around the booth (title, button, lights, sign) fades away.
    const others = [...screen.children].filter((el) => el !== booth && !el.contains(booth));
    others.push(...[...booth.children].filter((el) => !el.contains(door)));
    others.forEach((el) => {
      running.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: EASE_OUT, fill: 'forwards' }));
    });

    // 2. The camera pushes into the doorway as the curtains part.
    const s = screen.getBoundingClientRect();
    screen.style.transformOrigin = `${d.x - s.left}px ${d.y - s.top}px`;
    const push = screen.animate(
      [
        { transform: 'scale(1)', filter: 'blur(0)' },
        { transform: `scale(${zoomFactor(d) * 0.55})`, filter: 'blur(0)', offset: 0.7 },
        { transform: `scale(${zoomFactor(d)})`, filter: 'blur(6px)' },
      ],
      { duration: 1500, delay: 250, easing: EASE_PUSH, fill: 'forwards' },
    );
    running.push(push);

    // 3. Warm light blooms from the doorway, a soft flash, then the page colour settles over it.
    const glow = cover.glow.animate(
      [
        { opacity: 0, transform: 'scale(0.25)' },
        { opacity: 1, transform: 'scale(1)', offset: 0.6 },
        { opacity: 1, transform: 'scale(3.2)' },
      ],
      { duration: 1100, delay: 650, easing: EASE_IN, fill: 'forwards' },
    );
    playSparkles(cover.sparks, 700);
    // The flash cools from cream to a warm red-amber so blending into burgundy stays warm (not grey).
    const flash = cover.flash.animate(
      [
        { opacity: 0, backgroundColor: '#fff6e4' },
        { opacity: 0.9, backgroundColor: '#fff6e4', offset: 0.3 },
        { opacity: 1, backgroundColor: '#9a3a2e' },
      ],
      { duration: 650, delay: 1350, easing: 'ease-in-out', fill: 'forwards' },
    );
    const veil = cover.veil.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 450,
      delay: 1750,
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
