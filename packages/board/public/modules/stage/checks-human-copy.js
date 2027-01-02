import { state } from '../core/store.js';
import { getPackHumanEntry } from './checks-packs-ui.js';

const VISUAL_RULES = new Set([
  'G01', 'G02', 'G03', 'G04', 'G05', 'G06', 'G07',
  'D02', 'D03', 'D06', 'A04', 'A07', 'C01', 'C02', 'C03', 'C04',
]);

export function isVisualCheckRule(ruleId) {
  return VISUAL_RULES.has(String(ruleId || '').toUpperCase());
}

export function resolveChecksLang() {
  const cur = String(state.locale || '').trim().toLowerCase();
  if (cur.startsWith('ru')) return 'ru';
  let explicitStored = '';
  try {
    if (typeof localStorage !== 'undefined') {
      explicitStored = String(
        localStorage.getItem('thinrule_locale') || localStorage.getItem('thinrule_board_locale_v1') || ''
      ).trim().toLowerCase();
    }
  } catch {
    explicitStored = '';
  }
  if (explicitStored.startsWith('ru')) return 'ru';
  if (explicitStored && explicitStored !== 'auto') return 'en';
  const hayParts = [state.projectMeta?.title || '', state.projectMeta?.subtitle || ''];
  for (const c of (state.comments || []).slice(0, 12)) {
    if (c?.title) hayParts.push(c.title);
    if (c?.text) hayParts.push(c.text);
  }
  return /[А-Яа-яЁё]{3,}/.test(hayParts.join(' ')) ? 'ru' : 'en';
}

