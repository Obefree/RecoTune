import { getProviderSettings, saveProviderSettings, type ProviderSettings } from './providerSettings';
import {
  getEffectiveChordFetchUrl,
  normalizeChordFetchUrl,
} from './chordFetchUrl';

export { parseHostFromDebuggerHost, buildChordFetchProxyUrl } from './chordFetchUrl';

export type AutoChordProxyResult = {
  /** Proxy URL is set (was already or just auto-filled). */
  configured: boolean;
  /** This call wrote chordFetchProxyUrl from env / Metro. */
  autoFilled: boolean;
};

/** Update the saved automatic URL when the environment changes. */
export async function ensureAutoChordProxySettings(): Promise<AutoChordProxyResult> {
  const settings = await getProviderSettings();
  const saved = normalizeChordFetchUrl(settings.chordFetchProxyUrl);
  const url = getEffectiveChordFetchUrl(saved, {
    userExplicit: settings.chordFetchProxyUserSet,
  });

  if (!url || url === saved) return { configured: Boolean(url), autoFilled: false };

  const next: ProviderSettings = {
    ...settings,
    chordFetchProxyUrl: url,
    chordFetchProxyUserSet: false,
    devProxyUrlHintDismissed: true,
  };
  await saveProviderSettings(next);
  return { configured: true, autoFilled: true };
}
