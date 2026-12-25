// Interface texts, in Chrome's language (_locales).
export const t = (key, ...values) => chrome.i18n.getMessage(key, values.map(String)) || key;

export const number = (value, digits = 0) => value.toLocaleString(t('lang'), { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** A message to translate later: the offscreen document has no access to the texts. */
export const coded = (key, ...values) => [`@${key}`, ...values].join('|');
export const failure = (key, ...values) => new Error(coded(key, ...values));

export function readable(text) {
  if (!text.startsWith('@')) return text;
  const [key, ...values] = text.slice(1).split('|');
  return t(key, ...values.map((value) => (/^\d+\.\d$/.test(value) ? number(Number(value), 1) : value)));
}

/** `data-t`: content; `data-t-title` and `data-t-aria-label`: attributes. */
export function translate() {
  document.documentElement.lang = t('lang');
  for (const node of document.querySelectorAll('[data-t]')) node.textContent = t(node.dataset.t);
  for (const name of ['title', 'aria-label']) {
    for (const node of document.querySelectorAll(`[data-t-${name}]`)) node.setAttribute(name, t(node.getAttribute(`data-t-${name}`)));
  }
}
