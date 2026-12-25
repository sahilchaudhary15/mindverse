import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { HTML_LANG, LANGUAGES, STORAGE_KEY, loadDictionary } from './languages.js';
import { makeTranslator } from './translator.js';
import { startDomTranslator } from './domTranslator.js';

const LanguageContext = createContext({ lang: 'en', setLang: () => {}, t: (s) => s, languages: LANGUAGES });

function readSaved() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.some((l) => l.code === v) ? v : 'en';
  } catch {
    return 'en';
  }
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(readSaved);
  const [translate, setTranslate] = useState(() => (s) => s);
  const translateRef = useRef(translate);
  const engineRef = useRef(null);
  const nativeDialogs = useRef(null);

  // Start the on-screen translator once.
  useEffect(() => {
    const engine = startDomTranslator(document.getElementById('root') || document.body, () => translateRef.current);
    engineRef.current = engine;
    return () => {
      engine.stop();
    };
  }, []);

  // Load the dictionary whenever the language changes.
  useEffect(() => {
    let cancelled = false;
    document.documentElement.lang = HTML_LANG[lang] || 'en';
    loadDictionary(lang)
      .then((dict) => {
        if (cancelled) return;
        const fn = makeTranslator(dict);
        translateRef.current = fn;
        setTranslate(() => fn);
        engineRef.current?.refresh();
      })
      .catch(() => {
        /* keep English if the dictionary cannot load */
      });
    return () => {
      cancelled = true;
    };
  }, [lang]);

  // confirm / prompt / alert boxes are not part of the page, so translate them here.
  useEffect(() => {
    if (!nativeDialogs.current) {
      nativeDialogs.current = {
        confirm: window.confirm.bind(window),
        prompt: window.prompt.bind(window),
        alert: window.alert.bind(window),
      };
    }
    const n = nativeDialogs.current;
    window.confirm = (m) => n.confirm(translate(String(m ?? '')));
    window.alert = (m) => n.alert(translate(String(m ?? '')));
    window.prompt = (m, d) => n.prompt(translate(String(m ?? '')), d);
  }, [translate]);

  const setLang = useCallback((code) => {
    setLangState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* private mode: the choice lasts until the tab closes */
    }
  }, []);

  const value = useMemo(() => ({ lang, setLang, t: translate, languages: LANGUAGES }), [lang, setLang, translate]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
