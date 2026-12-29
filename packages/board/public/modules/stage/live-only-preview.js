import { bindCorePreviewInteractions } from '../../previews/core-preview-player.js';
import { esc } from '../core/dom.js';
import { state } from '../core/store.js';
import { icon } from '../utils/icons.js';
import { resolveChecksLang } from './checks-human-copy.js';

const PRICING_URL = 'https://thinrule.com/#pricing';
const CHECK_SVG =
  '<svg class="tr-cm-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
const CLOSE_SVG =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

const LIVE_PREVIEW_SCENES = {
  'edit-text': {
    shot: 'before-after-after.webp',
    badge: { en: 'Live Localhost · Edit Text (E)', ru: 'Живой localhost · Edit Text (E)' },
    title: { en: 'Edit copy directly in your running app', ru: 'Правь тексты прямо в живом интерфейсе' },
    body: {
      en: 'Available when connected to your live local site (Thinrule Free / Pro) - edit headings, buttons, and labels directly in DOM and send exact diffs to your coding agent.',
      ru: 'Доступно при подключении к твоему живому локальному сайту (Thinrule Free / Pro) - правь заголовки и кнопки прямо в DOM, переключай 390/768/1440 и состояния в коде.',
    },
    points: {
      en: [
        'Click any live heading, label, or CTA to rewrite copy in place',
        'Keeps a visible before/after draft without touching source files',
        'Sends exact text diff and DOM context to Claude Code, Cursor, or Codex',
      ],
      ru: [
        'Кликай по любому заголовку или кнопке на живой странице и правь текст глазами',
        'Сохраняет черновик До / После без правок исходников вручную',
        'Передает точный diff текста и DOM-контекст в Claude Code, Cursor или Codex',
      ],
    },
    caption: {
      en: 'Works live in Thinrule Free ($0, MIT) and Thinrule Pro ($58)',
      ru: 'Работает вживую в Thinrule Free ($0, MIT) и Thinrule Pro ($58)',
    },
  },
  viewports: {
    shot: 'map-retina.webp',
    badge: { en: 'Live Localhost · Responsive Viewports', ru: 'Живой localhost · Пресеты ширины' },
    title: { en: 'Switch 390, 768, and 1440px live in one click', ru: 'Переключай 390, 768 и 1440px в один клик' },
    body: {
      en: 'Available when connected to your live local site (Thinrule Free / Pro) - resize your running app across 390px mobile, 768px tablet, and Auto desktop with 5 drag handles.',
      ru: 'Доступно при подключении к твоему живому локальному сайту (Thinrule Free / Pro) - правь тексты прямо в DOM, переключай 390/768/1440 и состояния в коде.',
    },
    points: {
      en: [
        'Instant 390x844 Mobile, 768x1024 Tablet, and Auto Fill Desktop switching',
        'Pins record the exact viewport and restore it automatically on click',
        'Drag any of 5 handles to catch responsive breakpoints visually',
      ],
      ru: [
        'Мгновенное переключение 390x844, 768x1024 и Auto-ширины экрана',
        'Каждый пин запоминает точную ширину и сам восстанавливает ее при клике',
        '5 ручек ресайза ловят сломанные брейкпоинты прямо в браузере',
      ],
    },
    caption: {
      en: 'Live responsive viewport switching on your running localhost app',
      ru: 'Живое переключение ширин на твоем локальном сайте',
    },
  },
  states: {
    shot: 'states-roles.webp',
    badge: { en: 'Live Localhost · States & Roles (D)', ru: 'Живой localhost · Состояния (D)' },
    title: { en: 'Cycle Populated, Empty, Loading, and Error states', ru: 'Переключай Filled, Empty, Loading и Error' },
    body: {
      en: 'Available when connected to your live local site (Thinrule Free / Pro) - edit copy directly in DOM, switch 390/768/1440 viewports, UX states, and roles without editing code.',
      ru: 'Доступно при подключении к твоему живому локальному сайту (Thinrule Free / Pro) - правь тексты прямо в DOM, переключай 390/768/1440 и состояния в коде.',
    },
    points: {
      en: [
        'Toggle Populated, Empty, Loading, Error, and role views via hotkey D',
        'Spot missing edge-case states before shipping to users',
        'Pins remember the exact state so your agent reproduces the view instantly',
      ],
      ru: [
        'Переключай Populated, Empty, Loading, Error и роли клавишей D',
        'Видно незакрытые граничные состояния до выкладки в прод',
        'Пины сохраняют состояние, чтобы агент сразу видел нужный экран',
      ],
    },
    caption: {
      en: 'Live UX state switcher inside Thinrule',
      ru: 'Живой переключатель состояний экрана в Thinrule',
    },
  },
  theme: {
    shot: 'studio-craft.webp',
    badge: { en: 'Live Localhost · App Light / Dark (T)', ru: 'Живой localhost · Тема сайта (T)' },
    title: { en: 'Flip your running app between Light and Dark live', ru: 'Переключай Light и Dark своего сайта вживую' },
    body: {
      en: 'Available when connected to your live local site (Thinrule Free / Pro) - toggle your app between Sync, Light, and Dark modes to catch broken contrast instantly.',
      ru: 'Доступно при подключении к твоему живому локальному сайту (Thinrule Free / Pro) - правь тексты прямо в DOM, переключай 390/768/1440, состояния и светлую/темную тему в коде.',
    },
    points: {
      en: [
        'Cycle Sync, Light, and Dark mode inside your running app with T',
        'Catches invisible dark-mode labels and low-contrast borders immediately',
        'Zero changes to your app bundle - runs cleanly through the local proxy',
      ],
      ru: [
        'Переключение Sync, Light и Dark прямо внутри живого приложения по T',
        'Сразу видно слившийся текст и слабые границы в темной теме',
        'Работает через локальный прокси без единой правки в коде приложения',
      ],
    },
    caption: {
      en: 'Live Light / Dark app theme sync in Thinrule Free and Pro',
      ru: 'Живая синхронизация светлой и темной темы в Thinrule Free и Pro',
    },
  },
};

