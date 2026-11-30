import { html, $ } from '../utils/dom.js';
import { isInAppBrowser, hasCamera, isSecure } from '../utils/device.js';
import { unlockAudio } from '../utils/sound.js';
import { enterBooth } from '../ui/enterBooth.js';

// Marquee bulbs that trace the arched sign (SVG viewBox 0 -6 300 130):
// up the left side, over the arch, and down the right side.
function lights(arc = 15) {
  const cx = 150;
  const cy = 58;
  const rx = 128;
  const ry = 40;
  const pts = [];
  for (let i = 0; i < arc; i++) {
    const a = Math.PI - (i * Math.PI) / (arc - 1);
    pts.push([cx + rx * Math.cos(a), cy - ry * Math.sin(a)]);
  }
  for (const y of [74, 90, 106]) {
    pts.unshift([cx - rx, y]);
    pts.push([cx + rx, y]);
  }
  return pts
    .map(([x, y], i) => `<circle class="bulb" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" style="--i:${i}"/>`)
    .join('');
}

const GARLAND_PATH = 'M2 4C40 30 110 30 150 8C190 30 260 30 298 4';

function garland() {
  const lightsAt = [
    [17.6, 12.5], [55, 22.5], [95.6, 23.3], [133.7, 15.2],
    [166.3, 15.2], [204.4, 23.3], [245, 22.5], [282.4, 12.5],
  ];
  const ornament = (x, y, len, r, fill) =>
    `<g class="garland__orn"><path d="M${x} ${y}v${len}" stroke="#e8c27a" stroke-width=".8"/>` +
    `<rect x="${x - r * 0.35}" y="${y + len - 1}" width="${r * 0.7}" height="2.2" rx=".6" fill="#e8c27a"/>` +
    `<circle cx="${x}" cy="${y + len + r}" r="${r}" fill="url(#${fill})"/></g>`;
  return `
    <svg class="booth__garland" viewBox="0 0 300 48" aria-hidden="true">
      <defs>
        <radialGradient id="ornRed" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ff8a98"/><stop offset=".45" stop-color="#d4243b"/><stop offset="1" stop-color="#6e0a19"/></radialGradient>
        <radialGradient id="ornGold" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff4cf"/><stop offset=".45" stop-color="#e8c27a"/><stop offset="1" stop-color="#8a5e1e"/></radialGradient>
        <radialGradient id="ornGreen" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#a8e6bf"/><stop offset=".45" stop-color="#2f7a52"/><stop offset="1" stop-color="#103a24"/></radialGradient>
      </defs>
      ${ornament(35.5, 18, 4, 3.6, 'ornGold')}
      ${ornament(264.5, 18, 4, 3.6, 'ornGold')}
      ${ornament(115.4, 20, 5, 3.4, 'ornGreen')}
      ${ornament(184.6, 20, 5, 3.4, 'ornGreen')}
      ${ornament(75, 23, 8, 5.5, 'ornRed')}
      ${ornament(225, 23, 8, 5.5, 'ornRed')}
      <g fill="none" stroke-linecap="round">
        <path d="${GARLAND_PATH}" stroke="#123222" stroke-width="10"/>
        <path d="${GARLAND_PATH}" stroke="#235a3a" stroke-width="7.5" stroke-dasharray="3 1.6"/>
        <path d="${GARLAND_PATH}" stroke="#3f8a5c" stroke-width="3.5" stroke-dasharray="1.4 3.2"/>
      </g>
      ${lightsAt.map(([x, y], i) => `<circle class="garland__light" cx="${x}" cy="${y}" r="2.1" style="--i:${i}"/>`).join('')}
      <g class="garland__bow" fill="#c81a33" stroke="#7a0c1c" stroke-width=".6">
        <path d="M150 8l-6 10 3.2-1 1.2 3.2z"/><path d="M150 8l6 10-3.2-1-1.2 3.2z"/>
        <path d="M150 8c-8-7-15-3-13 2.5 1.6 4 8 2.5 13-2.5z"/><path d="M150 8c8-7 15-3 13 2.5-1.6 4-8 2.5-13-2.5z"/>
        <circle cx="150" cy="8" r="2.4" fill="#e8c27a" stroke="none"/>
      </g>
    </svg>`;
}

const WREATH = `
  <svg class="booth__wreath" viewBox="0 0 40 46" aria-hidden="true">
    <g fill="none">
      <circle cx="20" cy="20" r="12" stroke="#123222" stroke-width="8"/>
      <circle cx="20" cy="20" r="12" stroke="#2b6b45" stroke-width="6.5" stroke-dasharray="2.4 1.4"/>
      <circle cx="20" cy="20" r="12" stroke="#57a775" stroke-width="2.2" stroke-dasharray="1 3.4"/>
    </g>
    <g fill="#e0283f"><circle cx="12" cy="10.5" r="1.7"/><circle cx="14.2" cy="9.2" r="1.4"/><circle cx="30" cy="12" r="1.7"/>
      <circle cx="32.4" cy="23" r="1.6"/><circle cx="8" cy="22" r="1.6"/><circle cx="21" cy="8.2" r="1.3"/></g>
    <g fill="#c81a33" stroke="#7a0c1c" stroke-width=".5">
      <path d="M20 32l-5 12 3-1.2 1.5 3z"/><path d="M20 32l5 12-3-1.2-1.5 3z"/>
      <path d="M20 32c-7-6-13-3-11 2 1.4 3.6 7 2.4 11-2z"/><path d="M20 32c7-6 13-3 11 2-1.4 3.6-7 2.4-11-2z"/>
      <circle cx="20" cy="32" r="2.2" fill="#e8c27a" stroke="none"/>
    </g>
  </svg>`;

