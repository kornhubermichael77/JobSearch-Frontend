import { createLogger } from '@/utils/logger.js';

const log = createLogger('[scrollUtils]');

/**
 * Scrollt ein DOM-Element in den oberen Bereich der Ansicht,
 * mit automatischem Offset für den sticky Header + FilterBar.
 *
 * Gleiche Logik wie der Job-Filter-Scroll in HierarchicalDataTree.vue.
 *
 * @param {HTMLElement} el - Das Element zu dem gescrollt werden soll
 */
export function scrollToElement(el) {
  if (!el) return;

  const headerContent = document.querySelector('.header-content');
  const filterBar = document.querySelector('.filter-bar');

  const headerHeight = headerContent?.offsetHeight || 0;
  const filterBarHeight = filterBar?.offsetHeight || 0;
  const totalOffset = headerHeight + filterBarHeight + 16;

  log.debug('📏 Form-Scroll Offset:', { headerHeight, filterBarHeight, totalOffset });

  let supportsScrollMargin = false;
  try {
    supportsScrollMargin = CSS.supports('scroll-margin-top', '1px');
  } catch (_) {
    supportsScrollMargin = false;
  }

  if (supportsScrollMargin) {
    el.style.scrollMarginTop = totalOffset + 'px';
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else {
    const elementTop = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: elementTop - totalOffset, behavior: 'smooth' });
  }
}
