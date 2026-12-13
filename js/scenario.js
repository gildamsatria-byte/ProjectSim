// Mengganti skenario aktif (data dan kejadian) sekaligus.
import { setScenario } from './data.js';
import { setEventSet } from './events.js';

export function useScenario(key) {
  const sc = setScenario(key);
  setEventSet(sc.key);
  return sc;
}
