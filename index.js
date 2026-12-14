import { slothDebug, mountSlothDebugPanel, copySlothDebugText } from './slothDebug.mjs';
import { mountChatPopupLayout } from './popup-layout.mjs';
import { chat, chat_metadata, event_types, eventSource, main_api, extension_prompts, saveSettingsDebounced, getCurrentChatId, name1, name2 } from '../../../../script.js';
import { translate as stTranslate } from '../../../i18n.js';
import { metadata_keys } from '../../../authors-note.js';
import { extension_settings, getContext } from '../../../extensions.js';
import { promptManager } from '../../../openai.js';
import * as insightOpenAI from '../../../openai.js';
import { SlashCommand } from '../../../slash-commands/SlashCommand.js';
import { SlashCommandParser } from '../../../slash-commands/SlashCommandParser.js';
import { delay, flashHighlight } from '../../../utils.js';
import { world_info_position, world_names, loadWorldInfo, openWorldInfoEditor } from '../../../world-info.js';
import { getTokenCountAsync } from '../../../tokenizers.js';
import { isAdmin, getCurrentUserHandle } from '../../../user.js';
import { Popup, POPUP_TYPE } from '../../../popup.js';
import { showdown, DOMPurify } from '../../../../lib.js';
import { tryOpenInLoreLibrary } from './lore-library-link.js';
import { createJevRecallReceipts } from './jev-recall-display.js';
import { readManagerTranslationBook, managerTranslatedTitle, managerTranslatedBody, createManagerListTitleSession } from './lore-manager-translations.js';
import { canReplaceReport, persistReport } from './report-storage.js';
import { createLoreInsight, createInsightTokenCache, insightReason, insightReasonCodes, canShowInsightWorld, requestTextParts, hasCompleteEvidence, verifiedInsightRows } from './lore-insight.mjs';
import { identifyRequestHistory, observePromptAssembly } from './prompt-inclusion.mjs';
import { observeTextPromptAssembly } from './text-prompt-inclusion.mjs';
import { captureNativeOrder, readNativeOrder } from './stlo-metrics-link.mjs';
import { power_user, persona_description_positions } from '../../../power-user.js';


// Localize only extension-authored UI. Lorebook text and stored translations are untouched.
const WI_UI_EN = {
    "trigger.tooltip": "Injected lore entries\nTap: show list · Long press / right click: settings",
    "settings.title": "WorldInfo Info (Sloth) settings",
    "settings.group.label": "Group by lorebook",
    "settings.group.hint": "Group injected entries by their lorebook.",
    "settings.order.label": "Show in injection order",
    "settings.order.hint": "Sort by insertion position and order rather than by title.",
    "settings.messages.label": "Show chat message positions",
    "settings.messages.hint": "Show the chat messages between injected lore entries when grouping is off and injection order is on.",
    "settings.tokens.label": "Show injected lore token total",
    "settings.tokens.hint": "Optional estimate when you open the list. No token counting during generation.",
    "settings.original.label": "View original text",
    "settings.original.hint": "Show original lore titles and text in WorldInfo Info instead of saved translations. Does not change the Lorebook Library.",
    "settings.library.label": "Link Lorebook Library",
    "settings.library.hint": "When available, open the clicked injected lore in the independent Lorebook Library. Otherwise use the existing reader.",
    "panel.tokens.label": "Injected lore total",
    "panel.tokens.value": "~{0} tokens",
    "panel.tokens.total": "Total {0}",
    "toast.title": "WorldInfo Info (Sloth)",
    "nav.unexpected": "Could not open the lore entry.",
    "logic.AND_ANY": "AND ANY",
    "logic.AND_ALL": "AND ALL",
    "logic.NOT_ANY": "NOT ANY",
    "logic.NOT_ALL": "NOT ALL",
    "nav.bookMissing": "Lorebook no longer exists",
    "nav.entryMissing": "Entry no longer exists",
    "nav.selectionChanged": "Lorebook selection changed",
    "nav.editorTimeout": "World Info editor did not finish loading",
    "nav.controlMissing": "Entry control unavailable",
    "nav.contentMissing": "Entry content field unavailable",
    "nav.entryUnavailable": "Entry is unavailable in the editor",
    "panel.tokens.calculating": "Counting…",
    "panel.tokens.waiting": "Available after generation",
    "panel.tokens.ready": "Open list to calculate",
    "panel.tokens.unavailable": "Token count unavailable",
    "settings.topbar.label": "Show book button in Chat Top Bar",
    "settings.drag.label": "Allow dragging the book button",
    "settings.drag.hint": "Allow the book button to be moved to another location.",
    "settings.reset.label": "Reset book button position",
    "settings.reset.hint": "Move the book button back to its default position.",
    "panel.none": "No injected lore entries",
    "panel.waiting": "Checking the prompt…",
    "panel.hidden": "(hidden entries)",
    "panel.ungrouped": "Lore entries",
    "panel.dock.title": "WorldInfo Info",
    "panel.dock.entries": "{0} entries",
    "panel.dock.messages": "Chat messages",
    "entry.note": "Author’s Note",
    "entry.sticky": "Sticky for {0} more rounds",
    "entry.message.one": "Message #{0}",
    "entry.message.range": "Messages #{0}–{1}",
    "entry.message.count": "{0} msgs",
    "reader.dialog": "Lore entry",
    "reader.close": "Close",
    "reader.body": "Lore text (read-only)",
    "reader.loading": "Loading lore…",
    "reader.mode.label": "Configured",
    "reader.mode.constant": "Always active",
    "reader.mode.normal": "Keyword",
    "reader.mode.vectorized": "Vectorized",
    "reader.reason.label": "Activated by",
    "reader.reason.unknown": "Reason not recorded",
    "reader.reason.keyword": "Keyword match",
    "reader.reason.vector": "Vector search",
    "reader.reason.constant": "Always active",
    "reader.reason.jev": "Jev memory recall",
    "reader.partial": "Partial injection",
    "reader.full": "Full entry",
    "reader.injected": "Injected text",
    "reader.library": "Open this entry in Lorebook Manager’s standalone library",
    "reader.reason.sticky": "Sticky continuation",
    "reader.reason.external": "External activation",
    "reader.reason.decorator": "@@activate directive",
    "reader.reason.secondary": "Secondary condition",
    "reader.route.outlet": "Via outlet",
    "command.triggered.returns": "last displayed lore entries as JSON",
    "command.triggered.help": "Return the lore entries shown for the last visible generation. Usage: /wi-triggered",
    "command.reset.returns": "resets the book button position",
    "command.reset.help": "Reset the book button to its default position. Usage: /wi-position-reset",
    "command.reset.done": "Book button position reset.",
    "command.report.returns": "opens a lore keyword report",
    "command.report.help": "Show which keywords activated lore entries, including recursion loops. Usage: /wi-report",
    "command.report.done": "Lore keyword report opened.",
    "report.title": "Lore keyword report",
    "report.summary": "Injected lore entries: {0} · Keyword types: {1}",
    "report.empty": "No activation records available for the last generation.",
    "report.truncated": "This saved report was shortened to fit the storage limit. Generate a reply for a full current report.",
    "report.incomplete": "Activation capture was incomplete. The previous saved report was retained.",
    "report.loopSummary": "Loop {0}: {1} entries",
    "report.loopTitle": "Loop {0}",
    "report.frequency": "Keyword frequency",
    "report.keyword": "Keyword",
    "report.hits": "Occurrences",
    "report.entries": "Entries",
    "report.entryCount": "{0} entries",
    "report.noKeyword": "(no recorded keyword)",
    "report.forceActivated": "(force activated)",
    "settings.insight.label": "View Lore Insight",
    "settings.insight.hint": "Inspect the latest RP lore and token estimates.",
    "insight.title": "Lore Insight",
    "insight.waiting": "Checking the actual request…",
    "insight.empty": "No captured RP data in this chat. Generate a reply first.",
    "insight.note": "Only verified lorebook insertions count in the book list and token estimates. Open the folded omitted or unverified sections for details. Matching text alone does not prove insertion. Tap an underlined term for its meaning. Token counts are estimates.",
    "insight.activated": "Activated (visible)",
    "insight.matched": "Verified injected lore",
    "insight.unresolved": "Insertion unverified",
    "insight.total": "Verified lore token estimate",
    "insight.share": "Verified lore share of input",
    "insight.unmeasured": "Not measured",
    "insight.unmatched": "Original text not found",
    "insight.unknown": "Insufficient evidence",
    "insight.ambiguous": "Repeated or overlapping text",
    "insight.measure": "Calculate token estimates",
    "insight.counting": "Estimating tokens…",
    "insight.measured": "Token estimates calculated",
    "insight.books": "By lorebook",
    "insight.reasons": "By activation reason",
    "insight.entries": "Injected lore",
    "insight.visible": "Hidden lore excluded. Full-prompt ratio is not calculated.",
    "insight.limit": "Capture or detail limit reached. Values may be partial; unmeasured values are not zero.",
    "insight.multiple": "Multiple recorded reasons",
    "insight.source.assembled": "Evidence: assembled prompt",
    "insight.source.request": "Evidence: host request before sending",
    "insight.scopeChanged": "Tokenizer or generation context changed. Generate a new reply to measure.",
    "insight.help": "About these estimates",
    "insight.count": "{0} entries",
    "insight.noMatches": "No verified injected lore.",
    "insight.retry": "Retry missing estimates",
    "insight.jev.source.all": "Jev full assessment",
    "insight.jev.source.native": "Native search candidate",
    "insight.jev.source.adaptive-durable": "Durable-memory cue",
    "insight.jev.source.adaptive-concise": "Short-memory cue",
    "insight.jev.source.adaptive-role": "Memory-role cue",
    "insight.jev.source.adaptive-anchors": "Title/key cues",
    "insight.jev.source.adaptive-recent": "Recent source cue",
    "insight.jev.score": "Selection score {0}",
    "insight.evidence.summary": "Omitted: {0} · Unverified: {1}",
    "insight.evidence.verified": "Insertion confirmed",
    "insight.evidence.textOnly": "Matching text only",
    "insight.evidence.variable": "Variable reference confirmed",
    "insight.explain.evidence.variable": "The outlet value was used to set a variable. Direct insertion of its body into the request remains unverified.",
    "panel.partial": "Only verified entries are shown. Further injections could not be confirmed.",
    "panel.noneVerified": "No verified injected lore",
    "insight.excluded": "Activated but not inserted",
    "insight.excluded.preset": "Disabled preset section",
    "insight.excluded.context": "Omitted during assembly",
    "insight.explain.evidence.verified": "This entry was traced to the actual pre-send request.",
    "insight.explain.evidence.textOnly": "The same text appears in the request, but its insertion source is unverified.",
    "insight.explain.unmatched": "The captured original text was not found in the request.",
    "insight.explain.unknown": "The available request evidence is insufficient to determine insertion.",
    "insight.explain.ambiguous": "Repeated or overlapping text prevents unique attribution.",
    "insight.explain.excluded.preset": "The preset's insertion section for this entry is disabled.",
    "insight.explain.excluded.context": "The observed insertion slot was omitted from the final prompt assembly.",
    "insight.explain.reason.constant": "The engine activated this entry through its always-active setting.",
    "insight.explain.reason.keyword": "A configured keyword matched the scan text.",
    "insight.explain.reason.vector": "The vector search returned this entry as a match.",
    "insight.explain.reason.jev": "Jev selected this memory for the current generation.",
    "insight.explain.reason.sticky": "A previously activated entry remains active for the configured rounds.",
    "insight.explain.reason.decorator": "The @@activate directive triggered this entry.",
    "insight.explain.reason.external": "An external extension or host event activated this entry.",
    "insight.explain.reason.unknown": "The engine did not record a specific activation reason.",
    "insight.explain.reason.multiple": "More than one activation reason was observed.",
    "insight.explain.outlet": "This lore uses an outlet macro as its insertion route.",
    "insight.explain.jev.source.all": "Jev assessed all eligible memories instead of narrowing them through search.",
    "insight.explain.jev.source.native": "The host's existing search included this memory among Jev's candidates.",
    "insight.explain.jev.source.adaptive-durable": "A recorded long-term memory cue included this candidate.",
    "insight.explain.jev.source.adaptive-concise": "The short-memory rule included this candidate for assessment.",
    "insight.explain.jev.source.adaptive-role": "The memory's recorded role metadata included this candidate.",
    "insight.explain.jev.source.adaptive-anchors": "Title or keyword cues from the recent conversation included this candidate.",
    "insight.explain.jev.source.adaptive-recent": "A recorded recent conversation source included this candidate.",
    "insight.explain.jev.score": "The inclusion score returned by Jev for this memory.",
    "insight.explain.jev.accepted": "The memory was selected within the configured lore token limit.",
    "insight.jev.accepted": "Budget accepted"
};
function wiT(key, ...values) {
    const source = WI_UI_EN[key] ?? key;
    const translated = stTranslate(source, 'worldInfoInfo.' + key) || source;
    return String(translated).replace(/\{(\d+)\}/g, (match, index) =>
        values[Number(index)] === undefined ? match : String(values[Number(index)]));
}

function slothToastTitle() {
    return '🦥 ' + wiT('toast.title');
}

// Keep internal errors out of user-facing toasts; expected failures retain
// their specific localization keys until the toast is displayed.
class WiNavigationError extends Error {
    constructor(key) {
        super(key);
        this.key = key;
    }
}

const STWII = (window.STWII ||= {});
let navigatingEntry = false;

async function openActiveEntry(world, uid) {
    if (navigatingEntry) return;
    navigatingEntry = true;
    try {
        const entryUid = Number(uid);
        if (!world_names.includes(world)) throw new WiNavigationError('nav.bookMissing');
        const data = await loadWorldInfo(world);
        if (!data?.entries?.[entryUid]) throw new WiNavigationError('nav.entryMissing');
        openWorldInfoEditor(world);
        const expected = String(world_names.indexOf(world));
        const select = document.querySelector('#world_editor_select');
        const pagination = $('#world_info_pagination');
        const list = document.querySelector('#world_popup_entries_list');
        const waitFor = async (predicate) => {
            for (let i = 0; i < 100; i++) {
                if (select?.value !== expected) throw new WiNavigationError('nav.selectionChanged');
                if (predicate()) return;
                await delay(50);
            }
            throw new WiNavigationError('nav.editorTimeout');
        };
        await waitFor(() => pagination.data('pagination')?.initialized &&
            list?.querySelectorAll('.world_entry').length === pagination.pagination('getCurrentPageData')?.length);
        const total = pagination.pagination('getTotalPage');
        for (let page = 1; page <= total; page++) {
            const entries = pagination.pagination('getCurrentPageData');
            if (entries.some(entry => Number(entry.uid) === entryUid)) {
                await waitFor(() => !!list?.querySelector(`.world_entry[uid="${entryUid}"]`));
                const target = list.querySelector(`.world_entry[uid="${entryUid}"]`);
                const control = target.querySelector('.inline-drawer-icon');
                if (!control) throw new WiNavigationError('nav.controlMissing');
                if (!target.querySelector('.inline-drawer-outlet')?.offsetParent) control.click();
                const content = target.querySelector('textarea[name="content"]');
                if (!content) throw new WiNavigationError('nav.contentMissing');
                target.scrollIntoView({ block: 'center' });
                content.focus();
                flashHighlight($(target));
                return;
            }
            if (page < total) {
                const next = pagination.pagination('getCurrentPageNum') + 1;
                pagination.pagination('go', next);
                await waitFor(() => pagination.pagination('getCurrentPageNum') === next &&
                    list?.querySelectorAll('.world_entry').length === pagination.pagination('getCurrentPageData').length);
            }
        }
        throw new WiNavigationError('nav.entryUnavailable');
    } catch (error) {
        if (!(error instanceof WiNavigationError)) {
            typeof slothDebug !== "undefined" && slothDebug.record('lore.open.failed', null, 'warning');
            console.warn('[WorldInfo Info] Could not open lore entry', error);
        }
        toastr.warning(wiT(error instanceof WiNavigationError ? error.key : 'nav.unexpected'), slothToastTitle());
    } finally {
        navigatingEntry = false;
    }
}
STWII.MAX_BUILD_LOGS = STWII.MAX_BUILD_LOGS ?? 2000;

function resetWiTriggerPosition(triggerEl = window.STWII?.trigger) {
    if (!extension_settings.worldInfoInfo) extension_settings.worldInfoInfo = {};
    delete extension_settings.worldInfoInfo.triggerPos;
    // Clear inline overrides -> back to CSS default (bottom-left)
    if (triggerEl) {
        triggerEl.style.left = '';
        triggerEl.style.top = '';
        triggerEl.style.right = '';
        triggerEl.style.bottom = '';
    }
    saveSettingsDebounced();
    requestAnimationFrame(() => STWII.repairPositions?.());
}
STWII.resetWiTriggerPosition = resetWiTriggerPosition;

function pushBounded(arr, item, max) {
    try {
        arr.push(item);
        if (arr.length > max) arr.splice(0, arr.length - max);
    } catch {}
}

const strategy = {
    constant: '🔵',
    normal: '🟢',
    vectorized: '🔗',
    jev: '🔮',
};
const getStrategy = (entry)=>{
    if (entry.stwiiJevRecall === true) return 'jev';
    if (entry.constant === true) {
        return 'constant';
    } else if (entry.vectorized === true) {
        return 'vectorized';
    } else {
        return 'normal';
    }
};


// Preserve the legacy in-memory translations for older Lorebook Manager
// versions. Newer versions use per-book files, read only by visible UI on demand.
function showOriginalLore() {
    return extension_settings.worldInfoInfo?.showOriginalLore === true;
}

function displayWiTitle(entry, snapshot = null) {
    const source = String(entry?.comment ?? '');
    const original = source.trim()
        || (Array.isArray(entry?.key) ? entry.key : entry?.keys ?? []).join(', ');
    if (showOriginalLore()) return original;
    return managerTranslatedTitle(entry, snapshot, extension_settings['simple-lorebook']) || original;
}

function renderListTitle(title, label) {
    // Only split a recognizable numbered date prefix. Keep the original title
    // intact for sorting, tooltips, desktop display and lore reading.
    const parts = /^(\s*\d+\s*[-–—]\s*\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?:\s*[-–—~〜]\s*(?:(?:\d{4}[-/.])?\d{1,2}[-/.])?\d{1,2})?)(\s*[|｜]\s*)(\S[\s\S]*)$/u.exec(label);
    if (!parts) {
        title.textContent = label;
        return;
    }
    for (const [className, text] of [
        ['stwii--title-meta', parts[1]],
        ['stwii--title-separator', parts[2]],
        ['stwii--title-name', parts[3]],
    ]) {
        const span = document.createElement('span');
        span.className = className;
        span.textContent = text;
        title.append(span);
    }
}

function displayWiBody(entry, snapshot = null) {
    const source = String(entry?.content ?? '');
    if (showOriginalLore()) return source;
    return managerTranslatedBody(entry, snapshot, extension_settings['simple-lorebook']) ?? source;
}

// Cherry&Solti RT stores read-only translation results in one file per lorebook.
// No writes to RT or world info, no persistent DOM observer and no polling.
const rtBookCache = new Map();
const RT_BOOK_CACHE_LIMIT = 8;
function rtSourceHash(text) {
    const value = String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    const fnv1a = (str, seed) => {
        let hash = seed >>> 0;
        for (let i = 0; i < str.length; i++) {
            const code = str.charCodeAt(i);
            hash = Math.imul(hash ^ (code & 0xff), 0x01000193) >>> 0;
            hash = Math.imul(hash ^ ((code >>> 8) & 0xff), 0x01000193) >>> 0;
        }
        return hash >>> 0;
    };
    const partA = fnv1a(value, 0x811c9dc5);
    const partB = fnv1a(value + '\u0001cslt', 0x9e3779b1);
    return partA.toString(16).padStart(8, '0') + partB.toString(16).padStart(8, '0');
}
async function rtTranslationsForWorld(world,signal) {
    if(signal?.aborted)return null;
    const rtSettings = extension_settings['lorebook-translator'];
    if (!rtSettings || !world) return null;
    const index = rtSettings.fileIndex?.[world];
    // RT may switch to legacy settings storage if file writes fail.
    if (rtSettings.storageMode === 'legacy') {
        return rtSettings.cache && typeof rtSettings.cache === 'object' ? rtSettings.cache : null;
    }

    if (index?.file) {
        // Accept only Cherry&Solti's generated hash filenames.
        const filename = String(index.file);
        if (!/^cslt_[0-9a-f]{16}\.json$/i.test(filename)) return null;
        const version = filename + ':' + String(index.updatedAt ?? '');
        const cached = rtBookCache.get(world);
        if (cached?.version === version) return cached.records;
        try {
            const headers = getContext?.()?.getRequestHeaders?.();
            const response = await fetch('/user/files/' + filename, {
                method: 'GET',
                credentials: 'same-origin',
                ...(headers ? { headers } : {}),
                cache: 'no-store',signal,
            });
            if (!response.ok || signal?.aborted) return null;
            const document = await response.json();
            if (signal?.aborted || document?.world !== world || !document.cache || typeof document.cache !== 'object') return null;
            const records = document.cache;
            // Cache only per lorebook, on demand. RT updates fileIndex.updatedAt when it saves.
            rtBookCache.delete(world);
            rtBookCache.set(world, { version, records });
            while (rtBookCache.size > RT_BOOK_CACHE_LIMIT) {
                rtBookCache.delete(rtBookCache.keys().next().value);
            }
            return records;
        } catch {
            // If RT's file is not readable, show the original rather than stale legacy data.
            return null;
        }
    }

    // Older RT versions store the data directly in extension settings.
    return rtSettings.cache && typeof rtSettings.cache === 'object' ? rtSettings.cache : null;
}
async function rtTranslatedBody(entry,signal) {
    const world = String(entry?.world ?? '');
    const uid = String(entry?.uid ?? '');
    const records = await rtTranslationsForWorld(world,signal);
    const record = records?.[world + '::' + uid];
    if (typeof record?.content !== 'string' || !record.content.trim() || record.truncated === true) return null;

    // RT saves src.c for the source body. Refuse stale translations after edits.
    const source = String(entry?.content ?? '');
    if (!source.trim() || !record.src?.c || rtSourceHash(source) !== record.src.c) return null;
    return record.content;
}


