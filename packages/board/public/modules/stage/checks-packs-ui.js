import { esc } from '../core/dom.js';
import { state } from '../core/store.js';

export const MODULAR_CHECK_PACKS = Object.freeze([
  { id: 'app-ui', labelEn: 'App UI', labelRu: 'Интерфейс', count: 4 },
  { id: 'mobile-390', labelEn: 'Mobile 390px', labelRu: 'Телефон 390px', count: 4 },
  { id: 'site-launch', labelEn: 'Site Launch', labelRu: 'Запуск сайта', count: 4 },
]);

export const PACK_HUMAN_COPY = Object.freeze({
  M01: {
    badgeEn: 'Duplicate action', badgeRu: 'Повтор кнопки',
    titleEn: 'Two identical action buttons in the same section',
    titleRu: 'Две одинаковые кнопки рядом в одном блоке',
    whyEn: 'Users cannot tell which button to click when two visible actions share the exact same label.',
    whyRu: 'Человек путается, куда нажимать, когда в одном блоке стоят две одинаковые кнопки.',
  },
  M02: {
    badgeEn: 'Keyboard focus', badgeRu: 'Фокус с клавиатуры',
    titleEn: 'Interactive controls hide keyboard focus outline',
    titleRu: 'У кнопок и полей скрыта рамка фокуса с клавиатуры',
    whyEn: 'Removing focus outlines without a replacement makes keyboard navigation blind.',
    whyRu: 'Без видимой подсветки невозможно понять, какой элемент выбран с клавиатуры.',
  },
  M03: {
    badgeEn: 'Clipped overlay', badgeRu: 'Окно вышло за край',
    titleEn: 'Open modal or popover is clipped outside the screen',
    titleRu: 'Всплывающее окно или меню вылезает за край экрана',
    whyEn: 'Part of the dialog sits outside the viewport without scroll, hiding buttons from the user.',
    whyRu: 'Часть окна уходит за экран без прокрутки и скрывает кнопки действия.',
  },
  M04: {
    badgeEn: 'Missing critical UI', badgeRu: 'Пропал важный элемент',
    titleEn: 'Critical visible element is missing from the screen',
    titleRu: 'На странице отсутствует критически важный элемент',
    whyEn: 'A key headline, date, price, or primary CTA disappeared or rendered with zero visible size.',
    whyRu: 'Пропал ключевой заголовок, дата, цена или главная кнопка - обычная проверка переполнения это не ловит.',
  },
  P01: {
    badgeEn: 'Small tap target', badgeRu: 'Мелкая кнопка',
    titleEn: 'Mobile tap targets are smaller than 44x44px',
    titleRu: 'Кнопки на телефоне меньше 44x44px',
    whyEn: 'Small touch controls cause mis-taps on phones, especially near edges or adjacent buttons.',
    whyRu: 'По слишком мелким кнопкам на телефоне легко промахнуться пальцем.',
  },
  P02: {
    badgeEn: 'iOS zoom risk', badgeRu: 'Автозум iPhone',
    titleEn: 'Mobile inputs use font size under 16px',
    titleRu: 'Шрифт в полях ввода на телефоне меньше 16px',
    whyEn: 'iOS Safari automatically zooms the whole page when tapping inputs smaller than 16px.',
    whyRu: 'Safari на iPhone принудительно приближает страницу при нажатии на поле со шрифтом меньше 16px.',
  },
  P03: {
    badgeEn: 'Mobile crowding', badgeRu: 'Тесный экран 390px',
    titleEn: 'Sticky header and footer eat too much of the phone screen',
    titleRu: 'Закреплённые шапка и подвал съедают слишком много места',
    whyEn: 'Over 38% of the 390x844 mobile viewport is covered by fixed bars instead of real content.',
    whyRu: 'Больше трети экрана телефона занято закреплёнными панелями вместо контента.',
  },
  P04: {
    badgeEn: 'Clipped table/strip', badgeRu: 'Обрезана широкая полоса',
    titleEn: 'Wide block overflows without horizontal scroll container',
    titleRu: 'Широкий блок обрезан без горизонтального скролла',
    whyEn: 'Intentional scroll containers are allowed, but this wide block is hard-clipped with no way to scroll.',
    whyRu: 'Намеренные таблицы со скроллом допустимы, но этот широкий блок жёстко обрезан без прокрутки.',
  },
  S01: {
    badgeEn: 'SEO meta', badgeRu: 'SEO-теги',
    titleEn: 'Missing core SEO or social preview tags',
    titleRu: 'Не хватает базовых SEO-тегов или превью для соцсетей',
    whyEn: 'Missing title, description, canonical, or OG tags hurts search rankings and link previews.',
    whyRu: 'Без title, description, canonical или OG-тегов ссылка плохо выглядит в поиске и мессенджерах.',
  },
  S02: {
    badgeEn: 'Heading order', badgeRu: 'Порядок заголовков',
    titleEn: 'Page heading hierarchy is broken or skipped',
    titleRu: 'Нарушена структура заголовков H1-H4 на странице',
    whyEn: 'Every page needs one clear H1 without skipped heading levels for readers and search engines.',
    whyRu: 'На странице должен быть один понятный H1 без перескоков уровней заголовков.',
  },
  S03: {
    badgeEn: 'Image shift', badgeRu: 'Прыгающие картинки',
    titleEn: 'Images missing explicit dimensions or lazy loading',
    titleRu: 'У картинок не заданы размеры или ленивая загрузка',
    whyEn: 'Images without width/height or aspect-ratio cause layout shifts (CLS) while loading.',
    whyRu: 'Картинки без заданных размеров заставляют страницу прыгать во время загрузки.',
  },
  S04: {
    badgeEn: 'Link hygiene', badgeRu: 'Гигиена ссылок',
    titleEn: 'Unsafe external links or dead placeholder buttons',
    titleRu: 'Небезопасные внешние ссылки или пустые кнопки-заглушки',
    whyEn: 'External target=_blank links need rel=noopener, and primary links should not point to #.',
    whyRu: 'Внешним ссылкам в новой вкладке нужен noopener, а кнопки не должны вести в пустой #.',
  },
});

