(() => {
    // De automatiske effekter deler pladsen. Frigiv den ved afslutning eller afbrydelse.
    let ejer;
    const koordinator = window.portfolioAutoBevaegelse = {
        reserver(afbryd) {
            if (ejer) return;
            const reservation = { afbryd };
            ejer = reservation;
            return () => {
                if (ejer === reservation) ejer = undefined;
            };
        },
        afbryd() {
            return ejer?.afbryd?.();
        }
    };

    const mus = matchMedia("(hover: hover) and (pointer: fine)");
    const bevaegelse = matchMedia("(prefers-reduced-motion: no-preference)");
    const automatiskNavigation = document.body.hasAttribute("data-automatisk-nav-animation");
    const billetter = [...document.querySelectorAll('nav[aria-label="Portfolio"] > a[data-billet]')];
    const idKort = [...document.querySelectorAll('nav[aria-label="Portfolio"] > a.nav-portraet')];
    const billettyper = [...new Set(billetter.map((billet) => billet.dataset.billet))];
    const foersteForsinkelse = 1000;
    const forsinkelseVedGenoptagelse = 5000;
    const interval = 10000;
    const kortInterval = 15000;
    const proevIgenEfter = 150;
    const maksimalVentetid = 1800;
    let runde = [];
    let seneste;
    let lukSide;

    function blandBilletter() {
        const blandet = [...billettyper];
        for (let i = blandet.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [blandet[i], blandet[j]] = [blandet[j], blandet[i]];
        }
        if (blandet.length > 1 && blandet[0] === seneste) {
            const j = 1 + Math.floor(Math.random() * (blandet.length - 1));
            [blandet[0], blandet[j]] = [blandet[j], blandet[0]];
        }
        return blandet;
    }

    function afspil(papir, klasse, navn, faerdig) {
        papir.classList.add(klasse);
        const animation = papir.getAnimations().find((effekt) => effekt.animationName === navn);
        let aktiv = true;
        function afslut() {
            if (!aktiv) return;
            aktiv = false;
            papir.classList.remove(klasse);
            faerdig();
        }
        if (animation) animation.finished.then(afslut, afslut);
        else afslut();

        return () => {
            afslut();
            animation?.cancel();
        };
    }

    function erIBrug(link) {
        return link.matches(":focus-visible") || (mus.matches && link.matches(":hover"));
    }

    function startIdKort(signal) {
        const udtraek = "--nav-kort-udtraek";
        const synlige = new Set();
        let timer;
        let aktivtKort;

        function vis(kort, animation, frigiv, returnerer = false) {
            const forloeb = { kort, animation, frigiv, returnerer };
            aktivtKort = forloeb;
            function afslut() {
                if (aktivtKort !== forloeb) return;
                aktivtKort = undefined;
                frigiv();
            }
            return animation.finished.then(afslut, afslut);
        }

        function stopKort(bloedt = false) {
            if (!aktivtKort) return;
            const { kort, animation, frigiv, returnerer } = aktivtKort;
            if (bloedt) {
                if (returnerer) return animation.finished.catch(() => {});
                const position = getComputedStyle(kort).getPropertyValue(udtraek);
                animation.cancel();
                return vis(kort, kort.animate(
                    [{ [udtraek]: position }, { [udtraek]: "0px" }],
                    { id: "nav-kort-retur", duration: 160, easing: "ease-out" }
                ), frigiv, true);
            }
            aktivtKort = undefined;
            animation.cancel();
            frigiv();
        }

        function kanPlanlaegge() {
            return !signal.aborted && synlige.size > 0 && !document.hidden && bevaegelse.matches;
        }

        function planlaeg(tidspunkt, ventetid) {
            timer = setTimeout(() => traekKort(tidspunkt), ventetid);
        }

        function traekKort(tidspunkt) {
            timer = undefined;
            if (!kanPlanlaegge()) return;

            const kort = [...synlige].find((link) => {
                const laengde = parseFloat(getComputedStyle(link).getPropertyValue("--nav-kort-traeklaengde"));
                return link.getBoundingClientRect().bottom + laengde <= window.innerHeight;
            });
            if (kort && ![...idKort, ...billetter].some(erIBrug) &&
                !document.querySelector(".billet-papir.gynger") &&
                !kort.querySelector(".nav-portraet-billede").getAnimations().length) {
                const frigiv = koordinator.reserver(() => stopKort(true));
                if (frigiv) {
                    vis(kort, kort.animate([
                        { [udtraek]: "0px", offset: 0, easing: "cubic-bezier(.42, 0, .28, 1)" },
                        { [udtraek]: "var(--nav-kort-traeklaengde)", offset: .49, easing: "cubic-bezier(.38, 0, .58, 1)" },
                        { [udtraek]: "-2px", offset: .81, easing: "ease-out" },
                        { [udtraek]: "1px", offset: .91, easing: "ease-in-out" },
                        { [udtraek]: "0px", offset: 1 }
                    ], { id: "nav-kort-udtraek", duration: 1260 }), frigiv);
                } else if (performance.now() - tidspunkt < maksimalVentetid) {
                    planlaeg(tidspunkt, proevIgenEfter);
                    return;
                }
            }
            const nu = performance.now();
            const naeste = tidspunkt + kortInterval > nu ? tidspunkt + kortInterval : nu + kortInterval;
            planlaeg(naeste, naeste - nu);
        }

        function stopPlan() {
            clearTimeout(timer);
            timer = undefined;
            stopKort();
        }

        function synkroniser() {
            if (!kanPlanlaegge()) {
                stopPlan();
                return;
            }
            if (aktivtKort && !synlige.has(aktivtKort.kort)) stopKort();
            if (timer === undefined) planlaeg(performance.now() + kortInterval, kortInterval);
        }

        const observer = new IntersectionObserver((poster) => {
            for (const post of poster) {
                if (post.intersectionRatio >= .75) synlige.add(post.target);
                else synlige.delete(post.target);
            }
            synkroniser();
        }, { threshold: .75 });

        for (const kort of idKort) {
            observer.observe(kort);
            kort.addEventListener("pointerenter", (event) => {
                if (event.pointerType === "mouse" && mus.matches) koordinator.afbryd();
            }, { signal });
            kort.addEventListener("focus", () => {
                if (kort.matches(":focus-visible")) koordinator.afbryd();
            }, { signal });
        }
        document.addEventListener("visibilitychange", synkroniser, { signal });
        bevaegelse.addEventListener("change", synkroniser, { signal });
        return () => {
            observer.disconnect();
            stopPlan();
        };
    }

    function startSide() {
        const livscyklus = new AbortController();
        const { signal } = livscyklus;
        const synlige = new Set();
        let timer;
        let foersteVipPlanlagt = false;
        let automatisk;
        let tilbageTilRo;

        function stopVip() {
            automatisk?.stop();
            tilbageTilRo?.cancel();
            tilbageTilRo = undefined;
        }

        function kanPlanlaegge() {
            return !signal.aborted && document.readyState === "complete" &&
                synlige.size > 0 && !document.hidden && bevaegelse.matches;
        }

        function planlaeg(forsinkelse, tidspunkt = performance.now() + forsinkelse) {
            if (timer === undefined) timer = setTimeout(() => vaelgBillet(tidspunkt), forsinkelse);
        }

        function vaelgBillet(tidspunkt) {
            timer = undefined;
            if (!kanPlanlaegge()) return;
            function planlaegNaeste() {
                const nu = performance.now();
                const naeste = tidspunkt + interval > nu ? tidspunkt + interval : nu + interval;
                planlaeg(naeste - nu, naeste);
            }
            if (automatisk || tilbageTilRo || billetter.some((billet) =>
                erIBrug(billet) || billet.querySelector(".gynger")
            ) || idKort.some((kort) =>
                erIBrug(kort) || kort.querySelector(".nav-portraet-billede").getAnimations().length
            )) {
                planlaegNaeste();
                return;
            }

            if (!runde.length) runde = blandBilletter();
            const synligeBilletter = [...synlige];
            const position = runde.findIndex((type) =>
                (billettyper.length === 1 || type !== seneste) &&
                synligeBilletter.some((billet) => billet.dataset.billet === type)
            );
            if (position === -1) {
                planlaegNaeste();
                return;
            }

            const billet = synligeBilletter.find((element) => element.dataset.billet === runde[position]);
            const frigiv = koordinator.reserver(() => stopVip());
            if (!frigiv) {
                if (performance.now() - tidspunkt < maksimalVentetid) planlaeg(proevIgenEfter, tidspunkt);
                else planlaegNaeste();
                return;
            }
            planlaegNaeste();
            const papir = billet.querySelector(".billet-papir");
            seneste = runde.splice(position, 1)[0];
            const vip = { papir, billet };
            automatisk = vip;
            vip.stop = afspil(papir, "gynger-automatisk", "billetvip", () => {
                automatisk = undefined;
                frigiv();
            });
        }

        function synkroniser() {
            if (!kanPlanlaegge()) {
                clearTimeout(timer);
                timer = undefined;
                stopVip();
                return;
            }
            if (automatisk && !synlige.has(automatisk.billet)) stopVip();
            if (timer === undefined) {
                planlaeg(foersteVipPlanlagt ? forsinkelseVedGenoptagelse : foersteForsinkelse);
                foersteVipPlanlagt = true;
            }
        }

        function startBrugervip(billet) {
            if (!bevaegelse.matches) return;
            const papir = billet.querySelector(".billet-papir");
            if (papir.classList.contains("gynger")) return;

            function gynge(startvinkel = "0deg") {
                if (!signal.aborted && bevaegelse.matches && erIBrug(billet)) {
                    papir.style.setProperty("--billet-startvinkel", startvinkel);
                    afspil(papir, "gynger", "billetgynge",
                        () => papir.style.removeProperty("--billet-startvinkel"));
                }
            }

            if (tilbageTilRo) return;
            if (!automatisk) {
                const afbrydelse = koordinator.afbryd();
                if (afbrydelse) afbrydelse.then(() => gynge());
                else gynge();
                return;
            }

            const aktivtPapir = automatisk.papir;
            const vinkel = getComputedStyle(aktivtPapir).rotate;
            stopVip();
            if (aktivtPapir === papir) {
                gynge(vinkel);
                return;
            }

            // En anden billet falder kort til ro, før brugerens vip starter.
            const ro = aktivtPapir.animate([{ rotate: vinkel }, { rotate: "0deg" }],
                { duration: 140, easing: "ease-out" });
            const frigiv = koordinator.reserver();
            tilbageTilRo = ro;
            ro.finished.then(() => {
                frigiv?.();
                if (tilbageTilRo !== ro) return;
                tilbageTilRo = undefined;
                gynge();
            }, () => frigiv?.());
        }

        for (const billet of billetter) {
            billet.addEventListener("pointerenter", (event) => {
                if (event.pointerType === "mouse" && mus.matches) startBrugervip(billet);
            }, { signal });
            billet.addEventListener("focus", () => {
                if (billet.matches(":focus-visible")) startBrugervip(billet);
            }, { signal });
        }

        let observer;
        let stopIdKort;
        if (automatiskNavigation) {
            observer = new IntersectionObserver((poster) => {
                for (const post of poster) {
                    if (post.intersectionRatio >= 0.6) synlige.add(post.target);
                    else synlige.delete(post.target);
                }
                synkroniser();
            }, { threshold: 0.6 });
            for (const billet of billetter) observer.observe(billet);

            if (document.readyState !== "complete") {
                window.addEventListener("load", synkroniser, { once: true, signal });
            }
            document.addEventListener("visibilitychange", synkroniser, { signal });
            bevaegelse.addEventListener("change", synkroniser, { signal });
            stopIdKort = startIdKort(signal);
        }

        lukSide = () => {
            livscyklus.abort();
            observer?.disconnect();
            clearTimeout(timer);
            stopVip();
            stopIdKort?.();
        };
    }

    startSide();
    window.addEventListener("pagehide", () => lukSide());
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) startSide();
    });
})();
