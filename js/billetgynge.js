const billetMus = matchMedia("(hover: hover) and (pointer: fine)");
const billetBevaegelse = matchMedia("(prefers-reduced-motion: no-preference)");

function afspilBilletgynge(papir, efterGynge) {
    papir.classList.add("gynger");
    const animation = papir.getAnimations().find((effekt) => effekt.animationName === "billetgynge");

    if (!animation) {
        papir.classList.remove("gynger");
        return;
    }

    let aktiv = true;

    function rydGynge() {
        if (!aktiv) return false;
        aktiv = false;
        papir.classList.remove("gynger");
        return true;
    }

    animation.finished.then(
        () => { if (rydGynge()) efterGynge?.(true); },
        () => { if (rydGynge()) efterGynge?.(false); }
    );

    return () => {
        if (!rydGynge()) return;
        animation.cancel();
        // Lad browseren registrere den afbrudte animation før et nyt hover.
        void papir.offsetWidth;
    };
}

for (const billet of document.querySelectorAll("a[data-billet]")) {
    const papir = billet.querySelector(".billet-papir");
    let afspilIgen = false;

    function startGynge() {
        if (!billetBevaegelse.matches) return;

        if (papir.classList.contains("gynger")) {
            afspilIgen = true;
            return;
        }

        afspilBilletgynge(papir, (afsluttet) => {
            const gentag = afsluttet && afspilIgen;
            afspilIgen = false;

            if (gentag) {
                void papir.offsetWidth;
                startGynge();
            }
        });
    }

    billet.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "mouse" && billetMus.matches) startGynge();
    });

    billet.addEventListener("pointerleave", () => { afspilIgen = false; });

    billet.addEventListener("focus", () => {
        if (billet.matches(":focus-visible")) startGynge();
    });

    billet.addEventListener("blur", () => { afspilIgen = false; });
}

function planlaegBilletvelkomst(navigation) {
    const forsoegNoegle = "portfolioNavIntroPlayed";
    const forsinkelse = 750;
    const billetter = [...navigation.querySelectorAll('a[data-billet]:not([data-billet="retur"])')];
    let afbrudt = false;
    let ventetid;
    let stopGynge;

    function afbrydVelkomst() {
        afbrudt = true;
        clearTimeout(ventetid);
        stopGynge?.();
        stopGynge = undefined;
    }

    navigation.addEventListener("pointerover", (event) => {
        if (event.target.closest("a")) afbrydVelkomst();
    });

    navigation.addEventListener("focus", afbrydVelkomst, true);
    window.addEventListener("pagehide", afbrydVelkomst, { once: true });

    function startVentetid() {
        const kanAfspille = () => billetMus.matches && billetBevaegelse.matches &&
            billetter.some((billet) => billet.getClientRects().length > 0);

        if (!kanAfspille()) return;

        try {
            if (sessionStorage.getItem(forsoegNoegle)) return;
            // En afbrudt velkomst skal heller ikke dukke op efter genindlæsning.
            sessionStorage.setItem(forsoegNoegle, "1");
        } catch {
            return;
        }

        if (afbrudt) return;

        ventetid = setTimeout(() => {
            if (!kanAfspille() || document.hidden || navigation.querySelector("a:hover, a:focus")) return;
            const billet = billetter[Math.floor(Math.random() * billetter.length)];
            stopGynge = afspilBilletgynge(billet.querySelector(".billet-papir"));
        }, forsinkelse);
    }

    if (document.readyState === "complete") {
        startVentetid();
    } else {
        window.addEventListener("load", startVentetid, { once: true });
    }
}

const billetvelkomst = document.querySelector("[data-billet-velkomst]");
if (billetvelkomst) planlaegBilletvelkomst(billetvelkomst);
