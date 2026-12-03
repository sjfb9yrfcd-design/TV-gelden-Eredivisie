// Gegevens van de live-tabel en historie, per club
const LIVE_CLUBS = {};
// HISTORIE_DATA: [{ seizoen, isHuidig, clubs: [{ naam, inEredivisie, rang, score }] }] (nieuwste eerst)
let HISTORIE_DATA = [];
let sorteerSeizoenIdx = 0; // Standaard gesorteerd op begin van het huidige seizoen (index 0)
let liveGeladen = false;
let laatsteTab = 'live';

// Ruwe gegevens, bewaard voor het tabblad "Zelf prutsen"
let HISTORY_RAW = [];
let CURRENT_RAW = [];
let KKD_RAW = [];

document.addEventListener("DOMContentLoaded", async () => {
    initThema();
    initTabs();

    try {
        const [historyResponse, currentResponse, kkdResponse] = await Promise.all([
            fetch('history.json'),
            fetch('current.json'),
            fetch('kkd.json').catch(() => null) // optioneel: zonder dit bestand geen promotie/degradatie
        ]);

        const historyData = await historyResponse.json();
        const currentData = await currentResponse.json();

        let kkdData = [];
        try {
            if (kkdResponse && kkdResponse.ok) kkdData = await kkdResponse.json();
        } catch (e) {
            console.warn("kkd.json kon niet worden gelezen, simulatie draait zonder promotie/degradatie:", e);
        }

        const lastModifiedHeader = currentResponse.headers.get('last-modified');
        displayLastUpdated(lastModifiedHeader);

        fetchVisitorCount();

        calculateAndRender(historyData, currentData, kkdData);
    } catch (error) {
        console.error("Fout bij het laden van de databestanden:", error);
    }
});

// Extra robuuste normalisatie zodat history.json en current.json altijd matchen
function normalizeClubName(name) {
    if (!name) return "";
    let clean = name.trim();
    let lower = clean.toLowerCase();

    if (/\bado\b/.test(lower)) return 'ADO Den Haag';
    if (lower.includes('twente')) return 'Twente';
    if (lower.includes('ajax')) return 'Ajax';
    if (lower.includes('psv')) return 'PSV';
    if (lower.includes('feyenoord')) return 'Feyenoord';
    if (lower === 'az' || lower.startsWith('az ')) return 'AZ';
    if (lower.includes('utrecht')) return 'Utrecht';
    if (lower.includes('vitesse')) return 'Vitesse';
    if (lower.includes('heerenveen')) return 'Heerenveen';
    if (lower.includes('groningen')) return 'Groningen';
    if (lower.includes('sparta')) return 'Sparta';
    if (lower.includes('fortuna')) return 'Fortuna';
    if (lower.includes('go ahead')) return 'Go Ahead';
    if (lower === 'nec' || lower === 'n.e.c.' || lower.includes('nec')) return 'NEC';
    if (lower.includes('pec zwolle') || lower.includes('zwolle')) return 'PEC Zwolle';
    if (lower.includes('rkc')) return 'RKC';
    if (lower.includes('nac')) return 'NAC';
    if (lower.includes('heracles')) return 'Heracles';
    if (lower.includes('almere')) return 'Almere City';
    if (lower.includes('excelsior')) return 'Excelsior';
    if (lower.includes('volendam')) return 'Volendam';
    if (lower.includes('willem ii')) return 'Willem II';
    if (lower.includes('cambuur')) return 'Cambuur Leeuwarden';
    if (lower.includes('vvv')) return 'VVV';
    if (lower.includes('roda')) return 'Roda';
    if (lower.includes('emmen')) return 'FC Emmen';
    if (lower.includes('graafschap')) return 'De Graafschap';
    if (lower.includes('dordrecht')) return 'FC Dordrecht';
    if (lower.includes('telstar')) return 'Telstar';

    return clean;
}

function displayLastUpdated(headerDate) {
    const updateElement = document.getElementById('last-updated');
    if (!updateElement) return;

    if (headerDate) {
        let date = new Date(headerDate);
        let options = { 
            day: 'numeric', 
            month: 'long', 
            year: 'numeric', 
            hour: '2-digit', 
            minute: '2-digit',
            timeZone: 'Europe/Amsterdam'
        };
        updateElement.textContent = date.toLocaleDateString('nl-NL', options);
    } else {
        let now = new Date();
        updateElement.textContent = now.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
    }
}

async function fetchVisitorCount() {
    const counterElement = document.getElementById('visitor-count');
    if (!counterElement) return;

    try {
        const response = await fetch('https://api.counterapi.dev/v1/eredivisie-tv-ranking/bezoekers/up');
        const data = await response.json();
        
        if (data && data.count !== undefined) {
            counterElement.textContent = data.count.toLocaleString('nl-NL');
        } else {
            counterElement.textContent = "N.b.";
        }
    } catch (e) {
        console.error("Kon bezoekersaantal niet ophalen:", e);
        counterElement.textContent = "N.b.";
    }
}

