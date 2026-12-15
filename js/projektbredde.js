// Åbn en underside med ?layout=original for at se den centrerede version.
if (new URLSearchParams(location.search).get("layout") !== "original") {
    document.documentElement.classList.add("projektbred");
}
