import AsyncStorage from '@react-native-async-storage/async-storage';

import type { KeyValueStore } from './persistence';

/**
 * Device-backed key/value store.
 *
 * Kept out of `store.tsx` on purpose: the reducer stays importable by Node tests
 * without pulling in a native module.
 */
export const asyncStorage: KeyValueStore = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key),
};
