const polaroidMus = matchMedia(
    "(min-width: 900px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
);
const polaroider = document.querySelectorAll("a.polaroid-link[data-polaroid]");

for (const polaroid of polaroider) {
    const papir = polaroid.querySelector(".polaroid-papir");

    polaroid.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "mouse" || !polaroidMus.matches || papir.getAnimations().length) return;

        papir.animate([
            { rotate: "0deg", easing: "ease-out" },
            { rotate: "4deg", offset: 0.21, easing: "ease-in-out" },
            { rotate: "-1.5deg", offset: 0.48, easing: "ease-in-out" },
            { rotate: "0.5deg", offset: 0.72, easing: "ease-in-out" },
            { rotate: "0deg" }
        ], { duration: 700 });
    });
}

polaroidMus.addEventListener("change", (event) => {
    if (event.matches) return;

    for (const polaroid of polaroider) {
        for (const animation of polaroid.querySelector(".polaroid-papir").getAnimations()) {
            animation.cancel();
        }
    }
});