// Berekent de gewogen 10-jaarspunten voor ALLE clubs in het venster (ook gedegradeerde clubs)
function calculateAllWindowScores(seasonsWindow) {
    let scores = {};
    seasonsWindow.forEach((seasonObj, index) => {
        const weight = index + 1; // Oudste seizoen in het venster = 1, nieuwste = 10
        seasonObj.standings.forEach(clubEntry => {
            let normalizedName = normalizeClubName(clubEntry.name);
            let rankPoints = Math.max(0, 19 - clubEntry.position);
            scores[normalizedName] = (scores[normalizedName] || 0) + rankPoints * weight;
        });
    });
    return scores;
}

// Berekent de TV-ranking voor een venster van 10 seizoenen en een lijst van 18 actieve Eredivisieclubs
function calculateTVRanking(seasonsWindow, activeClubs) {
    const allScores = calculateAllWindowScores(seasonsWindow);
    let scores = {};

    activeClubs.forEach(club => {
        scores[club] = allScores[club] || 0;
    });

    let sortedRanking = Object.keys(scores).map(club => ({
        name: club,
        score: scores[club]
    })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

    let results = {};
    sortedRanking.forEach((item, index) => {
        results[item.name] = {
            position: index + 1,
            score: item.score
        };
    });

    return results;
}

function nextSeasonLabel(seasonStr) {
    // Zet "2025-2026" om naar "2026/27"
    const parts = seasonStr.split('-');
    if (parts.length === 2) {
        const startYear = parseInt(parts[1], 10);
        const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
        return `${startYear}/${endYearShort}`;
    }
    return seasonStr;
}

function buildHistorieOverzicht(history, currentSeasonStandings) {
    // Voor elk seizoen vanaf index 10 t/m history.length berekenen we:
    // 1. De officiële 1 t/m 18 tv-ranking van de Eredivisieclubs van dat seizoen
    // 2. De overgebleven 10-jaarspunten van clubs die dat seizoen NIET in de Eredivisie speelden (> 0 pnt)
    const reeks = [];

    for (let i = 10; i <= history.length; i++) {
        const window10 = history.slice(i - 10, i);
        const lastCompleted = history[i - 1].season;
        const seizoenLabel = nextSeasonLabel(lastCompleted);

        const deelnemersRaw = (i < history.length)
            ? history[i].standings
            : currentSeasonStandings;

        const activeClubs = deelnemersRaw.map(c => normalizeClubName(c.name));
        const activeSet = new Set(activeClubs);

        const allScores = calculateAllWindowScores(window10);
        const ereRankingMap = calculateTVRanking(window10, activeClubs);

        const clubsList = [];

        // Eerst de 18 Eredivisieclubs (met officiële rang 1..18)
        Object.keys(ereRankingMap).forEach(naam => {
            clubsList.push({
                naam,
                inEredivisie: true,
                rang: ereRankingMap[naam].position,
                score: ereRankingMap[naam].score
            });
        });

        // Daarna de clubs buiten de Eredivisie die nog punten hebben in het 10-jaarsvenster
        Object.keys(allScores).forEach(naam => {
            if (!activeSet.has(naam) && allScores[naam] > 0) {
                clubsList.push({
                    naam,
                    inEredivisie: false,
                    rang: null,
                    score: allScores[naam]
                });
            }
        });

        // Sorteer: eerst Eredivisieclubs (1..18), daarna niet-Eredivisieclubs op punten aflopend
        clubsList.sort((a, b) => {
            if (a.inEredivisie && b.inEredivisie) return a.rang - b.rang;
            if (a.inEredivisie && !b.inEredivisie) return -1;
            if (!a.inEredivisie && b.inEredivisie) return 1;
            return b.score - a.score || a.naam.localeCompare(b.naam);
        });

        reeks.push({
            seizoen: seizoenLabel,
            isHuidig: i === history.length,
            clubs: clubsList
        });
    }

    // Nieuwste seizoen eerst (bijv. 2026/27, 2025/26, 2024/25, 2023/24, 2022/23, 2021/22)
    return reeks.reverse();
}

// Bepaalt de virtuele degradanten (nr. 17 en 18 Eredivisie) en promovendi (nr. 1 en 2 KKD).
// Geeft null terug als de gegevens niet compleet zijn; de simulatie draait dan zoals voorheen.
function bepaalPromotieDegradatie(currentSeasonStandings, kkdStandings) {
    if (!Array.isArray(kkdStandings) || currentSeasonStandings.length < 18) return null;

    const degradanten = [...currentSeasonStandings]
        .sort((a, b) => a.position - b.position)
        .filter(c => c.position === 17 || c.position === 18)
        .map(c => normalizeClubName(c.name));

    const actief = new Set(currentSeasonStandings.map(c => normalizeClubName(c.name)));
    const promovendi = [...kkdStandings]
        .sort((a, b) => a.position - b.position)
        // Jong-teams (Jong Ajax, Jong PSV, ...) kunnen niet promoveren en mogen niet op de ranglijst
        // van hun moederclub terechtkomen
        .filter(c => !/^jong\b/i.test((c.name || '').trim()))
        .map(c => normalizeClubName(c.name))
        .filter(naam => !actief.has(naam))
        .slice(0, 2);

    if (degradanten.length !== 2 || promovendi.length !== 2) return null;
    return { degradanten, promovendi };
}

// Rekent de simulatie door voor een gegeven (eventueel aangepaste) Eredivisie-stand en KKD-stand.
// Geeft de tabelrijen (op simulatiepunten gesorteerd) en de promotie/degradatie-uitkomst terug.
function berekenSimulatie(history, currentSeasonStandings, kkdStandings) {
    const activeClubs = currentSeasonStandings.map(c => normalizeClubName(c.name));

    const latest10 = history.slice(-10);
    const simulatedHistory = [
        ...latest10.slice(1),
        { season: "current", standings: currentSeasonStandings }
    ];

    // Promotie/degradatie voor de simulatie (null = niet beschikbaar)
    const pd = bepaalPromotieDegradatie(currentSeasonStandings, kkdStandings);
    const degradantenSet = new Set(pd ? pd.degradanten : []);
    const promovendiSet = new Set(pd ? pd.promovendi : []);

    // De 18 clubs van het volgende seizoen: huidige clubs min degradanten plus promovendi
    const virtueleClubs = pd
        ? activeClubs.filter(c => !degradantenSet.has(c)).concat(pd.promovendi)
        : activeClubs;

    const startRanking = calculateTVRanking(latest10, activeClubs);
    const startAlle = calculateAllWindowScores(latest10);
    const simRanking = calculateTVRanking(simulatedHistory, virtueleClubs);
    const simAlle = calculateAllWindowScores(simulatedHistory);

    // Alle clubs die in de tabel komen: de 18 van nu plus de promovendi
    const tabelClubs = pd ? activeClubs.concat(pd.promovendi) : activeClubs;

    const tableData = tabelClubs.map(club => {
        const status = degradantenSet.has(club) ? 'degradant'
            : promovendiSet.has(club) ? 'promovendus'
            : 'regulier';

        const startData = startRanking[club]
            ? startRanking[club]
            : { position: null, score: startAlle[club] || 0 }; // promovendus: nog niet in de Eredivisie
        const simData = simRanking[club]
            ? simRanking[club]
            : { position: null, score: simAlle[club] || 0 }; // degradant: geen plek in de simulatie

        const posDiff = (startData.position !== null && simData.position !== null)
            ? startData.position - simData.position
            : null;

        return {
            club: club,
            status: status,
            startPos: startData.position,
            startScore: startData.score,
            currentPos: simData.position,
            currentScore: simData.score,
            posDiff: posDiff,
            scoreDiff: simData.score - startData.score
        };
    });

    // Op simulatiepunten (degradanten en promovendi schuiven er zo tussen), zelfde tiebreak als de ranking
    tableData.sort((a, b) => b.currentScore - a.currentScore || a.club.localeCompare(b.club));

    return { tableData, pd };
}

// Clubnaam als link, maar alleen als er een clubpagina voor bestaat
function clubNaamHtml(naam, bekend) {
    return bekend.has(naam) ? clubLink(naam) : naam;
}

// Tekent de rijen van een simulatietabel (live tabblad en "Zelf prutsen")
function renderSimRijen(tbody, tableData) {
    const bekend = new Set(alleClubNamen());
    tbody.innerHTML = "";

    tableData.forEach(row => {
        let posDiffHtml = "";
        if (row.posDiff === null) {
            posDiffHtml = "";
        } else if (row.posDiff > 0) {
            posDiffHtml = `<span class="pos-up">▲ +${row.posDiff}</span>`;
        } else if (row.posDiff < 0) {
            posDiffHtml = `<span class="pos-down">▼ ${row.posDiff}</span>`;
        } else {
            posDiffHtml = `<span class="pos-same">= 0</span>`;
        }

        let scoreDiffHtml = "";
        if (row.scoreDiff > 0) {
            scoreDiffHtml = `<small class="pos-up">(+${row.scoreDiff} pnt)</small>`;
        } else if (row.scoreDiff < 0) {
            scoreDiffHtml = `<small class="pos-down">(${row.scoreDiff} pnt)</small>`;
        } else {
            scoreDiffHtml = `<small class="pos-same">(0 pnt)</small>`;
        }

        const startHtml = row.startPos === null
            ? `<strong>KKD</strong> <small>(${row.startScore} pnt)</small>`
            : `<strong>${row.startPos}e</strong> <small>(${row.startScore} pnt)</small>`;

        const simHtml = row.currentPos === null
            ? `<small>${row.currentScore} pnt</small>`
            : `<strong>${row.currentPos}e</strong> <small>(${row.currentScore} pnt)</small>`;

        let label = "";
        let rijKlasse = "";
        if (row.status === 'degradant') {
            label = ` <small class="status-label">(virtueel degradant)</small>`;
            rijKlasse = "row-degradant";
        } else if (row.status === 'promovendus') {
            label = ` <small class="status-label">(virtueel promovendus)</small>`;
            rijKlasse = "row-promovendus";
        }

        const tr = document.createElement("tr");
        tr.className = rijKlasse;
        tr.innerHTML = `
            <td><strong>${clubNaamHtml(row.club, bekend)}</strong>${label}</td>
            <td data-label="Start seizoen"><span>${startHtml}</span></td>
            <td data-label="Simulatie"><span>${simHtml}</span></td>
            <td data-label="Verschil"><span>${posDiffHtml} ${scoreDiffHtml}</span></td>
        `;
        tbody.appendChild(tr);
    });
}

function calculateAndRender(history, currentSeasonStandings, kkdStandings) {
    HISTORY_RAW = history;
    CURRENT_RAW = currentSeasonStandings;
    KKD_RAW = kkdStandings;

    const { tableData, pd } = berekenSimulatie(history, currentSeasonStandings, kkdStandings);

    tableData.forEach(row => {
        LIVE_CLUBS[row.club] = row;
    });

    HISTORIE_DATA = buildHistorieOverzicht(history, currentSeasonStandings);
    sorteerSeizoenIdx = 0;
    liveGeladen = true;

    renderSimRijen(document.querySelector("#tv-ranking-table tbody"), tableData);

    // Uitleg onder de tabel alleen tonen als promotie/degradatie is meegenomen
    const noten = document.getElementById('live-noten');
    if (noten) noten.hidden = !pd;

    initPrutsen();
    renderOntwikkeling();
    router();
}

// ---------- Tabblad "Zelf prutsen" (wat-als) ----------
let PRUTS_ERE = [];       // clubnamen in de door de gebruiker gekozen volgorde
let PRUTS_ERE_ORIG = [];  // de echte volgorde, om wijzigingen te herkennen
let PRUTS_KKD = [];
let PRUTS_KKD_ORIG = [];
let prutsGebonden = false;

function initPrutsen() {
    PRUTS_ERE_ORIG = [...CURRENT_RAW]
        .sort((a, b) => a.position - b.position)
        .map(c => normalizeClubName(c.name));
    PRUTS_ERE = PRUTS_ERE_ORIG.slice();

    // KKD-top: zelfde filtering als bij de echte simulatie (geen Jong-teams), de eerste vier
    const actief = new Set(PRUTS_ERE_ORIG);
    PRUTS_KKD_ORIG = (Array.isArray(KKD_RAW) ? [...KKD_RAW] : [])
        .sort((a, b) => a.position - b.position)
        .filter(c => !/^jong\b/i.test((c.name || '').trim()))
        .map(c => normalizeClubName(c.name))
        .filter(naam => !actief.has(naam))
        .slice(0, 4);
    PRUTS_KKD = PRUTS_KKD_ORIG.slice();

    if (!prutsGebonden) {
        prutsGebonden = true;
        const paneel = document.getElementById('tab-prutsen');
        if (paneel) {
            paneel.addEventListener('click', e => {
                const knop = e.target.closest('.prutsen-knop');
                if (knop && !knop.disabled) {
                    const van = parseInt(knop.dataset.idx, 10);
                    const richting = parseInt(knop.dataset.dir, 10);
                    verplaatsPruts(knop.dataset.lijst, van, van + richting, knop.dataset.dir);
                }
            });
            paneel.addEventListener('change', e => {
                const sel = e.target.closest('.prutsen-select');
                if (sel) {
                    verplaatsPruts(sel.dataset.lijst, parseInt(sel.dataset.idx, 10), parseInt(sel.value, 10), null);
                }
            });
        }
        const reset = document.getElementById('prutsen-reset');
        if (reset) {
            reset.addEventListener('click', () => {
                PRUTS_ERE = PRUTS_ERE_ORIG.slice();
                PRUTS_KKD = PRUTS_KKD_ORIG.slice();
                renderPrutsen();
            });
        }
    }

    renderPrutsen();
}

function verplaatsPruts(lijst, van, naar, richting) {
    const arr = lijst === 'ere' ? PRUTS_ERE : PRUTS_KKD;
    if (naar < 0 || naar >= arr.length || naar === van) return;
    const [club] = arr.splice(van, 1);
    arr.splice(naar, 0, club);
    renderPrutsen();

    // Toetsenbordgebruikers: focus blijft op dezelfde pijl bij de verplaatste club
    if (richting !== null) {
        const knop = document.querySelector(`#tab-prutsen .prutsen-knop[data-lijst="${lijst}"][data-idx="${naar}"][data-dir="${richting}"]`);
        if (knop && !knop.disabled) knop.focus({ preventScroll: true });
    }
}

function renderPrutsLijst(el, namen, orig, type) {
    if (!el) return;
    el.innerHTML = namen.map((naam, i) => {
        const gewijzigd = naam !== orig[i];
        const isGrens = (type === 'ere' && i === 15) || (type === 'kkd' && i === 1);
        let label = '';
        if (type === 'ere' && i >= 16) label = '<span class="prutsen-label deg">(degradant)</span>';
        if (type === 'kkd' && i < 2) label = '<span class="prutsen-label prom">(promovendus)</span>';

        const opties = namen.map((_, p) =>
            `<option value="${p}"${p === i ? ' selected' : ''}>${p + 1}e</option>`).join('');

        return `<li class="prutsen-rij${gewijzigd ? ' is-gewijzigd' : ''}${isGrens ? ' is-grens' : ''}">
            <span class="prutsen-nr">${i + 1}.</span>
            <span class="prutsen-naam">${naam}${label}</span>
            <select class="prutsen-select" data-lijst="${type}" data-idx="${i}" aria-label="Plek van ${naam}">${opties}</select>
            <span class="prutsen-knoppen">
                <button type="button" class="prutsen-knop" data-lijst="${type}" data-idx="${i}" data-dir="-1" aria-label="${naam} een plek hoger"${i === 0 ? ' disabled' : ''}>▲</button>
                <button type="button" class="prutsen-knop" data-lijst="${type}" data-idx="${i}" data-dir="1" aria-label="${naam} een plek lager"${i === namen.length - 1 ? ' disabled' : ''}>▼</button>
            </span>
        </li>`;
    }).join('');
}

function renderPrutsen() {
    const tbody = document.querySelector('#prutsen-table tbody');
    if (!tbody || CURRENT_RAW.length === 0) return;

    const ereStand = PRUTS_ERE.map((name, i) => ({ name, position: i + 1 }));
    const kkdStand = PRUTS_KKD.map((name, i) => ({ name, position: i + 1 }));
    const { tableData } = berekenSimulatie(HISTORY_RAW, ereStand, kkdStand);

    renderPrutsLijst(document.getElementById('prutsen-ere'), PRUTS_ERE, PRUTS_ERE_ORIG, 'ere');

    // Zonder KKD-gegevens kan er niet gepromoveerd worden: dan verbergen we dat blok
    const kkdLijst = document.getElementById('prutsen-kkd');
    const kkdBeschikbaar = PRUTS_KKD.length >= 2;
    if (kkdLijst) {
        kkdLijst.hidden = !kkdBeschikbaar;
        if (kkdLijst.previousElementSibling) kkdLijst.previousElementSibling.hidden = !kkdBeschikbaar;
        renderPrutsLijst(kkdLijst, PRUTS_KKD, PRUTS_KKD_ORIG, 'kkd');
    }

    renderSimRijen(tbody, tableData);

    const reset = document.getElementById('prutsen-reset');
    if (reset) {
        const aangepast = PRUTS_ERE.some((n, i) => n !== PRUTS_ERE_ORIG[i])
            || PRUTS_KKD.some((n, i) => n !== PRUTS_KKD_ORIG[i]);
        reset.disabled = !aangepast;
    }
}

// ---------- Thema (licht/donker) ----------
function huidigThema() {
    const gekozen = document.documentElement.getAttribute('data-theme');
    if (gekozen === 'dark' || gekozen === 'light') return gekozen;
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}

function updateThemaKnop() {
    const donker = huidigThema() === 'dark';
    const knop = document.getElementById('theme-toggle');
    if (knop) knop.textContent = donker ? '☀️' : '🌙';
    // Kleur van de adresbalk op mobiel meenemen
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
        m.setAttribute('content', donker ? '#0e1116' : '#f4f6f9');
    });
}

