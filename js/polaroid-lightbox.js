const lysboks = document.querySelector(".polaroid-lightbox");
const stortFoto = lysboks.querySelector("img");
const lukFoto = lysboks.querySelector(".polaroid-luk");
const reduceretBevaegelse = matchMedia("(prefers-reduced-motion: reduce)");
const desktopFoto = matchMedia("(min-width: 900px) and (hover: hover) and (pointer: fine)");
let aabning;
let fotoAnimation;

for (const polaroid of document.querySelectorAll(".polaroid-link")) {
    polaroid.addEventListener("click", async (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (lysboks.open) return;

        if (aabning?.polaroid === polaroid) return;
        const anmodning = { polaroid };
        aabning = anmodning;
        stortFoto.src = polaroid.href;
        stortFoto.alt = polaroid.getAttribute("aria-label").replace("Forstør ", "");

        try {
            await stortFoto.decode();
        } catch {
            if (aabning === anmodning) window.location.assign(polaroid.href);
            return;
        }

        if (aabning !== anmodning || lysboks.open) return;

        const start = polaroid.querySelector(".polaroid-billedfelt").getBoundingClientRect();
        lysboks.showModal();
        if (reduceretBevaegelse.matches) return;

        if (!desktopFoto.matches) {
            fotoAnimation = stortFoto.animate([{ opacity: 0 }, { opacity: 1 }], 220);
            return;
        }

        const slut = stortFoto.getBoundingClientRect();
        const x = start.left + start.width / 2 - (slut.left + slut.width / 2);
        const y = start.top + start.height / 2 - (slut.top + slut.height / 2);
        const skala = Math.min(start.width / slut.width, start.height / slut.height);

        fotoAnimation = stortFoto.animate([
            { transform: `translate(${x}px, ${y}px) scale(${skala})` },
            { transform: "translate(0, 0) scale(1)" }
        ], { duration: 500, easing: "cubic-bezier(0.2, 0.65, 0.3, 1)" });
    });
}

function lukLysboks() {
    const polaroid = aabning?.polaroid;
    aabning = undefined;
    fotoAnimation?.cancel();
    fotoAnimation = undefined;
    lysboks.close();
    polaroid?.focus({ preventScroll: true });
}

lukFoto.addEventListener("click", lukLysboks);
lysboks.addEventListener("click", (event) => {
    if (event.target === lysboks) lukLysboks();
});
lysboks.addEventListener("cancel", (event) => {
    event.preventDefault();
    lukLysboks();
});

reduceretBevaegelse.addEventListener("change", (event) => {
    if (event.matches) fotoAnimation?.cancel();
});