export function renderLiveOnlyDockEditHtml() {
  const lang = resolveChecksLang();
  const tip =
    lang === 'ru'
      ? 'Правка текста в DOM (Live)||Доступно при подключении к живому локальному сайту (Thinrule Free / Pro). Нажмите для превью.'
      : 'Edit text in DOM (Live)||Available when connected to your live local site (Thinrule Free / Pro). Click to preview.';
  return `<button type="button" class="seg-btn is-live-only-preview" data-open-live-preview="edit-text" aria-label="Edit text (Live only)" data-tip="${esc(tip)}">
    ${icon('type', 'ic-sm')}<span class="dock-mode-label">Edit</span><span class="tr-live-tag" data-i18n-skip="1">Live</span>
  </button>`;
}

export function renderLiveOnlyDockViewportsHtml() {
  const lang = resolveChecksLang();
  const tip =
    lang === 'ru'
      ? 'Пресеты ширины 390 / 768 / 1440 (Live)||Доступно при подключении к живому локальному сайту (Thinrule Free / Pro). Нажмите для превью.'
      : 'Responsive viewports 390 / 768 / 1440 (Live)||Available when connected to your live local site (Thinrule Free / Pro). Click to preview.';
  return `<div class="dock-vp-group is-live-only-preview" role="group" aria-label="Viewport presets (Live only)">
    <div class="seg dock-vp-seg">
      <button type="button" class="seg-btn dock-vp-icon-btn is-live-only-preview" data-open-live-preview="viewports" aria-label="Mobile 390px (Live)" data-tip="${esc(tip)}">${icon('smartphone', 'ic-sm')}</button>
      <button type="button" class="seg-btn dock-vp-icon-btn is-live-only-preview" data-open-live-preview="viewports" aria-label="Tablet 768px (Live)" data-tip="${esc(tip)}">${icon('tablet', 'ic-sm')}</button>
      <button type="button" class="seg-btn dock-vp-icon-btn is-live-only-preview" data-open-live-preview="viewports" aria-label="Desktop 1440px (Live)" data-tip="${esc(tip)}">${icon('monitor', 'ic-sm')}</button>
      <button type="button" class="seg-btn dock-vp-btn is-live-only-preview" data-open-live-preview="viewports" aria-label="Live viewport presets" data-tip="${esc(tip)}"><span class="tr-live-tag" data-i18n-skip="1">Live</span></button>
    </div>
  </div>
  <span class="canvas-dock-sep" aria-hidden="true"></span>`;
}

