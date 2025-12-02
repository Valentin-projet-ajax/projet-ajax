// App Jeux Vidéo - AJAX + JSON + UI enrichie
// - Chargement JSON (fetch)
// - Filtres, recherche, tri
// - Favoris (localStorage)
// - Modal de détails, aléatoire
// - Animations: fade-in, skeleton shimmer, hover tilt/pop

(function () {
    "use strict";

    /** DOM refs */
    const selectGame = document.getElementById("select-game");
    const selectPlatform = document.getElementById("select-platform");
    const selectSort = document.getElementById("select-sort");
    const inputSearch = document.getElementById("input-search");
    const cardsGrid = document.getElementById("cards-grid");
    const summaryCount = document.getElementById("summary-count");
    const summaryActive = document.getElementById("summary-active");
    const btnFavoritesToggle = document.getElementById("btn-favorites-toggle");
    const btnRandom = document.getElementById("btn-random");

    /** State */
    let allGames = [];
    let filteredGames = [];
    let showFavoritesOnly = false;
    const FAVORITES_KEY = "gameFavorites";

    /** Utils */
    const loadFavorites = () => {
        try {
            const raw = localStorage.getItem(FAVORITES_KEY);
            return raw ? new Set(JSON.parse(raw)) : new Set();
        } catch {
            return new Set();
        }
    };
    const saveFavorites = (set) => {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(set)));
    };
    const favoritesSet = loadFavorites();

    const formatDate = (iso) => {
        try {
            const d = new Date(iso);
            return d.toLocaleDateString("fr-CH", { year: "numeric", month: "long", day: "2-digit" });
        } catch {
            return iso;
        }
    };

    /** Initial loading */
    init();
    async function init() {
        renderSkeletons(8);
        try {
            const res = await fetch("data/games.json", { cache: "no-store" });
            if (!res.ok) throw new Error("Erreur de chargement JSON");
            allGames = await res.json();
            buildSelects(allGames);
            applyFilters();
        } catch (err) {
            renderError(err?.message || "Impossible de charger les données.");
        }
        bindEvents();
    }

    function bindEvents() {
        inputSearch.addEventListener("input", debounce(applyFilters, 150));
        selectPlatform.addEventListener("change", applyFilters);
        selectSort.addEventListener("change", applyFilters);
        selectGame.addEventListener("change", () => {
            const id = selectGame.value;
            if (!id) return;
            const found = allGames.find(g => g.id === id);
            if (found) renderCards([found]);
        });
        btnFavoritesToggle.addEventListener("click", () => {
            showFavoritesOnly = !showFavoritesOnly;
            btnFavoritesToggle.setAttribute("aria-pressed", String(showFavoritesOnly));
            btnFavoritesToggle.classList.toggle("btn-warning");
            btnFavoritesToggle.classList.toggle("btn-outline-warning");
            applyFilters();
        });
        btnRandom.addEventListener("click", () => {
            if (filteredGames.length === 0) return;
            const r = Math.floor(Math.random() * filteredGames.length);
            const pick = filteredGames[r];
            openDetails(pick);
        });
    }

    /** Build selects */
    function buildSelects(games) {
        // Select jeu
        const frag = document.createDocumentFragment();
        games
            .slice()
            .sort((a, b) => a.title.localeCompare(b.title))
            .forEach(g => {
                const opt = document.createElement("option");
                opt.value = g.id;
                opt.textContent = g.title;
                frag.appendChild(opt);
            });
        selectGame.appendChild(frag);

        // Plateformes
        const platforms = Array.from(new Set(games.flatMap(g => g.platform))).sort();
        const fragPlat = document.createDocumentFragment();
        platforms.forEach(p => {
            const opt = document.createElement("option");
            opt.value = p;
            opt.textContent = p;
            fragPlat.appendChild(opt);
        });
        selectPlatform.appendChild(fragPlat);
    }

    /** Filters + sort + render */
    function applyFilters() {
        const q = inputSearch.value.trim().toLowerCase();
        const platform = selectPlatform.value;
        const sort = selectSort.value;

        filteredGames = allGames.filter(g => {
            const matchesQuery =
                !q ||
                g.title.toLowerCase().includes(q) ||
                (g.genre || []).some(s => s.toLowerCase().includes(q)) ||
                (g.developer || "").toLowerCase().includes(q);
            const matchesPlatform = !platform || (g.platform || []).includes(platform);
            const matchesFavorites = !showFavoritesOnly || favoritesSet.has(g.id);
            return matchesQuery && matchesPlatform && matchesFavorites;
        });

        // Sort
        const [key, dir] = sort.split("-");
        filteredGames.sort((a, b) => {
            let res = 0;
            if (key === "title") res = a.title.localeCompare(b.title);
            if (key === "rating") res = (a.rating ?? 0) - (b.rating ?? 0);
            if (key === "date") res = new Date(a.releaseDate) - new Date(b.releaseDate);
            return dir === "asc" ? res : -res;
        });

        renderCards(filteredGames);
        updateSummary({ q, platform, sort, count: filteredGames.length });
    }

    function updateSummary({ q, platform, sort, count }) {
        summaryCount.textContent = `${count} jeu(x) affiché(s)`;
        const parts = [];
        if (q) parts.push(`recherche: "${q}"`);
        if (platform) parts.push(`plateforme: ${platform}`);
        if (showFavoritesOnly) parts.push("favoris: oui");
        const labelSort = {
            "title-asc": "titre A→Z",
            "title-desc": "titre Z→A",
            "rating-desc": "note ↓",
            "rating-asc": "note ↑",
            "date-desc": "date ↓",
            "date-asc": "date ↑"
        }[sort] || sort;
        parts.push(`tri: ${labelSort}`);
        summaryActive.textContent = parts.length ? `Filtres: ${parts.join(" • ")}` : "Filtres: aucun";
    }

    /** Render */
    function renderSkeletons(n) {
        cardsGrid.innerHTML = "";
        const frag = document.createDocumentFragment();
        for (let i = 0; i < n; i++) {
            const col = document.createElement("div");
            col.className = "col-12 col-sm-6 col-lg-4";
            const sk = document.createElement("div");
            sk.className = "skeleton";
            col.appendChild(sk);
            frag.appendChild(col);
        }
        cardsGrid.appendChild(frag);
    }

    function renderError(message) {
        cardsGrid.innerHTML = `
            <div class="col-12">
                <div class="alert alert-danger shadow-sm" role="alert">
                    <i class="fa-solid fa-triangle-exclamation me-2"></i>${message}
                </div>
            </div>
        `;
    }

    function renderCards(games) {
        if (!games || games.length === 0) {
            cardsGrid.innerHTML = `
                <div class="col-12">
                    <div class="alert alert-secondary" role="alert">
                        <i class="fa-regular fa-face-frown me-2"></i>Aucun résultat.
                    </div>
                </div>
            `;
            return;
        }
        const frag = document.createDocumentFragment();
        games.forEach(game => {
            const col = document.createElement("div");
            col.className = "col-12 col-sm-6 col-lg-4";
            col.appendChild(createCard(game));
            frag.appendChild(col);
        });
        cardsGrid.innerHTML = "";
        cardsGrid.appendChild(frag);
    }

    function createCard(game) {
        const isFav = favoritesSet.has(game.id);
        const wrapper = document.createElement("div");
        wrapper.className = "card game-card tilt-hover h-100";
        wrapper.innerHTML = `
            <div class="position-relative">
                <img class="game-thumb" src="${game.coverImage}" alt="Couverture ${escapeHtml(game.title)}">
                <button class="btn favorite-btn position-absolute top-0 end-0 m-2 ${isFav ? "active" : ""}" title="Ajouter aux favoris" aria-label="Favori">
                    <i class="${isFav ? "fa-solid" : "fa-regular"} fa-star fa-lg"></i>
                </button>
            </div>
            <div class="card-body d-flex flex-column">
                <h3 class="h5 mb-2 clamp-2">${escapeHtml(game.title)}</h3>
                <div class="d-flex flex-wrap gap-2 mb-2">
                    ${renderPill("<i class='fa-solid fa-icons'></i>", (game.genre || []).join(", ") || "—")}
                    ${renderPill("<i class='fa-solid fa-tv'></i>", (game.platform || []).join(", "))}
                </div>
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <span class="rating">
                        <i class="fa-solid fa-star"></i>
                        <strong>${Number(game.rating || 0)}</strong>/100
                    </span>
                    <span class="small-muted"><i class="fa-regular fa-calendar me-1"></i>${formatDate(game.releaseDate)}</span>
                </div>
                <p class="text-muted clamp-2 mb-3">${escapeHtml(game.description || "")}</p>
                <div class="mt-auto d-flex justify-content-between">
                    <button class="btn btn-sm btn-primary pop-in btn-details">
                        <i class="fa-regular fa-circle-question me-1"></i>Détails
                    </button>
                    <span class="small-muted"><i class="fa-solid fa-building me-1"></i>${escapeHtml(game.developer || "—")}</span>
                </div>
            </div>
        `;

        // Actions
        const favBtn = wrapper.querySelector(".favorite-btn");
        favBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            toggleFavorite(game.id, favBtn);
        });
        wrapper.querySelector(".btn-details").addEventListener("click", (e) => {
            e.stopPropagation();
            openDetails(game);
        });

        return wrapper;
    }

    function renderPill(iconHtml, text) {
        return `<span class="icon-pill">${iconHtml}<span>${escapeHtml(text || "—")}</span></span>`;
    }

    function toggleFavorite(id, btn) {
        if (favoritesSet.has(id)) {
            favoritesSet.delete(id);
        } else {
            favoritesSet.add(id);
        }
        saveFavorites(favoritesSet);
        btn.classList.toggle("active");
        const icon = btn.querySelector("i");
        icon.classList.toggle("fa-solid");
        icon.classList.toggle("fa-regular");
        if (showFavoritesOnly) {
            applyFilters();
        }
    }

    /** Details modal */
    function openDetails(game) {
        const modalBody = document.getElementById("modal-body");
        modalBody.innerHTML = `
            <div class="row g-4">
                <div class="col-12 col-md-6">
                    <img src="${game.coverImage}" class="w-100 rounded-3 shadow-sm" alt="Couverture ${escapeHtml(game.title)}">
                </div>
                <div class="col-12 col-md-6">
                    <h3 class="h4 mb-2">${escapeHtml(game.title)}</h3>
                    <div class="mb-2">${renderPill("<i class='fa-solid fa-icons'></i>", (game.genre || []).join(", "))}</div>
                    <div class="mb-2">${renderPill("<i class='fa-solid fa-tv'></i>", (game.platform || []).join(", "))}</div>
                    <div class="mb-2">${renderPill("<i class='fa-solid fa-star'></i>", `${Number(game.rating || 0)}/100`)}</div>
                    <div class="mb-3 small-muted"><i class="fa-regular fa-calendar me-1"></i>${formatDate(game.releaseDate)}</div>
                    <p class="mb-3">${escapeHtml(game.description || "")}</p>
                    <div class="small-muted"><i class="fa-solid fa-building me-1"></i>${escapeHtml(game.developer || "—")}</div>
                </div>
            </div>
        `;
        const modal = bootstrap.Modal.getOrCreateInstance(document.getElementById("detailsModal"));
        modal.show();
    }

    /** Helpers */
    function debounce(fn, delay) {
        let t;
        return (...args) => {
            clearTimeout(t);
            t = setTimeout(() => fn.apply(null, args), delay);
        };
    }
    function escapeHtml(str) {
        return String(str)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#039;");
    }
})();


