// SillyTavern empties a message to "..." while a new swipe is written. The chat gets shorter by
// the whole old reply, and the page jumps up to older messages. This leaves just enough empty
// room under the new text that the page stays, and that its bottom is where the view already is,
// so SillyTavern's own scrolling has nowhere to go until the text fills the view.
// Only when the start of the reply is above the view does the view go there, because that is
// where the new text appears.
// A saved swipe is there at once, but its picture comes a moment later. It keeps the old height
// for that moment.
const PICTURE=1500;
export function steadySwipes(chat,{later=setTimeout,cancel=clearTimeout}={}) {
    let before=null, held=null, timer;
    const last=()=>chat.querySelector('.last_mes');
    const bottom=()=>chat.scrollHeight-chat.clientHeight;
    // The chat is a flex column: with a least height of its own a message would be squeezed to it.
    const free=()=>{cancel(timer);if (held) held.style.minHeight=held.style.flexShrink='';held=null;};
    return {
        // At every click, key, scroll and finished reply, so the last look is from just before the swipe.
        look() { const el=last();before=el && {el,height:el.offsetHeight,scroll:chat.scrollTop,low:bottom()-chat.scrollTop<5}; },
        // Straight after SillyTavern changed it, before anything is painted.
        // Another extension may keep the styles of the whole chat in the newest message. They go
        // with its text, and every older message has another height until that extension has put
        // them back. It does so right after this step, so the page is measured one step later.
        async hold() {
            const was=before;await null;
            const el=last();free();
            if (!el || was?.el!==el) return;
            held=el;el.style.flexShrink='0';
            if (el.querySelector('.mes_text')?.textContent.trim()!=='...') {
                el.style.minHeight=was.height+'px';chat.scrollTop=was.scroll;
                const kept=chat.scrollTop;
                timer=later(()=>{const still=Math.abs(chat.scrollTop-kept)<5;free();if (was.low && still) chat.scrollTop=bottom();},PICTURE);
                return;
            }
            const tall=el.offsetHeight+was.scroll+chat.clientHeight;
            el.style.minHeight=tall+'px';chat.scrollTop=was.scroll;
            const start=el.getBoundingClientRect().top-chat.getBoundingClientRect().top;
            if (start<0) chat.scrollTop+=start;
            el.style.minHeight=Math.max(0,Math.ceil(tall-(bottom()-chat.scrollTop)))+'px';
        },
        // The story goes on below, or this is another chat.
        free,
    };
}
