import { readAuthSession } from '../auth/auth-store';
import { flushPendingGrammarProgress } from '../grammar/grammar-api';
import { flushPendingStudyHeartbeats } from '../study-tracker/use-study-tracker';
import { libraryEndpoint, loadLibrary, pushLibrary } from '../../library-source';
import { getIsOnlineSnapshot, subscribeOnlineStatus } from '../../utils/network-status';
import { readLocalWorkspace, saveLocalWorkspace, saveServerCache } from '../../workspace-storage';

let inflightFlush: Promise<void> | null = null;
let initialized = false;

async function flushPendingLibrary(): Promise<void> {
  if (!libraryEndpoint) return;
  const session = await readAuthSession();
  if (!session?.accessToken) return;

  const pending = await readLocalWorkspace();
  if (pending.folders.length === 0 && pending.vocabularies.length === 0) {
    return;
  }

  const controller = new AbortController();
  try {
    await pushLibrary(pending, controller.signal);
    await saveLocalWorkspace({ folders: [], vocabularies: [] }).catch(() => undefined);
    const fresh = await loadLibrary(controller.signal).catch(() => null);
    if (fresh) {
      await saveServerCache(libraryEndpoint, fresh).catch(() => undefined);
    }
  } catch {
    // Keep pending local workspace until next reconnect
  }
}

export function flushAllOfflineSync(): Promise<void> {
  if (inflightFlush) return inflightFlush;
  inflightFlush = (async () => {
    try {
      await Promise.all([
        flushPendingLibrary(),
        flushPendingStudyHeartbeats(),
        flushPendingGrammarProgress(),
      ]);
    } finally {
      inflightFlush = null;
    }
  })();
  return inflightFlush;
}

export function initOfflineAutoSync(): () => void {
  if (!initialized) {
    initialized = true;
    if (getIsOnlineSnapshot()) {
      void flushAllOfflineSync();
    }
  }
  const unsubscribe = subscribeOnlineStatus((online) => {
    if (online) {
      void flushAllOfflineSync();
    }
  });
  return unsubscribe;
}
