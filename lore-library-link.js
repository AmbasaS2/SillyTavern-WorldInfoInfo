// Optional, on-demand navigation to Ambasa's independent Lorebook Library.
// Never import or depend on the manager; absence or any failure returns false.
export async function tryOpenInLoreLibrary(entry, enabled, bridge, signal) {
    if(signal?.aborted)return true;
    if (!enabled || bridge?.apiVersion !== 1 || typeof bridge.openEntry !== 'function'
        || typeof entry?.world !== 'string' || !/^\d+$/.test(String(entry?.uid ?? ''))) return false;
    try {
        const opened=await bridge.openEntry({book:entry.world,uid:entry.uid,...(signal?{signal}:{})});
        // A superseded navigation is handled, never a reason to open a
        // native fallback window after the user has moved on.
        return signal?.aborted===true || opened===true;
    } catch {
        return signal?.aborted===true;
    }
}
