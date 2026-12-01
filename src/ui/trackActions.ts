import { Track } from '@/api';
import { useEngine } from '@/player/engine';
import { actions } from '@/store/store';
import { RowAction } from './TrackRow';

export function trackActions(t: Track, engine: ReturnType<typeof useEngine>, liked: boolean): RowAction[] {
  return [
    { label: 'Play now', run: () => engine.play(t) },
    { label: 'Play next', run: () => engine.playNext(t) },
    { label: 'Add to queue', run: () => engine.addToQueue(t) },
    { label: liked ? 'Remove from liked' : 'Like', run: () => actions.toggleLike(t) },
  ];
}
