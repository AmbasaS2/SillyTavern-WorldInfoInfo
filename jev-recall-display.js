// Optional STLO Jev recall receipts. Match the exact transient WI load payload
// and book + UID, never a saved entry flag, title or candidate score.
// No lorebook reads, generation mutation, or additional Jev requests.
export function createJevRecallReceipts() {
    let receipts = new WeakMap();
    let activeLists = null;

    function validPayload(lists) {
        return lists !== null && typeof lists === 'object';
    }

    function entryKey(world, uid) {
        if (typeof world !== 'string' || !world) return null;
        if (typeof uid !== 'number' && !(typeof uid === 'string' && /^\d+$/.test(uid))) return null;
        const value = Number(uid);
        return Number.isSafeInteger(value) && value >= 0 ? JSON.stringify([world, value]) : null;
    }

    function applied(entry) {
        return !!activeLists && entry?.constant !== true && entry?.disable !== true &&
            Array.isArray(entry?.decorators) && entry.decorators.includes('@@activate') &&
            receipts.get(activeLists)?.has(entryKey(entry.world, entry.uid)) === true;
    }

    return {
        record(lists, appliedKeys) {
            if (!validPayload(lists) || !(appliedKeys instanceof Set)) return false;
            const keys = new Set();
            for (const raw of appliedKeys) {
                if (typeof raw !== 'string') continue;
                try {
                    const pair = JSON.parse(raw);
                    if (!Array.isArray(pair) || pair.length !== 2) continue;
                    const key = entryKey(pair[0], pair[1]);
                    if (key !== null) keys.add(key);
                } catch { /* Ignore malformed keys. */ }
            }
            receipts.set(lists, keys);
            return true;
        },
        consume(lists) {
            // STLO may run before or after this listener. Keep the payload
            // identity rather than taking an early snapshot of the receipt.
            if (activeLists && activeLists !== lists) receipts.delete(activeLists);
            activeLists = validPayload(lists) ? lists : null;
        },
        rememberAccepted(processing, entry) {
            // ST parses a fresh decorators array for each native entry. STLO's
            // shallow excerpt copy keeps that identity, even after a budget pass.
            if (!applied(entry)) return;
            const tag = entry.decorators;
            const prior = processing.get(tag);
            processing.set(tag, prior === undefined || prior === entry ? entry : null);
        },
        excerptOrigin(processing, entry) {
            if (!applied(entry) || entry.outletName || Number(entry.position) === 7 ||
                entry.STMB_slothSideNote || !processing) return;
            const source = processing.get(entry.decorators);
            if (!source || source === entry || !processing.get(source)?.accepted ||
                typeof source.content !== 'string' || typeof entry.content !== 'string' ||
                !entry.content || entry.content.length >= source.content.length) return;
            // Only the body can differ. This joins native diagnostics only;
            // the final request must still independently prove the rendered row.
            const keys = Object.keys(source);
            if (keys.length !== Object.keys(entry).length ||
                keys.some(k => k !== 'content' && (!Object.hasOwn(entry, k) || !Object.is(source[k], entry[k])))) return;
            if (isExcerpt(source.content, entry.content)) return source;
        },
        annotate(entry) {
            const copy = { ...entry };
            // A saved entry property alone is not evidence of Jev activation.
            delete copy.stwiiJevRecall;
            delete copy.stwiiExcerptSource;
            // STLO adds a transient @@activate decorator, not a constant flag.
            // SillyTavern parses the directive into the decorators array.
            if (applied(entry)) {
                copy.stwiiJevRecall = true;
            }
            return copy;
        },
        reset() {
            receipts = new WeakMap();
            activeLists = null;
        },
    };
}

// Check exact source paragraphs only on a linked replacement. A leading
// omission marker can immediately follow the Scene heading. A final omitted
// passage has no marker before Result in STLO's renderer.
function isExcerpt(original, rendered) {
    const split = text => text.split(/\r?\n[ \t]*\r?\n+/);
    const headings = [...original.matchAll(/^[ \t]*(?:#{1,6}[ \t]+)?(?:\*\*)?(Timeline|Scene|Result|타임라인|장면|결과)(?:\*\*)?[ \t]*(?::|：|(?=\r?$))(?:\*\*)?[ \t]*/gmi)];
    const scene = headings.length === 3;
    if (headings.length && !scene) return false;
    if (scene) {
        const start = headings[1].index + headings[1][0].length;
        const end = headings[2].index;
        const prefix = original.slice(0, start).trimEnd() + '\n';
        const suffix = '\n\n' + original.slice(end);
        if (!rendered.startsWith(prefix) || !rendered.endsWith(suffix)) return false;
        original = original.slice(start, end);
        rendered = rendered.slice(prefix.length, -suffix.length);
    }
    const source = split(original.trim()), kept = split(rendered);
    if (source.includes('[…]')) return false;
    let at = 0, gap = false, retained = 0;
    for (const paragraph of kept) {
        if (paragraph === '[…]') {
            if (gap || at >= source.length) return false;
            gap = true;
            at++;
            continue;
        }
        if (gap) at = source.indexOf(paragraph, at);
        if (at < 0 || source[at++] !== paragraph) return false;
        gap = false;
        retained++;
    }
    return retained > 0 && retained < source.length && (scene ? !gap : gap || at === source.length);
}
