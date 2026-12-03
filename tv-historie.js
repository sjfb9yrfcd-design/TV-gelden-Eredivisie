// Tv-gelden Eredivisie per seizoen: bedrag per club in miljoenen euro, in volgorde van de tv-ranglijst.
// Nieuwste seizoen eerst (= volgorde van de kolommen). `pot` = totaal verdeeld bedrag volgens de bron.
const TV_HISTORIE = [
    {
        seizoen: "2025/26", pot: 114.5, decimalen: 2,
        bron: "Voetbal International (mei 2025). Plaats 15 t/m 18 aangepast aan de uiteindelijke deelnemers (Telstar in plaats van Willem II).",
        clubs: [
            ["PSV", 14.36], ["Ajax", 12.88], ["Feyenoord", 11.40], ["AZ", 9.93], ["FC Utrecht", 9.14], ["FC Twente", 7.95],
            ["sc Heerenveen", 6.76], ["Sparta Rotterdam", 5.56], ["NEC", 4.66], ["FC Groningen", 4.26], ["Heracles Almelo", 3.98],
            ["Go Ahead Eagles", 3.70], ["Fortuna Sittard", 3.47], ["PEC Zwolle", 3.38], ["Excelsior", 3.35], ["NAC Breda", 3.30],
            ["FC Volendam", 3.23], ["Telstar", 3.17]
        ]
    },
    {
        seizoen: "2024/25", pot: 110.1, decimalen: 1,
        bron: "Voetbalflitsen en Fortuna Online (juni 2024).",
        clubs: [
            ["PSV", 14.2], ["Ajax", 12.8], ["Feyenoord", 11.4], ["AZ", 10.0], ["FC Utrecht", 8.8], ["FC Twente", 7.6],
            ["sc Heerenveen", 6.5], ["Sparta Rotterdam", 5.3], ["Heracles Almelo", 4.5], ["FC Groningen", 4.1], ["NEC", 3.8],
            ["Fortuna Sittard", 3.5], ["PEC Zwolle", 3.3], ["Willem II", 3.1], ["RKC Waalwijk", 2.9], ["Go Ahead Eagles", 2.8],
            ["Almere City FC", 2.8], ["NAC Breda", 2.7]
        ]
    },
    {
        seizoen: "2023/24", pot: 83.0, decimalen: 1, raming: true,
        bron: "Berekening VI (Tom Knipping) via TwenteFans en Twente Insite (mei/juni 2023). Raming van vóór de play-offs; aangepast: FC Emmen (degradeerde) verwijderd, Almere City op plek 18 toegevoegd en de clubs eronder een plek opgeschoven (bedragen per plek ongewijzigd).",
        clubs: [
            ["Ajax", 10.5], ["PSV", 9.5], ["Feyenoord", 8.4], ["AZ", 7.4], ["FC Utrecht", 6.6], ["Vitesse", 5.8],
            ["sc Heerenveen", 4.9], ["FC Twente", 4.1], ["Heracles Almelo", 3.5], ["Sparta Rotterdam", 3.2], ["PEC Zwolle", 3.0],
            ["NEC", 2.7], ["RKC Waalwijk", 2.6], ["Fortuna Sittard", 2.4], ["Go Ahead Eagles", 2.3], ["Excelsior", 2.3],
            ["FC Volendam", 2.3], ["Almere City FC", 2.2]
        ]
    },
    {
        seizoen: "2022/23", pot: 74.0, decimalen: 2,
        bron: "Overzicht Doordebenen en AD/ED (mei 2022).",
        clubs: [
            ["Ajax", 9.29], ["PSV", 8.41], ["Feyenoord", 7.45], ["AZ", 6.58], ["Vitesse", 5.80], ["FC Utrecht", 5.13],
            ["FC Groningen", 4.35], ["sc Heerenveen", 3.58], ["FC Twente", 3.09], ["Sparta Rotterdam", 2.81], ["Fortuna Sittard", 2.61],
            ["RKC Waalwijk", 2.42], ["SC Cambuur", 2.32], ["NEC", 2.13], ["Excelsior", 2.03], ["FC Emmen", 2.03],
            ["Go Ahead Eagles", 2.03], ["FC Volendam", 1.93]
        ]
    }
];

// Naam in de live-tabel (zoals script.js die normaliseert) -> naam in TV_HISTORIE hierboven
const KLUB_ALIAS = {
    "Twente": "FC Twente",
    "Utrecht": "FC Utrecht",
    "Heerenveen": "sc Heerenveen",
    "Sparta": "Sparta Rotterdam",
    "Fortuna": "Fortuna Sittard",
    "Go Ahead": "Go Ahead Eagles",
    "Groningen": "FC Groningen",
    "Cambuur Leeuwarden": "SC Cambuur",
    "Heracles": "Heracles Almelo",
    "Volendam": "FC Volendam",
    "NAC": "NAC Breda",
    "RKC": "RKC Waalwijk",
    "Almere City": "Almere City FC"
};

// Het lopende seizoen (bedragen = startpositie) en het seizoen daarna (= simulatie)
const TV_HUIDIG = { seizoen: "2026/27", pot: 117.5, volgend: "2027/28" };