function initThema() {
    updateThemaKnop();
    const knop = document.getElementById('theme-toggle');
    if (knop) {
        knop.addEventListener('click', () => {
            const nieuw = huidigThema() === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', nieuw);
            try { localStorage.setItem('theme', nieuw); } catch (e) { /* opslag niet beschikbaar */ }
            updateThemaKnop();
        });
    }
    // Volgt de systeeminstelling zolang er geen eigen keuze is gemaakt
    if (window.matchMedia) {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const bijWissel = () => updateThemaKnop();
        if (mq.addEventListener) mq.addEventListener('change', bijWissel);
    }
}

// ---------- Hulpfuncties voor clubnamen en links ----------
function slugify(naam) {
    return naam.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function clubLink(naam, tekst) {
    return `<a class="club-link" href="#club-${slugify(naam)}">${tekst || naam}</a>`;
}

function alleClubNamen() {
    const namen = new Set(Object.keys(LIVE_CLUBS));
    HISTORIE_DATA.forEach(s => s.clubs.forEach(c => namen.add(c.naam)));
    return Array.from(namen);
}

// ---------- Tabbladen en clubpagina ----------
function initTabs() {
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => { location.hash = tab.dataset.tab; });
    });
    window.addEventListener('hashchange', () => {
        router();
        if (location.hash.indexOf('#club-') === 0) window.scrollTo(0, 0);
    });
    router();
}