export function ruPlural(n, one, few, many) {
  const abs = Math.abs(Math.floor(Number(n) || 0)) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

export function formatHumanScope(item, lang = 'en') {
  const vps = Array.isArray(item?.viewports) ? item.viewports : [];
  let hasMob = false;
  let hasTab = false;
  let hasDesk = false;
  for (const vp of vps) {
    const w = parseInt(String(vp || '').split('x')[0], 10);
    if (!Number.isFinite(w)) continue;
    if (w <= 520) hasMob = true;
    else if (w <= 1024) hasTab = true;
    else hasDesk = true;
  }
  const device = hasMob && hasDesk
    ? (lang === 'ru' ? 'Телефон и ПК' : 'Mobile & desktop')
    : hasMob
      ? (lang === 'ru' ? 'На телефоне' : 'Mobile')
      : hasTab
        ? (lang === 'ru' ? 'На планшете' : 'Tablet')
        : hasDesk
          ? (lang === 'ru' ? 'На компьютере' : 'Desktop')
          : '';
  const routes = Array.isArray(item?.routes) && item.routes.length > 0 ? item.routes : ['/'];
  const rc = routes.length;
  const pages = rc === 1
    ? (routes[0] === '/' ? (lang === 'ru' ? 'Главная' : 'Home page') : routes[0])
    : (lang === 'ru' ? `${rc} ${ruPlural(rc, 'страница', 'страницы', 'страниц')}` : `${rc} pages`);
  return [device, pages].filter(Boolean).join(' · ');
}

const RULE_COPY = {
  CRASH: {
    en: ['Breaks site', 'Page crashes or fails to open', 'Visitors see an error screen or blank page instead of your product.'],
    ru: ['Ломает сайт', 'Страница не открывается или падает', 'Посетитель видит белый экран или ошибку вместо продукта.'],
  },
  G01: {
    en: ['Clipped UI', 'Page spills past the screen edge', 'Content is wider than the screen, causing unwanted sideways scrolling.'],
    ru: ['Вылезает за экран', 'Страница шире экрана', 'Контент уходит вправо за край, появляется лишняя боковая прокрутка.'],
  },
  G02: {
    en: ['Clipped UI', 'Button or field text is cut off', 'Part of a button, tab, or input hint disappears inside its box so the action is hard to read.'],
    ru: ['Обрезано на экране', 'Кнопка или поле обрезаны', 'Часть текста не помещается внутри блока - человек не может прочитать кнопку целиком.'],
  },
  G03: {
    en: ['Hard to read', 'Text is too tiny or squished', 'Text shrinks below 8.5 px or collapses into 1-2 letters per line.'],
    ru: ['Нечитаемо', 'Текст слишком мелкий или сжался в столбик', 'Шрифт мельче 8.5 px или надпись сжалась до 1-2 букв на строку.'],
  },
  G04: {
    en: ['Blocked click', 'Another block covers a clickable button', 'A floating layer or nearby element sits over the button so visitors cannot tap it.'],
    ru: ['Мешает нажать', 'Кнопку перекрывает другой элемент', 'Поверх лежит слой или соседний блок - нажать на кнопку невозможно.'],
  },
  G05: {
    en: ['Layout jump', 'Switching theme or tab breaks layout', 'Changing view state causes elements to overlap or spill off screen.'],
    ru: ['Едет верстка', 'Переключение темы или вкладки ломает экран', 'После смены режима блоки наезжают друг на друга или вылезают за край.'],
  },
  G06: {
    en: ['Hard to read', 'Text blends into the background', 'Contrast is too low, making labels nearly invisible in this theme.'],
    ru: ['Нечитаемо', 'Текст сливается с фоном', 'Слишком слабый контраст - надпись почти не видно глазом.'],
  },
  G07: {
    en: ['Clipped UI', 'Text collides with a nearby button', 'Words run right over an icon or close button instead of leaving breathing room.'],
    ru: ['Наложение', 'Текст наезжает на кнопку или иконку', 'Строка перекрывает соседний контрол вместо аккуратного отступа.'],
  },
  D01: {
    en: ['Broken logic', 'Broken counter or page numbers', 'The interface shows an impossible count such as Page 1 of 0.'],
    ru: ['Сбой логики', 'Сломанный счетчик на экране', 'Интерфейс показывает невозможное значение вроде «страница 1 из 0».'],
  },
  D02: {
    en: ['Broken copy', 'Raw code leaked onto the page', 'Visitors see technical words like undefined, NaN, or template brackets instead of real copy.'],
    ru: ['Битый текст', 'На экране вылез технический код', 'Вместо обычного текста посетитель видит undefined, NaN или скобки шаблона.'],
  },
  D03: {
    en: ['Broken media', 'Image failed to load', 'Visitors see an empty frame or broken picture icon instead of the visual.'],
    ru: ['Битый элемент', 'Картинка не загрузилась', 'Вместо изображения человек видит пустую рамку или сломанную иконку.'],
  },
  D04: {
    en: ['Breaks site', 'Hidden script or network error on page', 'Code throws an error in the background, which can break clicks, forms, or data loading.'],
    ru: ['Ломает сайт', 'Ошибка в работе страницы', 'В фоне падает скрипт или запрос - кнопки, формы или данные могут не сработать.'],
  },
  D05: {
    en: ['UX trap', 'Hidden table columns cannot be restored', 'Once columns are hidden, there is no visible control to bring them back.'],
    ru: ['Тупик в UI', 'Скрытые колонки таблицы нельзя вернуть', 'После скрытия колонок рядом нет понятной кнопки для их возврата.'],
  },
  D06: {
    en: ['Dead link', 'Link or button leads nowhere', 'Clicking this link opens a missing page, dead anchor, or empty icon button.'],
    ru: ['Битая ссылка', 'Ссылка или кнопка никуда не ведет', 'Нажатие открывает 404, пустой якорь или невидимую иконку.'],
  },
  D07: {
    en: ['Broken UI', 'Duplicate form IDs or missing font', 'Clicking a field label focuses the wrong input, or a custom font failed to load.'],
    ru: ['Сбой формы', 'Сломаны подписи полей или не загрузился шрифт', 'Клик по подписи открывает не то поле, либо страница потеряла фирменный шрифт.'],
  },
  A01: { en: ['Accessibility', 'Icon button has no readable name', 'Screen readers only announce "button" without explaining what it does.'], ru: ['Доступность', 'У кнопки нет понятной подписи', 'Программы чтения экрана видят просто «кнопка» и не говорят, что она делает.'] },
  A02: { en: ['Accessibility', 'Link has no readable label', 'Visitors using keyboard or voice navigation cannot tell where the link goes.'], ru: ['Доступность', 'У ссылки нет текстовой подписи', 'Пользователи клавиатуры и скринридеров не понимают, куда ведет ссылка.'] },
  A03: { en: ['Accessibility', 'Form input is missing a label', 'Assistive tools cannot tell what should be typed into this field.'], ru: ['Доступность', 'У поля ввода нет названия', 'Скринридеры и автозаполнение не понимают, что нужно ввести в это поле.'] },
  A04: { en: ['Accessibility', 'Image is missing alt description', 'If the image fails to load or is read aloud, visitors get zero context.'], ru: ['Доступность', 'У картинки нет описания (alt)', 'Если картинка не загрузится или читается вслух, смысл теряется.'] },
  A05: { en: ['Accessibility', 'Invalid ARIA role or attribute', 'Screen readers misinterpret this control because of a broken accessibility attribute.'], ru: ['Доступность', 'Ошибка в атрибутах доступности', 'Скринридеры неправильно понимают этот блок из-за неверного ARIA-атрибута.'] },
  A06: { en: ['Accessibility', 'Missing page title or language tag', 'Browser tabs, search engines, and voice readers cannot tell the page language.'], ru: ['Доступность', 'Не задан заголовок или язык страницы', 'Браузер, поиск и чтение вслух не знают язык этой страницы.'] },
  A07: { en: ['Blocked click', 'Clickable control placed inside another link', 'Clicking inside triggers two competing actions at once.'], ru: ['Мешает нажать', 'Кнопка вложена внутрь другой ссылки', 'Один клик срабатывает сразу по двум действиям и путает браузер.'] },
  A08: { en: ['Accessibility', 'Table headers are not linked to cells', 'Screen readers cannot explain which column a table value belongs to.'], ru: ['Доступность', 'Заголовки таблицы не связаны с ячейками', 'При чтении вслух непонятно, к какой колонке относится число.'] },
  T01: { en: ['Copy polish', 'Single orphan word on the last line', 'One short word hangs alone at the bottom of a heading, making it look uneven.'], ru: ['Текст', 'Одинокое слово в конце заголовка', 'Последнее слово перенеслось отдельно - заголовок выглядит неровно.'] },
  T02: { en: ['Copy polish', 'Short preposition left dangling at line end', 'Short prepositions and conjunctions stay stuck at line ends instead of moving with the next word.'], ru: ['Текст', 'Висячие предлоги в конце строк', 'Короткие предлоги и союзы остались в конце строки вместо переноса со следующим словом.'] },
  T03: { en: ['Copy polish', 'Awkward sentence break at line end', 'A new sentence starts with 1-2 words at the very end of a display line.'], ru: ['Текст', 'Рваный перенос нового предложения', 'Новое предложение начинается с 1-2 слов в самом конце строки.'] },
  T04: { en: ['Layout polish', 'Compact button or tab wraps onto 2 lines', 'Short buttons and navigation tabs read much cleaner on a single line.'], ru: ['Аккуратность', 'Кнопка или вкладка переносится на две строки', 'Короткие кнопки и пункты меню выглядят чище в одну строку.'] },
  T05: { en: ['Readability', 'Paragraph lines are too wide on big screens', 'Very long lines make the reader lose their place when scanning down.'], ru: ['Читаемость', 'Слишком длинные строки на широком экране', 'Глазам тяжело возвращаться к началу следующей строки в широком абзаце.'] },
  C01: { en: ['Visual polish', 'Numbers shift width as values change', 'Adding tabular numerals keeps tables, prices, and counters neatly aligned.'], ru: ['Аккуратность', 'Цифры в таблицах и ценах «пляшут»', 'Табличные цифры выравнивают колонки с ценами и счетчиками ровно в линию.'] },
  C02: { en: ['Visual polish', 'Text sits slightly off-center inside pills', 'Small vertical alignment tweak makes buttons and badges feel crisp.'], ru: ['Аккуратность', 'Текст внутри кнопок чуть смещен по вертикали', 'Точная оптическая центровка делает кнопки и бейджи заметно аккуратнее.'] },
  C03: { en: ['Tactile feel', 'Buttons lack subtle press feedback', 'Adding a tiny active press state makes clicks feel instant and responsive.'], ru: ['Отклик', 'Кнопки не реагируют на нажатие', 'Легкий визуальный отклик при клике делает интерфейс живым.'] },
  C04: { en: ['Visual polish', 'Cards have heavy double borders or shadows', 'Simplifying card outlines makes light pages feel cleaner and calmer.'], ru: ['Аккуратность', 'У карточек лишние двойные рамки', 'Более спокойные границы делают светлый интерфейс чище.'] },
  C05: { en: ['Motion polish', 'Animations ignore reduced-motion setting', 'Respecting system motion preferences keeps transitions comfortable for everyone.'], ru: ['Анимация', 'Анимации не учитывают настройку reduced motion', 'Поддержка системного режима уменьшения движения делает сайт комфортнее.'] },
  C06: { en: ['CSS polish', 'Minor stylesheet syntax or color mixing tip', 'Updating legacy CSS color rules prevents muddy neutral borders.'], ru: ['Аккуратность', 'Мелкое улучшение стилей CSS', 'Обновление смешивания цветов делает оттенки чище на любых экранах.'] },
};

export function humanizeCheckFinding(item, lang = 'en') {
  const id = String(item?.ruleId || 'FAIL').toUpperCase();
  const raw = String(item?.detail || '');
  const low = raw.toLowerCase();
  if (id === 'D04') {
    if (/#418|#423|#425|hydration/i.test(raw)) {
      return lang === 'ru'
        ? { badge: 'Ломает сайт', title: 'Страница мигает из-за ошибки отрисовки', why: 'Сервер и браузер собрали разную разметку - интерфейс может мигать и терять клики.' }
        : { badge: 'Breaks site', title: 'Page flickers from a display mismatch', why: 'Server and browser built different HTML, which can cause flickers or dropped clicks.' };
    }
    if (/_rsc|\brsc\b|prefetch|failed to fetch|http [45]\d\d|status [45]\d\d/i.test(raw)) {
      return lang === 'ru'
        ? { badge: 'Ломает сайт', title: 'Фоновая загрузка страницы падает с ошибкой', why: 'Часть данных не доходит с сервера - переходы по разделам могут подвисать.' }
        : { badge: 'Breaks site', title: 'Background page data fails to load', why: 'A background server request returns an error, so navigation or sections can stall.' };
    }
    if (/webgl|getcontext|canvas/i.test(raw)) {
      return lang === 'ru'
        ? { badge: 'Битый элемент', title: '3D-эффект или графика не запускается', why: 'Часть посетителей видит пустой блок вместо интерактивной анимации.' }
        : { badge: 'Broken visual', title: '3D / visual effect fails to render', why: 'Some visitors see an empty area instead of the interactive graphic.' };
    }
  }
  if (id === 'D06' && (low.includes('#') || low.includes('anchor'))) {
    return lang === 'ru'
      ? { badge: 'Битая ссылка', title: 'Якорная ссылка никуда не ведет', why: 'Клик по пункту меню или кнопке не прокручивает к нужному разделу.' }
      : { badge: 'Dead link', title: 'In-page anchor link goes nowhere', why: 'Clicking this button or menu link does not jump to a section.' };
  }
  if (id === 'G02' && low.includes('placeholder')) {
    return lang === 'ru'
      ? { badge: 'Обрезано на экране', title: 'Подсказка в поле ввода обрезана', why: 'Посетитель не видит полный пример текста внутри поля ввода.' }
      : { badge: 'Clipped UI', title: 'Input placeholder text is cut off', why: 'Visitors cannot read the full hint inside the input field.' };
  }
  const entry = RULE_COPY[id]?.[lang] || RULE_COPY[id]?.en;
  if (entry) return { badge: entry[0], title: entry[1], why: entry[2] };
  const packEntry = getPackHumanEntry(id, lang);
  if (packEntry) return packEntry;
  return lang === 'ru'
    ? { badge: 'Проблема', title: 'Найдена проблема в интерфейсе', why: raw.slice(0, 140) || 'Проверьте этот элемент на живой странице.' }
    : { badge: 'Issue', title: 'UI issue detected on page', why: raw.slice(0, 140) || 'Inspect this element on the live page.' };
}

export function getHumanRuleLabel(ruleId, fallbackTitle, lang = 'en') {
  const id = String(ruleId || '').toUpperCase();
  const entry = RULE_COPY[id]?.[lang];
  if (entry) return entry[1];
  const packEntry = getPackHumanEntry(id, lang);
  return packEntry ? packEntry.title : String(fallbackTitle || ruleId || '');
}

export function extractCleanTypographyExcerpt(detail, sampleElement = '') {
  const clean = (s) =>
    String(s || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\(\s*\/?\s*&nbsp;\s*\)/gi, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\b(h[1-6]|p|span|div|button|a)\s*·\s*\1\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  const raw = clean(detail);
  const quotes = [...raw.matchAll(/"([^"]{1,90})"/g)].map((m) => m[1].trim()).filter(Boolean);
  let highlight = '';
  let phrase = '';
  if (quotes.length >= 2) {
    const sorted = [...quotes].sort((a, b) => a.length - b.length);
    highlight = sorted[0];
    phrase = sorted[sorted.length - 1];
  } else if (quotes.length === 1) {
    phrase = quotes[0];
  }
  if (!phrase && sampleElement) {
    const fromSample = [...clean(sampleElement).matchAll(/"([^"]{2,90})"/g)].map((m) => m[1].trim()).filter(Boolean);
    if (fromSample[0]) phrase = fromSample[0];
  }
  if (!phrase) {
    phrase = raw.replace(/^(?:heading orphan\/widow|orphan last word|dangling (?:short )?preposition|awkward sentence split|compact control|line \d+)[:\s-]*/i, '').slice(0, 76);
  }
  if (phrase && !highlight) {
    const words = phrase.split(/\s+/).filter(Boolean);
    if (words.length >= 3) highlight = words[words.length - 1];
  }
  return { phrase: phrase.slice(0, 84), highlight: highlight.slice(0, 24) };
}

export function buildSingleCheckAgentPrompt(item, human, lang = 'en') {
  const routes = Array.isArray(item?.routes) && item.routes.length > 0 ? item.routes.join(', ') : '/';
  const vps = Array.isArray(item?.viewports) && item.viewports.length > 0 ? item.viewports.join(', ') : '';
  const intro = lang === 'ru' ? `Исправь проблему интерфейса: ${human.title}` : `Fix this UI issue: ${human.title}`;
  return [
    intro,
    `- Why it matters: ${human.why}`,
    `- Rule: ${item?.ruleId || 'CHECK'} (${item?.suite || 'Checks'})`,
    `- Pages: ${routes}${vps ? ` | Viewports: ${vps}` : ''}${Number(item?.occurrences || 1) > 1 ? ` | Occurrences: ${item.occurrences}` : ''}`,
    item?.component || item?.sampleElement ? `- Target: ${[item.component, item.sampleElement].filter(Boolean).join(' · ')}` : '',
    item?.detail ? `- Technical detail: ${item.detail}` : '',
    'Fix the root cause cleanly without breaking other viewports.',
  ].filter(Boolean).join('\n');
}
