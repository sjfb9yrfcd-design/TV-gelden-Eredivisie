// Gegevens van de live-tabel en historie, per club
const LIVE_CLUBS = {};
let HISTORIE_DATA = []; // [{ seizoen, clubs: [{ naam, rang, score }] }] (nieuwste eerst)
let sorteerSeizoenIdx = 0; // Standaard gesorteerd op begin van het huidige seizoen (index 0)
let liveGeladen = false;
let laatsteTab = 'live';

document.addEventListener("DOMContentLoaded", async () => {
    initTabs();

    try {
        const [historyResponse, currentResponse] = await Promise.all([
            fetch('history.json'),
            fetch('current.json')
        ]);

        const historyData = await historyResponse.json();
        const currentData = await currentResponse.json();

        const lastModifiedHeader = currentResponse.headers.get('last-modified');
        displayLastUpdated(lastModifiedHeader);

        fetchVisitorCount();

        calculateAndRender(historyData, currentData);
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

// Berekent de TV-ranking voor een venster van 10 seizoenen en een lijst van 18 actieve Eredivisieclubs
function calculateTVRanking(seasonsWindow, activeClubs) {
    let scores = {};

    activeClubs.forEach(club => {
        scores[club] = 0;
    });

    seasonsWindow.forEach((seasonObj, index) => {
        const weight = index + 1; // Oudste seizoen in het venster = 1, nieuwste = 10
        
        seasonObj.standings.forEach(clubEntry => {
            let normalizedName = normalizeClubName(clubEntry.name);
            
            if (scores.hasOwnProperty(normalizedName)) {
                let rankPoints = 19 - clubEntry.position; 
                if (rankPoints < 0) rankPoints = 0;

                scores[normalizedName] += rankPoints * weight;
            }
        });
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
    // history bevat chronologisch alle afgeronde seizoenen (bijv. 2011-2012 t/m 2025-2026 = 15 seizoenen).
    // Voor elk seizoen vanaf index 10 t/m history.length kunnen we de start-ranking berekenen
    // met het 10-seizoensvenster [i - 10, i) en de deelnemers van dat betreffende seizoen!
    const reeks = [];

    for (let i = 10; i <= history.length; i++) {
        const window10 = history.slice(i - 10, i);
        const lastCompleted = history[i - 1].season;
        const seizoenLabel = nextSeasonLabel(lastCompleted);

        // Welke clubs speelden in dat seizoen in de Eredivisie?
        const deelnemersRaw = (i < history.length)
            ? history[i].standings
            : currentSeasonStandings;

        const activeClubs = deelnemersRaw.map(c => normalizeClubName(c.name));
        const rankingMap = calculateTVRanking(window10, activeClubs);

        const clubsSorted = Object.keys(rankingMap)
            .map(naam => ({
                naam,
                rang: rankingMap[naam].position,
                score: rankingMap[naam].score
            }))
            .sort((a, b) => a.rang - b.rang);

        reeks.push({
            seizoen: seizoenLabel,
            isHuidig: i === history.length,
            clubs: clubsSorted
        });
    }

    // Nieuwste seizoen eerst (bijv. 2026/27, 2025/26, 2024/25, 2023/24, 2022/23, 2021/22)
    return reeks.reverse();
}

function calculateAndRender(history, currentSeasonStandings) {
    let activeClubs = currentSeasonStandings.map(c => normalizeClubName(c.name));

    // Gebruik altijd de laatste 10 afgeronde seizoenen voor de start van het huidige seizoen
    const latest10 = history.slice(-10);
    let startRanking = calculateTVRanking(latest10, activeClubs);

    // Simulatie: oudste van de 10 valt weg, huidige live-stand komt erbij met gewicht 10
    let simulatedHistory = [
        ...latest10.slice(1), 
        { season: "current", standings: currentSeasonStandings }
    ];
    let currentTVRanking = calculateTVRanking(simulatedHistory, activeClubs);

    let tableData = activeClubs.map(club => {
        let startData = startRanking[club] || { position: 99, score: 0 };
        let currentData = currentTVRanking[club] || { position: 99, score: 0 };
        let posDiff = startData.position - currentData.position;
        let scoreDiff = currentData.score - startData.score;

        return {
            club: club,
            startPos: startData.position,
            startScore: startData.score,
            currentPos: currentData.position,
            currentScore: currentData.score,
            posDiff: posDiff,
            scoreDiff: scoreDiff
        };
    });

    // Sorteer op de gesimuleerde positie (zoals voorheen)
    tableData.sort((a, b) => a.currentPos - b.currentPos);

    tableData.forEach(row => {
        LIVE_CLUBS[row.club] = row;
    });

    // Bouw ook direct de volledige 6-jarige historie op vanuit history.json
    HISTORIE_DATA = buildHistorieOverzicht(history, currentSeasonStandings);
    sorteerSeizoenIdx = 0;
    liveGeladen = true;

    const tbody = document.querySelector("#tv-ranking-table tbody");
    tbody.innerHTML = "";

    tableData.forEach(row => {
        let posDiffHtml = "";
        if (row.posDiff > 0) {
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

        let tr = document.createElement("tr");
        tr.innerHTML = `
            <td><strong>${clubLink(row.club)}</strong></td>
            <td data-label="Start seizoen"><span><strong>${row.startPos}e</strong> <small>(${row.startScore} pnt)</small></span></td>
            <td data-label="Simulatie"><span><strong>${row.currentPos}e</strong> <small>(${row.currentScore} pnt)</small></span></td>
            <td data-label="Verschil"><span>${posDiffHtml} ${scoreDiffHtml}</span></td>
        `;
        tbody.appendChild(tr);
    });

    renderOntwikkeling();
    router();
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

// ---------- Tabbladen en clubpagina (via de #-aanduiding in de adresbalk) ----------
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
    ['live', 'ontwikkeling', 'club'].forEach(naam => {
        const paneel = document.getElementById('tab-' + naam);
        if (paneel) paneel.hidden = naam !== doel;
    });

    if (doel === 'club') renderClub(slug);
}

// ---------- Clubpagina: ontwikkeling van de tv-ranking van één club ----------
function clubReeks(naam) {
    // Chronologisch: oudste seizoen eerst
    const reeks = [];
    for (let i = HISTORIE_DATA.length - 1; i >= 0; i--) {
        const s = HISTORIE_DATA[i];
        const entry = s.clubs.find(c => c.naam === naam);
        reeks.push({
            seizoen: s.seizoen,
            type: s.isHuidig ? 'huidig' : 'historie',
            rang: entry ? entry.rang : null,
            score: entry ? entry.score : null
        });
    }
    const live = LIVE_CLUBS[naam];
    if (live && HISTORIE_DATA.length > 0) {
        const huidigSeizoen = HISTORIE_DATA[0].seizoen;
        const simLabel = nextSeasonLabel(huidigSeizoen.replace('/', '-20'));
        reeks.push({
            seizoen: simLabel,
            type: 'simulatie',
            rang: live.currentPos,
            score: live.currentScore
        });
    }
    return reeks;
}

function tekenGrafiek(reeks, naam) {
    const metScore = reeks.filter(p => p.score !== null);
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
        svg += `<line x1="${L}" y1="${yy}" x2="${W - R}" y2="${yy}" stroke="#e1e4e8" stroke-width="1"/>`;
        svg += `<text x="${L - 8}" y="${(+yy + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="#666">${v}</text>`;
    }
    svg += `<text x="${L}" y="14" font-size="12" fill="#666">punten (10-jarencyclus)</text>`;

    for (let i = 1; i < n; i++) {
        const a = reeks[i - 1], b = reeks[i];
        if (a.score === null || b.score === null) continue;
        const gestippeld = b.type === 'simulatie';
        svg += `<line x1="${x(i - 1).toFixed(1)}" y1="${y(a.score).toFixed(1)}" x2="${x(i).toFixed(1)}" y2="${y(b.score).toFixed(1)}" stroke="#0b5ed7" stroke-width="2.5"${gestippeld ? ' stroke-dasharray="6 5"' : ''}/>`;
    }

    reeks.forEach((p, i) => {
        const xx = x(i).toFixed(1);
        svg += `<text x="${xx}" y="${H - B + 20}" text-anchor="middle" font-size="12" fill="#333">${p.seizoen}</text>`;
        if (p.type === 'simulatie') {
            svg += `<text x="${xx}" y="${H - B + 35}" text-anchor="middle" font-size="11" fill="#888">simulatie</text>`;
        } else if (p.type === 'huidig') {
            svg += `<text x="${xx}" y="${H - B + 35}" text-anchor="middle" font-size="11" fill="#888">start</text>`;
        }
        if (p.score === null) return;
        const yy = y(p.score).toFixed(1);
        const hol = p.type === 'simulatie';
        svg += `<circle cx="${xx}" cy="${yy}" r="5" fill="${hol ? '#fff' : '#0b5ed7'}" stroke="#0b5ed7" stroke-width="2"/>`;
        svg += `<text x="${xx}" y="${(+yy - 11).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="bold" fill="#1a1a1a">${p.score} (${p.rang}e)</text>`;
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
    const echt = reeks.filter(p => p.score !== null && p.type !== 'simulatie');
    let samenvatting = '';
    if (echt.length >= 2) {
        const eerste = echt[0], laatste = echt[echt.length - 1];
        const dScore = laatste.score - eerste.score;
        const dRang = eerste.rang - laatste.rang;
        const tekenScore = dScore >= 0 ? '+' : '';
        const tekenRang = dRang > 0 ? `+${dRang} plekken` : dRang < 0 ? `${dRang} plekken` : 'gelijke plek';
        samenvatting = `Van start ${eerste.seizoen} (${eerste.score} pnt, ${eerste.rang}e) naar start ${laatste.seizoen} (${laatste.score} pnt, ${laatste.rang}e): ${tekenScore}${dScore} punten (${tekenRang}).`;
    } else if (echt.length === 1) {
        samenvatting = `Alleen in ${echt[0].seizoen} actief in de Eredivisie: ${echt[0].score} punten (${echt[0].rang}e plek).`;
    }

    let rijen = '';
    for (let i = reeks.length - 1; i >= 0; i--) {
        const p = reeks[i];
        const vorige = i > 0 ? reeks[i - 1] : null;
        const titel = p.seizoen + (p.type === 'simulatie' ? ' (simulatie)' : p.type === 'huidig' ? ' (start)' : '');
        if (p.score === null) {
            rijen += `<tr><td>${titel}</td><td data-label="Plek"><span>–</span></td><td data-label="Punten"><span>–</span></td><td data-label="Verschil"><span>–</span></td></tr>`;
            continue;
        }
        let verschil = '–';
        if (vorige && vorige.score !== null) {
            const dScore = p.score - vorige.score;
            const dRang = vorige.rang - p.rang;
            const rangTekst = dRang > 0 ? `▲ +${dRang}` : dRang < 0 ? `▼ ${dRang}` : '= 0';
            const scoreTekst = `${dScore > 0 ? '+' : ''}${dScore} pnt`;
            const cls = dScore > 0 ? 'pos-up' : dScore < 0 ? 'pos-down' : 'pos-same';
            verschil = `<span class="${cls}">${rangTekst} (${scoreTekst})</span>`;
        }
        rijen += `<tr><td><strong>${titel}</strong></td><td data-label="Plek"><span>${p.rang}e</span></td><td data-label="Punten"><span>${p.score} pnt</span></td><td data-label="Verschil"><span>${verschil}</span></td></tr>`;
    }

    inhoud.innerHTML = `
        <h2 class="club-titel">${naam}</h2>
        <p class="club-samenvatting">${samenvatting}</p>
        <div class="club-grafiek">${tekenGrafiek(reeks, naam)}</div>
        <table id="club-tabel">
            <thead><tr><th>Seizoen</th><th>Plek tv-ranking</th><th>Punten</th><th>Verschil t.o.v. vorig seizoen</th></tr></thead>
            <tbody>${rijen}</tbody>
        </table>`;
}

// ---------- Tabblad "Ontwikkeling afgelopen jaren" (klikbare seizoensheaders) ----------
function renderOntwikkeling() {
    const table = document.getElementById('ontwikkeling-table');
    if (!table || HISTORIE_DATA.length === 0) return;

    // Verzamel alle unieke clubs over de historische seizoenen
    const clubs = {};
    HISTORIE_DATA.forEach((seizoenObj, sIdx) => {
        seizoenObj.clubs.forEach(entry => {
            if (!clubs[entry.naam]) {
                clubs[entry.naam] = { naam: entry.naam, perSeizoen: {}, eersteIdx: sIdx };
            }
            clubs[entry.naam].perSeizoen[sIdx] = { rang: entry.rang, score: entry.score };
            clubs[entry.naam].eersteIdx = Math.min(clubs[entry.naam].eersteIdx, sIdx);
        });
    });

    // Sorteer op het geselecteerde seizoen (standaard index 0 = start huidige seizoen).
    // Clubs die in dat seizoen niet meededen komen daaronder, gesorteerd op hun meest recente deelname en hoogste score.
    const rijen = Object.values(clubs).sort((a, b) => {
        const da = a.perSeizoen[sorteerSeizoenIdx];
        const db = b.perSeizoen[sorteerSeizoenIdx];

        if (da && db) {
            return da.rang - db.rang;
        }
        if (da && !db) return -1;
        if (!da && db) return 1;

        // Beide clubs speelden niet in het gekozen jaar: sorteer op meest recente deelname, daarna op hoogste score
        if (a.eersteIdx !== b.eersteIdx) {
            return a.eersteIdx - b.eersteIdx;
        }
        return b.perSeizoen[b.eersteIdx].score - a.perSeizoen[a.eersteIdx].score;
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
        html += `<tr><td><strong>${clubLink(club.naam)}</strong></td>`;
        HISTORIE_DATA.forEach((s, sIdx) => {
            const d = club.perSeizoen[sIdx];
            const isActief = sIdx === sorteerSeizoenIdx;
            if (d) {
                html += `<td class="${isActief ? 'sorted-col' : ''}" data-label="${s.seizoen}"><span><strong>${d.score}</strong> <small>(${d.rang}e)</small></span></td>`;
            } else {
                html += `<td class="afwezig ${isActief ? 'sorted-col' : ''}" data-label="${s.seizoen}"><span>–</span></td>`;
            }
        });
        html += '</tr>';
    });

    html += '</tbody>';
    table.innerHTML = html;

    // Koppel klik-events op de seizoensknoppen in de tabelkop
    table.querySelectorAll('.sort-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            sorteerSeizoenIdx = parseInt(btn.dataset.sidx, 10);
            renderOntwikkeling();
        });
    });
}
