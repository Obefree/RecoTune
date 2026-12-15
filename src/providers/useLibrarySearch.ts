import { looksLikeChordQuery } from '../utils/chordProgression';
import { useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import type { SongEntry } from '../data/songDatabase';
import { prepareSearchTitles } from '../catalog/librarySearch';
import { searchOnlineSource, searchSources } from './remoteChordSearch';
import type { ProviderSettings } from './providerSettings';

const empty: SongEntry[] = [];
type Results = { query: string; settings: ProviderSettings | null; songs: SongEntry[]; pending: number; failed: number };
const initial: Results = { query: '', settings: null, songs: empty, pending: 0, failed: 0 };

export function useLibrarySearch(query: string, settings: ProviderSettings | null) {
  const focused = useIsFocused();
  const q = focused ? query.trim() : '';
  const [results, setResults] = useState(initial);
  const [titles, setTitles] = useState(empty);

  const eligible = q.length >= 2 && !looksLikeChordQuery(q) && !/^[A-HС][#b♯♭]?(?:5|⁵|7|m7|maj7)$/i.test(q);
  useEffect(() => {
    if (!eligible || titles !== empty) return;
    let active = true;
    void prepareSearchTitles().then(rows => { if (active) setTitles(rows); }).catch(() => {});
    return () => { active = false; };
  }, [eligible, titles]);

  useEffect(() => {
    if (!eligible || !settings) { setResults(initial); return; }
    let active = true;
    const controller = new AbortController();
    const sources = searchSources(settings);
    setResults({ ...initial, query: q, settings, pending: sources.length });
    let timeout: ReturnType<typeof setTimeout>;
    const timer = setTimeout(() => {
      timeout = setTimeout(() => controller.abort(), 5500);
      for (const source of sources) {
        const finish = (songs: SongEntry[], failed: number) => {
          if (!active) return;
          setResults(prev => ({
            ...prev, songs: songs.length ? prev.songs.concat(songs) : prev.songs,
            pending: prev.pending - 1, failed: prev.failed + failed,
          }));
        };
        void searchOnlineSource(source, q, settings, controller.signal).then(
          songs => finish(songs, 0), () => finish(empty, 1),
        );
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [q, eligible, settings]);

  const current = results.query === q && results.settings === settings && eligible ? results : initial;
  return { ...current, titles: eligible ? titles : empty };
}
