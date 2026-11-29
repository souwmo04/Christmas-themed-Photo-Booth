import { html, $, $$, escapeHtml, icons, toast } from '../utils/dom.js';
import { state, savePrefs, resetSession } from '../state.js';
import { POSE_SETS, CATEGORIES, getPoseSet, FREE_MIN, FREE_MAX } from '../data/poses.js';
import { FILTERS, applyPreview } from '../render/filters.js';
import {
  startCamera,
  stopCamera,
  getStream,
  countCameras,
  cameraErrorMessage,
  setZoom,
  currentZoom,
  hasWideZoom,
} from '../camera/camera.js';
import { boothWindowHtml, attachStream, setWindowMessage, setView, bindZoom } from '../ui/boothWindow.js';
import { canRecord } from '../utils/device.js';
import { renderFlashButton, flashKind } from '../ui/flash.js';

export function mountSetup(root, { go }) {
  resetSession();
  const isFree = state.poseSet === 'free';
  // The pose set to show when "With poses" is on (the last one picked).
  const posedSet = getPoseSet(isFree ? state.lastSet : state.poseSet);

  root.append(html`
    <section class="screen setup">
      <header class="topbar">
        <button class="btn btn--link" id="leave">Leave</button>
        <span class="label">Get ready</span>
        <span class="topbar__spacer"></span>
      </header>

      <h2 class="script setup__title">pick your look</h2>

      <div class="setup__grid">
        <div class="setup__preview">
          ${boothWindowHtml({ flip: true })}
          <button class="btn btn--ghost btn--small" id="retry" hidden>Try again</button>
        </div>

        <div class="setup__panel">
          <div class="field">
            <span class="label">Filter</span>
            <div class="chips" id="filters" role="group" aria-label="Filter">
              ${FILTERS.map(
                (f) => `<button class="chip" data-filter="${f.id}" aria-pressed="${f.id === state.filter}">${escapeHtml(f.name)}</button>`,
              ).join('')}
            </div>
          </div>

          <div class="field">
            <span class="label">Poses</span>
            <div class="tabs tabs--mode" id="mode" role="tablist" aria-label="Pose prompts">
              <button class="tab" role="tab" data-mode="posed" aria-selected="${!isFree}">With poses</button>
              <button class="tab" role="tab" data-mode="free" aria-selected="${isFree}">No poses</button>
            </div>
            <div class="posed" id="posed" ${isFree ? 'hidden' : ''}>
              <div class="tabs" id="cats" role="tablist" aria-label="Pose categories">
                ${CATEGORIES.map(
                  (c) => `<button class="tab" role="tab" data-cat="${c.id}" aria-selected="${c.id === posedSet.category}">${escapeHtml(c.name)}</button>`,
                ).join('')}
              </div>
              <div class="sets" id="sets" role="radiogroup" aria-label="Pose set">
                ${POSE_SETS.filter((s) => !s.free)
                  .map(
                    (s) => `
                  <button class="set" role="radio" data-set="${s.id}" data-cat="${s.category}" aria-checked="${s.id === state.poseSet}" ${s.category === posedSet.category ? '' : 'hidden'}>
                    <span class="set__name">${escapeHtml(s.name)}</span>
                    <span class="set__meta">${escapeHtml(s.description)}</span>
                    <span class="script set__first">${escapeHtml(s.poses[0].title)}…</span>
                  </button>`,
                  )
                  .join('')}
              </div>
            </div>
            <div class="count" id="free-count" ${isFree ? '' : 'hidden'}>
              <span>How many photos? <small>no pose prompts, just shoot</small></span>
              <div class="stepper">
                <button class="stepper__btn" id="count-minus" aria-label="Fewer photos">−</button>
                <output id="count-val" aria-live="polite">${state.freeCount}</output>
                <button class="stepper__btn" id="count-plus" aria-label="More photos">+</button>
              </div>
            </div>
          </div>

          <div class="field field--toggles">
            <label class="switch">
              <span>Show each photo <small>it pops up, then 5 seconds to the next one</small></span>
              <input type="checkbox" id="opt-review" ${state.review ? 'checked' : ''} />
            </label>
            <label class="switch">
              <span>Record a video too <small>photos pop onto the clip</small></span>
              <input type="checkbox" id="opt-video" ${state.recordVideo && canRecord ? 'checked' : ''} ${canRecord ? '' : 'disabled'} />
            </label>
            <label class="switch">
              <span>Mirror selfie camera</span>
              <input type="checkbox" id="opt-mirror" ${state.mirror ? 'checked' : ''} />
            </label>
            <label class="switch">
              <span>Sounds</span>
              <input type="checkbox" id="opt-sound" ${state.sound ? 'checked' : ''} />
            </label>
          </div>
        </div>
      </div>

      <button class="btn btn--primary setup__start" id="start" disabled>Start shooting</button>
    </section>
  `);

  const win = $('.window', root);
  const video = $('.window__video', root);
  const fx = $('.window__fx', root);
  const flipBtn = $('.window__flip', root);
  const startBtn = $('#start', root);
  const retryBtn = $('#retry', root);
  flipBtn.innerHTML = icons.flip;

  const mirrored = () => state.mirror && state.facing === 'user';

  const refreshPreview = () => {
    applyPreview($('.window__feed', root), fx, state.filter);
    setView(win, { zoom: currentZoom(), mirror: mirrored(), zoomAvailable: hasWideZoom() });
    renderFlashButton(win, state.flash);
  };
  refreshPreview();

  $('.flash-toggle', win).addEventListener('click', () => {
    state.flash = !state.flash;
    savePrefs();
    renderFlashButton(win, state.flash);
    toast(state.flash ? `Flash on${flashKind() === 'screen' ? ': your screen lights up for each photo' : ''}` : 'Flash off');
  });

  // Real zoom: changes the camera's zoom or switches to the ultra-wide lens.
  async function applyZoom(zoom) {
    const newStream = await setZoom(zoom);
    if (newStream) await attachStream(video, newStream, mirrored());
  }

  let switching = false;
  bindZoom(win, async (zoom) => {
    if (switching || zoom === currentZoom()) return;
    switching = true;
    startBtn.disabled = true;
    try {
      await applyZoom(zoom);
      state.zoom = zoom;
      savePrefs();
    } catch (err) {
      console.error(err);
      toast("Couldn't switch zoom on this camera");
    }
    refreshPreview();
    startBtn.disabled = !getStream();
    switching = false;
  });

  async function openCamera() {
    startBtn.disabled = true;
    retryBtn.hidden = true;
    setWindowMessage(win, 'Starting camera…');
    try {
      const stream = await startCamera(state.facing);
      await attachStream(video, stream, mirrored());
      if (state.zoom < 1 && hasWideZoom()) await applyZoom(0.5).catch(() => {});
      setWindowMessage(win, '');
      refreshPreview();
      startBtn.disabled = false;
      if ((await countCameras()) > 1) flipBtn.hidden = false;
    } catch (err) {
      console.error(err);
      setWindowMessage(win, cameraErrorMessage(err));
      retryBtn.hidden = false;
    }
  }

  // Filter chips
  $('#filters', root).addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    state.filter = chip.dataset.filter;
    $$('[data-filter]', root).forEach((c) => c.setAttribute('aria-pressed', c === chip));
    refreshPreview();
    savePrefs();
  });

  // Pose categories (tabs): show only that category's sets
  $('#cats', root).addEventListener('click', (e) => {
    const tab = e.target.closest('[data-cat]');
    if (!tab) return;
    $$('[data-cat].tab', root).forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    $$('.set', root).forEach((s) => (s.hidden = s.dataset.cat !== tab.dataset.cat));
  });

  // With poses / No poses
  $('#mode', root).addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (!btn) return;
    const free = btn.dataset.mode === 'free';
    state.poseSet = free ? 'free' : getPoseSet(state.lastSet).id;
    $$('[data-mode]', root).forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
    $('#posed', root).hidden = free;
    $$('[data-set]', root).forEach((c) => c.setAttribute('aria-checked', String(c.dataset.set === state.poseSet)));
    savePrefs();
    refreshCount();
  });

  // Pose sets
  $('#sets', root).addEventListener('click', (e) => {
    const card = e.target.closest('[data-set]');
    if (!card) return;
    state.poseSet = state.lastSet = card.dataset.set;
    $$('[data-set]', root).forEach((c) => c.setAttribute('aria-checked', c === card));
    savePrefs();
  });

  // Free Shoot: pick how many photos
  const countBox = $('#free-count', root);
  const countVal = $('#count-val', root);
  const minusBtn = $('#count-minus', root);
  const plusBtn = $('#count-plus', root);
  function refreshCount() {
    countBox.hidden = state.poseSet !== 'free';
    countVal.textContent = state.freeCount;
    minusBtn.disabled = state.freeCount <= FREE_MIN;
    plusBtn.disabled = state.freeCount >= FREE_MAX;
  }
  const stepCount = (d) => {
    state.freeCount = Math.min(FREE_MAX, Math.max(FREE_MIN, state.freeCount + d));
    savePrefs();
    refreshCount();
  };
  minusBtn.addEventListener('click', () => stepCount(-1));
  plusBtn.addEventListener('click', () => stepCount(1));
  refreshCount();

  // Toggles
  $('#opt-video', root).addEventListener('change', (e) => {
    state.recordVideo = e.target.checked;
    savePrefs();
  });
  $('#opt-review', root).addEventListener('change', (e) => {
    state.review = e.target.checked;
    savePrefs();
  });
  $('#opt-mirror', root).addEventListener('change', (e) => {
    state.mirror = e.target.checked;
    refreshPreview();
    savePrefs();
  });
  $('#opt-sound', root).addEventListener('change', (e) => {
    state.sound = e.target.checked;
    savePrefs();
  });

  flipBtn.addEventListener('click', () => {
    state.facing = state.facing === 'user' ? 'environment' : 'user';
    savePrefs();
    openCamera();
  });
  retryBtn.addEventListener('click', openCamera);

  $('#leave', root).addEventListener('click', () => {
    stopCamera();
    go('welcome');
  });

  startBtn.addEventListener('click', () => {
    if (getStream()) go('shoot');
  });

  // Reuse a running camera (coming back from a retake), otherwise start it.
  if (getStream()) {
    attachStream(video, getStream(), state.mirror && state.facing === 'user').then(() => {
      refreshPreview();
      startBtn.disabled = false;
      countCameras().then((n) => (flipBtn.hidden = n < 2));
    });
  } else {
    openCamera();
  }

  return () => {
    video.srcObject = null;
  };
}