// Use SillyTavern's bundled markdown renderer for read-only lore previews.
// Render only when the viewer's content changes; never re-render the chat or book list.
const wiLoreMarkdown = new showdown.Converter({
    emoji: true,
    literalMidWordUnderscores: true,
    parseImgDimensions: true,
    tables: true,
    simpleLineBreaks: true,
    strikethrough: true,
    underline: true,
});
// Presentation-only normalization of decorative lore headings. Source and
// translated records are never rewritten; fenced code blocks are preserved.
function formatLoreReaderMarkdown(source) {
    const lines = String(source ?? '').split(/\r?\n/);
    let fenceChar = '', fenceLength = 0;
    for (let i = 0; i < lines.length; i++) {
        const fence = lines[i].match(/^ {0,3}(\x60{3,}|~{3,})/);
        if (fence) {
            if (!fenceChar) {
                fenceChar = fence[1][0];
                fenceLength = fence[1].length;
            } else if (fence[1][0] === fenceChar && fence[1].length >= fenceLength) {
                fenceChar = '';
                fenceLength = 0;
            }
            continue;
        }
        if (fenceChar) continue;
        const decorated = lines[i].match(/^ {0,3}={3,}[ \t]*(.+?)[ \t]*={3,}[ \t]*$/);
        if (decorated && decorated[1].trim()) {
            lines[i] = '### ' + decorated[1].trim();
            continue;
        }
        const bracketed = lines[i].match(/^ {0,3}\[([^\[\]\n]{3,100})\][ \t]*$/);
        if (bracketed && bracketed[1].trim()) {
            lines[i] = '#### ' + bracketed[1].trim();
        }
    }
    return lines.join('\n');
}
function renderLorePreview(target, source) {
    const content = String(source ?? '');
    try {
        target.innerHTML = DOMPurify.sanitize(wiLoreMarkdown.makeHtml(formatLoreReaderMarkdown(content)), {
            USE_PROFILES: { html: true },
            FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'input', 'select', 'button', 'textarea'],
            FORBID_ATTR: ['style'],
        });
    } catch (error) {
        // Even if the renderer is unavailable, keep a readable, safe fallback.
        target.textContent = content;
    }
}


// Match the *computed* typography of a real character message. Copying font
// styles to the dialog parent did not override .mes_text on the preview itself,
// and selectors scoped to #chat do not match a modal mounted under <html>.
// Do this only when opening the viewer; no polling or global observers.
function matchLoreReaderChatTypography(dialog, body) {
    const source = document.querySelector('#chat .mes.last_mes[is_user="false"]:not(.smallSysMes) .mes_text:not(:empty)')
        || document.querySelector('#chat .mes[is_user="false"]:not(.smallSysMes) .mes_text:not(:empty)')
        || document.querySelector('#chat .mes:not(.smallSysMes) .mes_text:not(:empty)');
    if (!source) return;
    // Gather comparisons before writing styles, avoiding interleaved
    // style recalculation/layout. Runs once per reader open, never in scans.
    const sourceStyle = getComputedStyle(source);
    const currentBodyStyle = getComputedStyle(body);
    const currentDialogStyle = getComputedStyle(dialog);
    const typography = [
        'font-family', 'font-size', 'font-weight', 'font-style',
        'font-stretch', 'font-variation-settings',
        'font-feature-settings', 'font-kerning', 'font-optical-sizing',
        'font-synthesis', 'line-height', 'letter-spacing', 'word-spacing',
        'text-shadow', 'text-rendering', '-webkit-font-smoothing',
    ];
    const bodyChanges = typography.map(property => ({
        property,
        value: sourceStyle.getPropertyValue(property),
        existing: currentBodyStyle.getPropertyValue(property),
    })).filter(({ value, existing }) => value && value.trim() !== existing.trim());
    // Title uses normal font weight by design; copy only shared font metrics.
    const titleChanges = ['font-family', 'font-size', 'line-height',
        'letter-spacing', 'word-spacing', 'text-shadow'].map(property => ({
        property,
        value: sourceStyle.getPropertyValue(property),
        existing: currentDialogStyle.getPropertyValue(property),
    })).filter(({ value, existing }) => value && value.trim() !== existing.trim());

    for (const { property, value } of bodyChanges) body.style.setProperty(property, value, 'important');
    for (const { property, value } of titleChanges) dialog.style.setProperty(property, value);
}


// Keep verification on the displayed snapshot, not in saved lore data.
const confirmedOutletEntries = new WeakSet();
const confirmedRenderedEntries = new WeakMap();
const displayedActivationEvents = new WeakMap();

// Explain the most recent confirmed activation using the already-captured
// compact /wi-report event. Do not rescan lore, query vectors, or parse logs
// when the reader opens. A missing event is not evidence of vector activation.
function describeLoreActivation(entry) {
    const outletSuffix = confirmedOutletEntries.has(entry) ? ' · ' + wiT('reader.route.outlet') : '';
    // Jev evidence belongs to this displayed entry, not the saved constant flag.
    if (entry?.stwiiJevRecall === true) {
        let score;
        try{score=globalThis.STWII?.loreInsight?.selectionScoreFor(entry);}catch{}
        const value=Number.isFinite(score)?' · '+score.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3}):'';
        return '🔮 ' + wiT('reader.reason.jev') + value + outletSuffix;
    }
    const events = chat_metadata.stwiiLastReport?.added;
    const ev = displayedActivationEvents.has(entry) ? displayedActivationEvents.get(entry) :
        (Array.isArray(events) ? events.find(item =>
            item?.world === entry?.world && Number(item.uid) === Number(entry?.uid)) : null);
    const causes = [];
    if (ev) {
        const logic = String(ev.logic || '');
        const primary = typeof ev.primary === 'string' ? ev.primary.trim() : '';
        const secondary = Array.isArray(ev.secondary) ? ev.secondary.filter(x => typeof x === 'string' && x.trim()) : [];
        const hasKeywordEvidence = primary || ['AND_ANY', 'AND_ALL', 'NOT_ANY', 'NOT_ALL'].includes(logic);
        if (hasKeywordEvidence) {
            let cause = strategy.normal + ' ' + wiT('reader.reason.keyword');
            if (primary) cause += ' · ' + primary;
            if (secondary.length) cause += ' · ' + wiT('reader.reason.secondary') + ' · ' + secondary.join(', ');
            else if (logic === 'NOT_ANY' || logic === 'NOT_ALL') cause += ' · ' + wiT('logic.' + logic);
            causes.push(cause);
        }
        if (ev.vectorConfirmed === true) causes.push(strategy.vectorized + ' ' + wiT('reader.reason.vector'));
        if (logic === 'CONSTANT') causes.push(strategy.constant + ' ' + wiT('reader.reason.constant'));
        if (logic === 'STICKY') causes.push('📌 ' + wiT('reader.reason.sticky'));
        if (logic === 'DECORATOR') causes.push('🪄 ' + wiT('reader.reason.decorator'));
        if ((logic === 'FORCE_ACTIVATE' || logic === 'EXTERNAL') && ev.vectorConfirmed !== true) {
            causes.push('⚡ ' + wiT('reader.reason.external'));
        }
    }
    return (causes.length ? causes.join(' + ') : '❔ ' + wiT('reader.reason.unknown')) + outletSuffix;
}

// Evaluate the option and the bridge only on an actual entry click.
// No manager installed, option off, or navigation failure => original viewer.
let linkedLoreClickSerial = 0;
let linkedLoreController = null;
function abortLinkedLoreOpen(){
    linkedLoreController?.abort();
    linkedLoreController=null;
}
async function showInjectedLore(entry) {
    abortLinkedLoreOpen();
    const serial = ++linkedLoreClickSerial;
    const enabled = extension_settings.worldInfoInfo?.linkLoreLibrary === true;
    const bridge = window.__slbLoreLibraryBridge;
    if (!enabled || bridge?.apiVersion !== 1 || typeof bridge.openEntry !== 'function') {
        void showLoreViewer(entry);
        return;
    }
    const controller=new AbortController();
    linkedLoreController=controller;
    const opened = await tryOpenInLoreLibrary(entry, true, bridge, controller.signal);
    if (linkedLoreController===controller)linkedLoreController=null;
    if (controller.signal.aborted || serial !== linkedLoreClickSerial) return;
    if (opened) closeLoreViewer();
    else void showLoreViewer(entry);
}

let currentLoreViewer=null;
function closeLoreViewer() {
    const viewer=currentLoreViewer;
    if (!viewer) return;
    currentLoreViewer=null;
    viewer.controller?.abort();
    document.removeEventListener('keydown',viewer.onKeydown);
    viewer.releaseLayout?.();
    viewer.overlay.close();
    viewer.overlay.remove();
    viewer.previousFocus?.focus?.();
}
function addReaderSwitch(activation, body, injected) {
    const reason=document.createElement('span');
    const partial=document.createElement('span');
    partial.textContent='· '+wiT('reader.partial');
    reason.append(activation.textContent+' ',partial);
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.className='stwii--reader-switch';
    toggle.textContent=wiT('reader.injected');
    activation.classList.add('stwii--reader-partial');
    activation.replaceChildren(reason,toggle);
    let excerpt, fullTop=0, excerptTop=0;
    toggle.addEventListener('click',()=>{
        if (!excerpt) {
            // The existing translation handlers only ever write to the full body.
            excerpt=body.cloneNode(false);
            excerpt.setAttribute('aria-label',wiT('reader.injected'));
            renderLorePreview(excerpt,injected);
        }
        if (body.isConnected) {
            fullTop=body.scrollTop;
            body.replaceWith(excerpt);
            excerpt.scrollTop=excerptTop;
            toggle.textContent=wiT('reader.full');
        } else {
            excerptTop=excerpt.scrollTop;
            excerpt.replaceWith(body);
            body.scrollTop=fullTop;
            toggle.textContent=wiT('reader.injected');
        }
    });
}
async function showLoreViewer(entry) {
    closeLoreViewer();
    const overlay=document.createElement('dialog');
    overlay.className='stwii--reader-overlay';
    const dialog=document.createElement('section');
    dialog.className='stwii--reader-dialog';
    dialog.setAttribute('role','dialog');
    dialog.setAttribute('aria-modal','true');
    dialog.setAttribute('aria-label',wiT('reader.dialog'));
    const header=document.createElement('div');
    header.className='stwii--reader-header';
    const title=document.createElement('div');
    title.className='stwii--reader-title';
    // Do not paint the original title while a saved translation is being read.
    if (showOriginalLore() || !(extension_settings['simple-lorebook'] || window.__slbLoreManagerActive)) {
        title.textContent=displayWiTitle(entry);
    }
    const close=document.createElement('button');
    close.type='button';
    close.className='stwii--reader-close';
    close.setAttribute('aria-label',wiT('reader.close'));
    close.textContent='×';
    const activation=document.createElement('div');
    activation.className='stwii--reader-activation';
    // Reserve the final metadata line before the modal is measured/positioned.
    activation.textContent=describeLoreActivation(entry);
    const body=document.createElement('div');
    // Reuse the same Markdown typography and theme rules as chat messages.
    body.className='stwii--reader-body mes_text';
    body.setAttribute('role','document');
    body.setAttribute('aria-label',wiT('reader.body'));
    body.tabIndex=0;
    body.textContent=wiT('reader.loading');
    header.append(title,close);
    dialog.append(header,activation,body);
    overlay.append(dialog);
    const previousFocus=document.activeElement;

    // Native modal top layer, with the same chat-relative layout as Insight.
    // Ignore legacy saved reader coordinates; every new reader is centered.
    const viewer = { overlay, previousFocus, onKeydown: null, releaseLayout: null, controller:new AbortController() };
    const bridge=window.__slbLoreLibraryBridge;
    if (bridge?.apiVersion===1 && typeof bridge.openEntry==='function' && entry.world && /^\d+$/.test(String(entry.uid))) {
        const library=document.createElement('button');
        library.type='button';
        library.className='stwii--reader-library';
        library.title=wiT('reader.library');
        library.setAttribute('aria-label',library.title);
        const icon=document.createElement('i');
        icon.className='fa-solid fa-book-open';
        icon.setAttribute('aria-hidden','true');
        library.append(icon);
        library.addEventListener('click',async()=>{
            if (library.disabled) return;
            library.disabled=true;
            const {signal}=viewer.controller;
            const opened=await tryOpenInLoreLibrary(entry,true,window.__slbLoreLibraryBridge,signal);
            if (signal.aborted || currentLoreViewer!==viewer) return;
            if (opened) closeLoreViewer();
            else library.disabled=false;
        });
        close.before(library);
    }
    const injected=entry.stwiiExcerptSource && confirmedRenderedEntries.get(entry);
    if (injected) addReaderSwitch(activation,body,injected);

    const onKeydown=(event)=>{
        if (event.key==='Escape') {event.preventDefault();closeLoreViewer();}
        if (event.key==='Tab' && !dialog.contains(document.activeElement)) {
            event.preventDefault();close.focus();
        }
    };
    viewer.onKeydown = onKeydown;
    currentLoreViewer = viewer;
    close.addEventListener('click',closeLoreViewer);
    overlay.addEventListener('click',event=>{if(event.target===overlay)closeLoreViewer();});
    overlay.addEventListener('cancel',event=>{event.preventDefault();closeLoreViewer();});
    document.body.append(overlay);
    viewer.releaseLayout = mountChatPopupLayout(overlay);
    overlay.showModal();
    matchLoreReaderChatTypography(dialog, body);
    document.addEventListener('keydown',onKeydown);
    close.focus();
    try {
        // One on-demand, read-only request for this book's current translation
        // snapshot; start beside the existing WorldInfo read, never at startup,
        // or while scanning prompts.
        const readSignal=currentLoreViewer?.controller?.signal;
        const originalOnly = showOriginalLore();
        const hasManager = !originalOnly && Boolean(extension_settings['simple-lorebook'] || window.__slbLoreManagerActive);
        const [data, translationFile] = await Promise.all([
            entry.stwiiExcerptSource ? null : loadWorldInfo(entry.world),
            hasManager
                ? readManagerTranslationBook(entry.world, (url, options) => fetch(url, {...options,signal:readSignal}),
                    getContext?.()?.getRequestHeaders?.())
                : Promise.resolve(null),
        ]);
        if (currentLoreViewer?.overlay!==overlay) return;
        const current=data?.entries?.[Number(entry.uid)];
        const full=entry.stwiiExcerptSource ? {...entry,content:entry.stwiiExcerptSource}
            : current ? {...current,world:entry.world,uid:entry.uid} : entry;
        const label=displayWiTitle(full, translationFile);
        if (title.textContent !== label) title.textContent=label;
        const source=String(full?.content ?? '');
        const managerText=displayWiBody(full, translationFile);
        renderLorePreview(body,managerText);
        // Prefer an existing, current Lorebook Manager translation. RT supplies
        // the body only when the manager has no usable translated body.
        if (!originalOnly && managerText === source) {
            const rtText = await rtTranslatedBody(full,readSignal);
            if (currentLoreViewer?.overlay !== overlay) return;
            if (typeof rtText === 'string') renderLorePreview(body,rtText);
        }
    } catch {
        if (currentLoreViewer?.overlay!==overlay) return;
        const label=displayWiTitle(entry);
        if (title.textContent !== label) title.textContent=label;
        renderLorePreview(body,String(entry.stwiiExcerptSource ?? entry?.content ?? ''));
    }
}

// SillyTavern emits activated scan candidates before final prompt assembly.
// Compare the post-regex content with the generation request; unreferenced outlets must not appear.
function promptTextParts(value) {
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.flatMap(promptTextParts);
    if (!value || typeof value !== 'object') return [];
    if (value.content !== undefined) return promptTextParts(value.content);
    if (typeof value.text === 'string') return [value.text];
    if (value.prompt !== undefined) return promptTextParts(value.prompt);
    if (value.input !== undefined) return promptTextParts(value.input);
    if (value.messages !== undefined) return promptTextParts(value.messages);
    if (value.chat !== undefined) return promptTextParts(value.chat);
    if (value.parts !== undefined) return promptTextParts(value.parts);
    return [];
}
function captureWiCandidates(entryList,generationData,capture){
    if(!capture)return;
    const prompt=generationData?.prompt??generationData?.input;
    capture.setPrompt(Array.isArray(prompt)?requestTextParts(prompt):promptTextParts(prompt),null);
    for(const entry of capture.boundedEntries(entryList)){
        if(capture.full)break;
        // The scan event exposes stored text. Native assembly establishes
        // the rendered text without running Regex or macros again.
        capture.add(entry,entry.content,entry.position===world_info_position.outlet,true);
    }
    capture.seal(entryList);
}

// The badge, reader list, slash command, report and Insight all consume the
// same verified request rows. Activation flags and arbitrary text hits are
// never admission evidence.
function applyConfirmedWiEntries(capture,verifiedRows=verifiedInsightRows(capture)){
    return verifiedRows.map(row=>{
        const entry=row.entry;
        confirmedRenderedEntries.set(entry,row.text);
        if(row.outlet)confirmedOutletEntries.add(entry);
        return entry;
    });
}

// Only the boundary sentences are displayed. Avoid materializing every sentence
// in a potentially very long chat range. Keep the same Intl.Segmenter boundaries.
function messageRangeSentences(segmenter, text) {
    const segments = segmenter.segment(text);
    const first = segments.containing(0);
    const last = segments.containing(text.length - 1);
    return {
        first: first?.segment.trim(),
        last: first && last && first.index !== last.index ? last.segment.trim() : null,
    };
}

let generationType;

