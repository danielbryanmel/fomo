/** Preferências (gostos): opções e o "já perguntamos?" deste aparelho. */
import { Platform } from 'react-native';

export const CATEGORY_OPTIONS = [
  { key: 'festas', label: 'Festas' },
  { key: 'bares', label: 'Bares' },
  { key: 'shows', label: 'Shows' },
  { key: 'cultura', label: 'Cultura' },
  { key: 'geek', label: 'Geek' },
] as const;

export const STYLE_OPTIONS = [
  { key: 'funk', label: 'Funk' },
  { key: 'eletronica', label: 'Eletrônica' },
  { key: 'sertanejo', label: 'Sertanejo' },
  { key: 'pagode', label: 'Pagode e samba' },
  { key: 'rap', label: 'Rap e trap' },
  { key: 'rock', label: 'Rock e indie' },
  { key: 'pop', label: 'Pop e flashback' },
  { key: 'mpb', label: 'MPB e jazz' },
] as const;

const KEY = 'fomo.prefsAsked.v1';
const store = () => (Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage : null);

export function prefsAsked(): boolean {
  try {
    return store()?.getItem(KEY) === '1';
  } catch {
    return true;
  }
}
export function markPrefsAsked() {
  try {
    store()?.setItem(KEY, '1');
  } catch {
    /* sem armazenamento */
  }
}
