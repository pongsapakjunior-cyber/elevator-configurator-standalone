// Thai / English for the staff pages. The pages keep writing English; this swaps what is shown, also for text that
// changes later, and can swap it back. It never touches typed values, links, saved lifts, or anything marked translate="no".
const KEY = 'schneider.language', ATTRIBUTES = ['placeholder', 'aria-label', 'title', 'alt', 'label'];
const LEAVE = '[translate="no"],script,style,svg,body [lang="th"],textarea';
const tidy = text => text.replace(/\s+/g, ' ').trim();
// Codes, numbers and unit symbols read the same in both languages.
const same = text => !/[A-Za-z]/.test(text) || /^[A-Z0-9][A-Z0-9 .:-]*$/.test(text) || /^[≈*\d.,: ×/()–→-]+(?:mm|kg|m\/s|m\/min|m²|m|s|[ /().\d])*$/.test(text);

/** translate(text) gives the Thai, or null when the text should stay as it is. */
export function createTranslator({ WORDS, RULES }) {
  const words = new Map(Object.entries(WORDS).map(([english, thai]) => [tidy(english).toLowerCase(), thai]));
  const one = text => {
    const word = words.get(text.toLowerCase()); if (word) return word;
    for (const [pattern, thai] of RULES) if (pattern.test(text)) return text.replace(pattern, thai);
    return null;
  };
  const translate = text => {
    const whole = one(text); if (whole) return whole;
    for (const mark of [' — ', ' · ', ', ']) {
      if (!text.includes(mark)) continue;
      const parts = text.split(mark), thai = parts.map(part => translate(part) ?? (same(part) ? part : null));
      if (thai.every(part => part !== null) && thai.some((part, i) => part !== parts[i])) return thai.join(mark);
    }
    return null;
  };
  return text => { const clean = tidy(text), thai = clean && !same(clean) || words.has(clean.toLowerCase()) ? translate(clean) : null; return thai === null ? null : text.match(/^\s*/)[0] + thai + text.match(/\s*$/)[0]; };
}

/** Already in both languages: a Thai text stands right beside it. */
const paired = element => [element, element.parentElement].some(parent => parent && [...parent.children].some(child => child.lang === 'th'));

export function mountLanguage({ button, translate, storage, root = document.body }) {
  const texts = new WeakMap(), attributes = new WeakMap(); let thai = false;
  const show = node => {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement; if (!parent || texts.get(node)?.thai === node.data || parent.closest(LEAVE) || paired(parent)) return;
      const next = translate(node.data); if (next !== null && next !== node.data) { texts.set(node, { english: node.data, thai: next }); node.data = next; }
    } else if (node.nodeType === Node.ELEMENT_NODE && !node.closest('[translate="no"],svg')) for (const name of ATTRIBUTES) {
      const value = node.getAttribute(name), known = attributes.get(node) || {}; if (!value || known[name]?.thai === value) continue;
      const next = translate(value); if (next !== null && next !== value) { attributes.set(node, { ...known, [name]: { english: value, thai: next } }); node.setAttribute(name, next); }
    }
  };
  const restore = node => {
    const text = texts.get(node); if (text && node.data === text.thai) node.data = text.english;
    for (const [name, value] of Object.entries(attributes.get(node) || {})) if (node.getAttribute(name) === value.thai) node.setAttribute(name, value.english);
  };
  const each = (from, visit) => { const walker = document.createTreeWalker(from, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); visit(from); while (walker.nextNode()) visit(walker.currentNode); };
  const watcher = new MutationObserver(changes => { for (const change of changes) if (change.type === 'childList') change.addedNodes.forEach(node => { if (node.isConnected) each(node, show); }); else show(change.target); });
  const set = value => {
    thai = value; watcher.disconnect();
    button.textContent = thai ? 'EN' : 'ไทย'; button.lang = thai ? 'en' : 'th'; button.setAttribute('aria-label', thai ? 'Show in English' : 'แสดงเป็นภาษาไทย');
    each(root, thai ? show : restore); document.documentElement.lang = thai ? 'th' : 'en';
    if (thai) watcher.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
  };
  button.setAttribute('translate', 'no'); button.hidden = false;
  button.onclick = () => { set(!thai); try { storage.setItem(KEY, thai ? 'th' : 'en'); } catch { /* private window: this visit only */ } };
  let chosen = null; try { chosen = storage.getItem(KEY); } catch { /* same */ }
  set(chosen ? chosen === 'th' : /^th\b/i.test(navigator.language)); // until someone chooses, follow the phone or computer
}
