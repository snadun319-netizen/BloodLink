import React, { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { LanguageContext, LanguageContextValue } from './LanguageContext';
import {
  AppLanguage,
  TranslationKey,
  translate,
  translateDistrict,
  translateDynamic,
} from './translations';

export const LANGUAGE_STORAGE_KEY = 'bloodlink_language';

async function readStoredLanguage(): Promise<AppLanguage | null> {
  try {
    const raw =
      Platform.OS === 'web'
        ? typeof localStorage !== 'undefined'
          ? localStorage.getItem(LANGUAGE_STORAGE_KEY)
          : null
        : await SecureStore.getItemAsync(LANGUAGE_STORAGE_KEY);
    if (raw === 'en' || raw === 'si') return raw;
  } catch {
    // Ignore storage read failures and fall back to English
  }
  return null;
}

async function writeStoredLanguage(language: AppLanguage): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
      }
      return;
    }
    await SecureStore.setItemAsync(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore storage write failures
  }
}

export function LanguageProvider({
  children,
  initialLanguage = 'en',
}: {
  children: ReactNode;
  initialLanguage?: AppLanguage;
}) {
  const [language, setLanguageState] = useState<AppLanguage>(initialLanguage);

  useEffect(() => {
    let active = true;
    void readStoredLanguage().then((saved) => {
      if (active && saved) setLanguageState(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback(async (next: AppLanguage) => {
    setLanguageState(next);
    await writeStoredLanguage(next);
  }, []);

  const toggleLanguage = useCallback(async () => {
    const next: AppLanguage = language === 'en' ? 'si' : 'en';
    await setLanguage(next);
  }, [language, setLanguage]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      isSinhala: language === 'si',
      setLanguage,
      toggleLanguage,
      t: (key: TranslationKey, params?: Record<string, string | number>) =>
        translate(language, key, params),
      td: (text?: string | null) => translateDynamic(language, text),
      tDistrict: (district?: string | null) => translateDistrict(language, district),
    }),
    [language, setLanguage, toggleLanguage],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
