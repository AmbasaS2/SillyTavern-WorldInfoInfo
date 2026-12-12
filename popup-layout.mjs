// Chat-relative modal bounds, independent of stored drag offsets and theme width variables.
export function chatPopupInsets(width, height, viewport, chat) {
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const left = clamp(Number(viewport?.offsetLeft) || 0, 0, width - 1);
    const top = clamp(Number(viewport?.offsetTop) || 0, 0, height - 1);
    const right = clamp(left + (Number(viewport?.width) || width), left + 1, width);
    const bottom = clamp(top + (Number(viewport?.height) || height), top + 1, height);
    const chatLeft = Math.max(left, chat?.left ?? left);
    const chatRight = Math.min(right, chat?.right ?? right);
    // An absent, hidden or entirely offscreen chat must not collapse the modal.
    const visibleChat = chatRight > chatLeft && chat?.width > 0;
    const start = visibleChat ? chatLeft : left;
    const end = visibleChat ? chatRight : right;
    const gapX = Math.min(12, (end - start - 1) / 2);
    const gapY = Math.min(12, (bottom - top - 1) / 2);
    return {
        left: start + Math.max(0, gapX),
        right: width - end + Math.max(0, gapX),
        top: top + gapY,
        bottom: height - bottom + gapY,
    };
}

// No layout reads or listeners until a modal actually opens. Native flex/margin
// centering handles content changes without measuring the dialog or polling.
export function mountChatPopupLayout(modal, win = globalThis.window) {
    if (!win?.document || !modal?.style?.setProperty) return () => {};
    const viewport = win.visualViewport;
    let frame = null, released = false;
    const update = () => {
        if (released) return;
        const doc = win.document;
        const width = Math.max(1, doc.documentElement?.clientWidth || win.innerWidth || 1);
        const height = Math.max(1, doc.documentElement?.clientHeight || win.innerHeight || 1);
        const chat = doc.getElementById('sheld')?.getBoundingClientRect();
        const insets = chatPopupInsets(width, height, viewport, chat);
        for (const [side, value] of Object.entries(insets)) {
            modal.style.setProperty('--stwii-popup-' + side, value + 'px');
        }
    };
    const schedule = () => {
        if (released || frame !== null) return;
        frame = win.requestAnimationFrame(() => {
            frame = null;
            update();
        });
    };
    update();
    win.addEventListener('resize', schedule, { passive: true });
    viewport?.addEventListener('resize', schedule, { passive: true });
    viewport?.addEventListener('scroll', schedule, { passive: true });
    return () => {
        if (released) return;
        released = true;
        win.removeEventListener('resize', schedule);
        viewport?.removeEventListener('resize', schedule);
        viewport?.removeEventListener('scroll', schedule);
        if (frame !== null) win.cancelAnimationFrame(frame);
        frame = null;
    };
}
