import { useStore } from '@/store/store';
import { moods } from './tokens';

export function useMood() {
  const key = useStore((s) => s.settings.mood);
  return moods[key] ?? moods.midnight;
}
