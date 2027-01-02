/**
 * Thinrule Pro Preview Scenes (Linear / Raycast 2-column cards backed by real 2x Retina Pro shots).
 * Zero internal brand references (strict Anti-Leak). Single source of truth for Free & Site.
 */

const s = (id, kind, badge, title, body, points, media, caption) => ({
  id, kind, badge, title, body, points, ...media, caption,
});

export const CORE_PREVIEW_SCENES = {
  'before-after-swipe': s(
    'before-after-swipe',
    'swipe',
    { en: 'Unlock in Pro · Before / After', ru: 'Доступно в Pro · До / После' },
    { en: 'Verify every fix with a 60 FPS curtain', ru: 'Проверяй каждую правку шторкой 60 FPS' },
    {
      en: 'Pro freezes a 2x Retina baseline the moment you drop a pin. Drag one curtain over the live app to confirm the padding, wrap, or badge actually fixed without guessing from memory.',
      ru: 'Pro сохраняет 2x Retina снимок в момент постановки пина. Проведи шторкой поверх живого приложения и сразу убедись, что отступы, переносы и бейджи реально починились.',
    },
    {
      en: [
        'Automatic 2x Retina baseline capture on every pin',
        '60 FPS Before / After swipe plus optional Pixel Diff',
        'Up to 6 visual proof attachments per thread across commits',
      ],
      ru: [
        'Автоматический 2x Retina снимок при каждом пине',
        'Шторка До / После на 60 FPS и подсветка Pixel Diff',
        'До 6 визуальных вложений в каждом треде поверх коммитов',
      ],
    },
    { beforeShot: 'before-after-before.webp', afterShot: 'before-after-after.webp' },
    {
      en: 'Drag the handle to compare broken CTA wrap vs fixed Billing layout',
      ru: 'Потяни шторку: сломанный перенос кнопки vs исправленный экран',
    }
  ),
  'checks-33': s(
    'checks-33',
    'shot',
    { en: 'Unlock in Pro · 33 Checks', ru: 'Доступно в Pro · 33 проверки' },
    { en: 'Sweep every screen with 33 zero-LLM checks', ru: 'Проверь все экраны 33 правилами без LLM' },
    {
      en: 'Free runs 4 rules on the one page you have open. Pro sweeps every mapped route across 390px to 2560px for layout overflow, typography, WCAG 2.2 AA, and micro-craft - then verifies fixes for zero regressions.',
      ru: 'Free запускает 4 правила на одном открытом экране. Pro прогоняет все экраны от 390px до 2560px по верстке, типографике, WCAG 2.2 AA и микро-крафту и проверяет отсутствие регрессий.',
    },
    {
      en: [
        'Unified Issues view prioritizing Core UI and WCAG first',
        '14 Core UI, 5 EN/RU Typography, 8 WCAG, and 6 Craft rules',
        'One-click Copy all issues prompt with exact routes and viewports',
      ],
      ru: [
        'Единая вкладка Issues: сначала Core UI и WCAG, ниже типографика',
        '14 Core UI, 5 типографики EN/RU, 8 WCAG и 6 правил крафта',
        'Кнопка Copy all issues с точными маршрутами и ширинами для агента',
      ],
    },
    { shot: 'checks-33.webp' },
    {
      en: 'Live Thinrule Pro · Unified Issues popover across 7 mapped routes',
      ru: 'Живой Thinrule Pro · Единая вкладка Issues по 7 маршрутам',
    }
  ),
  'brain-memory': s(
    'brain-memory',
    'shot',
    { en: 'Unlock in Pro · Brain', ru: 'Доступно в Pro · Brain' },
    { en: 'Stop repeating your taste in every new chat', ru: 'Перестань повторять вкус в каждом новом чате' },
    {
      en: 'Free remembers your active task, but next week a fresh Claude Code or Cursor session starts blind. Pro keeps a live Product Passport, per-screen UX notes, and distilled git rules across all 18 MCP tools.',
      ru: 'Free помнит текущую задачу, но новая сессия Claude Code или Cursor снова начинает с нуля. Pro хранит Product Passport, UX-разбор экранов и правила в git через все 18 MCP-инструментов.',
    },
    {
      en: [
        'Product Passport (audience, tone, benchmarks) synced over MCP',
        'Auto-distills repeated pins into scoped thinrule.rules.md rules',
        '100% local in your repo git - works across Claude, Cursor, Codex',
      ],
      ru: [
        'Product Passport (аудитория, тон, эталоны) доступен агенту по MCP',
        'Автоматически собирает повторяющиеся правки в thinrule.rules.md',
        '100% локально в твоем git - работает в Claude, Cursor и Codex',
      ],
    },
    { shot: 'brain-memory.webp' },
    {
      en: 'Live Thinrule Pro · Product Passport and per-screen UX breakdown',
      ru: 'Живой Thinrule Pro · Product Passport и разбор активного экрана',
    }
  ),
  'changes-ledger': s(
    'changes-ledger',
    'shot',
    { en: 'Unlock in Pro · Changes', ru: 'Доступно в Pro · Changes' },
    { en: 'Track every agent UI edit and roll back fast', ru: 'Журнал всех UI-правок и откат за один клик' },
    {
      en: 'When an agent tweaks three screens at once, git log alone hides what visually changed. Pro keeps a searchable visual ledger of every UI delivery with 1-click rollback context.',
      ru: 'Когда агент правит три экрана за раз, по git log трудно понять, что именно сломалось в интерфейсе. Pro ведет журнал визуальных правок с поиском и откатом в один клик.',
    },
    {
      en: [
        'Chronological ledger filtered by All, This screen, or Storybook',
        'Captures author, timestamp, summary, and exact diff context',
        '1-click Rollback opens a structured revert task for your agent',
      ],
      ru: [
        'Хронология правок с фильтрами Все, Этот экран и Storybook',
        'Фиксирует автора, время, суть правки и точный контекст',
        'Кнопка Rollback мгновенно формирует задачу отката для агента',
      ],
    },
    { shot: 'changes-ledger.webp' },
    {
      en: 'Live Thinrule Pro · Searchable Changes ledger with 1-click Rollback',
      ru: 'Живой Thinrule Pro · Журнал правок с кнопкой Rollback',
    }
  ),
  'storybook-map': s(
    'storybook-map',
    'shot',
    { en: 'Unlock in Pro · Storybook', ru: 'Доступно в Pro · Storybook' },
    { en: 'Browse up to 500 Storybook components on 1 map', ru: 'До 500 компонентов Storybook на одной 2D-карте' },
    {
      en: 'Jumping between a flat Storybook tree and your running app hides where shared primitives drift. Pro auto-imports Storybook right next to Screens with separate approvals and 2-way screen links.',
      ru: 'Плоское дерево Storybook отрывает компоненты от живых экранов. Pro автоматически подтягивает сторис на соседнюю вкладку рядом со Screens с отдельной приемкой и связями.',
    },
    {
      en: [
        'Auto-imports live Storybook dev server or built index.json',
        'Visual 2D component grid grouped by kit with approval status',
        'Pin and review isolated primitives without leaving Thinrule',
      ],
      ru: [
        'Автоимпорт живого Storybook сервера или собранного index.json',
        'Визуальная 2D-карта компонентов по группам со статусами приемки',
        'Пины и комментарии прямо на изолированных примитивах',
      ],
    },
    { shot: 'storybook-map.webp' },
    {
      en: 'Live Thinrule Pro · Storybook 2D Component Map next to Screens',
      ru: 'Живой Thinrule Pro · 2D-карта компонентов Storybook рядом со Screens',
    }
  ),
  'ab-variants': s(
    'ab-variants',
    'shot',
    { en: 'Unlock in Pro · A/B Compare', ru: 'Доступно в Pro · A/B сравнение' },
    { en: 'Compare live A/B layouts side by side', ru: 'Сравнивай живые A/B варианты рядом на одном экране' },
    {
      en: 'Switching branches or scrolling past screenshots hides spacing and hierarchy differences. Ask your agent for Variant A and Variant B, interact with both live at once, and lock the winner in one click.',
      ru: 'Переключение веток и скриншоты в чате скрывают разницу в ритме и иерархии. Попроси агента собрать Variant A и Variant B, покликай оба рядом и зафиксируй победителя одним кликом.',
    },
    {
      en: [
        'Live side-by-side Split and Swipe curtain with Pick A / Pick B',
        'Hotkeys A / B / D / Esc for rapid design arbitration',
        'Saves the rejected variant in Brain so agents never regress to it',
      ],
      ru: [
        'Живой Split 2-Up и шторка с кнопками Pick A и Pick B',
        'Горячие клавиши A / B / D / Esc для быстрого выбора',
        'Запоминает отвергнутый вариант в Brain, чтобы агент не откатывался',
      ],
    },
    { shot: 'ab-variants.webp' },
    {
      en: 'Live Thinrule Pro · Side-by-side Variant A vs Variant B arbitration',
      ru: 'Живой Thinrule Pro · Живое сравнение Variant A и Variant B',
    }
  ),
  'dev-parity': s(
    'dev-parity',
    'shot',
    { en: 'Unlock in Pro · Design vs Dev', ru: 'Доступно в Pro · Design vs Dev' },
    { en: 'Catch every design-to-dev drift automatically', ru: 'Лови расхождения макета и разработки автоматически' },
    {
      en: 'Manual side-by-side browser tabs miss subtle font weights, card padding, and missing states. Pro syncs Design Reference against Live Dev with Golden 1:1 data and structured diff arbitration.',
      ru: 'Ручная сверка в двух вкладках пропускает шрифты, отступы и потерянные блоки. Pro синхронизирует Эталон и Live Dev на единых данных Golden 1:1 и сам подсвечивает расхождения.',
    },
    {
      en: [
        '2-way route sync between Design Reference and Live Dev (X)',
        'Automatic block-level diff alarms with Dev fixes / Accept Dev',
        'One-click Copy Dev brief listing only unresolved contract drifts',
      ],
      ru: [
        'Двусторонняя синхронизация переходов Эталона и Live Dev (X)',
        'Автоматические алармы по блокам с арбитражем Dev fixes / Accept',
        'Кнопка Copy Dev brief с четким списком оставшихся расхождений',
      ],
    },
    { shot: 'dev-parity.webp' },
    {
      en: 'Live Thinrule Pro · Design Reference vs Live Dev with block diff alarms',
      ru: 'Живой Thinrule Pro · Эталон vs Live Dev и панель арбитража',
    }
  ),
  'map-retina': s(
    'map-retina',
    'shot',
    { en: 'Unlock in Pro · 2x Retina Map', ru: 'Доступно в Pro · 2x Retina карта' },
    { en: 'Inspect your entire app on one 2x Retina canvas', ru: 'Смотри весь продукт целиком на одной 2x Retina карте' },
    {
      en: 'Spot visual drift across flows without clicking through 20 routes one by one. Pro renders razor-sharp 2x Retina thumbnails for every screen with status filters, A/B badges, and live pin counts.',
      ru: 'Замечай визуальный дрейф по всему продукту без ручного обхода 20 страниц. Pro рендерит четкие 2x Retina превью всех экранов со статусами, A/B-метками и счетчиками пинов.',
    },
    {
      en: [
        'Instant visual 2D map grouped by flows and chapters',
        'Filter by To Review, In Work, Unreviewed, or Approved',
        'Supports multi-project workspaces and external screenshot folders',
      ],
      ru: [
        'Мгновенная 2D-карта продукта с группировкой по сценариям',
        'Фильтры To Review, In Work, Unreviewed и Approved',
        'Поддержка нескольких проектов и папок со скриншотами',
      ],
    },
    { shot: 'map-retina.webp' },
    {
      en: 'Live Thinrule Pro · 2D Screen Map with 2x Retina thumbnails',
      ru: 'Живой Thinrule Pro · 2D-карта экранов в 2x Retina',
    }
  ),
  'states-roles': s(
    'states-roles',
    'shot',
    { en: 'Unlock in Pro · States & Roles', ru: 'Доступно в Pro · Состояния и роли' },
    { en: 'Review Empty, Loading, and Error states in 1 click', ru: 'Проверяй Empty, Loading и Error в один клик' },
    {
      en: 'Most UI bugs hide in empty tables, slow loaders, and permission roles that never show up during happy-path reviews. Pro cycles every screen state and flags missing states before you ship.',
      ru: 'Большинство багов прячется в пустых таблицах, лоадерах и ролях, до которых не доходят руки. Pro переключает состояния по клавише D и подсвечивает незакрытые сценарии.',
    },
    {
      en: [
        'Cycle Filled, Empty, Loading, Error, and Dark mode with D',
        'Automatic coverage audit highlighting missing UX states',
        'Approve and pin each screen state independently',
      ],
      ru: [
        'Переключение Filled, Empty, Loading, Error и Dark клавишей D',
        'Автоматическая проверка покрытия всех обязательных состояний',
        'Отдельные пины и приемка для каждого состояния экрана',
      ],
    },
    { shot: 'states-roles.webp' },
    {
      en: 'Live Thinrule Pro · Screen state switcher over live Overview',
      ru: 'Живой Thinrule Pro · Переключатель состояний экрана поверх приложения',
    }
  ),
  'studio-craft': s(
    'studio-craft',
    'shot',
    { en: 'Unlock in Pro · Studio', ru: 'Доступно в Pro · Studio' },
    { en: '10 tactile themes, 6 type packs, 48 kHz sound', ru: '10 аппаратных тем, 6 шрифтов и звук 48 kHz' },
    {
      en: 'Free ships with Thinrule Glass Light and Minimalistic. Pro unlocks Smoked Glass Dark plus 8 hardware-inspired skins, 6 calibrated EN/RU font packs, OLED numerals, and tactile 48 kHz audio feedback.',
      ru: 'В Free доступны Glass Light и Minimalistic. Pro открывает Glass Dark, 8 аппаратных скинов, 6 шрифтовых систем EN/RU, OLED-цифры и тактильный звук 48 kHz для каждого действия.',
    },
    {
      en: [
        'Thinrule Glass Dark plus BDSR, Stealth, Matrix, Titanium, Nomad',
        '6 calibrated EN/RU typography packs and Doto OLED gauges',
        'Optional 48 kHz mechanical sound tuner (toggle anytime with M)',
      ],
      ru: [
        'Thinrule Glass Dark и 8 скинов: BDSR, Stealth, Matrix, Titanium',
        '6 калиброванных шрифтовых систем EN/RU и OLED-индикаторы',
        'Настраиваемый тактильный звук 48 kHz (выключается клавишей M)',
      ],
    },
    { shot: 'studio-craft.webp' },
    {
      en: 'Live Thinrule Pro · Appearance gallery with all 10 hardware skins',
      ru: 'Живой Thinrule Pro · Галерея всех 10 аппаратных тем Studio',
    }
  ),
};

export const CORE_SCENE_ALIASES = {
  'see-every-change': 'before-after-swipe', 'before-after': 'before-after-swipe',
  checks: 'checks-33', 'all-checks': 'checks-33', brain: 'brain-memory', 'taste-memory': 'brain-memory',
  changes: 'changes-ledger', rollback: 'changes-ledger', storybook: 'storybook-map', components: 'storybook-map',
  retina: 'map-retina', 'screen-map': 'map-retina', states: 'states-roles', roles: 'states-roles',
  studio: 'studio-craft', themes: 'studio-craft', ab: 'ab-variants', parity: 'dev-parity',
};

export function getCorePreviewScene(sceneId) {
  const raw = String(sceneId || '').trim().toLowerCase();
  return CORE_PREVIEW_SCENES[CORE_SCENE_ALIASES[raw] || raw] || CORE_PREVIEW_SCENES['before-after-swipe'];
}
