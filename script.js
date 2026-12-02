document.addEventListener("DOMContentLoaded", async () => {
    initTabs();
    renderOntwikkeling();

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

// Tv-gelden in miljoenen euro per positie op de tv-ranglijst (index 0 = positie 1).
// Bedragen 2026/27 (afgerond), gebruikt voor zowel de startpositie als de simulatie.
const BEDRAG_PER_POSITIE = [
    14.73, 13.22, 11.70, 10.19, 9.38, 8.15, 6.93, 5.71, 4.78,
    4.37, 4.09, 3.80, 3.56, 3.47, 3.44, 3.42, 3.40, 3.37
];

function bedragVoorPositie(positie) {
    const v = BEDRAG_PER_POSITIE[positie - 1];
    return v === undefined ? null : v;
}

function formatBedrag(x) {
    return x === null ? "–" : "€" + x.toFixed(2).replace(".", ",") + " mln";
}

function formatBedragVerschil(start, current) {
    if (start === null || current === null) return "";
    const d = +(current - start).toFixed(2);
    const tekst = Math.abs(d).toFixed(2).replace(".", ",");
    if (d > 0) return `<br><small class="pos-up">+€${tekst} mln</small>`;
    if (d < 0) return `<br><small class="pos-down">-€${tekst} mln</small>`;
    return "";
}

// Extra robuuste normalisatie: haalt 'FC' weg en trimt alle spaties
function normalizeClubName(name) {
    if (!name) return "";
    let clean = name.trim();
    
    // Zet alles naar kleine letters om vergelijkingen makkelijker te maken
    let lower = clean.toLowerCase();

    // history.json gebruikt 'ADO', current.json 'ADO Den Haag'
    if (/\bado\b/.test(lower)) return 'ADO Den Haag';

    if (lower.includes('twente')) return 'Twente';
    if (lower.includes('ajax')) return 'Ajax';
    if (lower.includes('psv')) return 'PSV';
    if (lower.includes('feyenoord')) return 'Feyenoord';
    if (lower.includes('az')) return 'AZ';
    if (lower.includes('utrecht')) return 'Utrecht';
    if (lower.includes('vitesse')) return 'Vitesse';
    if (lower.includes('heerenveen')) return 'Heerenveen';
    if (lower.includes('groningen')) return 'Groningen';
    if (lower.includes('sparta')) return 'Sparta';
    if (lower.includes('fortuna')) return 'Fortuna';
    if (lower.includes('go ahead')) return 'Go Ahead';
    if (lower.includes('nec')) return 'NEC';
    if (lower.includes('pec zwolle') || lower.includes('zwolle')) return 'PEC Zwolle';
    if (lower.includes('rkc')) return 'RKC';
    if (lower.includes('nac')) return 'NAC';
    if (lower.includes('heracles')) return 'Heracles';
    if (lower.includes('almere')) return 'Almere City';
    if (lower.includes('excelsior')) return 'Excelsior';
    if (lower.includes('volendam')) return 'Volendam';
    if (lower.includes('willem ii')) return 'Willem II';
    if (lower.includes('cambuur')) return 'Cambuur Leeuwarden';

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

function calculateTVRanking(seasonsList, activeClubs) {
    let scores = {};

    activeClubs.forEach(club => {
        scores[club] = 0;
    });

    seasonsList.forEach((seasonObj, index) => {
        const weight = index + 1; 
        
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
    })).sort((a, b) => b.score - a.score);

    let results = {};
    sortedRanking.forEach((item, index) => {
        results[item.name] = {
            position: index + 1,
            score: item.score
        };
    });

    return results;
}

function calculateAndRender(history, currentSeasonStandings) {
    let activeClubs = currentSeasonStandings.map(c => normalizeClubName(c.name));

    let startRanking = calculateTVRanking(history, activeClubs);

    let simulatedHistory = [
        ...history.slice(1), 
        { season: "current", standings: currentSeasonStandings }
    ];
    let currentTVRanking = calculateTVRanking(simulatedHistory, activeClubs);

    let tableData = activeClubs.map(club => {
        let startData = startRanking[club] || { position: 99, score: 0 };
        let currentData = currentTVRanking[club] || { position: 99, score: 0 };
        let diff = startData.position - currentData.position;

        return {
            club: club,
            startPos: startData.position,
            startScore: startData.score,
            startBedrag: bedragVoorPositie(startData.position),
            currentPos: currentData.position,
            currentScore: currentData.score,
            currentBedrag: bedragVoorPositie(currentData.position),
            diff: diff
        };
    });

    tableData.sort((a, b) => a.currentPos - b.currentPos);

    const tbody = document.querySelector("#tv-ranking-table tbody");
    tbody.innerHTML = "";

    tableData.forEach(row => {
        let diffHtml = "";
        if (row.diff > 0) {
            diffHtml = `<span class="pos-up">▲ +${row.diff}</span>`;
        } else if (row.diff < 0) {
            diffHtml = `<span class="pos-down">▼ ${row.diff}</span>`;
        } else {
            diffHtml = `<span class="pos-same">-</span>`;
        }

        let tr = document.createElement("tr");
        tr.innerHTML = `
            <td><strong>${row.club}</strong></td>
            <td data-label="Startpositie"><span>${row.startPos} <small style="color: #777;">(${row.startScore} pnt)</small></span></td>
            <td data-label="Bedrag start"><span>${formatBedrag(row.startBedrag)}</span></td>
            <td data-label="Simulatie"><span>${row.currentPos} <small style="color: #777;">(${row.currentScore} pnt)</small></span></td>
            <td data-label="Bedrag simulatie"><span>${formatBedrag(row.currentBedrag)}${formatBedragVerschil(row.startBedrag, row.currentBedrag)}</span></td>
            <td data-label="Verschil"><span>${diffHtml}</span></td>
        `;
        tbody.appendChild(tr);
    });
}

// ---------- Tabbladen ----------
function initTabs() {
    const tabs = Array.from(document.querySelectorAll('.tab'));
    if (tabs.length === 0) return;

    function selecteer(naam) {
        tabs.forEach(tab => {
            const actief = tab.dataset.tab === naam;
            tab.classList.toggle('active', actief);
            tab.setAttribute('aria-selected', actief ? 'true' : 'false');
            document.getElementById('tab-' + tab.dataset.tab).hidden = !actief;
        });
        if (window.history && history.replaceState) {
            history.replaceState(null, '', naam === 'live' ? location.pathname + location.search : '#' + naam);
        }
    }

    tabs.forEach(tab => tab.addEventListener('click', () => selecteer(tab.dataset.tab)));

    const gewenst = location.hash.slice(1);
    if (gewenst && tabs.some(tab => tab.dataset.tab === gewenst)) selecteer(gewenst);
}

// ---------- Tabblad "Ontwikkeling afgelopen jaren" (statisch, data uit tv-historie.js) ----------
function formatMln(x, decimalen) {
    return "€" + x.toFixed(decimalen).replace(".", ",") + " mln";
}

function renderOntwikkeling() {
    const table = document.getElementById('ontwikkeling-table');
    if (!table || typeof TV_HISTORIE === 'undefined') return;

    // Per club: rang en bedrag per seizoen
    const clubs = {};
    TV_HISTORIE.forEach((seizoen, sIdx) => {
        seizoen.clubs.forEach(([naam, bedrag], i) => {
            if (!clubs[naam]) clubs[naam] = { naam: naam, perSeizoen: {}, eerste: sIdx };
            clubs[naam].perSeizoen[sIdx] = { rang: i + 1, bedrag: bedrag };
            clubs[naam].eerste = Math.min(clubs[naam].eerste, sIdx);
        });
    });

    // Sorteren: eerst clubs uit het nieuwste seizoen (op bedrag), daarna op meest recente deelname
    const rijen = Object.values(clubs).sort((a, b) =>
        a.eerste - b.eerste ||
        b.perSeizoen[b.eerste].bedrag - a.perSeizoen[a.eerste].bedrag
    );

    let html = '<thead><tr><th>Club</th>';
    TV_HISTORIE.forEach(s => {
        html += `<th>${s.seizoen}${s.raming ? '*' : ''}</th>`;
    });
    html += '</tr></thead><tbody>';

    rijen.forEach(club => {
        html += `<tr><td><strong>${club.naam}</strong></td>`;
        TV_HISTORIE.forEach((s, sIdx) => {
            const d = club.perSeizoen[sIdx];
            if (d) {
                html += `<td data-label="${s.seizoen}"><span><strong>${formatMln(d.bedrag, s.decimalen)}</strong> <small>(${d.rang}e)</small></span></td>`;
            } else {
                html += `<td class="afwezig" data-label="${s.seizoen}"><span>–</span></td>`;
            }
        });
        html += '</tr>';
    });

    html += '<tr class="totaal"><td>Totaal verdeeld</td>';
    TV_HISTORIE.forEach(s => {
        html += `<td data-label="${s.seizoen}"><span>${formatMln(s.pot, 1)}</span></td>`;
    });
    html += '</tr></tbody>';
    table.innerHTML = html;

    const noten = document.getElementById('ontwikkeling-noten');
    if (noten) {
        noten.innerHTML = TV_HISTORIE.map(s =>
            `<li><strong>${s.seizoen}${s.raming ? '*' : ''}:</strong> ${s.bron}</li>`
        ).join('') +
        '<li>* Raming van vóór het seizoen. Bedragen zijn niet gecontroleerd tegen de officiële uitbetaling.</li>';
    }
}
