// Translates what is on screen without touching React's own code.
// Every text node and a few attributes are remembered with their English
// original, so switching language always starts from English.
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

export function startDomTranslator(root, getTranslate) {
  const textState = new WeakMap(); // node -> { orig, shown }
  const attrState = new WeakMap(); // element -> { attr: { orig, shown } }

  const skipped = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (SKIP_TAGS.has(n.tagName)) return true;
      if (n.hasAttribute && (n.hasAttribute('data-no-translate') || n.isContentEditable)) return true;
    }
    return false;
  };

  function doText(node) {
    const el = node.parentElement;
    if (!el || skipped(el)) return;
    let st = textState.get(node);
    const now = node.nodeValue;
    if (!st || now !== st.shown) st = { orig: now, shown: now };
    const out = getTranslate()(st.orig);
    st.shown = out;
    textState.set(node, st);
    if (now !== out) node.nodeValue = out;
  }

  function doAttrs(el) {
    if (skipped(el)) return;
    let map = attrState.get(el);
    if (!map) {
      map = {};
      attrState.set(el, map);
    }
    for (const a of ATTRS) {
      const now = el.getAttribute(a);
      if (now == null) continue;
      let st = map[a];
      if (!st || now !== st.shown) st = { orig: now, shown: now };
      const out = getTranslate()(st.orig);
      st.shown = out;
      map[a] = st;
      if (now !== out) el.setAttribute(a, out);
    }
  }

  function walk(node) {
    if (node.nodeType === 3) return doText(node);
    if (node.nodeType !== 1) return;
    if (SKIP_TAGS.has(node.tagName)) return;
    doAttrs(node);
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
  }

  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') doText(r.target);
      else if (r.type === 'attributes') doAttrs(r.target);
      else r.addedNodes.forEach(walk);
    }
  });

  observer.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });

  return {
    refresh() {
      walk(root);
    },
    stop() {
      observer.disconnect();
    },
  };
}
