import { html, $, $$, icons, escapeHtml, toast } from '../utils/dom.js';
import { state, savePrefs } from '../state.js';
import { getPoseSet } from '../data/poses.js';
import { filteredCopy } from '../render/filters.js';
import { filterGridHtml, paintFilterThumbs, markFilter } from '../ui/filterGrid.js';
import { BORDERS, renderStrips, combineStrips } from '../render/strip.js';
import { STICKERS } from '../render/stickers.js';
import { renderOverlayVideo } from '../render/overlayVideo.js';
import { stopCamera } from '../camera/camera.js';
import { canvasToBlob, fileStamp, saveFiles, canShareFiles, shareAvailable, zipFiles } from '../utils/download.js';
import { extensionFor, isIOS } from '../utils/device.js';

// A short burst of confetti and stars falling over the page (transform/opacity only, removed after).
const CONFETTI_COLORS = ['#e8c27a', '#fff0c2', '#d4243b', '#ff9aa8', '#2f7a52', '#b8f0c8', '#fbf5ec'];
function celebrate(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  box.setAttribute('aria-hidden', 'true');
  const n = innerWidth < 600 ? 26 : 44;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const star = i % 5 === 0;
    if (star) p.textContent = '✦';
    p.className = star ? 'confetti__star' : '';
    p.style.cssText = `left:${Math.random() * 100}%;--c:${CONFETTI_COLORS[i % CONFETTI_COLORS.length]};--x:${(Math.random() - 0.5) * 160}px;--r:${(Math.random() - 0.5) * 900}deg;--t:${2.2 + Math.random() * 1.6}s;--d:${Math.random() * 0.6}s;--w:${6 + Math.random() * 6}px`;
    box.append(p);
  }
  root.querySelector('.result')?.append(box);
  setTimeout(() => box.remove(), 4600);
}

