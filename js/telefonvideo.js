(() => {
    const medier = new Map();
    const visninger = [];
    let vimeoSdk;
    let oensket;
    let aktiv;
    let fuldskaerm;
    let afspilningskoe = Promise.resolve();

    function medTidsfrist(promise, ventetid = 10000) {
        let timer;
        const frist = new Promise((resolve, reject) => {
            timer = setTimeout(() => reject(new Error("Vimeo svarede ikke.")), ventetid);
        });
        return Promise.race([promise, frist]).finally(() => clearTimeout(timer));
    }

    function hentVimeoSdk() {
        if (window.Vimeo?.Player) return Promise.resolve(window.Vimeo.Player);
        if (vimeoSdk) return vimeoSdk;

        const script = document.createElement("script");
        script.src = "https://player.vimeo.com/api/player.js";
        const hent = new Promise((resolve, reject) => {
            script.addEventListener("load", () => resolve(window.Vimeo.Player), { once: true });
            script.addEventListener("error", reject, { once: true });
            document.head.append(script);
        });
        vimeoSdk = medTidsfrist(hent).catch((fejl) => {
            script.remove();
            vimeoSdk = undefined;
            throw fejl;
        });
        return vimeoSdk;
    }

    function hentMedie(adresse) {
        const url = new URL(adresse);
        const [id, kode] = url.pathname.replace(/^\/video\//, "/").split("/").filter(Boolean);
        const hash = url.searchParams.get("h") || kode;
        if (medier.has(id)) return medier.get(id);

        const delingslink = new URL(`https://vimeo.com/${id}${hash ? `/${hash}` : ""}`);
        const embed = new URL(`https://player.vimeo.com/video/${id}`);
        if (hash) embed.searchParams.set("h", hash);
        const appId = url.searchParams.get("app_id");
        if (appId) embed.searchParams.set("app_id", appId);
        for (const [navn, vaerdi] of Object.entries({
            autoplay: 0, preload: "auto", initial_quality: "360p", loop: 0,
            muted: 0, controls: 0, playsinline: 1,
            autopause: 0, keyboard: 0, title: 0, byline: 0, portrait: 0
        })) embed.searchParams.set(navn, vaerdi);

        const oEmbed = new URL("https://vimeo.com/api/oembed.json");
        oEmbed.searchParams.set("url", delingslink);
        oEmbed.searchParams.set("width", "900");
        const thumbnail = fetch(oEmbed, { signal: AbortSignal.timeout(10000) })
            .then((svar) => svar.ok ? svar.json() : null)
            .then((data) => data?.thumbnail_url)
            .catch(() => undefined);
        const medie = { embed, delingslink, thumbnail, tid: 0, afsluttet: false };
        medier.set(id, medie);
        return medie;
    }

    function kanSpille(visning) {
        if (document.hidden || !visning.skaerm.getClientRects().length) return false;
        if (fuldskaerm === visning || document.fullscreenElement === visning.video) return true;
        const boks = visning.skaerm.getBoundingClientRect();
        return boks.bottom > 0 && boks.right > 0 && boks.top < innerHeight && boks.left < innerWidth;
    }

    function visAfspilning(visning, spiller) {
        visning.video.toggleAttribute("data-spiller", spiller);
        visning.play.setAttribute("aria-label", `${spiller ? "Pause" : "Afspil"} – ${visning.titel}`);
        if (spiller) {
            visning.video.setAttribute("data-vist", "");
            visning.cover.hidden = true;
            visning.afspiller.hidden = false;
            visning.fullscreen.hidden = false;
            visning.undertekster.hidden = !visning.tekstspor;
        }
    }

    function visVentetid(visning, venter) {
        if (venter) {
            visning.play.setAttribute("aria-busy", "true");
            visning.play.setAttribute("aria-label", `Indlæser – ${visning.titel}`);
        } else {
            clearTimeout(visning.startfrist);
            visning.play.removeAttribute("aria-busy");
            const spiller = visning.video.hasAttribute("data-spiller");
            visning.play.setAttribute("aria-label", `${spiller ? "Pause" : "Afspil"} – ${visning.titel}`);
        }
    }

    function visFejl(visning, besked) {
        visning.fejltekst.textContent = besked + " ";
        visning.fejl.hidden = false;
    }

    function fjernAfspiller(visning) {
        visning.player?.destroy().catch(() => {});
        visning.player = undefined;
        visning.forberedelse = undefined;
        visning.afspiller.replaceChildren();
        visning.afspiller.hidden = true;
        visning.cover.hidden = false;
        visning.fullscreen.hidden = true;
        visning.undertekster.hidden = true;
        visning.undertekster.setAttribute("aria-pressed", "false");
        visning.tekstspor = undefined;
        visning.video.removeAttribute("data-vist");
        if (visning.medie.seneste === visning) visning.medie.seneste = undefined;
    }

    async function opretAfspiller(visning) {
        const sdk = hentVimeoSdk();
        const iframe = document.createElement("iframe");
        iframe.src = visning.medie.embed;
        iframe.title = visning.titel;
        iframe.tabIndex = -1;
        iframe.setAttribute("aria-hidden", "true");
        iframe.allow = "autoplay; fullscreen; encrypted-media";
        iframe.allowFullscreen = true;
        iframe.referrerPolicy = "strict-origin-when-cross-origin";
        visning.afspiller.hidden = false;
        visning.afspiller.append(iframe);

        const Player = await sdk;
        const player = new Player(iframe);
        visning.player = player;
        player.on("timeupdate", ({ seconds }) => {
            if (aktiv === visning && !visning.medie.afsluttet) visning.medie.tid = seconds;
        });
        player.on("playing", () => {
            if (aktiv !== visning || oensket !== visning || !kanSpille(visning)) return;
            visAfspilning(visning, true);
            visVentetid(visning, false);
        });
        player.on("pause", ({ seconds }) => {
            if (aktiv !== visning) return;
            if (!visning.medie.afsluttet && Number.isFinite(seconds)) visning.medie.tid = seconds;
            visAfspilning(visning, false);
            visVentetid(visning, false);
            if (oensket === visning) oensket = undefined;
            aktiv = undefined;
        });
        player.on("ended", () => {
            if (visning.medie.seneste !== visning) return;
            visning.medie.tid = 0;
            visning.medie.afsluttet = true;
            visAfspilning(visning, false);
            visVentetid(visning, false);
            if (aktiv === visning) aktiv = undefined;
            if (oensket === visning) oensket = undefined;
        });
        player.on("fullscreenchange", ({ fullscreen }) => {
            if (fullscreen) fuldskaerm = visning;
            else if (fuldskaerm === visning && document.fullscreenElement !== visning.video) {
                fuldskaerm = undefined;
                pauseVedSkift(visning);
            }
        });
        player.on("texttrackchange", ({ language }) => {
            visning.undertekster.setAttribute("aria-pressed", String(Boolean(language)));
        });
        await medTidsfrist(player.ready());
        player.getTextTracks().then((spor) => {
            if (visning.player !== player) return;
            const tekstspor = spor.filter(({ kind }) => kind === "captions" || kind === "subtitles");
            visning.tekstspor = tekstspor.find(({ language }) => /^da(?:-|$)/i.test(language)) ?? tekstspor[0];
            if (visning.tekstspor && visning.video.hasAttribute("data-vist")) visning.undertekster.hidden = false;
        }).catch(() => {});
        return player;
    }

    function hentAfspiller(visning) {
        visning.forberedelse ??= opretAfspiller(visning).catch((fejl) => {
            fjernAfspiller(visning);
            throw fejl;
        });
        return visning.forberedelse;
    }

    async function pauseAfspiller(visning) {
        if (!visning) return;
        try {
            await medTidsfrist(visning.player.pause(), 2500);
            if (!visning.medie.afsluttet) {
                visning.medie.tid = await medTidsfrist(visning.player.getCurrentTime(), 1000);
            }
        } catch {
            // Frakobl en afspiller, som ikke kan bekræfte pause.
            fjernAfspiller(visning);
        }
        visAfspilning(visning, false);
        if (aktiv === visning) aktiv = undefined;
    }

    async function afstemAfspilning() {
        if (aktiv && aktiv !== oensket) await pauseAfspiller(aktiv);
        const naeste = oensket;
        if (!naeste || aktiv === naeste) return;
        if (!kanSpille(naeste)) {
            oensket = undefined;
            visVentetid(naeste, false);
            return;
        }

        try {
            const player = await hentAfspiller(naeste);
            if (!player || oensket !== naeste || !kanSpille(naeste)) return;

            const medie = naeste.medie;
            aktiv = naeste;
            if (medie.afsluttet || (medie.seneste !== naeste && medie.tid > 0)) {
                await medTidsfrist(player.setCurrentTime(medie.tid));
            }
            if (oensket !== naeste || !kanSpille(naeste)) {
                await pauseAfspiller(naeste);
                return;
            }
            medie.afsluttet = false;
            medie.seneste = naeste;
            if (naeste.play.hasAttribute("aria-busy")) {
                naeste.startfrist = setTimeout(() => {
                    pauseVedSkift(naeste);
                    visFejl(naeste, "Videoen kunne ikke starte.");
                }, 10000);
            }
            await medTidsfrist(player.play());
            if (aktiv !== naeste) return;
            if (oensket !== naeste || !kanSpille(naeste)) await pauseAfspiller(naeste);
        } catch {
            fjernAfspiller(naeste);
            visAfspilning(naeste, false);
            if (aktiv === naeste) aktiv = undefined;
            if (oensket === naeste) oensket = undefined;
            visFejl(naeste, "Videoen kunne ikke afspilles her.");
        } finally {
            if (oensket !== naeste || aktiv !== naeste) visVentetid(naeste, false);
        }
    }

    function opdaterAfspilning() {
        afspilningskoe = afspilningskoe.then(afstemAfspilning);
    }

    function pauseVedSkift(visning) {
        if (oensket === visning) {
            oensket = undefined;
            visVentetid(visning, false);
        }
        if (aktiv === visning || !oensket) opdaterAfspilning();
    }

    async function skiftFuldskaerm(visning) {
        if (fuldskaerm === visning || document.fullscreenElement === visning.video) {
            try {
                if (document.fullscreenElement === visning.video) await document.exitFullscreen();
                else await visning.player.exitFullscreen();
            } catch {
                visFejl(visning, "Fuld skærm kunne ikke lukkes.");
            }
            return;
        }
        if (document.fullscreenEnabled && visning.video.requestFullscreen) {
            try {
                await visning.video.requestFullscreen();
                return;
            } catch {
                // Vimeo kan have sin egen fullscreen-metode på denne enhed.
            }
        }
        try {
            await medTidsfrist(visning.player.requestFullscreen(), 2500);
        } catch {
            visFejl(visning, "Fuld skærm er ikke tilgængelig her.");
        }
    }

    function knap(klasse, etiket) {
        const element = document.createElement("button");
        element.type = "button";
        element.className = klasse;
        element.setAttribute("aria-label", etiket);
        return element;
    }

    const naerViewport = new IntersectionObserver((elementer) => {
        for (const element of elementer) {
            if (!element.isIntersecting || document.hidden) continue;
            const visning = visninger.find(({ skaerm }) => skaerm === element.target);
            naerViewport.unobserve(element.target);
            hentAfspiller(visning).catch(() => {});
        }
    }, { rootMargin: "600px 0px" });

    for (const telefon of document.querySelectorAll("[data-vimeo]")) {
        const titel = telefon.dataset.videoTitel;
        const medie = hentMedie(telefon.dataset.vimeo);
        const skaerm = document.createElement("span");
        const video = document.createElement("span");
        const cover = document.createElement("span");
        const afspiller = document.createElement("span");
        const fejl = document.createElement("span");
        const fejltekst = document.createTextNode("");
        const vimeoLink = document.createElement("a");
        const play = knap("telefon-video-play", `Afspil – ${titel}`);
        const fullscreen = knap("telefon-video-fullscreen", `Fuld skærm – ${titel}`);
        const undertekster = knap("telefon-video-undertekster", `Undertekster – ${titel}`);
        undertekster.textContent = "CC";
        undertekster.setAttribute("aria-pressed", "false");
        undertekster.hidden = true;

        skaerm.className = "telefon-skaerm";
        video.className = "telefon-video";
        const [bredde, hoejde] = (telefon.dataset.videoFormat || "").split("/").map(Number);
        if (bredde && hoejde) video.style.setProperty("--video-format", String(bredde / hoejde));
        cover.className = "telefon-video-cover";
        afspiller.className = "telefon-video-afspiller";
        fejl.className = "telefon-video-fejl";
        fejl.setAttribute("role", "status");
        vimeoLink.href = medie.delingslink;
        vimeoLink.target = "_blank";
        vimeoLink.rel = "noopener noreferrer";
        vimeoLink.textContent = "Åbn i Vimeo";
        fullscreen.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/></svg>';
        fullscreen.hidden = true;
        fejl.hidden = true;
        fejl.append(fejltekst, vimeoLink);
        video.append(afspiller, cover, play, undertekster, fullscreen, fejl);
        skaerm.append(video);
        telefon.append(skaerm);

        const visning = { skaerm, video, cover, afspiller, play, undertekster, fullscreen, fejl, fejltekst, medie, titel };
        visninger.push(visning);
        naerViewport.observe(skaerm);
        medie.thumbnail.then((adresse) => {
            if (adresse) cover.style.backgroundImage = `url(${JSON.stringify(adresse)})`;
        });

        play.addEventListener("click", () => {
            if (play.getAttribute("aria-busy") === "true") return;
            fejl.hidden = true;
            if (oensket) visVentetid(oensket, false);
            oensket = oensket === visning ? undefined : visning;
            if (oensket) visVentetid(oensket, true);
            opdaterAfspilning();
        });
        undertekster.addEventListener("click", async () => {
            const { player, tekstspor } = visning;
            if (!player || !tekstspor) return;
            const aktivtSpor = undertekster.getAttribute("aria-pressed") === "true";
            try {
                if (aktivtSpor) await player.disableTextTrack();
                else await player.enableTextTrack(tekstspor.language, tekstspor.kind);
                undertekster.setAttribute("aria-pressed", String(!aktivtSpor));
            } catch {
                visFejl(visning, "Underteksterne kunne ikke vises her.");
            }
        });
        fullscreen.addEventListener("click", () => skiftFuldskaerm(visning));
    }

    function pauseUdenforViewport() {
        if (oensket && !kanSpille(oensket)) pauseVedSkift(oensket);
        if (aktiv && !kanSpille(aktiv)) pauseVedSkift(aktiv);
    }

    const viewport = new IntersectionObserver(pauseUdenforViewport);
    for (const visning of visninger) viewport.observe(visning.skaerm);
    if (visninger.length) hentVimeoSdk().catch(() => {});
    window.addEventListener("scroll", pauseUdenforViewport, { passive: true });

    function pauseVedSkjultSide() {
        if (oensket) visVentetid(oensket, false);
        oensket = undefined;
        opdaterAfspilning();
    }

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) pauseVedSkjultSide();
    });
    window.addEventListener("pagehide", pauseVedSkjultSide);

    document.addEventListener("fullscreenchange", () => {
        if (document.fullscreenElement) {
            fuldskaerm = visninger.find((visning) => visning.video === document.fullscreenElement);
        } else if (fuldskaerm) {
            const visning = fuldskaerm;
            fuldskaerm = undefined;
            pauseVedSkift(visning);
        }
    });
})();
