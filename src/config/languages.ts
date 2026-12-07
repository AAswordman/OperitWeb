import enUS from 'antd/locale/en_US';
import zhCN from 'antd/locale/zh_CN';

export const languages = {
  zh: { name: '简体中文', tag: 'zh-CN', antd: zhCN },
  en: { name: 'English', tag: 'en', antd: enUS },
};

export type Language = keyof typeof languages;
export type LanguagePreference = Language | 'auto';

export function isLanguage(value: string | null): value is Language {
  return value !== null && Object.hasOwn(languages, value);
}

export function browserLanguage(preferences: readonly string[]): Language {
  for (const preference of preferences) {
    const primary = preference.toLowerCase().split('-')[0];
    if (isLanguage(primary)) return primary;
  }
  return 'en';
}