function router() {
    const hash = decodeURIComponent(location.hash.slice(1));
    let doel = 'live';
    let slug = null;
    if (hash === 'ontwikkeling') {
        doel = 'ontwikkeling';
    } else if (hash === 'prutsen') {
        doel = 'prutsen';
    } else if (hash.indexOf('club-') === 0) {
        doel = 'club';
        slug = hash.slice(5);
    }
    if (doel !== 'club') laatsteTab = doel;

    document.querySelectorAll('.tab').forEach(tab => {
        const actief = tab.dataset.tab === doel;
        tab.classList.toggle('active', actief);
        tab.setAttribute('aria-selected', actief ? 'true' : 'false');
    });
    ['live', 'ontwikkeling', 'prutsen', 'club'].forEach(naam => {
        const paneel = document.getElementById('tab-' + naam);
        if (paneel) paneel.hidden = naam !== doel;
    });

    if (doel === 'club') renderClub(slug);
}

// ---------- Clubpagina ----------
function clubReeks(naam) {
    const reeks = [];
    for (let i = HISTORIE_DATA.length - 1; i >= 0; i--) {
        const s = HISTORIE_DATA[i];
        const entry = s.clubs.find(c => c.naam === naam);
        reeks.push({
            seizoen: s.seizoen,
            type: s.isHuidig ? 'huidig' : 'historie',
            inEredivisie: entry ? entry.inEredivisie : false,
            rang: entry ? entry.rang : null,
            score: entry ? entry.score : 0
        });
    }
    const live = LIVE_CLUBS[naam];
    if (live && HISTORIE_DATA.length > 0) {
        const huidigSeizoen = HISTORIE_DATA[0].seizoen;
        const simLabel = nextSeasonLabel(huidigSeizoen.replace('/', '-20'));
        reeks.push({
            seizoen: simLabel,
            type: 'simulatie',
            inEredivisie: live.status !== 'degradant',
            rang: live.currentPos,
            score: live.currentScore
        });
    }
    return reeks;
}