export function getSelectedCheckPacks() {
  if (!Array.isArray(state.selectedCheckPacks)) {
    state.selectedCheckPacks = MODULAR_CHECK_PACKS.map((p) => p.id);
  }
  return state.selectedCheckPacks;
}

export function toggleSelectedCheckPack(packId) {
  const cur = new Set(getSelectedCheckPacks());
  if (cur.has(packId)) cur.delete(packId);
  else cur.add(packId);
  state.selectedCheckPacks = MODULAR_CHECK_PACKS.map((p) => p.id).filter((id) => cur.has(id));
  return state.selectedCheckPacks;
}

export function getPackHumanEntry(ruleId, lang = 'en') {
  const rec = PACK_HUMAN_COPY[String(ruleId || '').toUpperCase()];
  if (!rec) return null;
  const ru = lang === 'ru';
  return {
    badge: ru ? rec.badgeRu : rec.badgeEn,
    title: ru ? rec.titleRu : rec.titleEn,
    why: ru ? rec.whyRu : rec.whyEn,
  };
}

export function renderCheckPacksBar({ lang = 'en', run = null } = {}) {
  const selected = new Set(getSelectedCheckPacks());
  const byPack = run?.packs?.byPack || null;
  const kicker = lang === 'ru' ? 'Пакеты (+12):' : 'Packs (+12):';
  return `<div class="checks-packs-bar" role="group" aria-label="${esc(lang === 'ru' ? 'Модульные пакеты проверок' : 'Modular check packs')}">
    <span class="checks-packs-kicker">${esc(kicker)}</span>
    ${MODULAR_CHECK_PACKS.map((p) => {
      const on = selected.has(p.id);
      const stat = byPack?.[p.id];
      const failCnt = stat ? Number(stat.failed || 0) : 0;
      const lbl = lang === 'ru' ? p.labelRu : p.labelEn;
      return `<button type="button" class="checks-pack-chip ${on ? 'active' : ''} ${failCnt > 0 ? 'has-fail' : ''}" data-toggle-check-pack="${esc(p.id)}" aria-pressed="${on}">
        <span>${esc(lbl)}</span>
        ${stat ? `<span class="checks-pack-stat mono">${failCnt > 0 ? `${failCnt}!` : `${stat.passed}/${stat.total}`}</span>` : `<span class="checks-pack-stat mono">${p.count}</span>`}
      </button>`;
    }).join('')}
  </div>`;
}
