// Gegevens van de live-tabel, per club (sleutel = naam zoals in tv-historie.js)
const LIVE_CLUBS = {};
let liveGeladen = false;
let laatsteTab = 'live';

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

    tableData.forEach(row => {
        LIVE_CLUBS[canoniekeNaam(row.club)] = row;
    });
    liveGeladen = true;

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
            <td><strong>${clubLink(canoniekeNaam(row.club), row.club)}</strong></td>
            <td data-label="Startpositie"><span>${row.startPos} <small style="color: #777;">(${row.startScore} pnt)</small></span></td>
            <td data-label="Bedrag start"><span>${formatBedrag(row.startBedrag)}</span></td>
            <td data-label="Simulatie"><span>${row.currentPos} <small style="color: #777;">(${row.currentScore} pnt)</small></span></td>
            <td data-label="Bedrag simulatie"><span>${formatBedrag(row.currentBedrag)}${formatBedragVerschil(row.startBedrag, row.currentBedrag)}</span></td>
            <td data-label="Verschil"><span>${diffHtml}</span></td>
        `;
        tbody.appendChild(tr);
    });

    router();
}

// ---------- Hulpfuncties voor clubnamen en links ----------
function canoniekeNaam(naam) {
    return (typeof KLUB_ALIAS !== 'undefined' && KLUB_ALIAS[naam]) || naam;
}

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
    if (typeof TV_HISTORIE !== 'undefined') {
        TV_HISTORIE.forEach(s => s.clubs.forEach(c => namen.add(c[0])));
    }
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

// ---------- Clubpagina: ontwikkeling van het tv-geld van één club ----------
function formatPct(x) {
    return x.toFixed(1).replace('.', ',') + '%';
}

function clubReeks(naam) {
    // Chronologisch: oudste seizoen eerst
    const reeks = [];
    for (let i = TV_HISTORIE.length - 1; i >= 0; i--) {
        const s = TV_HISTORIE[i];
        const idx = s.clubs.findIndex(c => c[0] === naam);
        reeks.push({
            seizoen: s.seizoen, type: 'historie', raming: !!s.raming, decimalen: s.decimalen, pot: s.pot,
            rang: idx >= 0 ? idx + 1 : null,
            bedrag: idx >= 0 ? s.clubs[idx][1] : null
        });
    }
    const live = LIVE_CLUBS[naam];
    reeks.push({
        seizoen: TV_HUIDIG.seizoen, type: 'huidig', decimalen: 2, pot: TV_HUIDIG.pot,
        rang: live && live.startBedrag !== null ? live.startPos : null,
        bedrag: live ? live.startBedrag : null
    });
    if (live) {
        reeks.push({
            seizoen: TV_HUIDIG.volgend, type: 'simulatie', decimalen: 2, pot: null,
            rang: live.currentBedrag !== null ? live.currentPos : null,
            bedrag: live.currentBedrag
        });
    }
    return reeks;
}

function niceStap(max) {
    const kandidaten = [0.5, 1, 2, 5, 10];
    for (const k of kandidaten) {
        if (max / k <= 5) return k;
    }
    return 10;
}

function tekenGrafiek(reeks, naam) {
    const metBedrag = reeks.filter(p => p.bedrag !== null);
    if (metBedrag.length === 0) return '';

    const W = 640, H = 300, L = 48, R = 32, T = 30, B = 52;
    const max = Math.max(...metBedrag.map(p => p.bedrag));
    const stap = niceStap(max);
    const ymax = Math.ceil((max * 1.15) / stap) * stap;
    const n = reeks.length;
    const x = i => L + (W - L - R) * (n === 1 ? 0.5 : i / (n - 1));
    const y = v => T + (H - T - B) * (1 - v / ymax);

    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${beschrijving(reeks, naam)}" xmlns="http://www.w3.org/2000/svg">`;

    // Horizontale hulplijnen en bedragen op de y-as
    for (let v = 0; v <= ymax + 1e-9; v += stap) {
        const yy = y(v).toFixed(1);
        svg += `<line x1="${L}" y1="${yy}" x2="${W - R}" y2="${yy}" stroke="#e1e4e8" stroke-width="1"/>`;
        svg += `<text x="${L - 8}" y="${(+yy + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="#666">€${String(+v.toFixed(1)).replace('.', ',')}</text>`;
    }
    svg += `<text x="${L}" y="14" font-size="12" fill="#666">miljoen euro</text>`;

    // Lijnstukken tussen opeenvolgende seizoenen met een bedrag
    for (let i = 1; i < n; i++) {
        const a = reeks[i - 1], b = reeks[i];
        if (a.bedrag === null || b.bedrag === null) continue;
        const gestippeld = b.type === 'simulatie';
        svg += `<line x1="${x(i - 1).toFixed(1)}" y1="${y(a.bedrag).toFixed(1)}" x2="${x(i).toFixed(1)}" y2="${y(b.bedrag).toFixed(1)}" stroke="#0b5ed7" stroke-width="2.5"${gestippeld ? ' stroke-dasharray="6 5"' : ''}/>`;
    }

    // Punten, bedragen en seizoenlabels
    reeks.forEach((p, i) => {
        const xx = x(i).toFixed(1);
        let label = p.seizoen + (p.raming ? '*' : '');
        svg += `<text x="${xx}" y="${H - B + 20}" text-anchor="middle" font-size="12" fill="#333">${label}</text>`;
        if (p.type === 'simulatie') {
            svg += `<text x="${xx}" y="${H - B + 35}" text-anchor="middle" font-size="11" fill="#888">simulatie</text>`;
        } else if (p.type === 'huidig') {
            svg += `<text x="${xx}" y="${H - B + 35}" text-anchor="middle" font-size="11" fill="#888">start</text>`;
        }
        if (p.bedrag === null) return;
        const yy = y(p.bedrag).toFixed(1);
        const hol = p.type === 'simulatie';
        svg += `<circle cx="${xx}" cy="${yy}" r="5" fill="${hol ? '#fff' : '#0b5ed7'}" stroke="#0b5ed7" stroke-width="2"/>`;
        svg += `<text x="${xx}" y="${(+yy - 11).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="bold" fill="#1a1a1a">${p.bedrag.toFixed(p.decimalen).replace('.', ',')}</text>`;
    });

    svg += '</svg>';
    return svg;
}