function tekenGrafiek(reeks, naam) {
    const metScore = reeks.filter(p => p.score !== null && p.score > 0);
    if (metScore.length === 0) return '';

    const W = 640, H = 300, L = 48, R = 32, T = 30, B = 52;
    const maxScore = Math.max(...metScore.map(p => p.score), 100);
    const stap = 200;
    const ymax = Math.ceil((maxScore * 1.12) / stap) * stap;
    const n = reeks.length;
    const x = i => L + (W - L - R) * (n === 1 ? 0.5 : i / (n - 1));
    const y = v => T + (H - T - B) * (1 - v / ymax);

    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Puntenontwikkeling ${naam}" xmlns="http://www.w3.org/2000/svg">`;

    for (let v = 0; v <= ymax; v += stap) {
        const yy = y(v).toFixed(1);
        svg += `<line x1="${L}" y1="${yy}" x2="${W - R}" y2="${yy}" style="stroke:var(--border)" stroke-width="1"/>`;
        svg += `<text x="${L - 8}" y="${(+yy + 4).toFixed(1)}" text-anchor="end" font-size="12" style="fill:var(--muted)">${v}</text>`;
    }
    svg += `<text x="${L}" y="14" font-size="12" style="fill:var(--muted)">punten (10-jarencyclus)</text>`;

    for (let i = 1; i < n; i++) {
        const a = reeks[i - 1], b = reeks[i];
        if (a.score === null || b.score === null) continue;
        const gestippeld = b.type === 'simulatie' || !b.inEredivisie;
        const kleur = (!a.inEredivisie || !b.inEredivisie) ? 'var(--chart-kkd)' : 'var(--accent)';
        svg += `<line x1="${x(i - 1).toFixed(1)}" y1="${y(a.score).toFixed(1)}" x2="${x(i).toFixed(1)}" y2="${y(b.score).toFixed(1)}" style="stroke:${kleur}" stroke-width="2.5"${gestippeld ? ' stroke-dasharray="6 5"' : ''}/>`;
    }

    reeks.forEach((p, i) => {
        const xx = x(i).toFixed(1);
        svg += `<text x="${xx}" y="${H - B + 20}" text-anchor="middle" font-size="12" style="fill:var(--text)">${p.seizoen}</text>`;
        if (p.type === 'simulatie') {
            svg += `<text x="${xx}" y="${H - B + 35}" text-anchor="middle" font-size="11" style="fill:var(--chart-sub)">simulatie</text>`;
        } else if (p.type === 'huidig') {
            svg += `<text x="${xx}" y="${H - B + 35}" text-anchor="middle" font-size="11" style="fill:var(--chart-sub)">start</text>`;
        } else if (!p.inEredivisie && p.score > 0) {
            svg += `<text x="${xx}" y="${H - B + 35}" text-anchor="middle" font-size="11" style="fill:var(--muted-2)">KKD</text>`;
        }
        if (p.score === null) return;
        const yy = y(p.score).toFixed(1);
        const kleur = p.inEredivisie ? 'var(--accent)' : 'var(--chart-kkd)';
        const hol = p.type === 'simulatie' || !p.inEredivisie;
        const label = p.inEredivisie ? `${p.score} (${p.rang}e)` : `${p.score} (KKD)`;
        svg += `<circle cx="${xx}" cy="${yy}" r="5" style="fill:${hol ? 'var(--surface)' : kleur};stroke:${kleur}" stroke-width="2"/>`;
        svg += `<text x="${xx}" y="${(+yy - 11).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="bold" style="fill:${p.inEredivisie ? 'var(--text-strong)' : 'var(--muted-2)'}">${label}</text>`;
    });

    svg += '</svg>';
    return svg;
}