const init = ()=>{
    if (window.STWII?.initialized) return;
    STWII.initialized = true;
    // Preserve legacy chat metadata without adding further raw logs.
    const trigger = document.createElement('div'); {
        trigger.classList.add('stwii--trigger');
        trigger.classList.add('fa-solid', 'fa-fw', 'fa-book-atlas');
        trigger.setAttribute('data-stwii--badge-count', '0');
        trigger.title = wiT('trigger.tooltip');
        trigger.draggable = false;
        trigger.tabIndex = 0;
        trigger.setAttribute('role','button');
        trigger.setAttribute('aria-label',wiT('trigger.tooltip'));
        trigger.addEventListener('keydown',event=>{
            if(event.key==='Enter'||event.key===' '){event.preventDefault();trigger.click();}
        });
        // Disable native mobile browser dragging without touching the optional
        // extension-controlled drag mode or introducing an observer.
        trigger.addEventListener('dragstart', event => event.preventDefault());
        trigger.addEventListener('click', ()=>{
            const opened = panel.classList.toggle('stwii--isActive');
            if (opened) setConfigPanelOpen(false);
            // The latest scan is already captured; build the detail DOM only
            // when it is opened. Title reads never gate positioning.
            if (!opened) releaseListTitleSession();
            else if (!panelNeedsRender) refreshListTitles();
            if (opened && panelNeedsRender) updatePanel(currentEntryList);
            requestAnimationFrame(ensurePanelsVisible);
            if (opened) scheduleTokenSummary();
        });
        trigger.addEventListener('contextmenu', (evt)=>{
            evt.preventDefault();
            clearTimeout(longPressTimer);
            if (Date.now() - lastLongPressMenuAt < 900) return;
            if (setConfigPanelOpen(!configPanel.classList.contains('stwii--isActive'))) {
                panel.classList.remove('stwii--isActive');
                releaseListTitleSession();
            }
            requestAnimationFrame(ensurePanelsVisible);
        });
        document.body.append(trigger);
    }
    const panel = document.createElement('div'); {
        panel.classList.add('stwii--panel', 'stwii--list-panel');
        panel.textContent = '?';
        document.body.append(panel);
    }
    let bookDockRow, dragRow;
    const configPanel = document.createElement('div'); {
        configPanel.classList.add('stwii--panel', 'stwii--config-panel');
        const heading = document.createElement('div');
        heading.className = 'stwii--config-heading';
        heading.textContent = wiT('settings.title');
        configPanel.append(heading);
        // Decoration only; keep the native checkbox and all existing settings handlers.
        function decorateSetting(row, icon) {
            const decoration = document.createElement('i');
            decoration.className = 'fa-solid fa-fw ' + icon;
            decoration.setAttribute('aria-hidden', 'true');
            const checkbox = row.querySelector('input[type="checkbox"]');
            checkbox.setAttribute('role', 'switch');
            row.prepend(decoration);
        }
        const rowGroup = document.createElement('label'); {
            rowGroup.classList.add('stwii--configRow');
            rowGroup.title = wiT('settings.group.hint');
            const cb = document.createElement('input'); {
                cb.type = 'checkbox';
                cb.checked = extension_settings.worldInfoInfo?.group ?? true;
                cb.addEventListener('click', ()=>{
                    if (!extension_settings.worldInfoInfo) {
                        extension_settings.worldInfoInfo = {};
                    }
                    extension_settings.worldInfoInfo.group = cb.checked;
                    updatePanel(currentEntryList);
                    saveSettingsDebounced();
                });
                rowGroup.append(cb);
            }
            const lbl = document.createElement('div'); {
                lbl.textContent = wiT('settings.group.label');
                rowGroup.append(lbl);
            }
            decorateSetting(rowGroup, 'fa-book');
            configPanel.append(rowGroup);
        }
        const orderRow = document.createElement('label'); {
            orderRow.classList.add('stwii--configRow');
            orderRow.title = wiT('settings.order.hint');
            const cb = document.createElement('input'); {
                cb.type = 'checkbox';
                cb.checked = extension_settings.worldInfoInfo?.order ?? true;
                cb.addEventListener('click', ()=>{
                    if (!extension_settings.worldInfoInfo) {
                        extension_settings.worldInfoInfo = {};
                    }
                    extension_settings.worldInfoInfo.order = cb.checked;
                    updatePanel(currentEntryList);
                    saveSettingsDebounced();
                });
                orderRow.append(cb);
            }
            const lbl = document.createElement('div'); {
                lbl.textContent = wiT('settings.order.label');
                orderRow.append(lbl);
            }
            decorateSetting(orderRow, 'fa-list-ol');
            configPanel.append(orderRow);
        }
        const mesRow = document.createElement('label'); {
            mesRow.classList.add('stwii--configRow');
            mesRow.title = wiT('settings.messages.hint');
            const cb = document.createElement('input'); {
                cb.type = 'checkbox';
                cb.checked = extension_settings.worldInfoInfo?.mes ?? true;
                cb.addEventListener('click', ()=>{
                    if (!extension_settings.worldInfoInfo) {
                        extension_settings.worldInfoInfo = {};
                    }
                    extension_settings.worldInfoInfo.mes = cb.checked;
                    updatePanel(currentEntryList);
                    saveSettingsDebounced();
                });
                mesRow.append(cb);
            }
            const lbl = document.createElement('div'); {
                lbl.textContent = wiT('settings.messages.label');
                mesRow.append(lbl);
            }
            decorateSetting(mesRow, 'fa-comments');
            configPanel.append(mesRow);
        }
        // Opt-in token total. OFF by default, no tokenizer work at boot or
        // during generation; only an opened list can start a single count.
        const tokenRow = document.createElement('label'); {
            tokenRow.classList.add('stwii--configRow');
            tokenRow.title = wiT('settings.tokens.hint');
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = extension_settings.worldInfoInfo?.showTokenTotal ?? false;
            cb.addEventListener('change', () => {
                if (!extension_settings.worldInfoInfo) extension_settings.worldInfoInfo = {};
                extension_settings.worldInfoInfo.showTokenTotal = cb.checked;
                syncTokenFooter();
                if (cb.checked) scheduleTokenSummary();
                saveSettingsDebounced();
                requestAnimationFrame(ensurePanelsVisible);
            });
            const lbl = document.createElement('div');
            lbl.textContent = wiT('settings.tokens.label');
            tokenRow.append(cb, lbl);
            decorateSetting(tokenRow, 'fa-calculator');
            configPanel.append(tokenRow);
        }
        // Display preference only. Reuse the existing list, never rescan lore.
        const originalRow = document.createElement('label'); {
            originalRow.classList.add('stwii--configRow');
            originalRow.title = wiT('settings.original.hint');
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = showOriginalLore();
            cb.addEventListener('change', () => {
                if (!extension_settings.worldInfoInfo) extension_settings.worldInfoInfo = {};
                extension_settings.worldInfoInfo.showOriginalLore = cb.checked;
                if (currentEntryList.length) updatePanel(currentEntryList);
                saveSettingsDebounced();
                requestAnimationFrame(ensurePanelsVisible);
            });
            const lbl = document.createElement('div');
            lbl.textContent = wiT('settings.original.label');
            originalRow.append(cb, lbl);
            decorateSetting(originalRow, 'fa-language');
            configPanel.append(originalRow);
        }
        // Optional bridge to Lorebook Manager's standalone library. Disabled
        // unless explicitly selected; never starts a manager or AI task.
        const libraryRow = document.createElement('label'); {
            libraryRow.classList.add('stwii--configRow');
            libraryRow.title = wiT('settings.library.hint');
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = extension_settings.worldInfoInfo?.linkLoreLibrary === true;
            cb.addEventListener('change', () => {
                if (!extension_settings.worldInfoInfo) extension_settings.worldInfoInfo = {};
                extension_settings.worldInfoInfo.linkLoreLibrary = cb.checked;
                saveSettingsDebounced();
            });
            const lbl = document.createElement('div');
            lbl.textContent = wiT('settings.library.label');
            libraryRow.append(cb, lbl);
            decorateSetting(libraryRow, 'fa-book-open');
            configPanel.append(libraryRow);
        }
        // Only offer the dock control when the optional host bar actually exists.
        bookDockRow = document.createElement('label'); {
            bookDockRow.classList.add('stwii--configRow');
            bookDockRow.hidden = true;
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = extension_settings.worldInfoInfo?.dockBookInTopBar === true;
            cb.addEventListener('change',()=>{
                if(!extension_settings.worldInfoInfo)extension_settings.worldInfoInfo={};
                extension_settings.worldInfoInfo.dockBookInTopBar=cb.checked;
                saveSettingsDebounced();
                setConfigPanelOpen(false);
                syncBookDock();
            });
            const lbl=document.createElement('div');
            lbl.textContent=wiT('settings.topbar.label');
            bookDockRow.append(cb,lbl);
            decorateSetting(bookDockRow,'fa-window-maximize');
            configPanel.append(bookDockRow);
        }
        // Drag-to-move toggle
        dragRow = document.createElement('label'); {
            dragRow.classList.add('stwii--configRow');
            dragRow.title = wiT('settings.drag.hint');
            const cb = document.createElement('input'); {
                cb.type = 'checkbox';
                cb.checked = extension_settings.worldInfoInfo?.drag ?? false;
                cb.addEventListener('click', ()=>{
                    if (!extension_settings.worldInfoInfo) extension_settings.worldInfoInfo = {};
                    const wasEnabled = !!extension_settings.worldInfoInfo.drag;
                    extension_settings.worldInfoInfo.drag = cb.checked;

                    // If enabling for the first time and no saved position, convert current visual spot
                    const hasSaved = !!extension_settings.worldInfoInfo.triggerPos;
                    if (cb.checked && !wasEnabled && !hasSaved && trigger.parentElement?.id !== 'extensionTopBar') {
                        materializeDefaultPosition();
                    }
                    saveSettingsDebounced();
                });
                dragRow.append(cb);
            }
            const lbl = document.createElement('div'); {
                lbl.textContent = wiT('settings.drag.label');
                dragRow.append(lbl);
            }
            decorateSetting(dragRow, 'fa-arrows-up-down-left-right');
            configPanel.append(dragRow);
        }
        // Replace the settings action; retain the recovery slash command.
        const insightButton = document.createElement('button');
        insightButton.type = 'button';
        insightButton.className = 'menu_button stwii--insight-button';
        insightButton.title = wiT('settings.insight.hint');
        const insightIcon = document.createElement('i');
        insightIcon.className = 'fa-solid fa-chart-simple';
        insightIcon.setAttribute('aria-hidden','true');
        const insightLabel = document.createElement('span');
        insightLabel.textContent = wiT('settings.insight.label');
        insightButton.append(insightIcon, insightLabel);
        insightButton.addEventListener('click', () => {
            setConfigPanelOpen(false);
            STWII.loreInsight?.open();
        });
        configPanel.append(insightButton);
        const guide = document.createElement('button');
        guide.type = 'button';
        guide.className = 'menu_button stwii--insight-button';
        guide.innerHTML = '<i class="fa-solid fa-circle-question" aria-hidden="true"></i>';
        guide.append(/^ko/i.test(getContext().getCurrentLocale?.()) ? '사용 안내' : 'User guide');
        guide.onclick = () => {
            setConfigPanelOpen(false);
            return openQuickGuide();
        };
        configPanel.append(guide);
        typeof mountSlothDebugPanel !== "undefined" && mountSlothDebugPanel(configPanel, slothDebug, {getPopup:()=>({Popup,POPUP_TYPE}),beforeOpen:()=>setConfigPanelOpen(false)});
        document.body.append(configPanel);
        STWII.trigger = trigger; STWII.panel = panel; STWII.configPanel = configPanel;
    }

    // Listen for outside taps only for the lifetime of the open settings menu.
    // Do not consume the underlying interaction or interfere with the list.
    function onConfigOutsidePointer(event) {
        if (configPanel.contains(event.target) || trigger.contains(event.target)) return;
        setConfigPanelOpen(false);
    }
    function setConfigPanelOpen(open) {
        const active = configPanel.classList.contains('stwii--isActive');
        if (open === active) return active;
        if (open) {
            configPanel.classList.add('stwii--isActive');
            document.addEventListener('pointerdown', onConfigOutsidePointer, true);
        } else {
            configPanel.classList.remove('stwii--isActive');
            document.removeEventListener('pointerdown', onConfigOutsidePointer, true);
        }
        return open;
    }

    // Apply saved position if present
    {
        const savedPos = extension_settings.worldInfoInfo?.triggerPos;
        if (savedPos && Number.isFinite(savedPos.left) && Number.isFinite(savedPos.top)) {
            trigger.style.left = savedPos.left + 'px';
            trigger.style.top = savedPos.top + 'px';
            trigger.style.right = 'auto';
            trigger.style.bottom = 'auto';
        }
    }

    // One positioning coordinate system for the compact book button and both
    // popup panels. Konggomul's visualViewport bounds are used only on open,
    // on drag, and for viewport changes; there is no polling or DOM observer.
    function getVisibleBounds() {
        const vv = window.visualViewport;
        const left = Number(vv?.offsetLeft) || 0;
        const top = Number(vv?.offsetTop) || 0;
        const width = Math.max(1, Number(vv?.width) || window.innerWidth || 1);
        const height = Math.max(1, Number(vv?.height) || window.innerHeight || 1);
        return { left, top, width, height, right: left + width, bottom: top + height };
    }

    function clamp(val, min, max) {
        return Math.min(Math.max(Number.isFinite(val) ? val : min, min), Math.max(min, max));
    }

    function setTriggerPosition(left, top) {
        trigger.style.left = left + 'px';
        trigger.style.top = top + 'px';
        trigger.style.right = 'auto';
        trigger.style.bottom = 'auto';
    }

    function keepTriggerVisible() {
        if (trigger.parentElement?.id === 'extensionTopBar') return;
        const bounds = getVisibleBounds();
        const stored = extension_settings.worldInfoInfo?.triggerPos;
        const hasStored = Number.isFinite(stored?.left) && Number.isFinite(stored?.top);
        if (!hasStored) {
            // Always calculate from the CSS default; do not keep a temporary
            // keyboard-induced displacement after the keyboard closes.
            trigger.style.left = '';
            trigger.style.top = '';
            trigger.style.right = '';
            trigger.style.bottom = '';
        }
        const rect = trigger.getBoundingClientRect();
        const baseLeft = hasStored ? stored.left : rect.left;
        const baseTop = hasStored ? stored.top : rect.top;
        const margin = 4;
        const left = clamp(baseLeft, bounds.left + margin, bounds.right - rect.width - margin);
        const top = clamp(baseTop, bounds.top + margin, bounds.bottom - rect.height - margin);
        if (hasStored || Math.abs(left - rect.left) > 0.5 || Math.abs(top - rect.top) > 0.5) {
            setTriggerPosition(left, top);
        }
        // Viewport changes must not rewrite the user's saved coordinates.
    }

    function placePanelNearTrigger(el) {
        const isList = el === panel;
        // Docked lore uses the host chat layout, not floating coordinates.
        if (isList && trigger.parentElement?.id === 'extensionTopBar') return;
        const bounds = getVisibleBounds();
        const margin = 3;
        const maxWidth = Math.max(1, Math.min(isList ? 245 : 240, isList ? bounds.width : bounds.width * 0.8, bounds.width - 2 * margin));
        const maxHeight = Math.max(1, Math.min(isList ? 280 : bounds.height * 0.7, bounds.height - 2 * margin));
        el.style.setProperty('max-width', maxWidth + 'px', 'important');
        el.style.setProperty('max-height', maxHeight + 'px', 'important');
        const tr = trigger.getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        const pw = rect.width;
        const ph = rect.height;

        if (trigger.parentElement?.id === 'extensionTopBar') {
            const x=clamp(tr.right-pw,bounds.left+margin,bounds.right-pw-margin);
            const below=tr.bottom+margin,above=tr.top-ph-margin;
            const y=below+ph<=bounds.bottom-margin?below:above>=bounds.top+margin?above:
                clamp(below,bounds.top+margin,bounds.bottom-ph-margin);
            el.style.position='fixed';
            el.style.left=x+'px';
            el.style.top=y+'px';
            el.style.right='auto';
            el.style.bottom='auto';
            return;
        }
        // Prefer the side of the button with room. Keep the entire panel in
        // the visible mobile viewport (including after keyboard / rotation).
        const right = tr.right + margin;
        const left = tr.left - pw - margin;
        const x = right + pw <= bounds.right - margin ? right
            : left >= bounds.left + margin ? left
            : clamp(right, bounds.left + margin, bounds.right - pw - margin);

        // Align both the lore list and the settings menu to the book's top.
        // Clamp only when the complete panel would leave the visible viewport.
        const y = clamp(tr.top, bounds.top + margin, bounds.bottom - ph - margin);

        el.style.position = 'fixed';
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        el.style.right = 'auto';
        el.style.bottom = 'auto';
    }

    function ensurePanelsVisible() {
        keepTriggerVisible();
        if (panel.classList.contains('stwii--isActive')) placePanelNearTrigger(panel);
        if (configPanel.classList.contains('stwii--isActive')) placePanelNearTrigger(configPanel);
    }
    STWII.repairPositions = ensurePanelsVisible;

    function materializeDefaultPosition() {
        // Convert current visual placement (bottom/left CSS) to top/left pixels
        const rect = trigger.getBoundingClientRect();
        const left = rect.left;
        const top = rect.top;
        trigger.style.left = left + 'px';
        trigger.style.top = top + 'px';
        trigger.style.right = 'auto';
        trigger.style.bottom = 'auto';
        if (!extension_settings.worldInfoInfo) extension_settings.worldInfoInfo = {};
        extension_settings.worldInfoInfo.triggerPos = { left, top };
    }

    let dragging = false;
    let gesturePointerId = null;
    const touchDragThreshold = 12;
    let dragStartX = 0, dragStartY = 0;
    let baseLeft = 0, baseTop = 0;
    let movedEnough = false;
    let suppressNextClick = false;
    let clickSuppressionTimer = null;
    let longPressTimer = null;
    let longPressPointerId = null;
    let longPressStartX = 0;
    let longPressStartY = 0;
    let lastLongPressMenuAt = 0;

    function suppressGestureClick(duration) {
        clearTimeout(clickSuppressionTimer);
        suppressNextClick = true;
        clickSuppressionTimer = setTimeout(() => {
            clickSuppressionTimer = null;
            suppressNextClick = false;
        }, duration);
    }

    function clearLongPress() {
        clearTimeout(longPressTimer);
        longPressTimer = null;
        longPressPointerId = null;
    }
    function onLongPressPointerDown(e) {
        if (e.pointerType !== 'touch' || e.button !== 0) return;
        clearLongPress();
        longPressPointerId = e.pointerId;
        longPressStartX = e.clientX;
        longPressStartY = e.clientY;
        longPressTimer = setTimeout(() => {
            longPressTimer = null;
            lastLongPressMenuAt = Date.now();
            suppressGestureClick(850);
            // A stationary long press owns this gesture, even if the optional
            // button-drag setting is enabled. Finger jitter must not move it.
            dragging = false;
            movedEnough = false;
            trigger.style.touchAction = '';
            try { trigger.releasePointerCapture?.(longPressPointerId); } catch {}
            // A long press opens settings rather than also toggling the entry list.
            panel.classList.remove('stwii--isActive');
            releaseListTitleSession();
            setConfigPanelOpen(true);
            requestAnimationFrame(ensurePanelsVisible);
        }, 550);
    }
    function onLongPressPointerMove(e) {
        if (e.pointerId !== longPressPointerId) return;
        if (Math.abs(e.clientX - longPressStartX) > touchDragThreshold ||
            Math.abs(e.clientY - longPressStartY) > touchDragThreshold) clearLongPress();
    }

    function onPointerDown(e) {
        if (trigger.parentElement?.id === 'extensionTopBar' || !(extension_settings.worldInfoInfo?.drag)) return; // dragging disabled
        if (e.button !== 0 && e.pointerType !== 'touch') return; // left mouse or touch
        dragging = true;
        movedEnough = false;
        dragStartX = e.clientX;
        dragStartY = e.clientY;

        // compute current position
        const rect = trigger.getBoundingClientRect();
        baseLeft = rect.left;
        baseTop = rect.top;

        trigger.style.touchAction = 'none';
        try { trigger.setPointerCapture?.(e.pointerId); } catch {}
        e.preventDefault();
    }

    function onPointerMove(e) {
        if (!dragging) return;
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        const threshold = e.pointerType === 'touch' ? touchDragThreshold : 4;
        if (!movedEnough && (Math.abs(dx) > threshold || Math.abs(dy) > threshold)) movedEnough = true;
        if (!movedEnough) return;

        const bounds = getVisibleBounds();
        const newLeft = clamp(baseLeft + dx, bounds.left + 4, bounds.right - trigger.offsetWidth - 4);
        const newTop = clamp(baseTop + dy, bounds.top + 4, bounds.bottom - trigger.offsetHeight - 4);
        setTriggerPosition(newLeft, newTop);
    }

    function endDrag(e) {
        if (!dragging) return;
        dragging = false;
        try { trigger.releasePointerCapture?.(e.pointerId); } catch {}
        trigger.style.touchAction = '';

        // persist if moved
        if (movedEnough) {
            const rect = trigger.getBoundingClientRect();
            if (!extension_settings.worldInfoInfo) extension_settings.worldInfoInfo = {};
            extension_settings.worldInfoInfo.triggerPos = { left: rect.left, top: rect.top };
            saveSettingsDebounced();
            suppressGestureClick(250);
        }

        // Re-place open panels after drag
        requestAnimationFrame(ensurePanelsVisible);
    }

    // Own a single book-button gesture. No global pointer work while idle.
    function removeGestureListeners() {
        window.removeEventListener('pointermove', onGestureMove);
        window.removeEventListener('pointerup', finishGesture);
        window.removeEventListener('pointercancel', finishGesture);
        window.removeEventListener('blur', cancelGesture);
    }

    function onGestureMove(e) {
        if (e.pointerId !== gesturePointerId) return;
        onLongPressPointerMove(e);
        onPointerMove(e);
    }

    function finishGesture(e) {
        if (e.pointerId !== gesturePointerId) return;
        try {
            clearLongPress();
            endDrag(e);
        } finally {
            gesturePointerId = null;
            removeGestureListeners();
        }
    }

    function cancelGesture() {
        const pointerId = gesturePointerId;
        gesturePointerId = null;
        removeGestureListeners();
        clearLongPress();
        dragging = false;
        movedEnough = false;
        trigger.style.touchAction = '';
        if (pointerId !== null) {
            try { trigger.releasePointerCapture?.(pointerId); } catch {}
        }
    }

    function beginGesture(e) {
        if (gesturePointerId !== null || e.button !== 0) return;
        if (e.pointerType !== 'touch' && (trigger.parentElement?.id === 'extensionTopBar' || !extension_settings.worldInfoInfo?.drag)) return;
        gesturePointerId = e.pointerId;
        window.addEventListener('pointermove', onGestureMove);
        window.addEventListener('pointerup', finishGesture);
        window.addEventListener('pointercancel', finishGesture);
        window.addEventListener('blur', cancelGesture);
        try {
            onLongPressPointerDown(e);
            onPointerDown(e);
        } catch (error) {
            cancelGesture();
            throw error;
        }
    }

    trigger.addEventListener('pointerdown', beginGesture);

    // Prevent click toggle if a drag just occurred (capture phase)
    trigger.addEventListener('click', (e) => {
        if (suppressNextClick) {
            e.stopImmediatePropagation();
            e.preventDefault();
        }
    }, true);

    // The same trigger (including its badge and gestures) is moved, never cloned.
    // Only initialization, host-ready, chat changes and user toggles reach this path.
    function syncBookDock(){
        const bar=document.getElementById('extensionTopBar');
        const docked=!!bar?.parentElement&&extension_settings.worldInfoInfo?.dockBookInTopBar===true;
        bookDockRow.hidden=!bar;
        dragRow.hidden=docked;
        const target=docked?bar:document.body;
        const listTarget=docked?bar.parentElement:document.body;
        const changed=trigger.parentElement!==target||trigger.classList.contains('stwii--trigger-docked')!==docked
            ||panel.parentElement!==listTarget||panel.classList.contains('stwii--list-docked')!==docked;
        if(!changed)return;
        setConfigPanelOpen(false);
        panel.classList.remove('stwii--isActive');
        releaseListTitleSession();
        // The next open uses the appropriate layout, without a hidden redraw.
        if(currentEntryList.length)panelNeedsRender=true;
        cancelGesture();
        if(docked){
            if(trigger.parentElement!==bar){
                // Keep the memory and lore shortcuts together. If Memory Books
                // initializes later, it inserts before the same chat-name anchor.
                const jobs=document.getElementById('stmb-jobs-topbar');
                const name=document.getElementById('extensionTopBarChatName');
                const close=document.getElementById('extensionTopBarCloseChat');
                const anchor=jobs?.parentElement===bar?jobs.nextElementSibling
                    :name?.parentElement===bar?name
                    :close?.parentElement===bar?close:null;
                bar.insertBefore(trigger,anchor);
            }
        }else if(trigger.parentElement!==document.body)document.body.append(trigger);
        trigger.classList.toggle('stwii--trigger-docked',docked);
        trigger.classList.toggle('right_menu_button',docked);
        for(const side of ['left','top','right','bottom'])trigger.style[side]='';

        // Like Memory Books, use a sibling drawer in the chat's normal flow.
        // Move the original list and clear stale floating inline constraints.
        const wasDocked=panel.classList.contains('stwii--list-docked');
        panel.classList.toggle('stwii--list-docked',docked);
        panel.id=docked?'top_chat_stwii_lore':'';
        for(const property of ['position','left','top','right','bottom','max-width','max-height'])
            panel.style.removeProperty(property);
        if(docked){
            if(!wasDocked||panel.parentElement!==listTarget)bar.insertAdjacentElement('afterend',panel);
        }else if(panel.parentElement!==document.body)document.body.append(panel);
        keepTriggerVisible();
        // The companion owns its own button and restores it if docking is disabled.
        globalThis.STLOTopBar?.sync?.();
    }
    STWII.isBookDocked=()=>trigger.isConnected&&trigger.parentElement?.id==='extensionTopBar';

    // One coalesced reposition per viewport change, never a full list redraw.
    let positionRepairFrame = null;
    function schedulePositionRepair() {
        if (positionRepairFrame !== null) return;
        positionRepairFrame = requestAnimationFrame(() => {
            positionRepairFrame = null;
            ensurePanelsVisible();
        });
    }
    window.addEventListener('resize', schedulePositionRepair, { passive: true });
    window.addEventListener('orientationchange', schedulePositionRepair, { passive: true });
    window.visualViewport?.addEventListener?.('resize', schedulePositionRepair, { passive: true });
    window.visualViewport?.addEventListener?.('scroll', schedulePositionRepair, { passive: true });
    schedulePositionRepair();

    let entries = [];

    let count = 0;
    let badgeToken = 0;
    const updateBadge = async(newEntries) => {
        const token = ++badgeToken;
        const oldCount = count;
        const previousEntries = new Set(entries);
        const changedEntries = newEntries.some(id => !previousEntries.has(id));
        count = newEntries.length;
        entries = [...newEntries];
        trigger.classList.remove('stwii--badge-in', 'stwii--badge-out', 'stwii--badge-bounce');
        if (oldCount !== count) {
            if (count === 0) {
                trigger.setAttribute('data-stwii--badge-count', '0');
            } else {
                const cls = oldCount === 0 ? 'stwii--badge-in' : 'stwii--badge-bounce';
                trigger.setAttribute('data-stwii--badge-count', String(count));
                trigger.classList.add(cls);
                await delay(cls === 'stwii--badge-in' ? 510 : 1010);
                if (token === badgeToken) trigger.classList.remove(cls);
            }
        } else if (changedEntries) {
            trigger.classList.add('stwii--badge-bounce');
            await delay(1010);
            if (token === badgeToken) trigger.classList.remove('stwii--badge-bounce');
        }
    };
    let currentEntryList = [];
    let currentChat = [];
    let currentDepths = new Map();
    let currentChatNote = '';
    let currentChatNoteDepth;
    let panelNeedsRender = false;
    let listTitleView = null;
    let listTitleSession = null;
    let listTitleRequest = null;
    let pendingEntries = [];
    let promptTrace=null;
    let noteBeforeScan=null;
    let textTraceBlocked=false;
    let textSkipWIAN=false;
    function releasePromptTrace(){promptTrace?.release();promptTrace=null;}
    let generationSerial = 0;
    let realGenerationInProgress = false;
    let pendingCapture = null;
    let backgroundOverlap = false;
    let stopConsoleCapture = null;
    let nativeOrderCaptureReady = null;
    const jevRecall = createJevRecallReceipts();
    const recordStloJevRecall = (lists, appliedKeys) => {
        if ((!pendingCapture && !realGenerationInProgress) || (realGenerationInProgress && stwiiDryRunActive)) return false;
        return jevRecall.record(lists, appliedKeys);
    };
    STWII.recordStloJevRecall = recordStloJevRecall;
    const onWorldInfoEntriesLoaded = (lists) => {
        if (!realGenerationInProgress || stwiiDryRunActive) return;
        jevRecall.consume(lists);
        const note=extension_prompts?.['2_floating_prompt']?.value;
        noteBeforeScan=typeof note==='string'&&note.length<=524288?note:null;
    };
    const resetJevRecall = () => jevRecall.reset();
    eventSource.on(event_types.WORLDINFO_ENTRIES_LOADED, onWorldInfoEntriesLoaded);

    let lastReportBuild = null;
    let lastLiveReport = null;
    let observedActivatedCount = null;
    let lastRenderedGenerationEntries = null;
    let finalizedTokenGeneration = -1;
    let tokenGenerationAwaitingEnd = false;
    let tokenSummary = null;          // { serial, count }, count null means unavailable
    let tokenSummaryPending = -1;
    let tokenSummaryRequest = 0;
    let tokenFooter = null;
    // Capture the generation's tokenizer context. Share exact-input promises
    // only for the known OpenAI-compatible tokenizer path.
    function loreTokenScope() {
        try {
            const ctx=getContext();
            if(!ctx?.mainApi||!ctx.powerUserSettings)return null;
            const api=ctx.mainApi,model=api==='openai'?ctx.getTokenizerModel?.():ctx.onlineStatus;
            if(api==='openai'&&!model)return null;
            return JSON.stringify([generationSerial,getCurrentChatId(),api,
                ctx.chatCompletionSettings?.chat_completion_source,ctx.textCompletionSettings?.type,
                model,ctx.powerUserSettings.tokenizer,ctx.characterId??null,ctx.groupId??null]);
        }catch{return null;}
    }
    function sharedLoreTokenScope(){
        try{return getContext()?.mainApi==='openai'?loreTokenScope():null;}catch{return null;}
    }
    const insightTokens=createInsightTokenCache(getTokenCountAsync,sharedLoreTokenScope);
    const insight = createLoreInsight({
        t: wiT, countText: insightTokens.countText, getScope: loreTokenScope,
        getChatId: getCurrentChatId,
        getReason: entry => insightReason(entry, displayedActivationEvents.get(entry)),
        titleFor: displayWiTitle,
        isVisible: world => canShowInsightWorld(world, isAdmin(),
            typeof getCurrentUserHandle === 'function' ? getCurrentUserHandle() : ''),
        reasonLabel: reason => reason === 'multiple' ? wiT('insight.multiple') : wiT('reader.reason.' + reason),
        reasonIcons: entry => insightReasonCodes(entry,displayedActivationEvents.get(entry)).map(reason=>({
            key:reason,
            icon:({constant:strategy.constant,keyword:strategy.normal,vector:strategy.vectorized,
                jev:strategy.jev.split(' ')[0],sticky:'📌',decorator:'🪄',external:'⚡',unknown:'❔'})[reason],
            label:wiT('reader.reason.'+reason),
        })),
        watchRequest: (listener, before) => {
            const event=event_types.CHAT_COMPLETION_SETTINGS_READY;
            if(!event)return null;
            if(typeof eventSource.makeFirst==='function')eventSource.makeFirst(event,before);
            if(typeof eventSource.makeLast==='function')eventSource.makeLast(event,listener);
            else eventSource.on(event,listener);
            return ()=>{
                eventSource.removeListener?.(event,before);
                eventSource.removeListener?.(event,listener);
            };
        },
    });
    STWII.loreInsight = insight;
    const tokenBridge = Object.freeze({ apiVersion: 1, count: insightTokens.countText });
    STWII.loreTokenCountV1 = tokenBridge;


    const showTokenTotal = () => extension_settings.worldInfoInfo?.showTokenTotal === true;
    // Only show the result after a real, nonempty injection has been counted.
    // No placeholder, empty-chat footer, observer, or additional scanning.
    function syncTokenFooter() {
        if (!showTokenTotal() || currentEntryList.length === 0 ||
            tokenSummary?.partial === true ||
            realGenerationInProgress || tokenGenerationAwaitingEnd ||
            finalizedTokenGeneration !== generationSerial ||
            tokenSummary?.serial !== generationSerial ||
            !Number.isFinite(tokenSummary.count)) {
            tokenFooter?.remove();
            tokenFooter = null;
            return;
        }
        const docked=panel.id==='top_chat_stwii_lore';
        const header=docked&&panel.firstElementChild?.classList.contains('stwii--dock-header')?panel.firstElementChild:null;
        if(docked&&!header){
            // Reuse the measured total once the existing title render finishes.
            tokenFooter?.remove();
            tokenFooter=null;
            return;
        }
        const target=header??panel;
        if (!tokenFooter || tokenFooter.parentElement !== target) {
            tokenFooter?.remove();
            tokenFooter = document.createElement('div');
            tokenFooter.className = 'stwii--token-total';
            const value = document.createElement('span');
            value.className = 'stwii--token-total-value';
            tokenFooter.append(value);
            target.append(tokenFooter);
        } else if (tokenFooter !== target.lastElementChild) {
            target.append(tokenFooter);
        }
        tokenFooter.lastElementChild.textContent = wiT(docked?'panel.tokens.value':'panel.tokens.total', tokenSummary.count.toLocaleString());
    }
    function scheduleTokenSummary() {
        if (generationEvidenceLimited || !showTokenTotal() || currentEntryList.length === 0 ||
            !panel.classList.contains('stwii--isActive') ||
            realGenerationInProgress || tokenGenerationAwaitingEnd ||
            finalizedTokenGeneration !== generationSerial ||
            (tokenSummary?.serial === generationSerial && Number.isFinite(tokenSummary.count)) ||
            tokenSummaryPending === generationSerial) return;

        const serial = generationSerial;
        const chatId = getCurrentChatId();
        const request = ++tokenSummaryRequest;
        tokenSummaryPending = serial;
        syncTokenFooter();
        // Defer beyond the first paint: opening the book stays instantaneous.
        // Compute exactly one combined count, not one request per entry.
        requestAnimationFrame(() => setTimeout(async () => {
            if (request !== tokenSummaryRequest || serial !== generationSerial ||
                chatId !== getCurrentChatId() || !showTokenTotal() ||
                !panel.classList.contains('stwii--isActive') ||
                realGenerationInProgress || tokenGenerationAwaitingEnd ||
                finalizedTokenGeneration !== serial) {
                if (request === tokenSummaryRequest) {
                    tokenSummaryPending = -1;
                    syncTokenFooter();
                }
                return;
            }
            let count = null;
            try {
                const texts = currentEntryList.filter(entry => entry?.type === 'wi')
                    .map(entry=>confirmedRenderedEntries.get(entry)).filter(Boolean);
                const result = texts.length ? await insightTokens.countText(texts.join('\n')) : 0;
                if (Number.isFinite(result) && result >= 0) count = Math.round(result);
            } catch {
                // Counting is optional. A tokenizer error must never affect lore.
            }
            if (request !== tokenSummaryRequest || serial !== generationSerial ||
                chatId !== getCurrentChatId()) return;
            tokenSummaryPending = -1;
            tokenSummary = { serial, count, partial: generationEvidenceLimited };
            syncTokenFooter();
            if (panel.classList.contains('stwii--isActive')) requestAnimationFrame(ensurePanelsVisible);
        }, 0));
    }
    // This is the exact number of messages used by the last real WI scan.
    // SillyTavern already logs it; no chat/history scan is needed.
    let stwiiCurrentScanMessageCount = null;
    let generationEvidenceLimited = false;
    // Publish only the verified request result; defer hidden detail DOM construction.
    function renderGenerationEntries(list) {
        const signature = generationSerial + ':' + Number(generationEvidenceLimited) + ':' + list.map(entry =>
            String(entry.world) + '§§§' + String(entry.uid) + '§§§' + String(entry.sticky || 0) + '§§§' + (entry.stwiiJevRecall === true ? 'jev' : '')).join('|');
        currentEntryList = [...list];
        if (signature === lastRenderedGenerationEntries) return;
        lastRenderedGenerationEntries = signature;
        void updateBadge(list.map(entry => String(entry.world) + '§§§' + String(entry.uid)));
        if (list.length) updatePanel(list);
        else { clearListTitles(); panelNeedsRender = false; panel.textContent = wiT(generationEvidenceLimited ? 'panel.partial' : 'panel.noneVerified'); tokenFooter = null; }
        syncTokenFooter();
    }

    const beginRealGeneration = (type, options, dryRun) => {
        // Token-count passes and background/quiet generations aren't the
        // on-screen reply. Neither should replace the most recent displayed
        // reply's World Info. A quietToLoud generation *is* user-visible.
        if (dryRun) {
            if (realGenerationInProgress && main_api !== 'openai') { textTraceBlocked=true; releasePromptTrace(); }
            return;
        }
        pendingCapture = null;
        if (type === 'quiet' && !options?.quietToLoud) {
            // Native GENERATE_AFTER_DATA / STOPPED / ENDED do not carry a
            // generation identity. If a quiet request starts during capture,
            // do not attribute its prompt or activation events to the RP.
            if (realGenerationInProgress) onGenerationStopped();
            else if (tokenGenerationAwaitingEnd) backgroundOverlap = true;
            return;
        }
        if (realGenerationInProgress) onGenerationStopped();
        jevRecall.reset();
        pendingCapture = { type, skipWIAN: options?.skipWIAN === true };
    };

    // The host checks the connection before running interceptors. Its early
    // failure path can throw without emitting any generation completion event.
    // Run before the built-in vector interceptor so native activation reasons
    // are still captured without repeating retrieval.
    const beginScanCapture = (_chat, _contextSize, _abort, type) => {
        if (!pendingCapture || pendingCapture.type !== type) return;
        const { skipWIAN } = pendingCapture;
        pendingCapture = null;
        backgroundOverlap = false;
        textTraceBlocked=false;
        textSkipWIAN=skipWIAN;
        generationSerial++;
        generationEvidenceLimited = false;
        insight.start();
        insightTokens.clear();
        generationType = type;
        releasePromptTrace();
        noteBeforeScan=null;
        realGenerationInProgress = true;
        startWorldInfoConsoleCapture();
        stwiiDryRunActive = false;
        tokenGenerationAwaitingEnd = true;
        tokenSummaryRequest++;
        tokenSummaryPending = -1;
        tokenSummary = null;
        finalizedTokenGeneration = -1;
        syncTokenFooter();
        pendingEntries = [];
        observedActivatedCount = null;
        stwiiCurrentScanMessageCount = null;
        lastReportBuild = null;
        stwiiCurrentBuild = null;
        activationDrafts.clear();
        vectorActivatedIds.clear();
        lastWorldByUid.clear();
        stwiiCurrentLoopCounts = null;
        stwiiCurrentLoopEntryIds = null;
        stwiiCurrentLoopEventIds = null;
        stwiiActiveLoopIndex = -1;

        // Do not show the previous reply's rows as this reply's insertion.
        renderGenerationEntries([]);
        panel.textContent=wiT('panel.waiting');
        lastRenderedGenerationEntries=null;
    };
    globalThis.stwii_beginWorldInfoCapture = beginScanCapture;

    // The host emits GENERATION_STARTED before processing slash commands.
    // Do not clear the previous RP report or start tracing for command-only input.
    const generationStartEvent = event_types.GENERATION_AFTER_COMMANDS ?? event_types.GENERATION_STARTED;
    eventSource.on(generationStartEvent, beginRealGeneration);
    const onChatChanged = () => {
        pendingCapture = null;
        linkedLoreClickSerial++;
        abortLinkedLoreOpen();
        closeLoreViewer();
        backgroundOverlap = false;
        setConfigPanelOpen(false);
        insight.clear();
        insightTokens.clear();
        generationSerial++;
        jevRecall.reset();
        realGenerationInProgress = false;
        releaseWorldInfoConsoleCapture();
        releasePromptTrace();noteBeforeScan=null;
        tokenGenerationAwaitingEnd = false;
        tokenSummaryRequest++;
        tokenSummaryPending = -1;
        tokenSummary = null;
        finalizedTokenGeneration = -1;
        pendingEntries = [];
        stwiiCurrentScanMessageCount = null;
        clearListTitles();
        currentEntryList = [];
        generationEvidenceLimited = false;
        currentChat = [];
        currentDepths = new Map();
        currentChatNote = '';
        currentChatNoteDepth = undefined;
        panelNeedsRender = false;
        lastRenderedGenerationEntries = null;
        lastReportBuild = null;
        lastLiveReport = null;
        observedActivatedCount = null;
        stwiiCurrentBuild = null;
        activationDrafts.clear();
        vectorActivatedIds.clear();
        lastWorldByUid.clear();
        stwiiCurrentLoopCounts = null;
        stwiiCurrentLoopEntryIds = null;
        stwiiCurrentLoopEventIds = null;
        stwiiActiveLoopIndex = -1;
        panel.textContent = '?';
        tokenFooter = null;
        syncTokenFooter();
        void updateBadge([]);
        syncBookDock();
    };
    eventSource.on(event_types.CHAT_CHANGED, onChatChanged);

    // Activation events describe scan candidates, not actual final prompt insertion.
    const onWorldInfoActivated = (entryList) => {
        if (!realGenerationInProgress || stwiiDryRunActive) return;
        observedActivatedCount = Array.isArray(entryList) ? entryList.length : null;
        if(!Array.isArray(entryList))return;

        // SillyTavern has already checked and stored timed effects during this
        // WI scan. Read its in-memory end count directly rather than invoking a
        // slash command that reloads the entire lorebook for EVERY entry.
        const effectByEntry = chat_metadata.timedWorldInfo?.sticky;
        const scanned = stwiiCurrentScanMessageCount;
        const filtered = entryList.filter(e => e?.disable !== true)
            .map(entry => {
                const effect = effectByEntry?.[String(entry.world) + '.' + String(entry.uid)];
                const end = Number(effect?.end);
                const remaining = Number.isInteger(scanned) && scanned >= 0
                    && Number.isFinite(end) ? Math.max(0, Math.trunc(end - scanned)) : 0;
                const snapshot = jevRecall.annotate(entry);
                const source=lastReportBuild?.excerptSources?.get(entry);
                if (source && snapshot.stwiiJevRecall) {
                    Object.defineProperty(snapshot,'stwiiExcerptSource',{value:source});
                }
                // A native empty-content skip is tied to this exact scan object, never a saved flag or UID alone.
                snapshot.stwiiNativeOmitted = lastReportBuild?.nativeOmitted?.has(entry) === true;
                snapshot.stwiiNativeOrder = readNativeOrder(lastReportBuild?.nativeOrder,entry);
                snapshot.type = 'wi';
                snapshot.sticky = remaining;
                // A new, not-yet-finalized snapshot must not reuse old reasons.
                displayedActivationEvents.set(snapshot, null);
                return snapshot;
            });
        pendingEntries = filtered;
        // Native assembly starts after this event; no temporary hooks during
        // the scan or Jev requests, or when there are no candidates to verify.
        releasePromptTrace();
        if(filtered.length&&main_api==='openai')promptTrace=observePromptAssembly(promptManager,()=>extension_prompts,generationType,noteBeforeScan,insightOpenAI.Message,()=>({char:name2,user:name1}),
            power_user.experimental_macro_engine&&filtered.some(e=>e.position===world_info_position.outlet)?getContext()?.macros:null);
        else if(filtered.length&&['textgenerationwebui','kobold','koboldhorde','novel'].includes(main_api)&&!textTraceBlocked){
            promptTrace=observeTextPromptAssembly(eventSource,event_types,()=>({
                api:main_api,type:generationType,skipWIAN:textSkipWIAN,noteBase:noteBeforeScan,
                template:power_user.context?.story_string,storyPosition:power_user.context?.story_string_position,
                chatStart:power_user.context?.chat_start,collapse:power_user.collapse_newlines===true,
                instruct:power_user.instruct?.enabled===true,wrap:power_user.instruct?.wrap===true,
                prefix:power_user.instruct?.story_string_prefix,suffix:power_user.instruct?.story_string_suffix,
                personaInPrompt:power_user.persona_description_position===persona_description_positions.IN_PROMPT,
            }),()=>extension_prompts);
        }
        // Never publish scan candidates, even for ordinary or constant lore.
    };
    eventSource.on(event_types.WORLD_INFO_ACTIVATED, onWorldInfoActivated);

    const onGenerateAfterData = (data, dryRun) => {
        if(dryRun||!realGenerationInProgress)return;
        realGenerationInProgress=false;
        releaseWorldInfoConsoleCapture();
        const candidates=pendingEntries,serial=generationSerial,chatId=getCurrentChatId();
        const build=lastReportBuild?.chatId===chatId?lastReportBuild:null;
        const complete=canReplaceReport(build,observedActivatedCount,candidates);
        const captured=build??stwiiCurrentBuild;
        let trace=null,insightCapture=null;
        try{trace=promptTrace?.take(main_api==='openai'?data?.prompt:data)??null;}catch{releasePromptTrace();}
        promptTrace=null;
        try{
            insightCapture=STWII.loreInsight?.beginCapture(serial,chatId,observedActivatedCount);
            captureWiCandidates(candidates,data,insightCapture);
        }catch{}
        noteBeforeScan=null;
        pendingEntries=[];jevRecall.reset();
        finalizedTokenGeneration=serial;
        syncTokenFooter();

        // Keep activation reasons available for both the confirmed entries
        // and the separate diagnostic lists. Do not save raw prompts.
        const eventsById=new Map();
        for(const ev of captured?.added??[]){
            const id=JSON.stringify([ev.world,ev.uid]);
            if(!eventsById.has(id))eventsById.set(id,ev);
        }
        for(const entry of candidates){
            const ev=eventsById.get(JSON.stringify([entry.world,entry.uid]));
            displayedActivationEvents.set(entry,ev??null);
        }
        function finalizeVerified(capture){
            if(serial!==generationSerial||chatId!==getCurrentChatId())return;
            // Reuse the same verified rows for the badge and report completeness.
            const verifiedRows=verifiedInsightRows(capture);
            const included=applyConfirmedWiEntries(capture,verifiedRows);
            generationEvidenceLimited=capture?.truncated===true||capture?.promptLimited===true;
            const location=capture?.location;
            currentChat=location?.records?identifyRequestHistory(location.records,chat,generationType)??[]:[];
            currentDepths=currentChat.length?location.depths:new Map();
            currentChatNoteDepth=currentChat.length?location.noteDepth:undefined;
            currentChatNote=Number.isFinite(currentChatNoteDepth)?chat_metadata[metadata_keys.prompt]:'';
            renderGenerationEntries(included);
            const ids=new Set(included.map(it=>String(it.world)+':'+String(it.uid)));
            const jevIds=new Set(included.filter(entry=>entry.stwiiJevRecall===true)
                .map(entry=>String(entry.world)+':'+String(entry.uid)));
            const added=(captured?.added??[]).filter(ev=>ids.has(String(ev.world)+':'+String(ev.uid)))
                .map(ev=>jevIds.has(String(ev.world)+':'+String(ev.uid))
                    ?{...ev,jevConfirmed:true,logic:'JEV',reason:'jev',primary:null,secondary:[],vectorConfirmed:false}:ev);
            const reportComplete=complete&&capture?.rows.length===candidates.length&&hasCompleteEvidence(capture,verifiedRows);
            // Only unresolved outlet runs need this bounded, content-free
            // summary in the existing local debug panel.
            if(capture?.diagnostics&&capture.rows.some(r=>r.outlet&&!capture.proven?.has(JSON.stringify([r.entry.world,r.entry.uid]))&&!capture.controls?.has(JSON.stringify([r.entry.world,r.entry.uid]))))
                slothDebug.record('outlet.evidence.incomplete',{...capture.diagnostics,isExperimental:power_user.experimental_macro_engine===true});
            typeof slothDebug !== "undefined" && slothDebug.record(reportComplete ? 'injection.verified' : 'injection.incomplete', { candidates: candidates.length, injected: included.length, complete: reportComplete, truncated: capture?.truncated === true, promptLimited: capture?.promptLimited === true });
            const originalLoops=build?.loopEntryIds;
            const loopEntryIds=Array.isArray(originalLoops)&&originalLoops.every(Array.isArray)
                ?originalLoops.map(group=>group.filter(id=>ids.has(id))):[];
            lastLiveReport={
                runId:captured?.runId??Date.now(),chatId,added,logs:captured?.logs??[],
                loopCounts:loopEntryIds.map(group=>group.length),loopEntryIds,incomplete:!reportComplete,
            };
            try{persistReport(chat_metadata,lastLiveReport,reportComplete);}
            catch(error){typeof slothDebug !== "undefined" && slothDebug.error('report.storage.failed',error);console.warn('🦥 WorldInfo Info','[WorldInfo Info] Report storage failed; previous metadata retained',error);}
        }
        try{
            if(insightCapture)STWII.loreInsight?.finish(insightCapture,complete,main_api==='openai'
                ?{messages:data?.prompt,type:generationType,structure:trace?.structure??null,trace,
                    squashed:getContext()?.chatCompletionSettings?.squash_system_messages===true,
                    beforePosition:world_info_position.before,afterPosition:world_info_position.after,
                    depthPosition:world_info_position.atDepth,anTopPosition:world_info_position.ANTop,
                    anBottomPosition:world_info_position.ANBottom,
                    formatWorldInfo:insightOpenAI.formatWorldInfo}:trace?{textTrace:trace,positions:{before:world_info_position.before,after:world_info_position.after,depth:world_info_position.atDepth,anTop:world_info_position.ANTop,anBottom:world_info_position.ANBottom}}:null,finalizeVerified);
            else finalizeVerified(null);
        }catch{finalizeVerified(null);}
        lastReportBuild=null;stwiiCurrentBuild=null;
    };
    eventSource.on(event_types.GENERATE_AFTER_DATA, onGenerateAfterData);

    // Wait for the actual reply to finish (not prompt construction). This
    // single event callback only schedules work when the opt-in list is open.
    const onCompletedGeneration = () => {
        // A completion notification from another extension must not release
        // the current visible reply's scan/assembly capture before it finishes.
        if (!tokenGenerationAwaitingEnd || realGenerationInProgress ||
            finalizedTokenGeneration !== generationSerial) return;
        releaseWorldInfoConsoleCapture();
        releasePromptTrace();noteBeforeScan=null;
        tokenGenerationAwaitingEnd = false;
        backgroundOverlap = false;
        insight.ready();
        syncTokenFooter();
        if (panel.classList.contains('stwii--isActive')) scheduleTokenSummary();
    };
    // Only a real assistant message can complete an overlapping RP after
    // a quiet generation started. Never guess which request emitted END.
    const onUnscopedCompletion = () => {
        if (!backgroundOverlap) onCompletedGeneration();
    };
    const onVisibleMessageReceived = (messageId, type) => {
        if (backgroundOverlap) {
            const id = Number(messageId);
            const message = Number.isSafeInteger(id) && id === chat.length - 1 ? chat[id] : null;
            if (!message || message.is_user || message.is_system || type === 'first_message') return;
        }
        onCompletedGeneration();
    };
    eventSource.on(event_types.GENERATION_ENDED, onUnscopedCompletion);
    eventSource.on(event_types.MESSAGE_RECEIVED, onVisibleMessageReceived);
    const onGenerationStopped = () => {
        const wasPending = pendingCapture !== null;
        pendingCapture = null;
        // Quiet/other extension work may emit a stop with no visible generation.
        // Preserve the last confirmed reply and its diagnostics in that case.
        if (!wasPending && !realGenerationInProgress && !tokenGenerationAwaitingEnd) return;
        insight.clear();
        insightTokens.clear();
        resetJevRecall();
        releaseWorldInfoConsoleCapture();
        releasePromptTrace();noteBeforeScan=null;
        generationEvidenceLimited = false;
        renderGenerationEntries([]);
        realGenerationInProgress = false;
        pendingEntries = [];
        tokenGenerationAwaitingEnd = false;
        finalizedTokenGeneration = -1;
        tokenSummaryRequest++;
        tokenSummaryPending = -1;
        tokenSummary = null;
        syncTokenFooter();
    };
    const onUnscopedStopped = () => {
        if (!backgroundOverlap) { onGenerationStopped(); return; }
        // Native stopGeneration stops the shared stream/controller, not just
        // the quiet request. In overlap we already have a verified visible
        // prompt; keep that evidence, but release its completion wait. Never
        // attribute a quiet scan or discard the confirmed report on ambiguity.
        onCompletedGeneration();
    };
    eventSource.on(event_types.GENERATION_STOPPED, onUnscopedStopped);

    function releaseListTitleSession() {
        listTitleRequest = null;
        listTitleSession?.close();
        listTitleSession = null;
    }

    function clearListTitles() {
        releaseListTitleSession();
        listTitleView = null;
    }

    // Paint the scan immediately. Only unresolved titles wait for their own book.
    function refreshListTitles(entryList = currentEntryList) {
        if (!panel.classList.contains('stwii--isActive') || !entryList.length) return;
        const legacy = extension_settings['simple-lorebook'];
        const hasManager = !showOriginalLore() && Boolean(legacy || window.__slbLoreManagerActive);
        if (!hasManager) releaseListTitleSession();
        const request = {};
        listTitleRequest = request;
        const titles = new Map();
        const missing = new Map();
        const admin = isAdmin();
        const handle = typeof getCurrentUserHandle === 'function' ? getCurrentUserHandle() : '';
        for (const entry of entryList) {
            if (entry.type !== 'wi' || !canShowInsightWorld(entry.world, admin, handle)) continue;
            const translated = hasManager ? managerTranslatedTitle(entry, null, legacy) : '';
            if (hasManager && !translated && entry.world && String(entry.comment ?? '').trim()) {
                const snapshot = listTitleSession?.peek(entry.world);
                if (!missing.has(entry.world)) missing.set(entry.world, []);
                if (snapshot === undefined) missing.get(entry.world).push(entry);
                titles.set(entry, snapshot === undefined ? null : displayWiTitle(entry, snapshot));
            } else {
                titles.set(entry, translated || displayWiTitle(entry));
            }
        }
        listTitleSession?.retain(missing.keys());
        // Match retained rows by scan order and source, even when the host
        // replaced entry objects. A chat change discards the entire view.
        const items = [...titles.keys()];
        const rebuild = panelNeedsRender || listTitleView?.length !== items.length ||
            items.some((entry,i) => {
                const old = listTitleView[i].entry;
                return old.world !== entry.world || old.uid !== entry.uid || old.comment !== entry.comment;
            });
        let rows;
        if (rebuild) {
            rows = renderPanelContents(entryList, titles);
            listTitleView = items.map(entry => rows.get(entry));
            panelNeedsRender = false;
        } else {
            rows = new Map(items.map((entry,i) => [entry, listTitleView[i]]));
        }
        const apply = (entries, snapshot) => {
            const groups = new Set();
            let changed = false;
            for (const entry of entries) {
                const row = rows.get(entry);
                const label = snapshot === undefined ? titles.get(entry) :
                    managerTranslatedTitle(entry, null, extension_settings['simple-lorebook']) ||
                    displayWiTitle(entry, snapshot);
                if (label === null || label === row.label) continue;
                row.title.replaceChildren();
                setRowTitle(row, label);
                if (row.group) groups.add(row.group);
                changed = true;
            }
            for (const group of groups) sortTitleRows(group);
            return changed;
        };
        if (!rebuild) apply(items);
        for (const [book, entries] of missing) {
            if (!entries.length) continue;
            listTitleSession ??= createManagerListTitleSession((name, signal) => {
                // A stalled optional file must not leave even its own titles pending forever.
                const readSignal = AbortSignal.any && AbortSignal.timeout
                    ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : signal;
                return readManagerTranslationBook(name, (url, options) => fetch(url, { ...options, signal: readSignal }),
                    getContext?.()?.getRequestHeaders?.());
            });
            void listTitleSession.read(book).then(snapshot => {
                if (listTitleRequest !== request || !panel.classList.contains('stwii--isActive')) return;
                if (apply(entries, snapshot) && panel.id !== 'top_chat_stwii_lore') schedulePositionRepair();
            });
        }
    }

    // Alphabetical mode has contiguous lore rows. Keep the original scan
    // order for ties and move existing nodes without rebuilding the callout.
    function sortTitleRows(group) {
        const sorted = group.slice().sort((a,b) =>
            a.label.toLowerCase().localeCompare(b.label.toLowerCase()) || a.rank - b.rank);
        let cursor = group[0].node;
        for (const {node} of sorted) {
            if (node === cursor) cursor = cursor.nextSibling;
            else cursor.parentElement.insertBefore(node, cursor);
        }
        for (let i = 0; i < sorted.length; i++) group[i] = sorted[i];
    }

    function updatePanel(entryList) {
        panelNeedsRender = true;
        if (!panel.classList.contains('stwii--isActive')) return;
        refreshListTitles(entryList);
    }

    const renderPanelContents = (entryList, titles)=>{
        const rows = new Map();
        const isGrouped = extension_settings.worldInfoInfo?.group ?? true;
        const isOrdered = extension_settings.worldInfoInfo?.order ?? true;
        const isMes = extension_settings.worldInfoInfo?.mes ?? true;
        const titleFor = entry => titles.get(entry) ?? displayWiTitle(entry);
        panel.innerHTML = '';
        const docked=panel.id==='top_chat_stwii_lore';
        if(docked){
            const header=document.createElement('div');
            header.classList.add('stwii--dock-header');
            const title=document.createElement('strong');
            title.textContent=wiT('panel.dock.title');
            header.append(title);
            panel.append(header);
        }
        if(typeof generationEvidenceLimited!=='undefined'&&generationEvidenceLimited){
            const note=document.createElement('small');
            note.textContent=wiT('panel.partial');
            panel.append(note);
        }
        const adminBypass = isAdmin();

        // Same visibility rule for title reads and the actual rendered rows.
        const currentHandle = typeof getCurrentUserHandle === 'function' ? getCurrentUserHandle() : '';
        const isHiddenWorld = world => !canShowInsightWorld(world, adminBypass, currentHandle);
        let grouped;
        if (isGrouped) {
            grouped = Object.groupBy(entryList, (it,idx)=>it.world);
        } else {
            grouped = {
                [wiT('panel.ungrouped')]: [...entryList],
            };
        }
        const depthPos = [world_info_position.ANBottom, world_info_position.ANTop, world_info_position.atDepth];
        const entryDepth=entry=>currentDepths.get(JSON.stringify([entry.world,entry.uid]));
        const isAtDepth=entry=>depthPos.includes(entry.position)||Number.isFinite(entryDepth(entry));
        const sortDepth=entry=>{
            if(entry.type==='note')return entry.depth;
            const configured=entry.position===world_info_position.atDepth?entry.depth:
                chat_metadata[metadata_keys.depth];
            return (entryDepth(entry)??configured??Number.MAX_SAFE_INTEGER)+(entry.position===world_info_position.ANTop?0.1:0);
        };
        for (const [world, entries] of Object.entries(grouped)) {
            // Group adjacent lore rows without moving message/note positions.
            let loreRun=null;
            const group = isOrdered ? null : [];
            const ranks = isOrdered ? null : new Map(entries.map((entry,i) => [entry,i]));
            const appendLoreRow=(node,counted=true)=>{
                if(!docked){panel.append(node);return;}
                if(!loreRun){
                    const card=document.createElement('div');
                    card.classList.add('stwii--dock-lore-card');
                    const heading=document.createElement('div');
                    heading.classList.add('stwii--world','stwii--dock-lore-heading');
                    const name=document.createElement('span');
                    name.textContent=world;
                    heading.append(name);
                    card.append(heading);
                    panel.append(card);
                    loreRun={card,heading,count:0};
                }
                loreRun.card.append(node);
                if(counted)loreRun.count++;
            };
            const finishLoreRun=()=>{
                if(loreRun?.count){
                    const count=document.createElement('span');
                    count.classList.add('stwii--dock-count');
                    count.textContent=wiT('panel.dock.entries',loreRun.count);
                    loreRun.heading.append(count);
                }
                loreRun=null;
            };
            {
                if(!docked){
                    const w = document.createElement('div');
                    w.classList.add('stwii--world');
                    w.textContent = world;
                    panel.append(w);
                }
                if (!adminBypass && isGrouped && isHiddenWorld(world)) {
                    const placeholder = document.createElement('div'); {
                        placeholder.classList.add('stwii--entry');
                        placeholder.title = '';
                        const strat = document.createElement('div'); {
                            strat.classList.add('stwii--strategy');
                            placeholder.append(strat);
                        }
                        const title = document.createElement('div'); {
                            title.classList.add('stwii--title');
                            title.textContent = wiT('panel.hidden');
                            placeholder.append(title);
                        }
                        const sticky = document.createElement('div'); {
                            sticky.classList.add('stwii--sticky');
                            sticky.textContent = '';
                            sticky.title = '';
                            placeholder.append(sticky);
                        }
                        appendLoreRow(placeholder,false);
                    }
                    continue;
                }
                entries.sort((a,b)=>{
                    if (isOrdered) {
                        // order by strategy / depth / order
                        const aDepthPos = isAtDepth(a);
                        const bDepthPos = isAtDepth(b);
                        if (!aDepthPos && !bDepthPos && a.position !== b.position) return a.position - b.position;
                        if (aDepthPos && !bDepthPos) return 1;
                        if (!aDepthPos && bDepthPos) return -1;
                        if (aDepthPos && bDepthPos && sortDepth(a) !== sortDepth(b)) return sortDepth(b)-sortDepth(a);
                        if ((a.order ?? Number.MAX_SAFE_INTEGER) > (b.order ?? Number.MAX_SAFE_INTEGER)) return 1;
                        if ((a.order ?? Number.MAX_SAFE_INTEGER) < (b.order ?? Number.MAX_SAFE_INTEGER)) return -1;
                        // Preserve the existing injection-order tie breaker; only the
                        // explicit alphabetical mode sorts by resolved file titles.
                        return displayWiTitle(a).toLowerCase().localeCompare(displayWiTitle(b).toLowerCase());
                    } else {
                        // order alphabetically
                        return titleFor(a).toLowerCase().localeCompare(titleFor(b).toLowerCase())
                        ;
                    }
                });
                if (!isGrouped && isOrdered && isMes && currentChat.length &&
                    entries.every(e=>!isAtDepth(e)||Number.isFinite(entryDepth(e)))) {
                    const an = currentChatNote;
                    const ad = currentChatNoteDepth;
                    if (an?.length) {
                        const idx = entries.findIndex(e=>isAtDepth(e) && sortDepth(e) <= ad);
                        // No matching shallower entry means append, not splice(-1).
                        entries.splice(idx < 0 ? entries.length : idx, 0, {
                            type: 'note',
                            position: world_info_position.ANBottom,
                            depth: ad,
                            text: an,
                        });
                    }
                    const segmenter = new Intl.Segmenter('en', { granularity:'sentence' });
                    let currentDepth = currentChat.length - 1;
                    let isDumped = false;
                    for (let i = entries.length - 1; i >= -1; i--) {
                        if (i < 0 && currentDepth < 0) continue;
                        if (isDumped) continue;
                        if ((i < 0 && currentDepth >= 0) || !isAtDepth(entries[i])) {
                            // anything not @D is considered as "before chat"
                            isDumped = true;
                            const depth = -1;
                            const mesList = currentChat.slice(depth + 1, currentDepth + 1);
                            const text = mesList
                                .map(it=>it.mes)
                                .map(it=>it
                                    .replace(/```.+```/gs, '')
                                    .replace(/<[^>]+?>/g, '')
                                    .trim()
                                    ,
                                )
                                .filter(it=>it.length)
                                .join('\n')
                            ;
                            const sentences = messageRangeSentences(segmenter, text);
                            entries.splice(i + 1, 0, {
                                type: 'mes',
                                count: mesList.length,
                                from: mesList[0]?.id,
                                to: mesList.at(-1)?.id,
                                ids: mesList.map(it=>it.id),
                                first: sentences.first,
                                last: sentences.last,
                            });
                            currentDepth = -1;
                            continue;
                        }
                        let depth = Math.max(-1, currentChat.length - sortDepth(entries[i]) - 1);
                        if (depth >= currentDepth) continue;
                        depth = Math.ceil(depth);
                        if (depth == currentDepth) continue;
                        const mesList = currentChat.slice(depth + 1, currentDepth + 1);
                        const text = mesList
                            .map(it=>it.mes)
                            .map(it=>it
                                .replace(/```.+```/gs, '')
                                .replace(/<[^>]+?>/g, '')
                                .trim()
                                ,
                            )
                            .filter(it=>it.length)
                            .join('\n')
                        ;
                        const sentences = messageRangeSentences(segmenter, text);
                        entries.splice(i + 1, 0, {
                            type: 'mes',
                            count: mesList.length,
                            from: mesList[0]?.id,
                            to: mesList.at(-1)?.id,
                            ids: mesList.map(it=>it.id),
                            first: sentences.first,
                            last: sentences.last,
                        });
                        currentDepth = depth;
                    }
                }
                let hadHidden = false;
                for (const entry of entries) {
                    if (!adminBypass && !isGrouped && isHiddenWorld(entry.world)) { hadHidden = true; continue; }
                    const e = document.createElement('div'); {
                        e.classList.add('stwii--entry');
                        const wipChar = [world_info_position.before, world_info_position.after];
                        if (entry.type === 'wi') {
                            e.classList.add('stwii--actionable');
                            e.tabIndex = 0;
                            e.setAttribute('role', 'button');
                            e.addEventListener('click', () => void showInjectedLore(entry));
                            e.addEventListener('keydown', (event) => {
                                if (event.key !== 'Enter' && event.key !== ' ') return;
                                event.preventDefault();
                                void showInjectedLore(entry);
                            });
                        }
                        const wipEx = [world_info_position.EMTop, world_info_position.EMBottom];
                        e.title = '';
                        if (entry.type == 'mes') e.classList.add('stwii--messages');
                        if (entry.type == 'note') e.classList.add('stwii--note');
                        const strat = document.createElement('div'); {
                            strat.classList.add('stwii--strategy');
                            if (entry.type == 'wi') {
                                const entryStrategy = getStrategy(entry);
                                strat.textContent = strategy[entryStrategy];
                                if(docked&&(entryStrategy==='normal'||entryStrategy==='constant')){
                                    strat.classList.add('stwii--dock-dot','stwii--dock-dot-'+entryStrategy);
                                }
                                if (entryStrategy === 'jev') {
                                    strat.setAttribute('role', 'img');
                                    strat.setAttribute('aria-label', wiT('reader.reason.jev'));
                                }
                            } else if (entry.type == 'mes') {
                                if(docked){
                                    const caption=document.createElement('div');
                                    caption.classList.add('stwii--dock-message-label');
                                    const icon=document.createElement('i');
                                    icon.classList.add('fa-solid','fa-fw','fa-comments');
                                    icon.setAttribute('aria-hidden','true');
                                    const text=document.createElement('span');
                                    text.textContent=wiT('panel.dock.messages');
                                    caption.append(icon,text);
                                    e.append(caption);
                                }
                                strat.textContent = wiT('entry.message.count', entry.count);
                            } else if (entry.type == 'note') {
                                strat.classList.add('fa-solid', 'fa-fw', 'fa-note-sticky');
                            }
                            e.append(strat);
                        }
                        const title = document.createElement('div'); {
                            title.classList.add('stwii--title');
                            if (entry.type == 'wi') {
                                const row = {entry, node:e, title, group, rank:ranks?.get(entry)};
                                rows.set(entry, row);
                                group?.push(row);
                                setRowTitle(row, titles.has(entry) ? titles.get(entry) : titleFor(entry));
                            } else if (entry.type == 'mes') {
                                const first = document.createElement('div'); {
                                    first.classList.add('stwii--first');
                                    first.textContent = entry.first;
                                    title.append(first);
                                }
                                const range=entry.count===1?wiT('entry.message.one',entry.from):
                                    entry.to-entry.from+1===entry.count?wiT('entry.message.range',entry.from,entry.to):
                                    entry.ids.map(id=>'#'+id).join(', ');
                                e.title=range+'\n---\n'+entry.first+(entry.last?'\n...\n'+entry.last:'');
                                if (entry.last) {
                                    const sep = document.createElement('div'); {
                                        sep.classList.add('stwii--sep');
                                        sep.textContent = '...';
                                        title.append(sep);
                                    }
                                    const last = document.createElement('div'); {
                                        last.classList.add('stwii--last');
                                        last.textContent = entry.last;
                                        title.append(last);
                                    }
                                }
                            } else if (entry.type == 'note') {
                                title.textContent = wiT('entry.note');
                                e.title = wiT('entry.note') + '\n---\n' + entry.text;
                            }
                            e.append(title);
                        }
                        const sticky = document.createElement('div'); {
                            sticky.classList.add('stwii--sticky');
                            sticky.textContent = entry.sticky ? `📌 ${entry.sticky}` : '';
                            sticky.title = wiT('entry.sticky', entry.sticky);
                            e.append(sticky);
                        }
                        if(docked&&(entry.type==='mes'||entry.type==='note')){
                            finishLoreRun();
                            panel.append(e);
                        }else appendLoreRow(e,entry.type==='wi');
                    }
                }
                if (!adminBypass && !isGrouped && hadHidden) {
                    const placeholder = document.createElement('div'); {
                        placeholder.classList.add('stwii--entry');
                        placeholder.title = '';
                        const strat = document.createElement('div'); {
                            strat.classList.add('stwii--strategy');
                            placeholder.append(strat);
                        }
                        const title = document.createElement('div'); {
                            title.classList.add('stwii--title');
                            title.textContent = wiT('panel.hidden');
                            placeholder.append(title);
                        }
                        const sticky = document.createElement('div'); {
                            sticky.classList.add('stwii--sticky');
                            sticky.textContent = '';
                            sticky.title = '';
                            placeholder.append(sticky);
                        }
                        appendLoreRow(placeholder,false);
                    }
                }
                finishLoreRun();
            }
        }
        syncTokenFooter();
        return rows;
    };

    function setRowTitle(row, label) {
        const {entry, node, title} = row;
        row.label = label ?? displayWiTitle(entry);
        renderListTitle(title, row.label);
        node.title = '[' + entry.world + '] ' + row.label;
        if (entry.stwiiJevRecall === true) node.title += '\n' + wiT('reader.reason.jev');
    }

    // Raw console lines are transient; only a compact keyword report is saved.
    let stwiiCurrentBuild = null;
    // Per-run loop counts (for latest non-dry run), and dry-run flag
    let stwiiCurrentLoopCounts = null;
    // Per-run loop entry IDs (exact order for each loop, from engine array dumps)
    let stwiiCurrentLoopEntryIds = null;
    // Per-run loop entry IDs captured incrementally during LOOP START/RESULT using activation commits
    let stwiiCurrentLoopEventIds = null;
    // Currently active loop index (-1 when not within a loop)
    let stwiiActiveLoopIndex = -1;
    let stwiiDryRunActive = false;
function startBuildSession(startedFromScan = false) {
        STWII.currentRunId = Date.now();
        lastReportBuild = null;
        if (startedFromScan) {
            observedActivatedCount = null;
            pendingEntries = [];
            stwiiCurrentLoopEventIds = [];
            stwiiActiveLoopIndex = -1;
        }
        stwiiCurrentBuild = { runId: STWII.currentRunId, startedFromScan, finished: false, finalCount: null, added: [], logs: [], nativeOmitted: new WeakSet(), nativeOrder: null, processing: new WeakMap() };
    }
function endBuildSession() {
        if (!stwiiCurrentBuild) return;
        stwiiCurrentBuild.chatId = getCurrentChatId();
        stwiiCurrentBuild.finished = true;
        const counts = Array.isArray(stwiiCurrentLoopCounts) ? [...stwiiCurrentLoopCounts] : [];
        stwiiCurrentBuild.loopCounts = counts;
        stwiiCurrentBuild.loopEntryIds = counts.map((count, i) => {
            const captured = stwiiCurrentLoopEventIds?.[i];
            const fallback = stwiiCurrentLoopEntryIds?.[i];
            const ids = Array.isArray(captured) && captured.length === count ? captured
                : Array.isArray(fallback) && fallback.length === count ? fallback : null;
            return ids ? [...ids] : null;
        });
        lastReportBuild = stwiiCurrentBuild;
        stwiiCurrentBuild = null;
    }

    // WI activation log capture (no changes to world-info.js)
    const activationDrafts = new Map();
    const vectorActivatedIds = new Set();
    // Track last seen world for a given numeric UID (engine logs sometimes omit the world on follow-up lines)
    const lastWorldByUid = new Map();

    // Build composite key helper "World:UID" or placeholder "?:UID" when world is unknown
    function makeDraftKey(uid, world) {
        const w = (typeof world === 'string' && world.length) ? world : null;
        return w ? `${w}:${uid}` : `?:${uid}`;
    }
    function parseWiUIDFromFirstArg(a0) {
        if (typeof a0 !== 'string') return null;
        const m = a0.match(/\[WI\]\s+Entry\s+(\d+)/);
        return m ? Number(m[1]) : null;
    }
    function upsertDraft(uid, worldOpt) {
        // Prefer explicit world; fallback to last seen for this uid
        const world = worldOpt || lastWorldByUid.get(uid) || null;

        // If we now know the world, migrate any placeholder draft (?:uid) to composite
        const placeholderKey = makeDraftKey(uid, null);
        const key = makeDraftKey(uid, world);

        if (world && activationDrafts.has(placeholderKey) && !activationDrafts.has(key)) {
            activationDrafts.set(key, activationDrafts.get(placeholderKey));
            activationDrafts.delete(placeholderKey);
        }

        if (!activationDrafts.has(key)) {
            activationDrafts.set(key, { primary: null, secondary: [], secondaryNon: [], logic: null });
        }
        return activationDrafts.get(key);
    }
    function handleWiDebugArgs(args) {
        if (!args || args.length === 0) return;
        const a0 = args[0];

        const finalScan=typeof a0==='string'&&/^\[WI\] Adding (\d+) entries to prompt$/.exec(a0);
        if(finalScan&&stwiiCurrentBuild?.startedFromScan&&nativeOrderCaptureReady?.()){
            const build=stwiiCurrentBuild;
            build.nativeOrder=captureNativeOrder(args[1],Number(finalScan[1]));
            // Loop summaries can include over-budget rows. Only join the same
            // native object, book and UID in the final assembler's own list.
            if(Array.isArray(args[1])&&args[1].length===Number(finalScan[1])){
                for(const entry of args[1]){
                    let origin=entry, receipt=build.processing?.get(entry);
                    if(!receipt&&entry?.decorators?.includes('@@activate')){
                        origin=jevRecall.excerptOrigin(build.processing,entry);
                        receipt=build.processing?.get(origin);
                    }
                    if(receipt?.accepted&&receipt.world===entry.world&&receipt.uid===entry.uid){
                        if(origin!==entry)(build.excerptSources??=new WeakMap()).set(entry,origin.content);
                        commitActivation(entry);
                        build.processing.delete(origin);
                    }
                }
            }
            build.processing=null;
            return;
        }

        const summary=typeof a0==='string'&&/^\[WI\] Successfully activated (\d+) new entries to prompt\. \d+ total entries activated\.$/.exec(a0);
        if(summary&&Array.isArray(args[1])&&args[1].length===Number(summary[1])){
            for(const entry of args[1]){
                const receipt=stwiiCurrentBuild?.processing?.get(entry);
                if(receipt&&receipt.uid===entry.uid&&receipt.world===entry.world){
                    receipt.accepted=true;
                    if(entry.decorators?.includes('@@activate'))jevRecall.rememberAccepted(stwiiCurrentBuild.processing,entry);
                }
            }
            return;
        }

        if (typeof a0 === 'string' && /^\[WI\] Entry \d+$/.test(a0) &&
            args[1] === 'skipped adding to prompt due to empty content' &&
            args[2] && typeof args[2] === 'object') {
            stwiiCurrentBuild?.nativeOmitted?.add(args[2]);
            return;
        }

        const header=typeof args[1]==='string'&&args[1].includes(' processing')?args[2]:null;
        if(header&&typeof header.world==='string'&&header.uid!=null){
            lastWorldByUid.set(Number(header.uid),header.world);
            if(a0==='[WI] Entry '+header.uid&&args[1]==="from '"+header.world+"' processing"){
                stwiiCurrentBuild?.processing?.set(header,{world:header.world,uid:header.uid,accepted:false});
                return;
            }
        }

        // The vector extension reports its own matches before issuing the
        // generic force-activation event. An entry's vectorized flag alone
        // does NOT prove that its vector search matched on this generation.
        if (typeof a0 === 'string' && a0.startsWith('Vectors: Activated ')
            && Array.isArray(args[1]) && /\d+ WI entries$/.test(a0)) {
            for (const matched of args[1]) {
                if (typeof matched?.world === 'string' && Number.isFinite(Number(matched.uid))) {
                    vectorActivatedIds.add(makeDraftKey(matched.uid, matched.world));
                }
            }
            return;
        }

        if (typeof a0 === 'string' && /\[\s*WI\s*\]\s+WORLDINFO_FORCE_ACTIVATE\s+added entry/i.test(a0)) {
            const entryObj = args[1];
            const forceUid = Number(entryObj?.uid);
            if (entryObj && typeof entryObj === 'object' && Number.isFinite(forceUid)) {
                if (typeof entryObj.world === 'string' && entryObj.world.length) {
                    lastWorldByUid.set(forceUid, entryObj.world);
                }
                if(a0==='[WI] WORLDINFO_FORCE_ACTIVATE added entry'){
                stwiiCurrentBuild?.processing?.set(entryObj,{world:entryObj.world,uid:entryObj.uid,accepted:false});
            }
            const d = upsertDraft(forceUid, entryObj.world);
                d.primary = null;
                d.secondary = [];
                d.secondaryNon = [];
                d.logic = 'FORCE_ACTIVATE';
            }
            return;
        }

        const uid = parseWiUIDFromFirstArg(a0);
        if (uid == null) return;

        const a1 = args[1];
        const a2 = args[2];

        // Normalize first arg as text (some WI logs are emitted as a single string line)
        const text0 = (typeof a0 === 'string') ? a0 : '';

        // Try to capture world name on "processing" lines: "[WI] Entry N from 'World' processing ..."
        let worldFromLine = null;
        try {
            const mW = text0.match(/\bfrom\s+'([^']+)'\s+processing/i);
            if (mW && mW[1]) worldFromLine = mW[1];
        } catch {}
        if (worldFromLine) {
            lastWorldByUid.set(uid, worldFromLine);
        }

        // Ordinary split-argument lines have no inline reason.
        if (a0 === '[WI] Entry ' + uid && a1 === 'activated by primary key match' && typeof a2 === 'string') {
            upsertDraft(uid).primary = a2;
            return;
        }

        // Support single-line formats to capture primary/secondary/logic from a0
        try {
            // Primary key match inline:
            // e.g. "[WI] Entry 11 activated by primary key match kidnapped"
            const mPrimLine = text0.match(/\[WI\]\s+Entry\s+\d+.*?activated by primary key match\s+(.+)/i);
            if (mPrimLine && mPrimLine[1]) {
                const d = upsertDraft(uid, worldFromLine);
                d.primary = mPrimLine[1].trim();
            }

            // Also capture when the engine logs "Entry with primary key match X has secondary keywords"
            // This often appears one line after "processing" and before the "(AND ANY) activated" line.
            // Example: "Entry 21 Entry with primary key match custom has secondary keywords. Checking with logic logic (2) ['AND_ANY', 0]"
            const mPrimHasSecondary = text0.match(/\bEntry with primary key match\s+(.+?)\s+has secondary keywords/i);
            if (mPrimHasSecondary && mPrimHasSecondary[1]) {
                const d = upsertDraft(uid, worldFromLine);
                // Do not overwrite an already captured primary
                d.primary = d.primary || mPrimHasSecondary[1].trim();
            }

            // Capture logic indicator when printed in the "Checking with logic logic (N) ['AND_ANY', 0]" form
            const mLogicBracket = text0.match(/Checking with logic\s+logic\s*\(\d+\)\s*\[['"]?(AND_ANY|AND_ALL|NOT_ANY|NOT_ALL)['"]?/i);
            if (mLogicBracket && mLogicBracket[1]) {
                const d = upsertDraft(uid, worldFromLine);
                d.logic = d.logic ?? mLogicBracket[1]; // keep underscore variant; renderer maps to display text
            }

            // Secondary captures inline (AND ANY)
            const mSecAndAny = text0.match(/\(AND ANY\)\s*Found match secondary keyword\s+(.+)/i);
            if (mSecAndAny && mSecAndAny[1]) {
            const d = upsertDraft(uid, worldFromLine);
                d.secondary.push(mSecAndAny[1].trim());
                d.logic = d.logic ?? 'AND_ANY';
            }

            // Secondary captures inline (NOT ALL)
            const mSecNotAll = text0.match(/\(NOT ALL\)\s*Found not matching secondary keyword\s+(.+)/i);
            if (mSecNotAll && mSecNotAll[1]) {
            const d = upsertDraft(uid, worldFromLine);
                d.secondaryNon.push(mSecNotAll[1].trim());
                d.logic = d.logic ?? 'NOT_ALL';
            }

            // Secondary logic inline (NOT ANY)
            if (/\(NOT ANY\)\s*No secondary keywords found/i.test(text0)) {
            const d = upsertDraft(uid, worldFromLine);
                d.logic = 'NOT_ANY';
            }

            // Secondary logic inline (AND ALL)
            if (/\(AND ALL\)\s*All secondary keywords found/i.test(text0)) {
            const d = upsertDraft(uid, worldFromLine);
                d.logic = 'AND_ALL';
            }

            // Priority winner inline
            if (/activated as prio winner/i.test(text0)) {
            const d = upsertDraft(uid, worldFromLine);
                d.logic = d.logic ?? 'PRIO_WINNER';
            }

            // Constant inline
            if (/activated because of constant/i.test(text0)) {
            const d = upsertDraft(uid, worldFromLine);
                d.logic = d.logic ?? 'CONSTANT';
            }
        } catch {}

        // Other proven activation paths emitted by SillyTavern itself.
        if (a1 === 'activated because active sticky') {
            upsertDraft(uid).logic = 'STICKY';
            return;
        }
        if (a1 === 'activated by @@activate decorator') {
            upsertDraft(uid).logic = 'DECORATOR';
            return;
        }
        if (a1 === 'externally activated') {
            const d = upsertDraft(uid);
            d.logic = d.logic ?? 'EXTERNAL';
            return;
        }

        // Selective entries report the primary match as a separate console
        // argument, before their AND/NOT secondary result.
        if (a1 === 'Entry with primary key match' && typeof a2 === 'string') {
            const d = upsertDraft(uid);
            d.primary = a2;
            return;
        }

        // Primary matched
        if (a1 === 'activated by primary key match') {
            const d = upsertDraft(uid);
            if (typeof a2 === 'string') d.primary = a2;
            return;
        }

        // Secondary logic captures
        if (a1 === 'activated. (AND ANY) Found match secondary keyword') {
            const d = upsertDraft(uid);
            if (typeof a2 === 'string') d.secondary.push(a2);
            d.logic = d.logic ?? 'AND_ANY';
            return;
        }

        if (a1 === 'activated. (NOT ALL) Found not matching secondary keyword') {
            const d = upsertDraft(uid);
            if (typeof a2 === 'string') d.secondaryNon.push(a2);
            d.logic = d.logic ?? 'NOT_ALL';
            return;
        }

        if (a1 === 'activated. (NOT ANY) No secondary keywords found') {
            const d = upsertDraft(uid);
            d.logic = 'NOT_ANY';
            return;
        }

        if (a1 === 'activated. (AND ALL) All secondary keywords found') {
            const d = upsertDraft(uid);
            d.logic = 'AND_ALL';
            return;
        }

        // Priority winner (inclusion group) capture
        if (typeof a1 === 'string' && a1.startsWith('activated as prio winner')) {
            const d = upsertDraft(uid);
            d.logic = d.logic ?? 'PRIO_WINNER';
            return;
        }

        // Constant activation message (legacy/supportive)
        if (typeof a1 === 'string' && a1.startsWith('activated because of constant')) {
            const d = upsertDraft(uid);
            d.logic = d.logic ?? 'CONSTANT';
            return;
        }

        // Legacy single-line diagnostics without a native processing header.
        if (typeof a0 === 'string' && a0.includes('activation successful, adding to prompt')) {
            stwiiCurrentBuild?.processing?.delete(args[1]);
            commitActivation(args[1]);
        }
    }

    function commitActivation(entryObj) {
        if (!entryObj || typeof entryObj !== 'object') return;
        const compKey = makeDraftKey(entryObj.uid, entryObj.world);
        const placeholderKey = makeDraftKey(entryObj.uid, null);
        const d = activationDrafts.get(compKey) || activationDrafts.get(placeholderKey) || { primary: null, secondary: [], secondaryNon: [], logic: null };

        // Fallback: if AND_ALL but no captured secondaries, include all entry secondaries
        const sec = (d.logic === 'AND_ALL' && (!d.secondary || d.secondary.length === 0) && Array.isArray(entryObj.keysecondary))
            ? [...entryObj.keysecondary]
            : (d.secondary || []);

        const ev = {
            ts: Date.now(),
            world: entryObj.world,
            uid: entryObj.uid,
            comment: entryObj.comment ?? '',
            constant: entryObj.constant === true,
            vectorized: entryObj.vectorized === true,
            keys: Array.isArray(entryObj.key) ? [...entryObj.key] : [],
            primary: d.primary,
            secondary: sec,
            logic: d.logic,
            // Proven by the vector extension's own selected-entry log.
            vectorConfirmed: vectorActivatedIds.has(compKey),
            reason: (() => {
                if (entryObj.constant === true) return 'constant';
                if (d.logic === 'FORCE_ACTIVATE') return 'force_activate';
                if (typeof d.primary === 'string' && d.primary.length) return 'primary';
                if (['AND_ANY','AND_ALL','NOT_ANY','NOT_ALL'].includes(d.logic)) return 'secondary';
                if (entryObj.vectorized === true) return 'vector';
                if (d.logic === 'PRIO_WINNER') return 'prio_winner';
                return 'other';
            })(),
        };

        ev.runId = (stwiiCurrentBuild && stwiiCurrentBuild.runId) ? stwiiCurrentBuild.runId : (window.STWII?.currentRunId ?? null);

        // Track per-loop event IDs if inside a loop
        if (Array.isArray(stwiiCurrentLoopEventIds) && stwiiActiveLoopIndex >= 0) {
            while (stwiiCurrentLoopEventIds.length <= stwiiActiveLoopIndex) stwiiCurrentLoopEventIds.push([]);
            stwiiCurrentLoopEventIds[stwiiActiveLoopIndex].push(`${entryObj.world}:${entryObj.uid}`);
        }

        // Track in current build session if present
        if (stwiiCurrentBuild) stwiiCurrentBuild.added.push(ev);

        activationDrafts.delete(compKey);
        activationDrafts.delete(placeholderKey);
    }

    const worldInfoLogSources = [
        new URL('../../../world-info.js', import.meta.url).href,
        new URL('../../vectors/index.js', import.meta.url).href,
    ];
    const generationScriptUrl = new URL('../../../../script.js', import.meta.url).href;

    function releaseWorldInfoConsoleCapture() {
        stopConsoleCapture?.();
        stopConsoleCapture = null;
        nativeOrderCaptureReady = null;
    }

    function captureDebug(original_debug, ...args) {
        if (!realGenerationInProgress) return original_debug.apply(console, args);
        const firstArg = args[0];
        if (typeof firstArg !== 'string' || !(
            firstArg.includes('[WI]') || firstArg.includes('--- BUILDING PROMPT ---')
            || firstArg.includes('--- DONE ---') || firstArg.startsWith('Vectors: Activated ') || /^WI entry \d+ failed probability check, removing from activated entries$/.test(firstArg)
        )) return original_debug.apply(console, args);
        if (firstArg.includes('[WI] --- START WI SCAN')) stwiiDryRunActive = firstArg.includes('(DRY RUN)');
        if (stwiiDryRunActive) return original_debug.apply(console, args);
        // capture WI activation details
        try { handleWiDebugArgs(args); } catch {}

        // Split entry diagnostics are not scan/loop boundaries. Keep the
        // same diagnostic text, without parsing it as a control message.
        if (/^\[WI\] Entry \d+$/.test(firstArg)) {
            if (stwiiCurrentBuild) pushBounded(stwiiCurrentBuild.logs,
                args.map(a => typeof a === 'string' ? a : '').join(' '), STWII.MAX_BUILD_LOGS);
            return original_debug.apply(console, args);
        }
        // Track build session boundaries and capture counts (ignore DRY RUNs)
        try {
            const first = String(args[0] ?? '');
            const asText = args.map(a => (typeof a === 'string' ? a : '')).join(' ');
            if (stwiiCurrentBuild && asText) pushBounded(stwiiCurrentBuild.logs, asText, STWII.MAX_BUILD_LOGS);

            // Start/end markers
            if (asText.includes('[WI] --- START WI SCAN')) startBuildSession(true);
            if (first.includes('--- BUILDING PROMPT ---') && !stwiiCurrentBuild) startBuildSession();
            if (first.includes('--- DONE ---')) endBuildSession();

            // Detect WI scan start to reset loop counts; track DRY RUNs
            if (asText.includes('[WI] --- START WI SCAN')) {
                stwiiDryRunActive = asText.includes('(DRY RUN)');
                const countMatch = asText.match(/START WI SCAN \(on (\d+) messages/);
                stwiiCurrentScanMessageCount = !stwiiDryRunActive && countMatch
                    ? Number(countMatch[1]) : null;
                stwiiCurrentLoopCounts = [];
                stwiiCurrentLoopEntryIds = [];
                stwiiCurrentLoopEventIds = [];
                stwiiActiveLoopIndex = -1;
            }

            // Capture per-loop counts (non-dry run only), and try to capture the array of entries printed by engine
            const mLoop = asText.match(/Successfully\s+activated\s+(\d+)\s+new\s+entries\s+to\s+prompt/i);
            if (mLoop && !stwiiDryRunActive && Array.isArray(stwiiCurrentLoopCounts)) {
                const n = Number(mLoop[1]);
                if (Number.isFinite(n)) {
                    stwiiCurrentLoopCounts.push(n);
                    if (Array.isArray(stwiiCurrentLoopEntryIds)) {
                        let ids = null;
                        try {
                            for (const arg of args) {
                                if (Array.isArray(arg) && arg.length === n && arg.every(o => o && typeof o === 'object' && ('uid' in o) && ('world' in o))) {
                                    ids = arg.map(o => `${o.world}:${o.uid}`);
                                    break;
                                }
                            }
                        } catch {}
                        stwiiCurrentLoopEntryIds.push(ids);
                    }
                }
            }

            // Capture final "Adding N entries to prompt" (ignore "Hypothetically")
            const mAdd = asText.match(/\[\s*WI\s*\]\s+Adding\s+(\d+)\s+entries\s+to\s+prompt\b/i);
            if (mAdd && !stwiiDryRunActive) {
                const n = Number(mAdd[1]);
                if (Number.isSafeInteger(n) && stwiiCurrentBuild) stwiiCurrentBuild.finalCount = n;
            }
        } catch {}

        // No UI changes here: zero-entry and dry-run debug logs are not definitive.
        return original_debug.apply(console, args);
    }

    function captureLog(original_log, ...args) {
        if (!realGenerationInProgress) return original_log.apply(console, args);
        const firstArg = args[0];
        if (typeof firstArg !== 'string' || !(
            firstArg.includes('[WI]') || firstArg.includes('--- BUILDING PROMPT ---')
            || firstArg.includes('--- DONE ---') || firstArg.startsWith('Vectors: Activated ') || /^WI entry \d+ failed probability check, removing from activated entries$/.test(firstArg)
        )) return original_log.apply(console, args);
        if (firstArg.includes('[WI] --- START WI SCAN')) stwiiDryRunActive = firstArg.includes('(DRY RUN)');
        if (stwiiDryRunActive) return original_log.apply(console, args);
        // capture WI activation details (just in case)
        try { handleWiDebugArgs(args); } catch {}

        // Track build session boundaries and capture counts (ignore DRY RUNs)
        try {
            const first = String(args[0] ?? '');
            const asText = args.map(a => (typeof a === 'string' ? a : '')).join(' ');
            if (stwiiCurrentBuild && asText) pushBounded(stwiiCurrentBuild.logs, asText, STWII.MAX_BUILD_LOGS);

            // Start/end markers
            if (asText.includes('[WI] --- START WI SCAN')) startBuildSession(true);
            if (first.includes('--- BUILDING PROMPT ---') && !stwiiCurrentBuild) startBuildSession();
            if (first.includes('--- DONE ---')) endBuildSession();

            // Loop delimiters for per-loop collection
            const mLoopStart = asText.match(/\[WI\]\s+---\s+LOOP\s+#(\d+)\s+START\s+---/i);
            if (mLoopStart && Array.isArray(stwiiCurrentLoopEventIds)) {
                const idx = Number(mLoopStart[1]) - 1;
                if (Number.isFinite(idx) && idx >= 0) {
                    while (stwiiCurrentLoopEventIds.length <= idx) stwiiCurrentLoopEventIds.push([]);
                    stwiiActiveLoopIndex = idx;
                }
            }
            const mLoopResult = asText.match(/\[WI\]\s+---\s+LOOP\s+#(\d+)\s+RESULT\s+---/i);
            if (mLoopResult) {
                stwiiActiveLoopIndex = -1;
            }

            // Detect WI scan start to reset loop counts; track DRY RUNs
            if (asText.includes('[WI] --- START WI SCAN')) {
                stwiiDryRunActive = asText.includes('(DRY RUN)');
                const countMatch = asText.match(/START WI SCAN \(on (\d+) messages/);
                stwiiCurrentScanMessageCount = !stwiiDryRunActive && countMatch
                    ? Number(countMatch[1]) : null;
                stwiiCurrentLoopCounts = [];
                stwiiCurrentLoopEntryIds = [];
            }

            // Capture per-loop counts (non-dry run only), and try to capture the array of entries printed by engine
            const mLoop = asText.match(/Successfully\s+activated\s+(\d+)\s+new\s+entries\s+to\s+prompt/i);
            if (mLoop && !stwiiDryRunActive && Array.isArray(stwiiCurrentLoopCounts)) {
                const n = Number(mLoop[1]);
                if (Number.isFinite(n)) {
                    stwiiCurrentLoopCounts.push(n);
                    if (Array.isArray(stwiiCurrentLoopEntryIds)) {
                        let ids = null;
                        try {
                            for (const arg of args) {
                                if (Array.isArray(arg) && arg.length === n && arg.every(o => o && typeof o === 'object' && ('uid' in o) && ('world' in o))) {
                                    ids = arg.map(o => `${o.world}:${o.uid}`);
                                    break;
                                }
                            }
                        } catch {}
                        stwiiCurrentLoopEntryIds.push(ids);
                    }
                }
            }

            // Capture final "Adding N entries to prompt" (ignore "Hypothetically")
            const mAdd = asText.match(/\[\s*WI\s*\]\s+Adding\s+(\d+)\s+entries\s+to\s+prompt\b/i);
            if (mAdd && !stwiiDryRunActive) {
                const n = Number(mAdd[1]);
                if (Number.isSafeInteger(n) && stwiiCurrentBuild) stwiiCurrentBuild.finalCount = n;
            }
        } catch {}

        // No UI changes here: zero-entry and dry-run debug logs are not definitive.
        return original_log.apply(console, args);
    }

    function startWorldInfoConsoleCapture() {
        releaseWorldInfoConsoleCapture();
        // Only likely World Info diagnostics need a source check. Ordinary
        // console calls are forwarded immediately without allocating Error.stack.
        const restore = [],owned=[];
        for (const [method, collect] of [['debug', captureDebug], ['log', captureLog]]) {
            const descriptor = Object.getOwnPropertyDescriptor(console, method);
            if (!descriptor?.configurable || !descriptor.writable || typeof descriptor.value !== 'function') continue;
            const capture = function captureWorldInfoConsole(...args) {
                const first = args[0];
                const interceptorAbort = method === 'debug' && first === 'Generation aborted by extension interceptors';
                // Ignore (never trust) individual success lines for native
                // rows. Header, loop summary and final list each retain the
                // caller check. A matching UID or a neighbouring log is insufficient.
                if(realGenerationInProgress&&method==='debug'&&typeof first==='string'&&
                    first.endsWith(' activation successful, adding to prompt')&&
                    typeof stwiiCurrentBuild!=='undefined'&&stwiiCurrentBuild?.processing?.has(args[1])&&
                    nativeOrderCaptureReady?.())return descriptor.value.apply(console,args);
                // These native diagnostics contain no evidence used by the reader.
                // Forward them untouched, without accepting anything on their authority.
                if (realGenerationInProgress && typeof first === 'string' && (
                    (typeof stwiiDryRunActive !== 'undefined' && stwiiDryRunActive && !interceptorAbort &&
                        !first.includes('[WI] --- START WI SCAN')) ||
                    /^\[WI\] (?:--- (?:PROBABILITY CHECKS|BUDGET OVERFLOW CHECK) ---|Search done\. Found \d+ possible entries\.|Scan state|Setting scan state|No probability checks to do|No new entries activated\.)$/.test(first) ||
                    (/^\[WI\] Entry \d+$/.test(first) && (args[1] === 'disabled' || args[1] === 'has no keys defined, skipped'))
                )) return descriptor.value.apply(console, args);
                if (realGenerationInProgress && typeof first === 'string' && (
                    interceptorAbort || first.includes('[WI]') || first.includes('--- BUILDING PROMPT ---')
                    || first.includes('--- DONE ---') || first.startsWith('Vectors: Activated ')
                    || /^WI entry \d+ failed probability check, removing from activated entries$/.test(first)
                )) {
                    const frames = (new Error().stack ?? '').split('\n', 4);
                    const callerIndex = frames.findIndex(frame => frame.includes('captureWorldInfoConsole')) + 1;
                    const caller = callerIndex > 0 ? frames[callerIndex] ?? '' : '';
                    if (interceptorAbort) {
                        if (caller.includes(generationScriptUrl + ':') || caller.includes(generationScriptUrl + '?')) onGenerationStopped();
                    } else if (worldInfoLogSources.some(source => caller.includes(source + ':') || caller.includes(source + '?'))) {
                        return collect(descriptor.value, ...args);
                    }
                }
                return descriptor.value.apply(console, args);
            };
            Object.defineProperty(console, method, { ...descriptor, value: capture });
            owned.push([method,capture]);
            restore.push(() => {
                if (Object.getOwnPropertyDescriptor(console, method)?.value === capture) {
                    Object.defineProperty(console, method, descriptor);
                }
            });
        }
        nativeOrderCaptureReady=()=>owned.length===2&&owned.every(([method,fn])=>console[method]===fn);
        stopConsoleCapture = () => restore.forEach(release => release());
    }

    // Register the three commands with ownership-aware teardown. The host
    // exposes a static commands registry; never delete a later replacement.
    const registeredCommands = new Map();
    function registerOwnedCommand(command) {
        const previous = SlashCommandParser.commands[command.name];
        SlashCommandParser.addCommandObject(command);
        registeredCommands.set(command.name, { command, previous });
    }
    function releaseOwnedCommands() {
        for (const [name, { command, previous }] of registeredCommands) {
            if (SlashCommandParser.commands[name] !== command) continue;
            if (previous === undefined) delete SlashCommandParser.commands[name];
            else SlashCommandParser.commands[name] = previous;
        }
        registeredCommands.clear();
    }

// Optional teardown to remove UI and unpatch console
window.STWII.destroy = function() {
    clearListTitles();
    pendingCapture = null;
    if (globalThis.stwii_beginWorldInfoCapture === beginScanCapture) delete globalThis.stwii_beginWorldInfoCapture;
    insight.clear();
    insightTokens.clear();
    if (STWII.loreInsight === insight) delete STWII.loreInsight;
    if (STWII.loreTokenCountV1 === tokenBridge) delete STWII.loreTokenCountV1;
    tokenSummaryRequest++;
    tokenSummaryPending = -1;
    realGenerationInProgress = false;
    pendingEntries = [];
    lastLiveReport = null;
    lastReportBuild = null;
    stwiiCurrentBuild = null;
    badgeToken++;
    // New completion hooks have explicit teardown; no lingering token work.
    try {
        eventSource.removeListener?.(event_types.GENERATION_ENDED, onUnscopedCompletion);
        eventSource.removeListener?.(event_types.MESSAGE_RECEIVED, onVisibleMessageReceived);
        eventSource.removeListener?.(event_types.GENERATION_STOPPED, onUnscopedStopped);
        eventSource.removeListener?.(generationStartEvent, beginRealGeneration);
        eventSource.removeListener?.(event_types.WORLDINFO_ENTRIES_LOADED, onWorldInfoEntriesLoaded);
        eventSource.removeListener?.(event_types.CHAT_CHANGED, onChatChanged);
        eventSource.removeListener?.(event_types.APP_READY, syncBookDock);
        eventSource.removeListener?.(event_types.WORLD_INFO_ACTIVATED, onWorldInfoActivated);
        eventSource.removeListener?.(event_types.GENERATE_AFTER_DATA, onGenerateAfterData);
    } catch {}
    releaseOwnedCommands();
    if (STWII.recordStloJevRecall === recordStloJevRecall) delete STWII.recordStloJevRecall;
    jevRecall.reset();
    linkedLoreClickSerial++;
    abortLinkedLoreOpen();
    closeLoreViewer();
    releaseWorldInfoConsoleCapture();
    releasePromptTrace();noteBeforeScan=null;
    setConfigPanelOpen(false);
    // Release an active gesture and its timers before removing the trigger.
    trigger.removeEventListener('pointerdown', beginGesture);
    cancelGesture();
    clearTimeout(clickSuppressionTimer);
    clickSuppressionTimer = null;
    suppressNextClick = false;
    try {
        const t = window.STWII.trigger;
        if (t && t.parentNode) t.parentNode.removeChild(t);
        const p = window.STWII.panel;
        if (p && p.parentNode) p.parentNode.removeChild(p);
        const c = window.STWII.configPanel;
        if (c && c.parentNode) c.parentNode.removeChild(c);
        window.removeEventListener('resize', schedulePositionRepair);
        window.removeEventListener('orientationchange', schedulePositionRepair);
        window.visualViewport?.removeEventListener?.('resize', schedulePositionRepair);
        window.visualViewport?.removeEventListener?.('scroll', schedulePositionRepair);
        if (positionRepairFrame !== null) cancelAnimationFrame(positionRepairFrame);
        STWII.repairPositions = null;
    } catch {}
    window.STWII.initialized = false;
    delete STWII.isBookDocked;
    globalThis.STLOTopBar?.sync?.();
};

    registerOwnedCommand(SlashCommand.fromProps({ name: 'wi-triggered',
        callback: (args, value)=>{
            return JSON.stringify(currentEntryList);
        },
        returns: wiT('command.triggered.returns'),
        helpString: wiT('command.triggered.help'),
    }));

    registerOwnedCommand(SlashCommand.fromProps({
        name: 'wi-position-reset',
        callback: () => {
            resetWiTriggerPosition();
            return wiT('command.reset.done');
        },
        returns: wiT('command.reset.returns'),
        helpString: wiT('command.reset.help'),
    }));

    // Generate a keyword frequency report from captured activation events (popup with declared options)
    registerOwnedCommand(SlashCommand.fromProps({
        name: 'wi-report',
        returns: wiT('command.report.returns'),
        helpString: wiT('command.report.help'),
        callback: async () => {
            // Prefer the current RAM report even if its saved copy was capped.
            const compact = chat_metadata.stwiiLastReport;
            const freshMemory = lastLiveReport?.chatId === getCurrentChatId() ? lastLiveReport : null;
            const legacyBuild = Array.isArray(chat_metadata.stwiiBuilds) ? chat_metadata.stwiiBuilds.at(-1) : null;
            const lastBuild = freshMemory || compact || legacyBuild;
            let events = [];
            if (Array.isArray(lastBuild?.added)) {
                events = lastBuild.added;
            } else {
                const all = Array.isArray(chat_metadata.stwiiActivationEvents) ? chat_metadata.stwiiActivationEvents : [];
                const n = Number(chat_metadata.stwiiLastAddedCount);
                events = Number.isFinite(n) && n > 0 && all.length >= n ? all.slice(-n) : all;
            }

            // Hide events from hidden lorebooks for non-admins (same rules as panel)
            const adminBypass = isAdmin();

            // Panel-only per-user visibility for Z- lorebooks.
            // - Exempt "9Z Universal Commands" (visible to everyone)
            // - Z-<handle>-* is visible only to matching user (admins see all)
            // - Other 9Z remain hidden for non-admins
            const norm = (s) => (typeof s === 'string' ? s : '').trim();

            // Extract single handle after "Z-", e.g. "Z-alice-..." => "alice"
            // Allows "Z-alice" (no trailing dash) as well.
            const extractZHandle = (world) => {
                const m = norm(world).match(/^Z-([^-\s]+)(?:-|$)/);
                return m ? m[1] : null;
            };

            // Provided by the host app; fallback to empty if unavailable.
            const currentHandle = (typeof getCurrentUserHandle === 'function' ? getCurrentUserHandle() : '')
                .trim();

            const isHiddenWorld = (w)=> {
                const s = norm(w);
                if (s === '9Z Universal Commands') return false; // exemption

                // Per-user visibility for Z- lorebooks:
                const h = extractZHandle(s);
                if (h) {
                    // Hide if the embedded handle does not match the current user
                    return h !== currentHandle;
                }

                // Keep other 9Z hidden for non-admins
                return s.startsWith('9Z');
            };

            if (!adminBypass) {
                events = events.filter(ev => !isHiddenWorld(ev.world));
            }

            // Build keyword overrides from build logs (diagnostic parsing per loop)
            const logLines = Array.isArray(lastBuild?.logs) ? lastBuild.logs : [];
            const loopRanges = [];
            if (logLines.length) {
                for (let i = 0; i < logLines.length; i++) {
                    const mStart = (logLines[i] || '').match(/\[WI\]\s+---\s+LOOP\s+#(\d+)\s+START\s+---/i);
                    if (mStart) {
                        const n = Number(mStart[1]);
                        let j = i + 1;
                        for (; j < logLines.length; j++) {
                            const mEnd = (logLines[j] || '').match(/\[WI\]\s+---\s+LOOP\s+#(\d+)\s+RESULT\s+---/i);
                            if (mEnd) break;
                        }
                        loopRanges[n - 1] = [i, j];
                    }
                }
            }
            const idsByLoopDiag = Array.isArray(lastBuild?.loopEntryIds) ? lastBuild.loopEntryIds :
                (Array.isArray(chat_metadata.stwiiLastLoopEntryIds) ? chat_metadata.stwiiLastLoopEntryIds : null);
            // A WI processing header identifies a book + UID. Subsequent
            // detail lines only belong to it until the next header/UID/loop.
            function isEntryProcessingLine(line, uid, world) {
                const match = /^\[WI\]\s+Entry\s+(\d+)\s+from\s+'(.*)'\s+processing(?:\s|$)/.exec(line);
                return !!match && Number(match[1]) === uid && (!world || match[2] === world);
            }
            function isEntryLogDetail(line, uid) {
                const match = /^\[WI\]\s+Entry\s+(\d+)\s+(.+)/.exec(line);
                return !!match && Number(match[1]) === uid &&
                    !/^from\s+'.*'\s+processing(?:\s|$)/.test(match[2]);
            }
            const overrideById = new Map();
            if (idsByLoopDiag && idsByLoopDiag.length && loopRanges.length && logLines.length) {
                for (let i = 0; i < idsByLoopDiag.length; i++) {
                    const ids = idsByLoopDiag[i];
                    if (!Array.isArray(ids)) continue;
                    const range = loopRanges[i];
                    const start = Array.isArray(range) ? range[0] : 0;
                    const end = Array.isArray(range) ? range[1] : (logLines.length - 1);
                    for (const id of ids) {
                        const parts = String(id).split(':');
                        const uid = Number(parts.at(-1));
                        const worldName = parts.slice(0, -1).join(':') || null;
                        if (!Number.isFinite(uid)) continue;
                        let idx = -1;
                        for (let k = start; k <= end; k++) {
                            const ln = logLines[k] || '';
                            if (isEntryProcessingLine(ln, uid, worldName)) { idx = k; break; }
                        }
                        if (idx < 0) continue;
                        // Scan a short window after the processing line to robustly capture primary/logic/secondary
                        let prim = null, logic = null, sec = [];
                        for (let k2 = idx + 1; k2 <= Math.min(end, idx + 6); k2++) {
                            const lnN = logLines[k2] || '';
                            if (!isEntryLogDetail(lnN, uid)) break;
                            if (!prim) {
                                let m1 = lnN.match(/activated by primary key match\s+(.+)/i);
                                if (m1 && m1[1]) prim = m1[1].trim();
                                if (!prim) {
                                    const m2 = lnN.match(/Entry with primary key match\s+(.+?)\s+has secondary keywords/i);
                                    if (m2 && m2[1]) prim = m2[1].trim();
                                }
                            }
                            if (!logic) {
                                const m3 = lnN.match(/activated\.\s+\((AND ANY|AND ALL|NOT ANY|NOT ALL)\)\s*(?:Found (?:match|not matching) secondary keyword\s+(.+)|No secondary keywords found|All secondary keywords found)/i);
                                if (m3) {
                                    logic = m3[1].replace(/\s+/g, '_');
                                    if (m3[2]) sec.push(m3[2].trim());
                                }
                                // Also catch the "Checking with logic logic (N) ['AND_ANY', 0]" variant
                                const mLogicBracket2 = lnN.match(/Checking with logic\s+logic\s*\(\d+\)\s*\[['"]?(AND_ANY|AND_ALL|NOT_ANY|NOT_ALL)['"]?/i);
                                if (mLogicBracket2 && mLogicBracket2[1] && !logic) {
                                    logic = mLogicBracket2[1];
                                }
                            }
                        }
                        if (prim || sec.length || logic) {
                            overrideById.set(String(id), { primary: prim || null, logic: logic || null, secondary: sec });
                        }
                    }
                }
            }

            // Diagnostic fallback: parse primary/secondary by scanning all logs for the given UID
            function parseFromLogsByUid(lines, uid, world) {
                if (!Array.isArray(lines) || !Number.isFinite(uid)) return null;
                let lastIdx = -1;
                for (let i = 0; i < lines.length; i++) {
                    const t = lines[i] || '';
                    if (isEntryProcessingLine(t, uid, world)) {
                        lastIdx = i;
                    }
                }
                if (lastIdx < 0) return null;
                // Stop at another entry/header/loop rather than borrowing its keywords.
                let prim = null, logic = null, sec = [];
                for (let k = lastIdx + 1; k <= Math.min(lines.length - 1, lastIdx + 6); k++) {
                    const lnN = lines[k] || '';
                    if (!isEntryLogDetail(lnN, uid)) break;
                    if (!prim) {
                        let m1 = lnN.match(/activated by primary key match\s+(.+)/i);
                        if (m1 && m1[1]) prim = m1[1].trim();
                        if (!prim) {
                            const m2 = lnN.match(/Entry with primary key match\s+(.+?)\s+has secondary keywords/i);
                            if (m2 && m2[1]) prim = m2[1].trim();
                        }
                    }
                    if (!logic) {
                        const m3 = lnN.match(/activated\.\s+\((AND ANY|AND ALL|NOT ANY|NOT ALL)\)\s*(?:Found (?:match|not matching) secondary keyword\s+(.+)|No secondary keywords found|All secondary keywords found)/i);
                        if (m3) {
                            logic = m3[1].replace(/\s+/g, '_');
                            if (m3[2]) sec.push(m3[2].trim());
                        }
                        // Also catch logic-only bracket line
                        const mLogicBracket2 = lnN.match(/Checking with logic\s+logic\s*\(\d+\)\s*\[['"]?(AND_ANY|AND_ALL|NOT_ANY|NOT_ALL)['"]?/i);
                        if (mLogicBracket2 && mLogicBracket2[1] && !logic) {
                            logic = mLogicBracket2[1];
                        }
                    }
                }
                if (prim || sec.length || logic) return { primary: prim || null, logic: logic || null, secondary: sec };
                return null;
            }

            // Build frequency map: keyword -> { count, entries: Set<string> }
            const freq = new Map();
            const sanitizeComment = (s) => typeof s === 'string'
                ? s.trim().replace(/-\s*S[0-9][0-9A-Za-z.\-]*$/, '').trim()
                : '';
            const fmtEntry = (e) => {
                const c = sanitizeComment(displayWiTitle({ ...e, key: e.keys }));
                return `${e.world}:${e.uid}${c ? ` - ${c}` : ''}`;
            };
            const FORCE_ACTIVATED_KEYWORD = '(force activated)';
            const isForceActivatedEvent = (ev, primaryKw = null, secondaryKws = []) => {
                if (!ev || ev.constant === true) return false;
                if (ev.logic === 'FORCE_ACTIVATE' || ev.reason === 'force_activate') return true;
                const hasPrimary = typeof primaryKw === 'string' && primaryKw.length > 0;
                const hasSecondary = Array.isArray(secondaryKws) && secondaryKws.filter(Boolean).length > 0;
                return ev.reason === 'vector' && !hasPrimary && !hasSecondary;
            };

            // Track entries that had explicit keywords and those that were primary-only
            const entriesWithKeywords = new Set();
            const primaryOnlyEntries = new Set();

            if (events.length) {
                for (const ev of events) {
                    // Jev is a recall source, not a matched keyword.
                    if (ev.jevConfirmed === true || ev.constant === true) continue;
                    const entryIdent = fmtEntry(ev);
                    const ov = overrideById.get(`${ev.world}:${ev.uid}`) || parseFromLogsByUid(logLines, ev.uid, ev.world) || null;
                    const primaryUse = ev.primary || ov?.primary || null;
                    const secondaryUse = Array.isArray(ev.secondary) && ev.secondary.length ? ev.secondary : (ov?.secondary ?? []);
                    const kws = isForceActivatedEvent(ev, primaryUse, secondaryUse)
                        ? [FORCE_ACTIVATED_KEYWORD]
                        : []
                            .concat(primaryUse ? [primaryUse] : [])
                            .concat(secondaryUse);

                    if (kws.length > 0) {
                        entriesWithKeywords.add(entryIdent);
                    } else if (ev.constant !== true) {
                        primaryOnlyEntries.add(entryIdent);
                        // Ensure at least placeholder contributes if somehow missing and not a constant activation
                        kws.push('(no keyword)');
                    }

                    for (const kw of kws) {
                        if (!freq.has(kw)) freq.set(kw, { count: 0, entries: new Set() });
                        const rec = freq.get(kw);
                        rec.count += 1;
                        rec.entries.add(entryIdent);
                    }
                }
            }

            // Remove from "(no keyword)" any entries that also appeared with explicit keywords, and align its count
            if (freq.has('(no keyword)')) {
                const p = freq.get('(no keyword)');
                const filtered = new Set([...p.entries].filter(e => !entriesWithKeywords.has(e)));
                p.entries = filtered;
                p.count = filtered.size;
            }

            const sorted = [...freq.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));

            // Build popup content with classes (no inline styles)
            const container = document.createElement('div');
            container.classList.add('stwii-report-container');

            const title = document.createElement('div');
            title.classList.add('stwii-report-title');
            title.textContent = wiT('report.title');
            container.append(title);

            const summary = document.createElement('div');
            summary.classList.add('stwii-report-summary');
            const addedCount = events.length;
            summary.textContent = events.length
                ? wiT('report.summary', addedCount, sorted.length)
                : wiT('report.empty');
            container.append(summary);
            if (lastBuild?.truncated || lastBuild?.incomplete) {
                const notice = document.createElement('div');
                notice.classList.add('stwii-report-summary');
                notice.textContent = wiT(lastBuild.incomplete ? 'report.incomplete' : 'report.truncated');
                container.append(notice);
            }

            // Loop breakdown (from latest non-dry run)
            // Show counts after applying hidden-book filtering
            const loops = Array.isArray(lastBuild?.loopCounts) ? lastBuild.loopCounts :
                    (Array.isArray(chat_metadata.stwiiLastLoopCounts) ? chat_metadata.stwiiLastLoopCounts : []);
            if (loops.length > 0) {
                const loopDiv = document.createElement('div');
                loopDiv.classList.add('stwii-report-summary');

                const idsByLoop = Array.isArray(lastBuild?.loopEntryIds) ? lastBuild.loopEntryIds :
                        (Array.isArray(chat_metadata.stwiiLastLoopEntryIds) ? chat_metadata.stwiiLastLoopEntryIds : null);
                const validIds = new Set(events.map(ev => `${ev.world}:${ev.uid}`));

                const pieces = loops.map((n, i) => {
                    let shown = Number.isFinite(n) ? n : 0;

                    if (idsByLoop && Array.isArray(idsByLoop[i])) {
                        // Use precise ID mapping when available, then filter by visible events
                        shown = idsByLoop[i].filter(id => validIds.has(id)).length;
                    } else {
                        // Fallback approximation: slice by original loop sizes but count only visible events in that range
                        const start = loops.slice(0, i).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
                        const end = start + (Number.isFinite(n) ? n : 0);
                        shown = events.slice(start, end).length;
                    }

                    return wiT('report.loopSummary', i + 1, shown);
                });

                loopDiv.textContent = pieces.join(' • ');
                container.append(loopDiv);
            }

            if (events.length && sorted.length) {
                const freqHeader = document.createElement('div');
                freqHeader.classList.add('stwii-report-subtitle');
                freqHeader.textContent = wiT('report.frequency');
                container.append(freqHeader);

                const table = document.createElement('table');
                table.classList.add('stwii-report-table');

                const thead = document.createElement('thead');
                const headRow = document.createElement('tr');
                for (const labelKey of ['report.keyword', 'report.hits', 'report.entries']) {
                    const th = document.createElement('th');
                    if (labelKey === 'report.hits') th.classList.add('stwii-report-table-count');
                    th.textContent = wiT(labelKey);
                    headRow.append(th);
                }
                thead.append(headRow);
                table.append(thead);

                const tbody = document.createElement('tbody');
                for (const [kw, rec] of sorted) {
                    const row = document.createElement('tr');

                    const keywordCell = document.createElement('td');
                    keywordCell.textContent = kw === '(no keyword)' ? wiT('report.noKeyword')
                        : kw === FORCE_ACTIVATED_KEYWORD ? wiT('report.forceActivated') : kw;
                    row.append(keywordCell);

                    const hitsCell = document.createElement('td');
                    hitsCell.classList.add('stwii-report-table-count');
                    hitsCell.textContent = String(rec.count);
                    row.append(hitsCell);

                    const entriesCell = document.createElement('td');
                    const entries = [...rec.entries].sort((a, b) => a.localeCompare(b));
                    const details = document.createElement('details');
                    details.classList.add('stwii-report-drawer');

                    const detailsSummary = document.createElement('summary');
                    detailsSummary.textContent = wiT('report.entryCount', entries.length);
                    details.append(detailsSummary);

                    const entryList = document.createElement('ul');
                    for (const entry of entries) {
                        const li = document.createElement('li');
                        li.textContent = entry;
                        entryList.append(li);
                    }
                    details.append(entryList);
                    entriesCell.append(details);
                    row.append(entriesCell);

                    tbody.append(row);
                }
                table.append(tbody);
                container.append(table);
            }

            // Per-loop sections (list entries by loop using last non-dry-run loop counts)
            (function renderLoops() {
                const loops = Array.isArray(lastBuild?.loopCounts) ? lastBuild.loopCounts :
                    (Array.isArray(chat_metadata.stwiiLastLoopCounts) ? chat_metadata.stwiiLastLoopCounts : []);
                if (!Array.isArray(loops) || loops.length === 0) return;

                const total = loops.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
                if (!Number.isFinite(total) || total <= 0) return;

                const idsByLoop = Array.isArray(lastBuild?.loopEntryIds) ? lastBuild.loopEntryIds :
                    (Array.isArray(chat_metadata.stwiiLastLoopEntryIds) ? chat_metadata.stwiiLastLoopEntryIds : null);
                let byId = null;
                let offset = 0;
                for (let i = 0; i < loops.length; i++) {
                    const cnt = Number(loops[i]);
                    if (!Number.isFinite(cnt) || cnt <= 0) continue;

                    const header = document.createElement('div');
                    header.classList.add('stwii-report-subtitle');
                    header.textContent = wiT('report.loopTitle', i + 1);
                    container.append(header);

                    let list = [];
                    if (idsByLoop && Array.isArray(idsByLoop[i]) && idsByLoop[i]?.length === cnt) {
                        // Lazily share one lookup across all report sections.
                        byId ??= new Map(events.map(ev => [`${ev.world}:${ev.uid}`, ev]));
                        list = idsByLoop[i].map(id => byId.get(id)).filter(Boolean);
                    } else {
                        const start = offset;
                        const end = Math.min(events.length, start + (Number.isFinite(cnt) ? cnt : 0));
                        list = start < end ? events.slice(start, end) : [];
                    }

                    const ul = document.createElement('ul');
                    for (const ev of list) {
                        const li = document.createElement('li');
                        li.textContent = fmtEntry(ev);
                        if (ev.jevConfirmed === true) {
                            li.textContent += ' · 🔮 ' + wiT('reader.reason.jev');
                            ul.append(li);
                            continue;
                        }

                        // Highlight constants
                        if (ev && ev.constant === true) {
                            li.style.color = 'var(--SmartThemeEmColor)';
                        }

                        // Append matched keywords inline with operation between primary and secondary
                        // Skip keyword suffix for constant entries
                        if (!(ev && ev.constant === true)) {
                            // Examples:
                            //  - "king AND ANY rainbow"
                            //  - "running NOT ANY circle"
                        const ov2 = overrideById.get(`${ev.world}:${ev.uid}`) || parseFromLogsByUid(logLines, ev.uid, ev.world) || null;
                        const primaryKw = ev?.primary || ov2?.primary || null;
                        const secRaw = (Array.isArray(ev?.secondary) && ev.secondary.length ? ev.secondary : (ov2?.secondary ?? [])).filter(Boolean);
                        const uniqSec = Array.from(new Set(secRaw));
                        const logicMap = {
                            AND_ANY: wiT('logic.AND_ANY'),
                            AND_ALL: wiT('logic.AND_ALL'),
                            NOT_ANY: wiT('logic.NOT_ANY'),
                            NOT_ALL: wiT('logic.NOT_ALL'),
                        };
                        const op = logicMap[ev?.logic || ov2?.logic] ?? null;

                        const prim = primaryKw;
                        // Deduplicate if primary also appears among secondaries (case-insensitive)
                        const uniqSecFiltered = prim ? uniqSec.filter(s => String(s).toLowerCase() !== String(prim).toLowerCase()) : uniqSec;

                        let kwText = '';
                        if (isForceActivatedEvent(ev, primaryKw, secRaw)) {
                            kwText = ' ' + wiT('report.forceActivated');
                        } else if (prim && uniqSecFiltered.length) {
                            // Have primary and secondaries; include op if present, otherwise comma-separate
                            if (op) {
                                kwText = ` (${prim} ${op} ${uniqSecFiltered.join(', ')})`;
                            } else {
                                kwText = ` (${prim}, ${uniqSecFiltered.join(', ')})`;
                            }
                        } else if (prim) {
                            // Primary only
                            kwText = ` (${prim})`;
                        } else if (uniqSecFiltered.length) {
                            // Secondary-only; include op if present
                            if (op) {
                                kwText = ` (${op} ${uniqSecFiltered.join(', ')})`;
                            } else {
                                kwText = ` (${uniqSecFiltered.join(', ')})`;
                            }
                        } else {
                            // No captured primary or secondary keywords
                            kwText = ' ' + wiT('report.noKeyword');
                        }

                            if (kwText) {
                                const span = document.createElement('span');
                                span.style.color = 'var(--SmartThemeQuoteColor)';
                                span.textContent = kwText;
                                li.append(span);
                            }
                        }

                        ul.append(li);
                    }
                    container.append(ul);

                    // paragraph break between loops
                    const spacer = document.createElement('div');
                    spacer.classList.add('stwii-report-summary');
                    spacer.textContent = '';
                    container.append(spacer);

                    offset += cnt;
                }
            })();

            // Use Popup API with allowVerticalScrolling
            const popup = new Popup(container, POPUP_TYPE.TEXT, '', {
                allowVerticalScrolling: true,
                okButton: wiT('reader.close'),
                leftAlign: true,
                animation: 'fast',
            });
            popup.dlg.classList.add('stwii-report-popup');
            const releaseLayout = mountChatPopupLayout(popup.dlg);
            try {
                await popup.show();
            } finally {
                releaseLayout();
            }
            return wiT('command.report.done');
        },
    }));
    syncBookDock();
    eventSource.once(event_types.APP_READY,syncBookDock);
};
init();

function openQuickGuide() {
    const ko = /^ko/i.test(getContext().getCurrentLocale?.());
    const panel = buildAmbasaGuide(document, {
  "title": [
    "월드인포인포 사용 안내",
    "WorldInfo Info guide"
  ],
  "starts": {
    "wi": "list",
    "settings": "settings"
  },
  "pages": [
    {
      "key": "list",
      "nav": [
        "주입 목록",
        "Injection list"
      ],
      "heading": [
        "실제로 들어간 로어 확인하기",
        "Check what was actually injected"
      ],
      "lead": [
        "일반 RP 답변을 생성한 뒤 책 버튼을 누르세요. 숫자는 실제 주입을 확인한 로어 항목 수입니다.",
        "Generate a normal RP reply, then press the book. Its number counts entries with confirmed injection."
      ],
      "steps": [
        {
          "icon": "book-open",
          "label": [
            "로어 제목",
            "Entry title"
          ],
          "body": [
            "목록의 제목을 눌러 원문을 열람합니다. 책과 항목 순서를 확인할 수 있습니다.",
            "Select an entry to read it and inspect its book and order."
          ]
        },
        {
          "icon": "circle",
          "label": [
            "발동 방식 아이콘",
            "Activation icons"
          ],
          "body": [
            "파랑은 상시, 초록은 키워드 등 저장된 주입 방식입니다. Jev 호출은 수정 구슬 표시로 구분합니다.",
            "Blue means Always on, green Keywords, and other icons show stored recall modes. Jev has its own recall marker."
          ],
          "color": "#5995ed"
        },
        {
          "icon": "thumbtack",
          "label": [
            "Sticky와 토큰",
            "Sticky and tokens"
          ],
          "body": [
            "Sticky의 남은 유지 횟수와 계측된 로어 토큰 합계도 확인할 수 있습니다.",
            "Check remaining Sticky turns and measured lore token totals."
          ]
        },
        {
          "icon": "circle-info",
          "label": [
            "확인 불가",
            "Unconfirmed"
          ],
          "body": [
            "주입을 증명할 근거가 부족하다는 뜻입니다. 선택됐다는 사실만으로 실제 주입을 인정하지 않습니다.",
            "There is insufficient evidence of injection. A selected entry alone is not proof of injection."
          ]
        }
      ]
    },
    {
      "key": "reader",
      "nav": [
        "로어 열람",
        "Reader"
      ],
      "heading": [
        "원문과 실제 주입 내용은 다를 수 있어요",
        "Original and injected content can differ"
      ],
      "lead": [
        "부분 주입이 증명된 엔트리에서만 원문 전체와 실제 주입 내용 전환 기능이 나타납니다.",
        "The full-text/injected-content switch appears only for entries with proven partial injection."
      ],
      "steps": [
        {
          "icon": "book-open",
          "label": [
            "원문 전체",
            "Full entry"
          ],
          "body": [
            "로어북에 저장된 원문을 그대로 확인합니다.",
            "Read the original saved entry."
          ]
        },
        {
          "icon": "scissors",
          "label": [
            "실제 주입 내용",
            "Injected content"
          ],
          "body": [
            "이번 요청에 포함된 발췌 본문을 읽습니다. 토큰 집계도 실제 주입 내용 기준입니다.",
            "Read the passages included in this request. Token counts use the injected content."
          ]
        },
        {
          "icon": "brain",
          "label": [
            "Jev 선택 점수",
            "Jev selection score"
          ],
          "body": [
            "열람창의 점수는 Jev의 선택 점수입니다. 부분 주입 여부는 별도로 표시됩니다.",
            "The reader shows the Jev selection score. Partial injection is indicated separately."
          ]
        },
        {
          "icon": "book-open",
          "label": [
            "독립 서재 바로가기",
            "Open in library"
          ],
          "body": [
            "로북매 연동이 가능할 때만 펼친 책 버튼이 나타납니다. 누르면 해당 엔트리를 독립 서재에서 엽니다.",
            "The open-book button appears only when Lorebook Manager integration is available. It opens that exact entry."
          ]
        }
      ],
      "demo": {
        "type": "choices",
        "title": [
          "부분 주입 예시",
          "Partial injection example"
        ],
        "options": [
          {
            "label": [
              "원문 전체",
              "Full entry"
            ],
            "body": [
              "1. 첫 만남\n2. 장미를 건넴\n3. 이유를 털어놓음\n4. 카페를 나섬\n5. 기차를 탐\n6. 다음 만남을 약속함",
              "1. First meeting\n2. Gives a rose\n3. Explains the reason\n4. Leaves the cafe\n5. Boards the train\n6. Promises to meet again"
            ],
            "icon": "book-open"
          },
          {
            "label": [
              "실제 주입 내용",
              "Injected passages"
            ],
            "body": [
              "2. 장미를 건넴\n3. 이유를 털어놓음\n6. 다음 만남을 약속함\n\n예시에서는 2, 3, 6번만 전달됩니다. 원문은 그대로 보존됩니다.",
              "2. Gives a rose\n3. Explains the reason\n6. Promises to meet again\n\nOnly these passages are sent in this example. The saved entry remains intact."
            ],
            "icon": "scissors"
          }
        ]
      }
    },
    {
      "key": "insights",
      "nav": [
        "인사이트",
        "Insights"
      ],
      "heading": [
        "왜 발동했는지, 실제로 들어갔는지",
        "Why it triggered and whether it entered"
      ],
      "lead": [
        "책 버튼을 우클릭하거나 길게 누르고 로어 인사이트를 여세요.",
        "Right-click or hold the book button and open Lore Insight."
      ],
      "steps": [
        {
          "icon": "list",
          "label": [
            "활성화 보고서",
            "Activation report"
          ],
          "body": [
            "키워드나 재귀 발동 등 확인 가능한 발동 경로를 살펴봅니다.",
            "Inspect available activation paths, including keywords and recursion."
          ]
        },
        {
          "icon": "chart-simple",
          "label": [
            "최종 요청과 토큰",
            "Final request and tokens"
          ],
          "body": [
            "어떤 로어가 주입되었는지, 어떤 책이 공간을 얼마나 사용했는지 확인합니다.",
            "Check confirmed entries and how much space each book used."
          ]
        },
        {
          "icon": "shield-halved",
          "label": [
            "근거가 없는 경우",
            "Missing evidence"
          ],
          "body": [
            "Outlet이나 확장 경로도 증거를 확인할 수 있을 때만 주입으로 표시됩니다.",
            "Outlets and extension paths count as injected only when evidence is available."
          ]
        }
      ]
    },
    {
      "key": "settings",
      "nav": [
        "설정과 연동",
        "Settings"
      ],
      "heading": [
        "읽기 편한 곳에 책 버튼 두기",
        "Put the book where it is easy to reach"
      ],
      "lead": [
        "책 버튼의 우클릭 또는 길게 누르기로 설정을 엽니다.",
        "Right-click or hold the book button to open settings."
      ],
      "steps": [
        {
          "icon": "gear",
          "label": [
            "챗탑바 표시",
            "Chat top bar"
          ],
          "body": [
            "챗탑바를 사용한다면 책 버튼을 상단에 표시하도록 선택할 수 있습니다.",
            "If you use the chat top bar, place the book button there."
          ]
        },
        {
          "icon": "language",
          "label": [
            "번역문 열람",
            "Read translations"
          ],
          "body": [
            "지원되는 번역 확장에 저장된 번역을 표시할 수 있습니다. 패널을 닫으면 번역 조회도 중단합니다.",
            "Read saved translations from supported extensions. Closing the panel stops translation lookup."
          ]
        },
        {
          "icon": "book",
          "label": [
            "독립 서재 연동",
            "Library integration"
          ],
          "body": [
            "로북매 독립 서재 연동을 켜면 목록에서 항목을 직접 서재로 열 수 있습니다. 열람창의 바로가기와는 다른 선택입니다.",
            "Enable the integration to open entries directly from the list. This is separate from the reader shortcut."
          ]
        },
        {
          "icon": "circle-info",
          "label": [
            "주입 경로 확인",
            "Activation path"
          ],
          "body": [
            "서재에서 바로 열면 월드인포인포 자체 열람창의 주입 경로 정보는 볼 수 없습니다.",
            "Opening directly in the library bypasses the WorldInfo Info reader's activation details."
          ]
        }
      ]
    }
  ]
}, ko, 'list', 'worldinfo-info');
    return new Popup(panel, POPUP_TYPE.TEXT, '', {
        leftAlign: true, allowVerticalScrolling: true, okButton: ko ? '닫기' : 'Close',
    }).show();
}

function buildAmbasaGuide(doc, guide, ko, topic, slug, options = {}) {
    const lang = ko ? 0 : 1, tr = pair => pair[lang], pages = guide.pages;
    const start = guide.starts?.[topic] || topic;
    let active = Math.max(0, pages.findIndex(p => p.key === start));
    const panel = doc.createElement("section");
    panel.dataset.quickGuide = slug;
    panel.className = "ambasa-guide";
    const add = (parent, tag, cls, text) => {
        const el = doc.createElement(tag);
        if (cls) el.className = cls;
        if (text != null) el.textContent = text;
        if (parent) parent.append(el);
        return el;
    };
    const btn = (parent, label, cls, action) => {
        const b = add(parent, "button", cls, label); b.type = "button"; b.addEventListener("click", action); return b;
    };
    const icons = {"wand-magic-sparkles":"\ue2ca","book-open":"\uf518","book":"\uf02d","brain":"\uf5dc","sliders":"\uf1de","circle-info":"\uf05a","magnifying-glass":"\uf002","link":"\uf0c1","circle":"\uf111","ban":"\uf05e","code-merge":"\uf387","scissors":"\uf0c4","compress":"\uf066","pen":"\uf304","floppy-disk":"\uf0c7","arrow-rotate-left":"\uf2ea","clock":"\uf017","file-lines":"\uf15c","users":"\uf0c0","user":"\uf007","user-plus":"\uf234","globe":"\uf0ac","language":"\uf1ab","calendar-days":"\uf073","comment":"\uf075","comments":"\uf086","shuffle":"\uf074","map-location-dot":"\uf5a0","location-dot":"\uf3c5","rotate":"\uf2f1","list":"\uf03a","tag":"\uf02b","thumbtack":"\uf08d","gear":"\uf013","display":"\ue163","shield-halved":"\uf3ed","bars":"\uf0c9","calculator":"\uf1ec","chart-simple":"\ue473","scale-balanced":"\uf24e","plug":"\uf1e6","code-branch":"\uf126","gift":"\uf06b","eye":"\uf06e","font":"\uf031","sort":"\uf0dc","external-link":"\uf35d","chevron-left":"\uf053","chevron-right":"\uf054"};
    const icon = (parent, name, color) => {
        if (!name) return;
        const i = add(parent, options.web ? "span" : "i", options.web ? "ag-glyph" : "fa-solid fa-" + name);
        if (options.web) i.textContent = icons[name] || "\uf05a";
        i.setAttribute("aria-hidden", "true"); if (color) i.style.color = color;
        return i;
    };
    const style = add(panel, "style");
    style.textContent = (options.web ? "@font-face{font-family:AmbasaGuideGlyphs;src:url('../assets/iriver-native/webfonts/fa-solid-900.woff2') format('woff2');font-weight:900}.ambasa-guide .ag-glyph{font-family:AmbasaGuideGlyphs;font-weight:900;font-style:normal}" : "") +
        `.ambasa-guide{width:100%;max-width:36rem;box-sizing:border-box;margin:0 auto;text-align:start;line-height:1.5;overflow-wrap:anywhere;--ag-line:color-mix(in srgb,currentColor 20%,transparent);--ag-soft:color-mix(in srgb,currentColor 6%,transparent)}
        .ambasa-guide *{box-sizing:border-box}
        .ambasa-guide :is(h3,h4,p){margin:0}
        .ambasa-guide .ag-title{font-size:1.13em;font-weight:650;text-align:start;margin:0 0 .6em}
        .ambasa-guide .ag-nav{display:flex;flex-wrap:wrap;gap:3px 5px;border-bottom:1px solid var(--ag-line);padding-bottom:7px;margin-bottom:12px}
        .ambasa-guide .ag-button{appearance:none;font:inherit;color:inherit;background:transparent;border:1px solid transparent;box-shadow:none;border-radius:5px;padding:4px 8px;min-height:30px;min-width:30px;max-width:100%;cursor:pointer;text-align:center}
        .ambasa-guide .ag-nav .ag-button,.ambasa-guide .ag-demo-choices .ag-button{font-size:.88em;line-height:1.3;white-space:normal}
        .ambasa-guide .ag-button:is(:hover,:focus-visible){background:var(--ag-soft);border-color:var(--ag-line)}
        .ambasa-guide .ag-button[aria-pressed=true]{background:var(--ag-soft);border-color:var(--ag-line);font-weight:650}
        .ambasa-guide .ag-button:disabled{opacity:.35;cursor:default}
        .ambasa-guide .ag-body{display:grid;gap:10px;min-width:0}
        .ambasa-guide .ag-body h4{font-size:1.06em;line-height:1.35;font-weight:650}
        .ambasa-guide .ag-lead{opacity:.87;font-size:.94em}
        .ambasa-guide .ag-steps{display:grid;gap:0;min-width:0}
        .ambasa-guide .ag-step{display:grid;grid-template-columns:27px minmax(0,1fr);align-items:start;gap:8px;padding:9px 0;border-top:1px solid var(--ag-line)}
        .ambasa-guide .ag-step:first-child{border-top:0}
        .ambasa-guide .ag-step-icon{display:grid;place-items:center;border-radius:5px;background:var(--ag-soft);height:27px}
        .ambasa-guide .ag-step strong{display:block;font-weight:650;font-size:.95em;margin:0 0 2px}
        .ambasa-guide .ag-step p{font-size:.92em;line-height:1.48}
        .ambasa-guide .ag-demo{border:1px solid var(--ag-line);padding:10px;border-radius:7px;display:grid;gap:8px;min-width:0}
        .ambasa-guide .ag-demo strong{font-size:.93em}
        .ambasa-guide .ag-demo-choices{display:flex;flex-wrap:wrap;gap:4px}
        .ambasa-guide .ag-demo-choices i,.ambasa-guide .ag-demo-choices .ag-glyph{margin-inline-end:5px}
        .ambasa-guide .ag-example{white-space:pre-line;background:var(--ag-soft);padding:8px;border-radius:5px;font-size:.92em;line-height:1.5;min-width:0}
        .ambasa-guide .ag-demo-note{font-size:.79em;opacity:.68}
        .ambasa-guide .ag-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-top:12px;border-top:1px solid var(--ag-line);padding-top:9px}
        .ambasa-guide .ag-manual{display:inline-flex;align-items:center;gap:5px;color:inherit;font-size:.87em;text-decoration:underline;text-underline-offset:2px}
        .ambasa-guide .ag-controls{display:flex;align-items:center;gap:4px;margin-inline-start:auto;flex-shrink:0}
        .ambasa-guide .ag-count{font-size:.82em;font-variant-numeric:tabular-nums;min-width:3.2em;text-align:center;opacity:.8}
        .ambasa-guide .ag-budget-bar{height:12px;border-radius:4px;display:flex;overflow:hidden;background:var(--ag-soft)}
        .ambasa-guide .ag-budget-bar>span:first-child{background:#5995ed}
        .ambasa-guide .ag-budget-bar>span:last-child{flex:1;background:#36a269}
        .ambasa-guide input[type=range]{width:100%;max-width:100%;margin:0}
        .ambasa-guide .ag-budget-caption{font-variant-numeric:tabular-nums;font-size:.88em;white-space:pre-line}
        @media(max-width:360px){.ambasa-guide .ag-button{padding:4px 6px}.ambasa-guide .ag-step{grid-template-columns:24px minmax(0,1fr);gap:6px}.ambasa-guide .ag-step-icon{height:24px}}`;
    add(panel,"h3","ag-title",tr(guide.title));
    const nav = add(panel,"nav","ag-nav"); nav.setAttribute("aria-label",ko?"사용 안내 목차":"Guide contents");
    const body = add(panel,"div","ag-body");
    const footer = add(panel,"div","ag-footer");
    const manual = add(footer,"a","ag-manual");
    manual.href = "https://ambasas2.github.io/"+(ko?"ko":"en")+"/"+slug+".html";
    manual.target="_blank"; manual.rel="noopener noreferrer"; icon(manual,"external-link");
    manual.append(doc.createTextNode(ko?"사용설명서 바로가기":"Open user guide"));
    const controls = add(footer,"div","ag-controls");
    const previous = btn(controls,"","ag-button",()=>show(active-1)); icon(previous,"chevron-left"); previous.setAttribute("aria-label",ko?"이전 페이지":"Previous page");
    const count = add(controls,"span","ag-count"); count.setAttribute("role","status");
    const next = btn(controls,"","ag-button",()=>show(active+1)); icon(next,"chevron-right"); next.setAttribute("aria-label",ko?"다음 페이지":"Next page");
    const tabs = pages.map((p,i)=>{const b=btn(nav,tr(p.nav),"ag-button",()=>show(i)); b.dataset.guidePage=p.key; return b;});
    function renderDemo(parent,demo) {
        const sample=add(parent,"section","ag-demo"); add(sample,"strong","",tr(demo.title));
        if(demo.type==="choices"){
            const group=add(sample,"div","ag-demo-choices"); group.setAttribute("role","group"); group.setAttribute("aria-label",tr(demo.title));
            const example=add(sample,"div","ag-example"); example.setAttribute("aria-live","polite");
            const buttons=demo.options.map((o,i)=>{const b=btn(group,"","ag-button",()=>select(i)); b.dataset.guideDemoChoice=String(i); icon(b,o.icon,o.color); b.append(doc.createTextNode(tr(o.label))); return b;});
            function select(i){buttons.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));example.textContent=tr(demo.options[i].body);}
            select(0);
        } else if(demo.type==="budget"){
            add(sample,"p","ag-lead",tr(demo.lead));
            const range=add(sample,"input"); range.type="range";range.min="2000";range.max="6000";range.step="500";range.value="3000";range.setAttribute("aria-label",ko?"책별 예산 예시":"Example book cap");
            const bar=add(sample,"div","ag-budget-bar"); bar.setAttribute("aria-hidden","true"); const used=add(bar,"span"); add(bar,"span");
            const caption=add(sample,"p","ag-budget-caption"); caption.setAttribute("aria-live","polite");
            const render=()=>{const n=Number(range.value);used.style.width=(2000/n*100)+"%";caption.textContent=ko?`최대 ${n.toLocaleString("ko-KR")}토큰\n상시 2,000 / 추가 가능 ${(n-2000).toLocaleString("ko-KR")}`:`Cap ${n.toLocaleString("en-US")} tokens\nAlways on 2,000 / Remaining ${(n-2000).toLocaleString("en-US")}`;};
            range.addEventListener("input",render);render();
        }
        add(sample,"small","ag-demo-note",ko?"연습용 예시입니다. 실제 설정이나 데이터는 바뀌지 않습니다.":"Practice example. No actual settings or data are changed.");
    }
    function show(index){
        if(index<0||index>=pages.length)return;
        active=index;const p=pages[index];panel.dataset.guideActive=p.key;
        tabs.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
        body.replaceChildren();add(body,"h4","",tr(p.heading));add(body,"p","ag-lead",tr(p.lead));
        const steps=add(body,"div","ag-steps");
        for(const step of p.steps){
            const item=add(steps,"div","ag-step");icon(add(item,"span","ag-step-icon"),step.icon,step.color);
            const text=add(item,"div");add(text,"strong","",tr(step.label));add(text,"p","",tr(step.body));
        }
        if(p.demo)renderDemo(body,p.demo);
        previous.disabled=index===0;next.disabled=index===pages.length-1;count.textContent=(index+1)+" / "+pages.length;
        const scroller = panel.closest(".popup-content, .lm-popup-body, dialog");
        if (scroller) scroller.scrollTop = 0;
    }
    show(active);
    return panel;
}