export function renderLiveOnlyRouteControlsHtml() {
  const lang = resolveChecksLang();
  const stateTip =
    lang === 'ru'
      ? 'Состояния экрана (Live)||Переключение Filled / Empty / Loading / Error доступно на живом локальном сайте (Thinrule Free / Pro).'
      : 'Screen states (Live)||Cycle Populated / Empty / Loading / Error when connected to your live local site (Thinrule Free / Pro).';
  const themeTip =
    lang === 'ru'
      ? 'Тема приложения Light / Dark (Live)||Переключение светлой и темной темы приложения доступно на живом локальном сайте (Thinrule Free / Pro).'
      : 'App Light / Dark theme (Live)||Toggle your running app between Light and Dark when connected locally (Thinrule Free / Pro).';
  return `<button type="button" class="seg-btn route-ctrl-btn vm-state-btn is-live-only-preview" data-open-live-preview="states" aria-label="Screen state (Live)" data-tip="${esc(stateTip)}">
      ${icon('layers', 'ic-xs')}<span class="route-ctrl-val">State</span><span class="tr-live-tag" data-i18n-skip="1">Live</span>
    </button>
    <button type="button" class="seg-btn route-ctrl-btn vm-state-btn vm-theme-btn is-live-only-preview" data-open-live-preview="theme" aria-label="App theme Light or Dark (Live)" data-tip="${esc(themeTip)}">
      ${icon('sun', 'ic-xs')}<span class="route-ctrl-val">Light / Dark</span><span class="tr-live-tag" data-i18n-skip="1">Live</span>
    </button>`;
}

export function renderLiveOnlyPreviewHtml(featureKey = 'edit-text', opts = {}) {
  const lang = opts.locale === 'ru' || resolveChecksLang() === 'ru' ? 'ru' : 'en';
  const sc = LIVE_PREVIEW_SCENES[featureKey] || LIVE_PREVIEW_SCENES['edit-text'];
  const assetBase = String(opts.assetBase || './previews/shots/').replace(/\/?$/, '/');
  const ctaLabel = lang === 'ru' ? 'Подключить к своему сайту' : 'Connect your local site';
  const footNote =
    lang === 'ru'
      ? 'Thinrule Free $0 (MIT) · Pro $58 разово · Team (5 мест) $199'
      : 'Thinrule Free $0 (MIT) · Pro $58 one-time · Team (5 seats) $199';
  const closeLabel = lang === 'ru' ? 'Закрыть окно' : 'Close dialog';
  return `
    <div class="tr-cm-shell" data-live-preview-shell="1" data-live-feature="${esc(featureKey)}" data-i18n-skip="1">
      <button type="button" class="tr-cm-close" command="close" commandfor="core-showcase-dialog" data-close-core-preview="1" aria-label="${esc(closeLabel)}">${CLOSE_SVG}</button>
      <div class="tr-cm-grid">
        <div class="tr-cm-copy">
          <div class="tr-cm-copy-top">
            <span class="tr-cm-badge">${esc(sc.badge[lang])}</span>
            <h1 id="core-showcase-title" class="tr-cm-title">${esc(sc.title[lang])}</h1>
            <p class="tr-cm-body">${esc(sc.body[lang])}</p>
            <ul class="tr-cm-points">
              ${sc.points[lang].map((pt) => `<li>${CHECK_SVG}<span>${esc(pt)}</span></li>`).join('')}
            </ul>
          </div>
          <div class="tr-cm-foot">
            <div class="tr-cm-actions">
              <a class="btn btn-primary tr-cm-cta" href="${esc(PRICING_URL)}" target="_blank" rel="noopener noreferrer">${esc(ctaLabel)} &rarr;</a>
            </div>
            <div class="tr-cm-meta">
              <span>${esc(footNote)}</span>
            </div>
          </div>
        </div>
        <div class="tr-cm-media">
          <div class="tr-cm-media-frame">
            <img class="tr-cm-shot-img" src="${esc(assetBase + sc.shot)}" alt="${esc(sc.title[lang])}" decoding="async" />
          </div>
          <div class="tr-cm-caption">${esc(sc.caption[lang])}</div>
        </div>
      </div>
    </div>
  `;
}

let livePreviewWired = false;
export function openLiveOnlyPreviewDialog(featureKey = 'edit-text') {
  const dlg = document.getElementById('core-showcase-dialog');
  if (!dlg) return;
  if (!livePreviewWired) {
    livePreviewWired = true;
    dlg.addEventListener('close', () => { state.corePreviewOpen = false; });
  }
  state.corePreviewOpen = true;
  dlg.innerHTML = renderLiveOnlyPreviewHtml(featureKey, { locale: resolveChecksLang() });
  bindCorePreviewInteractions(dlg);
  if (!dlg.open) dlg.showModal();
}