function renderClub(slug) {
    const inhoud = document.getElementById('club-inhoud');
    const terug = document.getElementById('club-terug');
    if (!inhoud) return;
    if (terug) terug.setAttribute('href', '#' + laatsteTab);

    const naam = alleClubNamen().find(n => slugify(n) === slug);
    if (!naam) {
        inhoud.innerHTML = liveGeladen
            ? '<p>Deze club is niet gevonden.</p>'
            : '<p>Gegevens laden…</p>';
        return;
    }

    const reeks = clubReeks(naam);
    const echt = reeks.filter(p => p.type !== 'simulatie');
    let samenvatting = '';
    if (echt.length >= 2) {
        const eerste = echt[0], laatste = echt[echt.length - 1];
        const dScore = laatste.score - eerste.score;
        const tekenScore = dScore >= 0 ? '+' : '';
        const statusLaatst = laatste.inEredivisie ? `${laatste.rang}e` : 'KKD';
        const statusEerst = eerste.inEredivisie ? `${eerste.rang}e` : 'KKD';
        samenvatting = `Van start ${eerste.seizoen} (${eerste.score} pnt, ${statusEerst}) naar start ${laatste.seizoen} (${laatste.score} pnt, ${statusLaatst}): ${tekenScore}${dScore} punten.`;
    }

    let rijen = '';
    for (let i = reeks.length - 1; i >= 0; i--) {
        const p = reeks[i];
        const vorige = i > 0 ? reeks[i - 1] : null;
        const titel = p.seizoen + (p.type === 'simulatie' ? ' (simulatie)' : p.type === 'huidig' ? ' (start)' : '');
        const plekTekst = p.inEredivisie ? `${p.rang}e` : '<span class="kkd-badge">KKD</span>';

        let verschil = '–';
        if (vorige) {
            const dScore = p.score - vorige.score;
            const scoreTekst = `${dScore > 0 ? '+' : ''}${dScore} pnt`;
            const cls = dScore > 0 ? 'pos-up' : dScore < 0 ? 'pos-down' : 'pos-same';
            if (p.inEredivisie && vorige.inEredivisie) {
                const dRang = vorige.rang - p.rang;
                const rangTekst = dRang > 0 ? `▲ +${dRang}` : dRang < 0 ? `▼ ${dRang}` : '= 0';
                verschil = `<span class="${cls}">${rangTekst} (${scoreTekst})</span>`;
            } else {
                verschil = `<span class="${cls}">${scoreTekst}</span>`;
            }
        }
        rijen += `<tr class="${p.inEredivisie ? '' : 'kkd-row'}"><td><strong>${titel}</strong></td><td data-label="Status / Plek"><span>${plekTekst}</span></td><td data-label="Punten"><span>${p.score} pnt</span></td><td data-label="Verschil"><span>${verschil}</span></td></tr>`;
    }

    inhoud.innerHTML = `
        <h2 class="club-titel">${naam}</h2>
        <p class="club-samenvatting">${samenvatting}</p>
        <div class="club-grafiek">${tekenGrafiek(reeks, naam)}</div>
        <table id="club-tabel">
            <thead><tr><th>Seizoen</th><th>Status / Plek</th><th>Punten</th><th>Verschil t.o.v. vorig seizoen</th></tr></thead>
            <tbody>${rijen}</tbody>
        </table>`;
}