const MARQUEE = `
  <svg class="marquee__art" viewBox="0 -6 300 130" aria-hidden="true">
    <defs>
      <linearGradient id="mqGold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff0c2"/><stop offset=".35" stop-color="#e8c27a"/>
        <stop offset=".7" stop-color="#b0812f"/><stop offset="1" stop-color="#f3d58e"/>
      </linearGradient>
      <linearGradient id="mqRed" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#c81a33"/><stop offset=".55" stop-color="#8d0f22"/><stop offset="1" stop-color="#5a0815"/>
      </linearGradient>
      <radialGradient id="mqBulb" cx=".4" cy=".35" r=".7">
        <stop offset="0" stop-color="#fffdf2"/><stop offset=".5" stop-color="#ffe6a3"/><stop offset="1" stop-color="#f0b45a"/>
      </radialGradient>
      <filter id="mqGlow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.6" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <path d="M6 124V58A144 54 0 0 1 294 58V124Z" fill="url(#mqGold)"/>
    <path d="M13 124V58A137 47 0 0 1 287 58V124Z" fill="#3b0610"/>
    <path d="M16 124V58A134 44 0 0 1 284 58V124Z" fill="url(#mqRed)"/>
    <path d="M34 112V60A116 28 0 0 1 266 60V112Z" fill="none" stroke="#e8c27a" stroke-width="1" opacity=".7"/>
    <path d="M30 40Q150 -14 270 40" fill="none" stroke="#fff" stroke-width="10" opacity=".07"/>
    <g filter="url(#mqGlow)">${lights()}</g>
    <g class="marquee__snow" fill="#fbfdff">
      <path d="M27 31A144 54 0 0 1 273 31" fill="none" stroke="#fbfdff" stroke-width="5.5" stroke-linecap="round"/>
      <ellipse cx="80" cy="9" rx="17" ry="5" transform="rotate(-17 80 9)"/>
      <ellipse cx="150" cy="2" rx="24" ry="5.5"/>
      <ellipse cx="220" cy="9" rx="17" ry="5" transform="rotate(17 220 9)"/>
      <ellipse cx="42" cy="22" rx="9" ry="3.6" transform="rotate(-32 42 22)"/>
      <ellipse cx="258" cy="22" rx="9" ry="3.6" transform="rotate(32 258 22)"/>
    </g>
  </svg>`;

export function mountWelcome(root, { go }) {
  let warning = '';
  if (isInAppBrowser) {
    warning = `<div class="banner">📸 The camera usually doesn't work inside Instagram or TikTok.
      Tap <b>•••</b> and choose <b>Open in browser</b> (Safari or Chrome).</div>`;
  } else if (!isSecure) {
    warning = `<div class="banner">The camera only works on a secure (https) link.</div>`;
  } else if (!hasCamera) {
    warning = `<div class="banner">This browser can't use a camera. Try Chrome or Safari.</div>`;
  }

  root.append(html`
    <section class="screen welcome">
      ${warning}
      <div class="booth" id="booth">
        <div class="booth__marquee booth__sign">
          ${MARQUEE}
          <div class="marquee__text">
            <span class="label marquee__est">est. north pole</span>
            <span class="script booth__sign-text">Photo Booth</span>
          </div>
        </div>

        <div class="booth__roof" aria-hidden="true"></div>

        <div class="booth__body">
          ${garland()}

          <div class="booth__side booth__side--left" aria-hidden="true">
            <div class="sample-strip">
              <i></i><i></i><i></i><i></i>
              <span class="script sample-strip__foot">ho ho ho</span>
            </div>
          </div>

          <div class="booth__door">
            <div class="booth__interior" aria-hidden="true">
              <div class="booth__screen">
                <span class="booth__lens"></span>
                <span class="script booth__smile">smile!</span>
              </div>
              <div class="booth__stool"></div>
            </div>
            <div class="curtain curtain--left"></div>
            <div class="curtain curtain--right"></div>
            <div class="booth__valance" aria-hidden="true"></div>
            <span class="booth__tassel booth__tassel--left" aria-hidden="true"></span>
            <span class="booth__tassel booth__tassel--right" aria-hidden="true"></span>
          </div>

          <div class="booth__side booth__side--right" aria-hidden="true">
            ${WREATH}
            <div class="booth__coin">
              <span class="booth__slot"></span>
              <span class="booth__coin-label">insert joy</span>
            </div>
            <div class="booth__price">
              <span>4 or 8</span>
              <b>poses</b>
              <span>free</span>
            </div>
          </div>
        </div>
        <div class="booth__base" aria-hidden="true"></div>
        <div class="booth__floor" aria-hidden="true"></div>
      </div>

      <div class="welcome__copy">
        <span class="label welcome__eyebrow">&#10022; Merry &amp; bright &#10022;</span>
        <h1 class="script welcome__title">Christmas photo booth</h1>
        <p class="welcome__sub">Follow the poses, pick a filter, take home a strip and a video.
          Everything stays on your device.</p>
        <button class="btn btn--primary welcome__cta" id="enter">Step inside</button>
      </div>
    </section>
  `);

  const booth = $('#booth', root);
  const enter = $('#enter', root);

  // Curtains part, the camera glides into the booth, warm light fills the screen, then setup appears.
  enter.addEventListener('click', async () => {
    unlockAudio();
    enter.disabled = true;
    const transition = await enterBooth(booth);
    go('setup');
    transition.reveal();
  });
}
