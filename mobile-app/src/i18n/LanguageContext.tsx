import { createContext, useContext } from 'react';
import {
  AppLanguage,
  TranslationKey,
  translate,
  translateDistrict,
  translateDynamic,
} from './translations';

export interface LanguageContextValue {
  language: AppLanguage;
  isSinhala: boolean;
  setLanguage: (next: AppLanguage) => Promise<void>;
  toggleLanguage: () => Promise<void>;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  td: (text?: string | null) => string;
  tDistrict: (district?: string | null) => string;
}

const defaultValue: LanguageContextValue = {
  language: 'en',
  isSinhala: false,
  setLanguage: async () => {},
  toggleLanguage: async () => {},
  t: (key, params) => translate('en', key, params),
  td: (text) => translateDynamic('en', text),
  tDistrict: (district) => translateDistrict('en', district),
};

export const LanguageContext = createContext<LanguageContextValue>(defaultValue);

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