// ---------- Tabblad "Ontwikkeling afgelopen jaren" ----------
function renderOntwikkeling() {
    const table = document.getElementById('ontwikkeling-table');
    if (!table || HISTORIE_DATA.length === 0) return;

    const clubs = {};
    HISTORIE_DATA.forEach((seizoenObj, sIdx) => {
        seizoenObj.clubs.forEach(entry => {
            if (!clubs[entry.naam]) {
                clubs[entry.naam] = { naam: entry.naam, perSeizoen: {}, hoogsteScore: 0 };
            }
            clubs[entry.naam].perSeizoen[sIdx] = {
                inEredivisie: entry.inEredivisie,
                rang: entry.rang,
                score: entry.score
            };
            clubs[entry.naam].hoogsteScore = Math.max(clubs[entry.naam].hoogsteScore, entry.score);
        });
    });

    // Sorteer op het geselecteerde seizoen:
    // 1. Clubs die in dat seizoen in de Eredivisie speelden (op officiële rang 1..18)
    // 2. Clubs die in dat seizoen in de KKD speelden maar nog >0 punten hadden (op punten aflopend)
    // 3. Clubs zonder punten in dat seizoen (0 pnt, op hoogste historische score)
    const rijen = Object.values(clubs).sort((a, b) => {
        const da = a.perSeizoen[sorteerSeizoenIdx];
        const db = b.perSeizoen[sorteerSeizoenIdx];

        const aEre = da && da.inEredivisie;
        const bEre = db && db.inEredivisie;
        if (aEre && bEre) return da.rang - db.rang;
        if (aEre && !bEre) return -1;
        if (!aEre && bEre) return 1;

        const aScore = da ? da.score : 0;
        const bScore = db ? db.score : 0;
        if (aScore !== bScore) return bScore - aScore;

        return b.hoogsteScore - a.hoogsteScore || a.naam.localeCompare(b.naam);
    });

    let html = '<thead><tr><th>Club</th>';
    HISTORIE_DATA.forEach((s, idx) => {
        const isActief = idx === sorteerSeizoenIdx;
        html += `<th class="sortable-th ${isActief ? 'sorted-col' : ''}" data-sidx="${idx}" title="Klik om te sorteren op ${s.seizoen}">
            <button type="button" class="sort-btn ${isActief ? 'active' : ''}" data-sidx="${idx}">
                ${s.seizoen}${s.isHuidig ? ' (start)' : ''} <span class="sort-indicator">${isActief ? '▼' : '↕'}</span>
            </button>
        </th>`;
    });
    html += '</tr></thead><tbody>';

    rijen.forEach(club => {
        const geselecteerd = club.perSeizoen[sorteerSeizoenIdx];
        const rijIsKKD = !geselecteerd || !geselecteerd.inEredivisie;
        html += `<tr class="${rijIsKKD ? 'kkd-row-muted' : ''}"><td><strong>${clubLink(club.naam)}</strong></td>`;
        HISTORIE_DATA.forEach((s, sIdx) => {
            const d = club.perSeizoen[sIdx];
            const isActief = sIdx === sorteerSeizoenIdx;
            if (d && d.inEredivisie) {
                html += `<td class="${isActief ? 'sorted-col' : ''}" data-label="${s.seizoen}"><span><strong>${d.score}</strong> <small>(${d.rang}e)</small></span></td>`;
            } else if (d && !d.inEredivisie) {
                html += `<td class="kkd-cell ${isActief ? 'sorted-col' : ''}" data-label="${s.seizoen}" title="Speelde in ${s.seizoen} niet in de Eredivisie, maar behoudt ${d.score} punten uit de 10-jarencyclus"><span>${d.score} <small>(KKD)</small></span></td>`;
            } else {
                html += `<td class="afwezig ${isActief ? 'sorted-col' : ''}" data-label="${s.seizoen}"><span>–</span></td>`;
            }
        });
        html += '</tr>';
    });

    html += '</tbody>';
    table.innerHTML = html;

    table.querySelectorAll('.sort-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            sorteerSeizoenIdx = parseInt(btn.dataset.sidx, 10);
            renderOntwikkeling();
        });
    });
}