function beschrijving(reeks, naam) {
    const delen = reeks.filter(p => p.bedrag !== null)
        .map(p => `${p.seizoen}${p.type === 'simulatie' ? ' (simulatie)' : ''}: ${formatMln(p.bedrag, p.decimalen)}`);
    return `Tv-geld van ${naam} per seizoen. ${delen.join(', ')}`;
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
    const zichtbaar = reeks.filter(p => p.type !== 'huidig' || p.bedrag !== null || liveGeladen);

    // Samenvatting
    const echt = reeks.filter(p => p.bedrag !== null && p.type !== 'simulatie');
    let samenvatting = '';
    if (echt.length >= 2) {
        const eerste = echt[0], laatste = echt[echt.length - 1];
        const d = laatste.bedrag - eerste.bedrag;
        const pct = d / eerste.bedrag * 100;
        const teken = d >= 0 ? '+' : '-';
        samenvatting = `Van ${eerste.seizoen} naar ${laatste.seizoen}: ${teken}€${Math.abs(d).toFixed(2).replace('.', ',')} mln (${teken}${Math.abs(pct).toFixed(0)}%).`;
    } else if (echt.length === 1) {
        samenvatting = `Alleen voor ${echt[0].seizoen} is een bedrag bekend.`;
    } else {
        samenvatting = 'Voor deze club zijn geen bedragen bekend in de afgelopen seizoenen.';
    }

    // Tabel, nieuwste seizoen bovenaan
    let rijen = '';
    for (let i = zichtbaar.length - 1; i >= 0; i--) {
        const p = zichtbaar[i];
        const vorige = i > 0 ? zichtbaar[i - 1] : null;
        const titel = p.seizoen + (p.raming ? '*' : '') + (p.type === 'simulatie' ? ' (simulatie)' : p.type === 'huidig' ? ' (start)' : '');
        if (p.bedrag === null) {
            rijen += `<tr><td>${titel}</td><td data-label="Plek"><span>–</span></td><td data-label="Bedrag"><span>–</span></td><td data-label="Verschil"><span>–</span></td><td data-label="Aandeel pot"><span>–</span></td></tr>`;
            continue;
        }
        let verschil = '–';
        if (vorige && vorige.bedrag !== null) {
            const d = +(p.bedrag - vorige.bedrag).toFixed(2);
            const pct = d / vorige.bedrag * 100;
            const tekst = `${d > 0 ? '+' : d < 0 ? '-' : ''}€${Math.abs(d).toFixed(2).replace('.', ',')} mln (${d > 0 ? '+' : d < 0 ? '-' : ''}${Math.abs(pct).toFixed(1).replace('.', ',')}%)`;
            verschil = d > 0 ? `<span class="pos-up">${tekst}</span>` : d < 0 ? `<span class="pos-down">${tekst}</span>` : '<span class="pos-same">-</span>';
        }
        const aandeel = p.pot ? formatPct(p.bedrag / p.pot * 100) : '–';
        rijen += `<tr><td><strong>${titel}</strong></td><td data-label="Plek"><span>${p.rang}e</span></td><td data-label="Bedrag"><span>${formatMln(p.bedrag, p.decimalen)}</span></td><td data-label="Verschil"><span>${verschil}</span></td><td data-label="Aandeel pot"><span>${aandeel}</span></td></tr>`;
    }

    inhoud.innerHTML = `
        <h2 class="club-titel">${naam}</h2>
        <p class="club-samenvatting">${samenvatting}</p>
        <div class="club-grafiek">${tekenGrafiek(reeks, naam)}</div>
        <table id="club-tabel">
            <thead><tr><th>Seizoen</th><th>Plek tv-ranglijst</th><th>Bedrag</th><th>Verschil</th><th>Aandeel pot</th></tr></thead>
            <tbody>${rijen}</tbody>
        </table>
        <ul class="notes">
            <li>${TV_HUIDIG.seizoen} (start) is het bedrag bij de startpositie. ${TV_HUIDIG.volgend} (simulatie) is een indicatie op basis van de huidige stand, met de bedragen per positie van ${TV_HUIDIG.seizoen}.</li>
            <li>Bedragen van eerdere seizoenen komen uit publicaties; zie het tabblad "Ontwikkeling afgelopen jaren". * Raming van vóór het seizoen.</li>
        </ul>`;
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
        html += `<tr><td><strong>${clubLink(club.naam)}</strong></td>`;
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
        '<li>* Raming van vóór het seizoen. De bedragen komen uit berekeningen in publicaties en zijn niet bevestigd door de Eredivisie CV.</li>';
    }
}