export function mountResult(root, { go }) {
  // Photos are taken: turn the camera light off.
  stopCamera();

  const shots = state.shots.filter(Boolean);
  if (!shots.length) {
    go('setup');
    return;
  }
  const set = getPoseSet(state.poseSet);
  if (!state.footerText) state.footerText = set.footer;
  const stamp = fileStamp();
  const hasRaw = !!state.rawVideo?.blob;

  root.append(html`
    <section class="screen result">
      <header class="topbar">
        <button class="btn btn--link" id="home">Home</button>
        <span class="label">Your photos</span>
        <span class="topbar__spacer"></span>
      </header>

      <div class="result__hero">
        <span class="result__eyebrow">✦ fresh from the booth ✦</span>
        <h2 class="script result__title">${escapeHtml(set.footer)}!</h2>
        <span class="result__meta">${shots.length} photo${shots.length > 1 ? 's' : ''} · ${escapeHtml(set.name)}</span>
      </div>

      <div class="result__grid">
        <div class="result__print">
          <div class="developer">
            <div class="developer__bulbs" aria-hidden="true">${'<i></i>'.repeat(11)}</div>
            <div class="developer__plaque" aria-hidden="true"><span class="script">fresh prints</span></div>
            <div class="developer__slot" aria-hidden="true"></div>
            <div class="developer__tray" id="strips" aria-label="Your photo strips"></div>
            <span class="developer__star developer__star--l" aria-hidden="true">✦</span>
            <span class="developer__star developer__star--r" aria-hidden="true">✦</span>
          </div>
        </div>

        <div class="result__panel">
          <section class="card card--save">
            <h3 class="card__title"><span class="card__icon" aria-hidden="true">🎁</span> Save &amp; share</h3>
            <div class="actions">
              <button class="btn btn--primary" id="dl-strip">${icons.download} Save strip${shots.length > 4 ? 's' : ''}</button>
              <button class="btn btn--ghost" id="dl-photos">${icons.download} Single photos</button>
              <button class="btn btn--ghost" id="share" hidden>${icons.share} Share</button>
            </div>
          </section>

          <section class="card card--edit">
          <h3 class="card__title"><span class="card__icon" aria-hidden="true">✨</span> Make it yours</h3>
          <div class="field">
            <span class="label">Filter</span>
            ${filterGridHtml(state.filter)}
          </div>

          <div class="field">
            <span class="label">Border</span>
            <div class="chips" id="borders">
              ${BORDERS.map(
                (b) => `<button class="chip" data-border="${b.id}" aria-pressed="${b.id === state.border}">${escapeHtml(b.name)}</button>`,
              ).join('')}
            </div>
          </div>

          <div class="field">
            <div class="field__head">
              <span class="label">Stickers <small>tap to add</small></span>
              <span>
                <button class="btn btn--link" id="sticker-undo" disabled>Undo</button>
                <button class="btn btn--link" id="sticker-clear" disabled>Clear</button>
              </span>
            </div>
            <div class="sticker-tray" id="stickers">
              ${STICKERS.map((e) => `<button class="sticker-btn" data-sticker="${e}" aria-label="Add ${e} sticker">${e}</button>`).join('')}
            </div>
          </div>

          <label class="field">
            <span class="label">Caption</span>
            <input class="input" id="caption" maxlength="28" value="${escapeHtml(state.footerText)}" />
          </label>
          </section>

          <div class="card video-card" id="video-card">
            <div class="video-card__head">
              <span class="card__icon">${icons.video}</span>
              <div>
                <h3 class="card__title">Video edit</h3>
                <p>${hasRaw ? 'Your photos pop onto the clip, like the viral edits.' : 'Video was off for this session. Turn on “Record a video too” before shooting.'}</p>
              </div>
            </div>
            <div class="video-card__stage" id="video-stage" hidden></div>
            <div class="progress" id="progress" hidden><i></i></div>
            <div class="actions">
              <button class="btn btn--ghost" id="make-video" ${hasRaw ? '' : 'disabled'}>Make video</button>
              <button class="btn btn--primary" id="dl-video" hidden>${icons.download} Save video</button>
            </div>
          </div>

          <button class="btn btn--ghost result__again" id="again">${icons.retake} Take new photos</button>
        </div>
      </div>
    </section>
  `);

  const tray = $('#strips', root);
  const progress = $('#progress', root);
  const stage = $('#video-stage', root);
  const makeBtn = $('#make-video', root);
  const dlVideoBtn = $('#dl-video', root);

  let strips = [];
  let videoFile = null;
  let videoFilter = null;
  let renderToken = 0;
  let videoAbort = null;
  let firstRender = true;

  // Files are built ahead of time so a Save tap can download / open the share sheet instantly:
  // Safari blocks downloads that start too long after the tap.
  let stripsReady = null; // Promise<{ files, zip }> for the current look
  let photosReady = null; // Promise<{ files, zip }>, single photos only depend on the filter
  let photosFilter = null;

  const many = (files, base) =>
    files.length > 1 ? zipFiles(files).then((z) => new File([z], `${base}.zip`, { type: 'application/zip' })) : null;

  async function buildStripFiles(canvases) {
    const files = await Promise.all(
      canvases.map(async (c, i) => {
        const name = `christmas-photobooth_${stamp}${canvases.length > 1 ? `_strip-${i + 1}` : ''}.png`;
        return new File([await canvasToBlob(c)], name, { type: 'image/png' });
      }),
    );
    return { files, zip: await many(files, `christmas-photobooth_${stamp}_strips`) };
  }

  function preparePhotos() {
    if (photosReady && photosFilter === state.filter) return photosReady;
    photosFilter = state.filter;
    photosReady = (async () => {
      const files = [];
      for (const [i, s] of shots.entries()) {
        const blob = await canvasToBlob(filteredCopy(s, state.filter), 'image/jpeg', 0.92);
        files.push(new File([blob], `christmas-photobooth_${stamp}_${i + 1}.jpg`, { type: 'image/jpeg' }));
      }
      return { files, zip: await many(files, `christmas-photobooth_${stamp}_photos`) };
    })();
    return photosReady;
  }

  async function rerender() {
    const my = ++renderToken;
    const rendered = await renderStrips(shots, {
      filter: state.filter,
      border: state.border,
      stickers: state.stickers,
      caption: state.footerText.trim() || set.footer,
    });
    if (my !== renderToken) return;
    strips = rendered;

    tray.replaceChildren(
      ...strips.map((c, i) => {
        c.className = 'strip';
        c.style.setProperty('--d', `${i * 0.25}s`);
        c.setAttribute('role', 'img');
        c.setAttribute('aria-label', `Photo strip ${i + 1}`);
        return c;
      }),
    );
    tray.classList.toggle('is-developing', firstRender);
    if (firstRender) celebrate(root);
    firstRender = false;

    stripsReady = buildStripFiles(strips);
    stripsReady.then(() => my === renderToken && preparePhotos());
    markVideoStale();
  }
  const renderDone = () => rerenderPromise;
  let rerenderPromise = null;
  const refresh = () => (rerenderPromise = rerender());

  function markVideoStale() {
    if (videoFile && videoFilter !== `${state.filter}|${state.border}|${state.footerText}|${state.stickers.join()}`) {
      makeBtn.textContent = 'Remake video';
      makeBtn.hidden = false;
    }
  }

  // Saves once the files are ready. If they weren't ready yet the tap has expired in Safari,
  // so ask for one more tap instead of failing silently.
  async function save(getReady, what, { preferShare = false } = {}) {
    const started = performance.now();
    const { files, zip } = await getReady();
    if (!files.length) return;
    if (performance.now() - started > 600) {
      toast(`${what} ready ✨ Tap again to save`);
      return;
    }
    const result = await saveFiles(files, { zip, preferShare });
    if (result === 'downloaded') {
      if (isIOS) toast(`${what} saved to Files › Downloads ✨`, 4000);
      else toast(`${what} saved to your downloads${files.length > 1 ? ' as a .zip' : ''} ✨`, 3200);
    } else if (result === 'shared') toast('Done ✨');
  }

  // ---- Downloads ----
  const currentStrips = async () => {
    // A caption still being typed: apply it now so the saved strip matches what's on screen.
    if (typing) {
      clearTimeout(typing);
      typing = null;
      refresh();
    }
    await renderDone();
    return stripsReady;
  };
  $('#dl-strip', root).addEventListener('click', () => save(currentStrips, strips.length > 1 ? 'Strips' : 'Strip'));
  $('#dl-photos', root).addEventListener('click', () => save(preparePhotos, 'Photos'));

  // Share sheet (WhatsApp, Instagram, Save to Photos on iPhone…): strips plus the video if it's made.
  const shareBtn = $('#share', root);
  shareBtn.hidden = !shareAvailable();
  shareBtn.addEventListener('click', () =>
    save(
      async () => {
        const { files } = await currentStrips();
        const all = videoFile ? [...files, videoFile] : files;
        if (!canShareFiles(all)) toast("This browser can't share files. Use Save instead.");
        return { files: canShareFiles(all) ? all : [], zip: null };
      },
      'Photos',
      { preferShare: true },
    ),
  );

  // ---- Video ----
  makeBtn.addEventListener('click', async () => {
    if (!hasRaw) return;
    videoAbort?.abort();
    videoAbort = new AbortController();
    makeBtn.disabled = true;
    makeBtn.textContent = 'Making video…';
    dlVideoBtn.hidden = true;
    progress.hidden = false;
    stage.hidden = false;
    const preview = document.createElement('canvas');
    preview.className = 'video-card__media';
    stage.replaceChildren(preview);
    const bar = progress.firstElementChild;

    try {
      if (!strips.length) await refresh();
      const { blob, mimeType } = await renderOverlayVideo({
        raw: state.rawVideo,
        shots,
        times: state.shotTimes.slice(0, shots.length),
        filter: state.filter,
        mirror: state.rawVideo.mirror,
        strip: combineStrips(strips),
        canvas: preview,
        signal: videoAbort.signal,
        onProgress: (p) => (bar.style.width = `${Math.round(p * 100)}%`),
      });
      videoFile = new File([blob], `christmas-photobooth_${stamp}.${extensionFor(mimeType)}`, { type: mimeType });
      videoFilter = `${state.filter}|${state.border}|${state.footerText}|${state.stickers.join()}`;

      const player = document.createElement('video');
      player.className = 'video-card__media';
      player.src = URL.createObjectURL(blob);
      player.controls = true;
      player.playsInline = true;
      player.loop = true;
      player.muted = true;
      stage.replaceChildren(player);
      player.play().catch(() => {});

      dlVideoBtn.hidden = false;
      makeBtn.hidden = true;
      toast('Your video is ready 🎬');
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error(err);
        toast("Couldn't make the video on this browser. Try Chrome or Safari.");
      }
      stage.hidden = true;
    } finally {
      progress.hidden = true;
      bar.style.width = '0%';
      makeBtn.disabled = false;
      if (!makeBtn.hidden) makeBtn.textContent = videoFile ? 'Remake video' : 'Make video';
    }
  });

  dlVideoBtn.addEventListener('click', () => videoFile && save(async () => ({ files: [videoFile], zip: null }), 'Video'));

  // ---- Edits ----
  $('#filters', root).addEventListener('click', (e) => {
    const card = e.target.closest('[data-filter]');
    if (!card) return;
    state.filter = card.dataset.filter;
    markFilter(root, state.filter);
    savePrefs();
    refresh();
  });

  $('#borders', root).addEventListener('click', (e) => {
    const chip = e.target.closest('[data-border]');
    if (!chip) return;
    state.border = chip.dataset.border;
    $$('[data-border]', root).forEach((c) => c.setAttribute('aria-pressed', c === chip));
    savePrefs();
    refresh();
  });

  // ---- Stickers ----
  const undoBtn = $('#sticker-undo', root);
  const clearBtn = $('#sticker-clear', root);
  const stickersChanged = () => {
    undoBtn.disabled = clearBtn.disabled = state.stickers.length === 0;
    refresh();
  };
  $('#stickers', root).addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sticker]');
    if (!btn) return;
    state.stickers.push(btn.dataset.sticker);
    stickersChanged();
    // On phones the strip is above the tray, so confirm the tap.
    toast(`${btn.dataset.sticker} added to your strip`, 1200);
  });
  undoBtn.addEventListener('click', () => {
    state.stickers.pop();
    stickersChanged();
  });
  clearBtn.addEventListener('click', () => {
    state.stickers.length = 0;
    stickersChanged();
  });
  undoBtn.disabled = clearBtn.disabled = state.stickers.length === 0;

  let typing;
  $('#caption', root).addEventListener('input', (e) => {
    state.footerText = e.target.value;
    clearTimeout(typing);
    typing = setTimeout(() => {
      typing = null;
      refresh();
    }, 300);
  });

  $('#again', root).addEventListener('click', () => go('setup'));
  $('#home', root).addEventListener('click', () => go('welcome'));

  // Filter cards preview the first photo.
  paintFilterThumbs(root, shots[0]);

  refresh();

  return () => {
    renderToken++;
    clearTimeout(typing);
    videoAbort?.abort();
  };
}
