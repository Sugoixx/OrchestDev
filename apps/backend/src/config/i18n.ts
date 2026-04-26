/**
 * Server-side i18n — Notaly
 *
 * Initializes i18next with filesystem backend for server-side translations.
 * Used mainly for push notifications, emails, and API error messages.
 */

import i18next from 'i18next';
import Backend from 'i18next-fs-backend';
import * as path from 'path';

const i18n = i18next.createInstance();

const initPromise = i18n
  .use(Backend)
  .init({
    lng: 'fr',
    fallbackLng: 'fr',
    supportedLngs: ['fr', 'en'],
    ns: ['translation'],
    defaultNS: 'translation',
    backend: {
      loadPath: path.join(__dirname, '../locales/{{lng}}.json'),
    },
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
export { initPromise };

/**
 * Get a translator fixed to a specific language.
 * Usage: const t = getFixedT('en'); t('errors.unauthorized');
 */
export function getFixedT(lng: string) {
  return i18n.getFixedT(lng);
}
