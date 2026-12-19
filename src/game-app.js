/* California Path — trail game.
   Horses (not oxen), store/forts, pace+rations, rivers, weather, hunting,
   random events, AI Trail Scout, Wikipedia panel, AI milestone scenes.
   Works on Perchance (root.generateText / root.generateImage when imported)
   and standalone on GitHub Pages (local advisor + procedural painted scenes). */
(function () {
  "use strict";
  var VERSION = window.CAL_VERSION || "20261219af";
  var SAVE_KEY = "california-path-save-v2";
  var SETTINGS_KEY = "california-path-settings-v1";
  var TOTAL_MILES = 2560;

  /* User AI toggles (persisted on this device):
     autoScene = auto-generate milestone/cutscene AI images
     preload   = pre-generate the NEXT landmark scene in the background
     aiSearch  = real AI answers inside Wikipedia results
     aiImages  = real AI illustrations inside Wikipedia results */
  var SETTINGS = { autoScene: true, preload: true, aiSearch: true, aiImages: true };
  try {
    var _savedSettings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    Object.keys(SETTINGS).forEach(function (k) { if (typeof _savedSettings[k] === "boolean") SETTINGS[k] = _savedSettings[k]; });
  } catch (e) { /* defaults */ }
  function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(SETTINGS)); } catch (e) {} }
  function applySettingsUI() {
    var map = { autoScene: "calSetAutoScene", preload: "calSetPreload", aiSearch: "calSetAiSearch", aiImages: "calSetAiImages" };
    Object.keys(map).forEach(function (k) { var el = document.getElementById(map[k]); if (el) el.checked = !!SETTINGS[k]; });
  }
  function setPreloadStatus(t) { var el = document.getElementById("calPreloadStatus"); if (el) el.textContent = t || ""; }
  function setSetting(key, val) {
    if (!(key in SETTINGS)) return;
    SETTINGS[key] = !!val; saveSettings(); applySettingsUI();
    if (key === "preload" && val) maybePreloadNext();
    if (key === "autoScene" && val && typeof regenerateScene === "function") regenerateScene();
  }
  function hashStr(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0; return Math.abs(h).toString(36); }

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function ri(a, b) { return Math.floor(rnd(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function money(n) { return "$" + (Math.round(n * 100) / 100).toFixed(2); }
  function safetyCheck(text) {
    if (window.CAL_SAFETY && window.CAL_SAFETY.check) return window.CAL_SAFETY.check(text);
    return { ok: true }; // safety-filter failed to load: fail open only if script missing entirely is logged
  }
  function aiRoot() { try { return window.root || {}; } catch (e) { return {}; } }

  /* -------- Landmarks (miles from Kanawha Valley, WV) --------
     Eastern approach: Kanawha Valley -> Kanawha River -> Ohio River at
     Point Pleasant -> Cincinnati -> Wabash -> Illinois Prairie -> St. Louis
     (Mississippi) -> Independence, then the main California Trail west.
     All main-trail mileages are offset +560 from the old Independence start. */
  var LANDMARKS = [
    { name: "Kanawha Valley, West Virginia", miles: 0, kind: "town", scene: "a river valley town in the Kanawha Valley of western Virginia, salt furnaces and cabins along a wide river bending between steep green forested hills, covered wagons setting out at dawn", desc: "The Kanawha Valley — in 1849 still Virginia, today West Virginia. Salt works smoke along the river, horses are plentiful and cheap, and the Kanawha River bends west toward the Ohio. Your California journey starts here, at mile zero.", fort: true, price: 0.9, terrain: 0.95, paint: "kanawha" },
    { name: "Kanawha River", miles: 20, kind: "river", scene: "the Kanawha River flowing through a steep forested gorge in western Virginia, a wagon ford and ferry crossing below wooded hills", desc: "The Kanawha River — your first crossing, barely a day out. Steep wooded banks, a working ferry, and a ford for the bold.", river: true, price: 1.1, terrain: 0.95, paint: "kanawha" },
    { name: "Point Pleasant — Ohio River", miles: 70, kind: "river", scene: "the confluence of the Kanawha and Ohio rivers at Point Pleasant, wide muddy waters meeting under green hills, a river ferry crossing to the Ohio shore", desc: "Point Pleasant, where the Kanawha pours into the Ohio. Ferry across the Ohio River and turn your face west through Ohio country.", river: true, price: 1.15, terrain: 1.0, paint: "kanawha" },
    { name: "Cincinnati, Ohio", miles: 210, kind: "town", scene: "a bustling Ohio River city with warehouses, workshops and wagon yards above the river landing", desc: "Cincinnati — a proper city on the Ohio. Trade, rest the horses in real stables, and stock up before the prairie.", fort: true, price: 1.05, terrain: 1.0 },
    { name: "Wabash River", miles: 340, kind: "river", scene: "a broad slow river crossing flat Indiana farmland and timber bottoms, a small ferry landing", desc: "The Wabash River in Indiana. Slow, wide and muddy — the ferry is worth every cent.", river: true, price: 1.2, terrain: 1.0 },
    { name: "Illinois Prairie", miles: 400, kind: "plains", scene: "a vast flat Illinois prairie of tall grass under a huge sky, a winding wagon track stretching to the horizon", desc: "The Illinois Prairie — no trees for miles, wind without ceasing, and mud after rain that clings to every wheel.", price: 1.3, terrain: 1.0 },
    { name: "St. Louis — Mississippi River", miles: 470, kind: "river", scene: "the mighty Mississippi River at St. Louis, a great ferry crossing with steamboats, warehouses and the city rising on the far bank", desc: "St. Louis and the Mississippi — the biggest river yet. Ferry over, trade in the city, then turn west for Missouri.", river: true, fort: true, price: 1.0, terrain: 1.0 },
    { name: "Independence, Missouri", miles: 560, kind: "town", scene: "a frontier town with a general store and covered wagons setting out at dawn on green plains", desc: "Independence, Missouri — you have joined the main California Trail at last. Stores, blacksmiths and wagon yards line the muddy street. From here the classic road west begins.", fort: true, price: 1.0, terrain: 1.0 },
    { name: "Kansas River", miles: 680, kind: "river", scene: "a wide muddy river crossing on the plains with a ferry and wagons on the far bank", desc: "The Kansas River rolls brown and swift between muddy banks.", river: true, price: 1.2, terrain: 0.95 },
    { name: "Big Blue River", miles: 810, kind: "river", scene: "a shallow blue river ford through green rolling hills with tall grass", desc: "The Big Blue River runs clear over gravel. Look for the safest ford.", river: true, price: 1.15, terrain: 1.0 },
    { name: "Fort Kearny", miles: 940, kind: "fort", scene: "a frontier fort on flat Nebraska plains with grassland to the horizon", desc: "Fort Kearny guards the trail. Soldiers, traders and fresh supplies — a good place to trade and rest the horses.", fort: true, price: 1.0, terrain: 1.0 },
    { name: "Chimney Rock", miles: 1080, kind: "rock", scene: "a tall narrow rock spire rising from flat plains, a wagon trail passing its base at golden hour", desc: "Chimney Rock — a lone stone chimney on the plains. Travelers carve their names here, *if* they can reach it.", price: 1.1, terrain: 1.0, paint: "chimney" },
    { name: "Fort Laramie", miles: 1200, kind: "fort", scene: "a frontier fort by a river with cottonwood trees, mountains faint in the far distance", desc: "Fort Laramie, Wyoming Territory. Fur traders, soldiers and emigrants crowded the parade ground.", fort: true, price: 1.05, terrain: 0.95 },
    { name: "Independence Rock", miles: 1390, kind: "rock", scene: "a huge smooth granite boulder on a dry plain covered in carved names, desert hills behind", desc: "Independence Rock — the great register of the desert. Emigrants carved initials here to prove they passed.", price: 1.15, terrain: 0.9, paint: "boulder" },
    { name: "South Pass", miles: 1580, kind: "pass", scene: "a broad gentle mountain pass between rocky peaks under a huge western sky", desc: "South Pass — the wide, easy gateway over the Rockies. The worst of the mountains is behind you... for now.", price: 1.3, terrain: 0.85 },
    { name: "Fort Bridger", miles: 1710, kind: "fort", scene: "a rough frontier fort in a pine valley with snow-capped peaks beyond", desc: "Fort Bridger. Jim Bridger's post offers supplies and horse trading before the dry country.", fort: true, price: 1.25, terrain: 0.85 },
    { name: "Fort Hall", miles: 1880, kind: "fort", scene: "a fort in Snake River country with sagebrush plains and distant volcanic hills", desc: "Fort Hall, Idaho. The Snake River ford here can be treacherous.", fort: true, price: 1.3, terrain: 0.85 },
    { name: "Humboldt River", miles: 2040, kind: "river", scene: "a winding river through a dry sagebrush valley with dusty hills", desc: "The Humboldt River — a lifeline through thirsty Nevada country. Follow it, but do not trust it blindly.", river: true, price: 1.45, terrain: 0.8 },
    { name: "Humboldt Sink", miles: 2210, kind: "desert", scene: "a salty desert sink with cracked earth, a shallow lake in the distance and harsh empty horizon", desc: "The Humboldt Sink. Bitter water, alkali dust, and the long dry jump ahead. Water your horses while you can.", price: 1.5, terrain: 0.75, paint: "desert" },
    { name: "Truckee Meadows", miles: 2340, kind: "river", scene: "a green meadow valley where a river leaves a mountain canyon, pine forest climbing the slopes", desc: "Truckee Meadows — grass, water and pine shade at last, with the Sierra looming ahead.", river: true, price: 1.5, terrain: 0.75 },
    { name: "Sierra Nevada Pass", miles: 2460, kind: "mountains", scene: "a steep Sierra Nevada mountain pass with pine forest, granite cliffs and early snow", desc: "The Sierra Nevada. Cliffs, pines and snow — pick your crossing day with care, and do not linger.", price: 1.7, terrain: 0.6 },
    { name: "Sutter's Fort, California", miles: 2560, kind: "town", scene: "a fortified adobe settlement in a golden California valley with oak trees and distant green hills", desc: "Sutter's Fort! Golden hills, oak shade, and the end of the trail. You made it to California.", fort: true, price: 1.0, terrain: 0.9 }
  ];

  var ROLES = [
    { id: "merchant", name: "Gold Rush Merchant", money: 1600, blurb: "Starts rich — $1,600. Money talks at every fort, but you have never harnessed a horse in your life. The easiest start, the priciest habits." },
    { id: "carpenter", name: "Carpenter", money: 800, blurb: "Starts with $800 and two hands that can fix almost anything. Broken wheels and axles rarely stop a carpenter for long." },
    { id: "farmer", name: "Farmer", money: 400, blurb: "Starts with only $400 — but farmers can stretch food, hunt well, and forage like nobody's business. The classic hard start." }
  ];

  var HORSE_NAMES = ["Buck", "Molly", "Comet", "Daisy", "Thunder", "Belle", "Rusty", "Willow", "Chief", "Juniper", "Copper", "Sage", "Ranger", "Petunia", "Bandit", "Clover"];
  var DEFAULT_PARTY = ["Sam Carter", "Mary Carter", "Tommy Carter", "Aunt June"];

  var ITEMS = [
    { id: "horse", label: "Horse", step: 1, unit: "each", base: 45, desc: "Pulls the wagon. More, fresher horses travel faster." },
    { id: "food", label: "Food", step: 25, unit: "lb", base: 0.25, desc: "Flour, bacon, coffee & beans. The party eats daily." },
    { id: "clothing", label: "Clothing", step: 1, unit: "set", base: 10, desc: "One set per person. Cold country punishes the poorly dressed." },
    { id: "wheel", label: "Spare wheel", step: 1, unit: "", base: 12, desc: "For when the trail breaks one. It will." },
    { id: "axle", label: "Spare axle", step: 1, unit: "", base: 12, desc: "A snapped axle stops a wagon cold without one." },
    { id: "tongue", label: "Spare tongue", step: 1, unit: "", base: 6, desc: "The wagon's pull-bar. Cheap insurance." },
    { id: "medicine", label: "Medicine", step: 1, unit: "bottle", base: 6, desc: "For sickness, snakebite and trail fevers." },
    { id: "supplies", label: "Supplies", step: 1, unit: "unit", base: 5, desc: "Ammunition, tools, rope, tar and the hundred small things." }
  ];
  var PACE = {
    relaxing: { label: "Relaxing", speed: 14, drain: 5 },
    steady: { label: "Steady", speed: 20, drain: 10 },
    strenuous: { label: "Strenuous", speed: 28, drain: 19 }
  };
  var RATIONS = {
    meager: { label: "Meager", perPerson: 1.4, health: -2 },
    filling: { label: "Filling", perPerson: 2.5, health: 0 },
    generous: { label: "Generous", perPerson: 4, health: 3 }
  };
  var HUNTS = [
    { id: "rabbit", label: "Rabbit", chance: 0.8, yield: [2, 4.5], risk: 0 },
    { id: "deer", label: "Deer", chance: 0.62, yield: [17.5, 32.5], risk: 0.03 },
    { id: "buffalo", label: "Buffalo", chance: 0.42, yield: [130, 200], risk: 0.1 },
    { id: "bear", label: "Bear", chance: 0.28, yield: [130, 200], risk: 0.22 },
    { id: "duck", label: "Duck", chance: 0.7, yield: [1.5, 3], risk: 0 }
  ];

  /* Old emigrant families found as trail graves (macabre, tasteful — no gore). */
  var GRAVE_FAMILIES = [
    { id: "henderson", surname: "Henderson", origin: "Dayton, Ohio", year: 1847,
      epitaph: "Gone to rest, together as they travelled",
      cause: "Trail fever, within one week of each other",
      tldr: "Ohio wheelwright family of four, lost to fever in a single week and buried in one row.",
      story: "Amos Henderson, a Dayton wheelwright, sold his shop in the spring of 1847 to seek farmland in Oregon. Neighbors said Ruth packed preserves for the whole trail. Fever took the family camped by this water within days of each other; travelers who followed raised the stones and copied their names into a trail journal.",
      members: [
        { name: "Amos Henderson", rel: "Father", years: "1811–1847", note: "Wheelwright; built the family's own wagon" },
        { name: "Ruth Henderson", rel: "Mother", years: "1815–1847", note: "Kept the family journal until her last day" },
        { name: "Eli Henderson", rel: "Son", years: "1839–1847", note: "Walked much of the way, counting wagons" },
        { name: "Mary Henderson", rel: "Infant daughter", years: "1846–1847", note: "Born on the road in Missouri" }
      ] },
    { id: "oconnell", surname: "O'Connell", origin: "County Cork, Ireland", year: 1846,
      epitaph: "Ar scáth a chéile a mhaireann na daoine — people live in one another's shadow",
      cause: "Cholera at a crowded river crossing",
      tldr: "Irish emigrant parents who lost two sons at a river crossing and pressed on no further.",
      story: "The O'Connells reached Missouri aboard a riverboat with fourteen other families and set out with a borrowed plow and a fiddle. At this crossing cholera took their two boys in one night. Patrick carved the markers himself from a broken wagon box before he followed his wife into the same small ground a year of grief later — so the stones say.",
      members: [
        { name: "Patrick O'Connell", rel: "Father", years: "1808–1847", note: "Carved the family's own markers" },
        { name: "Bridget O'Connell", rel: "Mother", years: "1813–1846", note: "Fiddle player; sang the crossing goodnight" },
        { name: "Sean O'Connell", rel: "Son", years: "1836–1846", note: "Eldest; drove the spare horse team" },
        { name: "little Tomas O'Connell", rel: "Son", years: "1841–1846", note: "Carried his mother's hymn book" }
      ] },
    { id: "brandt", surname: "Brandt", origin: "Lancaster County, Pennsylvania", year: 1848,
      epitaph: "She led them west, and west they rest",
      cause: "A wagon accident on a steep descent",
      tldr: "A widowed Pennsylvania mother steering three sons west; all four rest where the wagon overturned.",
      story: "Widowed at thirty-six, Anna Brandt loaded her late husband's tools, three sons, and a cow she refused to sell, and joined the 1848 emigration. Her journal — found later in the wagon — ends mid-sentence on a steep grade. Passing families buried all four where they fell and set Anna's cooking kettle on the largest stone, where it stayed for years.",
      members: [
        { name: "Anna Brandt", rel: "Mother", years: "1812–1848", note: "Blacksmith's widow; kept her husband's trade" },
        { name: "Johann Brandt", rel: "Son", years: "1832–1848", note: "Eldest; braked the wagon on grades" },
        { name: "Peter Brandt", rel: "Son", years: "1835–1848", note: "Shoed the horses each evening" },
        { name: "Karl Brandt", rel: "Youngest son", years: "1840–1848", note: "Named each landmark he passed" }
      ] },
    { id: "whitby", surname: "Whitby", origin: "Staunton, Virginia", year: 1849,
      epitaph: "Married at springtime, parted never",
      cause: "Fever on the second week of the journey",
      tldr: "Newlyweds who married that spring and reached only the early trail together.",
      story: "Thomas Whitby, 24, and Clara Lane, 21, married in Staunton in March 1849 and left the same week with Clara's hope chest tied atop the wagon. Their stones face east, toward home — a small, deliberate choice other travelers left unmoved for decades. Clara's brother, travelling in the company behind, raised the markers.",
      members: [
        { name: "Thomas Whitby", rel: "Husband", years: "1825–1849", note: "Schoolteacher; read essays aloud each night" },
        { name: "Clara Whitby née Lane", rel: "Wife", years: "1828–1849", note: "Packed her hope chest for a California home" }
      ] },
    { id: "alvarez", surname: "Alvarez", origin: "Santa Fe, New Mexico", year: 1848,
      epitaph: "Que la tierra les sea leve — may the earth lie light on them",
      cause: "Lost to sickness on a dry stretch",
      tldr: "Santa Fe trading family bound for California who never reached the Sink country.",
      story: "The Alvarezes freighted woolens and silverwork west from Santa Fe, hoping to trade in California and return rich. Sickness on a dry stretch emptied their wagon of everyone but the goods, which later parties carried onward and sold for the family in Sacramento — the proceeds kept in a church ledger under their names.",
      members: [
        { name: "Diego Alvarez", rel: "Father", years: "1814–1848", note: "Freighter and silversmith" },
        { name: "María Alvarez", rel: "Mother", years: "1820–1848", note: "Kept the family's accounts in a cloth-bound book" },
        { name: "Rosario Alvarez", rel: "Daughter", years: "1838–1848", note: "Wove the family's traveling blankets" },
        { name: "Mateo Alvarez", rel: "Son", years: "1843–1848", note: "Youngest; rode the lead mule" }
      ] }
  ];

  /* Random mile-marker plaques: wars, famous dead, trail history.
     Each has a mileage window along the route; one pops up at random
     intervals as the wagon travels (and is collected for re-reading). */
  var PLAQUES = [
    { id: "pp1774", cat: "War history", title: "Battle of Point Pleasant, 1774", min: 0, max: 200,
      body: "Here the Kanawha meets the Ohio. In October 1774, Virginia militia under Andrew Lewis fought Shawnee-led warriors under Chief Cornstalk in Dunmore's War — among the last major battles east of the Mississippi before the Revolution. Cornstalk was later killed in 1777 at Fort Randolph, near this very point, under a flag of truce.",
      tldr: "TL;DR: 1774 battlefield at the Kanawha–Ohio confluence; Cornstalk's war, and his later killing, happened right here." },
    { id: "saltworks", cat: "Trail history", title: "Kanawha Salt Works", min: 0, max: 90,
      body: "Brine wells along the Kanawha fed rows of salt furnaces whose smoke still hangs over the valley. By the 1840s Kanawha salt supplied much of the young nation's table — and the furnaces were worked in large part by enslaved laborers, whose skill and toil built this industry long before it built fortunes.",
      tldr: "TL;DR: Kanawha brine made famous salt; enslaved workers powered the furnaces." },
    { id: "johnhenry", cat: "Famous dead (legend)", title: "John Henry of the Big Bend", min: 40, max: 260,
      body: "Listen for hammer songs in the Kanawha hills. Legend says steel-driver John Henry raced a steam drill at the Big Bend Tunnel, won — and died with his hammer in his hand. Historians still argue the man and the mile of track, but the ballad that spread from these hills made him the folk hero of every railroad camp in America.",
      tldr: "TL;DR: Folk hero John Henry supposedly beat a steam drill here — and died winning." },
    { id: "tippecanoe", cat: "War history", title: "Tippecanoe, 1811", min: 300, max: 450,
      body: "North of the Wabash, on 7 November 1811, William Henry Harrison's militia fought Tecumseh's confederacy at Tippecanoe. The battle broke the confederacy's power in the Northwest and helped spark the War of 1812. Harrison rode the fame to the presidency — and to the shortest term in American history, a generation later.",
      tldr: "TL;DR: Harrison beat Tecumseh's confederacy here in 1811; it made his political career." },
    { id: "blackhawk", cat: "War history", title: "The Black Hawk War, 1832", min: 380, max: 580,
      body: "Across Illinois in 1832, Sauk leader Black Hawk led his people back toward the Mississippi, and Illinois militia under Zachary Taylor — later a president — pursued them. The war ended at Bad Axe Creek with terrible loss. Emigrant roads through Illinois still pass settler forts raised in those frightened years.",
      tldr: "TL;DR: 1832 Illinois war ended in massacre at Bad Axe; future president Taylor served here." },
    { id: "buenavista", cat: "War history", title: "Veterans of the Mexican War", min: 520, max: 800,
      body: "Fresh off the boat from the war with Mexico (1846–48) — Buena Vista, Veracruz, Chapultepec — hundreds of young veterans are walking this trail to California in 1849. The Mormon Battalion mustered 500 men in 1846 and marched to California in the army's hardest foot campaign, losing scores to disease and desertion on the way.",
      tldr: "TL;DR: 1849's westbound wagons are full of Mexican War veterans and Mormon Battalion men." },
    { id: "sacagawea", cat: "Famous dead", title: "Sacagawea", min: 900, max: 1300,
      body: "The Shoshone interpreter of Lewis and Clark died young — about 1812, aged roughly twenty-four — most likely at Fort Manuel on the Missouri. Two traditions claim her grave, in South Dakota and in Wyoming. Either way, emigrant women on this trail still tell her name to daughters who ask who guided strangers across a continent.",
      tldr: "TL;DR: Sacagawea, Lewis & Clark's guide, died ~1812 in her twenties; her true grave is still debated." },
    { id: "fetterman", cat: "War history", title: "Fetterman Massacre, 1866 (later marker)", min: 1150, max: 1400,
      body: "This plaque speaks with hindsight. In December 1866, near Fort Laramie, Lakota, Cheyenne and Arapaho warriors under Red Cloud annihilated Captain William Fetterman's command of 81 men — the worst Army defeat on the plains until Little Bighorn. The forts emigrants now pass peacefully were, within a generation, surrounded.",
      tldr: "TL;DR: 1866 disaster near Fort Laramie — 81 soldiers lost; the plains wars were coming." },
    { id: "oldbill", cat: "Famous dead", title: "\"Old Bill\" Williams, 1849", min: 1350, max: 1850,
      body: "News travels the trail faster than wagons: the mountain man called Old Bill Williams — trapper, guide, interpreter, six feet of weathered legend — was killed by Ute warriors in June 1849 in the San Juan Mountains, in the very season you roll. The old hands are thinning out; the new road belongs to the emigrants now.",
      tldr: "TL;DR: Legendary guide Old Bill Williams was killed in June 1849 — the same season you travel." },
    { id: "southpass", cat: "Trail history", title: "Wagons Over South Pass", min: 1500, max: 1750,
      body: "Astorian fur men dragged the first wagon over South Pass in 1812; Jedediah Smith rediscovered the easy grade in 1824. For a generation only pack strings crossed — until 1840s emigrant wagons proved a family could roll over the Rockies here. Every creak of your wheels at the Pass repeats their wager.",
      tldr: "TL;DR: First wagon over South Pass: 1812. Smith found the easy route in 1824; families followed in the 1840s." },
    { id: "kitcarson", cat: "Famous dead", title: "Kit Carson", min: 1550, max: 2000,
      body: "Scout, guide, and soldier: Christopher 'Kit' Carson crossed these mountains with Frémont and led emigrant parties when the trail was new. He died at Fort Lyon in 1868, having outlived the wildfur era he himself helped end — a reminder that the trail's heroes and its casualties are often the same short list of names.",
      tldr: "TL;DR: Kit Carson, the trail's most famous scout, died at Fort Lyon in 1868." },
    { id: "donner", cat: "Famous dead", title: "The Donner Party, 1846–47", min: 2200, max: 2560,
      body: "Two winters ago the Donner–Reed party was trapped by early snow in these very Sierra camps. Of 87 emigrants, barely half came out alive; rescuers found camps of the starving within miles of the pass you are about to cross. They took a shortcut at Truckee Meadows that promised days — and paid in weeks. Mind the season here.",
      tldr: "TL;DR: Donner Party starved in these Sierra camps in 1846–47. Cross early, carry food, don't shortcut." }
  ];

  /* Hidden Oregon Trail Easter eggs: three waymarks between here (Kanawha
     Valley) and there (Sutter's Fort) hinting at classic Oregon Trail
     milestones along the shared road. Deterministic mileage triggers (not
     random): each pops up on the first travel day past its mile, offers a
     small choice, and is collected in S.eggs for re-reading. */
  var OREGON_EGGS = [
    { id: "oregon-fork", num: 1, miles: 560, near: "Independence, Missouri",
      title: "The Fork in the Ruts",
      clue: "A fork in the ruts where the classic Oregon road begins — left for Oregon, right for California.",
      body: "Just past Independence the trail wears into two deep ruts, polished by thousands of wagon wheels. A crooked post at the fork carries two chalked boards: the left rut heads northwest under a freshly painted sign — \"OREGON · Willamette Valley · by Fort Kearny and the Platte\" — while the right rut, yours, turns west: \"CALIFORNIA · take the Humboldt country.\" Between them someone has stacked a small cairn of stones, each one set down by a family choosing a future. This is the jumping-off place of the Oregon Trail — and the spot where your California road and theirs still run as one.",
      tldr: "TL;DR: Independence is where the Oregon Trail begins. Oregon wagons take the NW rut; yours keeps west for California.",
      choices: [
        { label: "Read every name on the fork-post", apply: function () {
            aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health + 3, 0, 100); });
            log("You read the post aloud — Oregon-bound farmers, Missouri wheelwrights, a widow from Ohio taking three sons to the Willamette. The party rolls on a little prouder, walking in such company (+3 health all).", "good");
          } },
        { label: "Pocket the dropped packet by the cairn", apply: function () {
            S.food += 25; S.supplies += 1;
            log("Tucked behind the cairn stones: a dropped packet — dried apples, coffee and a coil of tarred twine, left by a hurried Oregon wagon. (+25 lb food, +1 supplies)", "good");
          } },
        { label: "Stick to the California rut and press on", apply: function () {
            log("You point the team down the California rut without a backward glance. Oregon can keep its rain — gold country waits.", "");
          } }
      ] },
    { id: "independence-rock", num: 2, miles: 1390, near: "Independence Rock",
      title: "The Register of the Desert",
      clue: "The great granite register on the desert, crowded with carved names.",
      body: "The rock rises smooth and enormous from the dry plain — a boulder the size of a barn, rounded by weather and darkened by a thousand campfires. Its faces are a guest-book in stone: emigrants climbed, chiseled and blackened their names with axle grease so later wagons would know they had passed. \"OREGON OR BUST.\" \"M. Alvarez, 1846 — to Oregon. Hello to whoever reads this next.\" \"Passed this rock July 4th. God bless the road.\" You add your own eyes to the reading — fortune-hunters, farm families, and one homesick sailor heading for Astoria, all pressed into the same granite.",
      tldr: "TL;DR: Independence Rock is the Oregon Trail's register — emigrants carved names here to prove they'd passed.",
      choices: [
        { label: "Carve your own initials in the granite", apply: function () {
            aliveHorses().forEach(function (h) { h.stamina = clamp(h.stamina + 6, 0, 100); });
            var leader = S.party[0] ? S.party[0].name : "This party";
            log("Chisel to stone: " + esc(leader) + "'s initials join the Missouri farmer and the Astoria sailor. The horses graze fat and rested while you work (+6 horse wind). Anyone coming behind will know you were here.", "good");
          } },
        { label: "Search the rock's shadow for a cache", apply: function () {
            S.food += 20; S.medicine += 1;
            log("In the cool wedge of shade at the rock's base, an older emigrant left a cached tin: salt pork, a twist of quinine, and a note — \"help yourself, Oregon means sharing.\" (+20 lb food, +1 medicine)", "good");
          } },
        { label: "Leave the carved names untouched", apply: function () {
            log("You tip your hat to the long stone guest-book and leave every name exactly as you found it. Some registers are not yours to sign.", "");
          } }
      ] },
    { id: "parting-of-trails", num: 3, miles: 1880, near: "Fort Hall",
      title: "Where Oregon and California Part",
      clue: "The parting of the roads — Oregon northwest to the Willamette, California southwest to the Humboldt.",
      body: "Beyond Fort Hall the old road finally divides for good. The left fork climbs northwest — Blue Mountains, the Columbia at The Dalles, and green Willamette farms waiting at the end of the Oregon Trail. Your fork drops southwest into sagebrush: Humboldt River, the Sink, the Sierra, and gold. A wagon pulls out onto the Oregon fork just ahead — farmers this time, with a cow, a spinning wheel tied on the back, and a grandmother riding high on the spring seat. As they roll away she calls back, cheerful as church bells: \"Tell Oregon City we're coming — and if any story-book says we died of dysentery, Catherine is far too stubborn for that!\" The families wave until the dust takes them.",
      tldr: "TL;DR: At Fort Hall the trails part for good — Oregon NW to the Willamette Valley, California SW to the Humboldt and gold.",
      choices: [
        { label: "Trade 20 lb food for their spare supplies", apply: function () {
            if (S.food >= 20) { S.food -= 20; S.supplies += 2; S.medicine += 1; log("You swap 20 lb of flour for the Oregon family's spare bundle — powder, tools and a bottle of bitters they will not need in the Willamette. (-20 lb food, +2 supplies, +1 medicine)", "good"); }
            else log("You have less than 20 lb to spare. The Oregon farmers wave off payment and roll on north.", "");
          } },
        { label: "Swap news & wave the neighbors on", apply: function () {
            aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health + 3, 0, 100); });
            aliveHorses().forEach(function (h) { h.stamina = clamp(h.stamina + 8, 0, 100); });
            log("Over a shared noon halt you trade the season's news — river levels, fort prices, whose cousin made it to Oregon City. Both teams rest in good company (+3 health all, +8 horse wind).", "good");
          } },
        { label: "Point the team resolutely toward California", apply: function () {
            log("Oregon can keep its farms and its rain. You shake the reins, turn the team down the southwest rut, and head for Humboldt country and gold.", "");
          } }
      ] }
  ];

  /* ---------------- State ---------------- */
  var S = null;
  function freshState() {
    return {
      started: false, gameOver: false, won: false,
      day: 1, miles: 0, money: 0,
      role: "farmer", roleName: "",
      party: [], horses: [],
      food: 0, clothing: 0, wheels: 0, axles: 0, tongues: 0, medicine: 0, supplies: 0,
      loot: { casing: 0, sulfur: 0, ore: 0 },
      pace: "steady", rations: "filling",
      landmarkIdx: 0, atLandmarkIdx: 0, atRiverIdx: null,
      visited: [0], log: [], weather: "Clear and cool",
      huntedToday: false, sceneGenerating: false, sceneDataUrl: "", sceneCache: {}, _preloading: false, _cutscene: null,
      shopAt: 0, cart: {}, pendingEvent: null, pendingEgg: null, lastWiki: null, huntMsg: "", graves: [], plaques: [], eggs: [], nextPlaqueAt: 55
    };
  }
  S = freshState();

  function aliveParty() { return S.party.filter(function (p) { return p.alive; }); }
  function aliveHorses() { return S.horses.filter(function (h) { return h.health > 0; }); }
  function dailyFoodUse() {
    var f = RATIONS[S.rations].perPerson * Math.max(1, aliveParty().length);
    if (S.role === "farmer") f *= 0.9;
    return Math.round(f * 10) / 10;
  }
  function foodDaysLeft() { var u = dailyFoodUse(); return u > 0 ? Math.floor(S.food / u) : 0; }
  function avgStamina() {
    var h = aliveHorses(); if (!h.length) return 0;
    return Math.round(h.reduce(function (a, x) { return a + x.stamina; }, 0) / h.length);
  }
  function nextLandmark() {
    for (var i = 0; i < LANDMARKS.length; i++) if (LANDMARKS[i].miles > S.miles) return LANDMARKS[i];
    return null;
  }
  function currentLandmark() {
    var best = LANDMARKS[0];
    for (var i = 0; i < LANDMARKS.length; i++) if (LANDMARKS[i].miles <= S.miles) best = LANDMARKS[i];
    return best;
  }
  function dateStr() {
    var d = new Date(1849, 3, 1); d.setDate(d.getDate() + (S.day - 1));
    return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }
  function log(msg, cls) {
    S.log.push({ day: S.day, date: dateStr(), msg: msg, cls: cls || "" });
    if (S.log.length > 220) S.log = S.log.slice(-220);
    renderLog();
  }

  /* ---------------- Setup ---------------- */
  function renderRoles() {
    var el = $("calRoleList"); if (!el) return;
    el.innerHTML = ROLES.map(function (r, i) {
      return '<label class="cal-radio-card"><input type="radio" name="calRole" value="' + r.id + '"' +
        (r.id === S.role ? " checked" : "") + ' onchange="CalGame.roleChanged()"> <b>' + esc(r.name) + '</b> — ' + money(r.money) +
        "<p>" + esc(r.blurb) + "</p></label>";
    }).join("");
    var pi = $("calPartyInputs");
    if (pi && !pi.children.length) {
      pi.innerHTML = DEFAULT_PARTY.map(function (n, i) {
        return "<div><label class='cal-label' for='calParty" + i + "'>" + (i === 0 ? "LEADER" : "TRAVELER " + (i + 1)) +
          "</label><input class='cal-input' id='calParty" + i + "' maxlength='24' value='" + esc(n) + "'></div>";
      }).join("");
    }
  }

  function toShop() {
    var roleEl = document.querySelector('input[name="calRole"]:checked');
    S.role = roleEl ? roleEl.value : "farmer";
    var role = ROLES.filter(function (r) { return r.id === S.role; })[0] || ROLES[2];
    S.roleName = role.name; S.money = role.money;
    S.party = DEFAULT_PARTY.map(function (dft, i) {
      var inp = $("calParty" + i);
      var nm = inp && inp.value.trim() ? inp.value.trim() : dft;
      return { name: nm, health: 100, alive: true };
    });
    $("calSetupPanel").classList.add("cal-hidden");
    $("calShopPanel").classList.remove("cal-hidden");
    S.shopAt = 0;
    renderShop(); renderStatus();
    $("calShopPanel").scrollIntoView({ behavior: "smooth" });
  }

  /* ---------------- Shop ---------------- */
  function itemPrice(item, lm) {
    var mult = (lm && lm.price) || 1;
    // horses vary a little by place; food gets dear deep in the mountains
    return Math.round(item.base * mult * 100) / 100;
  }
  function itemCount(id) {
    if (id === "horse") return aliveHorses().length;
    if (id === "wheel") return S.wheels;
    if (id === "axle") return S.axles;
    if (id === "tongue") return S.tongues;
    return S[id] || 0;
  }
  function addItem(id, n) {
    if (id === "horse") {
      for (var i = 0; i < n; i++) {
        var used = S.horses.map(function (h) { return h.name; });
        var cands = HORSE_NAMES.filter(function (x) { return used.indexOf(x) === -1; });
        var nm = cands.length ? pick(cands) : "Horse " + (S.horses.length + 1);
        S.horses.push({ name: nm, health: 100, stamina: 100 });
      }
    } else if (id === "wheel") S.wheels += n;
    else if (id === "axle") S.axles += n;
    else if (id === "tongue") S.tongues += n;
    else S[id] += n;
  }
  function removeItem(id, n) {
    if (id === "horse") {
      var removed = [];
      while (n > 0) {
        var idx = -1;
        for (var i = S.horses.length - 1; i >= 0; i--) if (S.horses[i].health > 0) { idx = i; break; }
        if (idx === -1) break;
        removed.push(S.horses.splice(idx, 1)[0]); n--;
      }
      return removed;
    }
    if (id === "wheel") S.wheels = Math.max(0, S.wheels - n);
    else if (id === "axle") S.axles = Math.max(0, S.axles - n);
    else if (id === "tongue") S.tongues = Math.max(0, S.tongues - n);
    else S[id] = Math.max(0, S[id] - n);
    return [];
  }

  /* Cart: Buy/Sell stage items into a cart; nothing is paid or taken until
     Checkout. Cart is net per item (buys positive, sales negative), priced
     at the current shop's rates (sales recover 60%). */
  function cartDelta(id) { return (S.cart && S.cart[id]) || 0; }
  function cartSet(id, d) { S.cart = S.cart || {}; if (!d) delete S.cart[id]; else S.cart[id] = d; }
  function cartLines() {
    var lm = LANDMARKS[S.shopAt] || LANDMARKS[0];
    return Object.keys(S.cart || {}).map(function (id) {
      var item = ITEMS.filter(function (x) { return x.id === id; })[0];
      if (!item) return null;
      var d = S.cart[id], unit = itemPrice(item, lm);
      var total = Math.round((d > 0 ? -(d * unit) : (-d) * unit * 0.6) * 100) / 100;
      return { id: id, item: item, delta: d, unit: unit, total: total };
    }).filter(function (l) { return l && l.delta; });
  }
  function cartTotal() { return cartLines().reduce(function (s, l) { return s + l.total; }, 0); }
  function buyItem(id) {
    var lm = LANDMARKS[S.shopAt];
    var item = ITEMS.filter(function (x) { return x.id === id; })[0];
    if (!item) return;
    var unit = itemPrice(item, lm);
    if (S.money + cartTotal() - unit * item.step < 0) { shopMsg("Your cart already stretches past your bankroll — sell something first or clear the cart."); return; }
    cartSet(id, cartDelta(id) + item.step);
    renderShop(); renderStatus();
    shopMsg("Added " + item.step + " " + item.label + " to the cart — checkout to pay.");
  }
  function sellItem(id) {
    var item = ITEMS.filter(function (x) { return x.id === id; })[0];
    if (!item) return;
    if (itemCount(id) + cartDelta(id) < item.step) { shopMsg("You have none to sell."); return; }
    cartSet(id, cartDelta(id) - item.step);
    renderShop(); renderStatus();
    shopMsg("Staged a sale of " + item.step + " " + item.label + " — checkout to be paid (sales recover 60% of price).");
  }
  function clearCart() {
    S.cart = {};
    renderShop(); renderStatus();
    shopMsg("Cart cleared — nothing was bought or sold.");
  }
  function checkoutCart() {
    var lm = LANDMARKS[S.shopAt] || LANDMARKS[0];
    var lines = cartLines();
    if (!lines.length) { shopMsg("Your cart is empty — use Add/Sell to stage items first."); return; }
    var total = cartTotal();
    if (S.money + total < 0) { shopMsg("Checkout blocked: this cart costs more than your bankroll covers — remove a line or clear the cart."); return; }
    var parts = [];
    lines.forEach(function (l) {
      var names = "";
      if (l.delta > 0) addItem(l.id, l.delta);
      else {
        var removed = removeItem(l.id, -l.delta);
        if (removed.length) names = " (" + removed.map(function (h) { return esc(h.name); }).join(", ") + ")";
      }
      parts.push((l.delta > 0 ? "+" : "") + l.delta + " " + l.item.label + (l.item.unit ? " " + l.item.unit : "") + names);
    });
    S.money = Math.round((S.money + total) * 100) / 100;
    S.cart = {};
    if (S.started) log("Checked out at " + lm.name + ": " + parts.join(", ") + " (" + money(total) + " net).");
    renderShop(); renderStatus(); renderActions();
    shopMsg("Checked out: " + parts.join(", ") + ". Bankroll now " + money(S.money) + ".");
  }
  function cartHtml(lm) {
    var lines = cartLines();
    if (!lines.length) return "<div class='cal-cart'><b>Cart:</b> <span class='cal-small'>empty — use Add/Sell to stage items, then checkout to pay.</span></div>";
    var total = cartTotal();
    var rows = lines.map(function (l) {
      return "<div class='cal-cart-line'><span>" + (l.delta > 0 ? "Buy " : "Sell ") + Math.abs(l.delta) + (l.item.unit ? " " + l.item.unit : "") + " " + esc(l.item.label) + "</span><span>" + money(l.total) + "</span></div>";
    }).join("");
    return "<div class='cal-cart'><b>Cart</b>" + rows +
      "<div class='cal-cart-line cal-cart-total'><span>Net at checkout</span><span>" + (total < 0 ? "-" : "+") + money(Math.abs(total)) + "</span></div>" +
      "<p class='cal-small'>Bankroll after checkout: " + money(S.money + total) + (total < 0 ? " (you pay)" : total > 0 ? " (you receive)" : "") + "</p>" +
      "<div class='cal-actions'><button class='cal-btn small primary' onclick='CalGame.checkoutCart()'>Checkout</button>" +
      "<button class='cal-btn small ghost' onclick='CalGame.clearCart()'>Clear cart</button></div></div>";
  }
  function shopMsg(t) { var e = $("calShopMsg"); if (e) e.textContent = t; }
  /* Quick-buy supply presets — PREVIEW FIRST, never auto-buy: clicking a
     preset shows its itemized math in a modal; buying only happens on the
     modal's confirm button. Plans top up in priority order (horses/food/
     clothing first) and keep a $10 reserve. */
  var PRESETS = {
    lean: { startLabel: "Lean start", desc: "The cheapest way rolling: 2 horses, 200 lb of food, clothing for everyone, one of each spare part, medicine and supplies." },
    starter: { startLabel: "Recommended outfit", fortLabel: "Standard restock", desc: "A balanced outfit: 4 horses, 400 lb of food, clothing for everyone, one of each spare, medicine and supplies." },
    full: { startLabel: "Fully stocked", fortLabel: "Fully stocked", desc: "Everything topped up twice over: 6 horses, 800 lb of food, a spare clothing set, double spares, 4 medicine and supplies — as far as your money goes, essentials first." },
    team: { startLabel: "Horse team", fortLabel: "Fresh team", desc: "Horse power first: 6 horses with strong spares and lighter food stores. Faster rolling, hungrier camp." },
    restock: { fortLabel: "Restock for the trail", desc: "Trail restock: about 25 days of food, clothing for everyone, at least one of each spare, 3 medicine and 3 supplies." },
    provisions: { fortLabel: "Food & medicine top-up", desc: "Just the larder: a big food top-up (about 35 days), medicine and supplies — no horses or clothing." }
  };
  function presetLabel(name) {
    var d = PRESETS[name] || {};
    return S.started ? (d.fortLabel || d.startLabel || name) : (d.startLabel || d.fortLabel || name);
  }
  function presetPlan(name) {
    var partyN = Math.max(1, S.party.length);
    if (name === "lean") return [["horse", 2], ["food", 200], ["clothing", partyN], ["wheel", 1], ["axle", 1], ["tongue", 1], ["medicine", 1], ["supplies", 1]];
    if (name === "full") return [["horse", 4], ["food", 400], ["clothing", partyN], ["wheel", 1], ["axle", 1], ["tongue", 1], ["medicine", 2], ["supplies", 2], ["horse", 6], ["food", 800], ["clothing", partyN + 1], ["wheel", 2], ["axle", 2], ["tongue", 2], ["medicine", 4], ["supplies", 4]];
    if (name === "team") return S.started
      ? [["horse", 6], ["wheel", 2], ["axle", 2], ["tongue", 2], ["supplies", 2]]
      : [["horse", 6], ["food", 250], ["clothing", partyN], ["wheel", 1], ["axle", 1], ["tongue", 2], ["medicine", 1], ["supplies", 2]];
    if (name === "provisions") {
      var provT = Math.max(400, Math.ceil(dailyFoodUse() * 35 / 25) * 25);
      return [["food", provT], ["medicine", 4], ["supplies", 4]];
    }
    if (name === "restock") {
      var foodT = Math.max(300, Math.ceil(dailyFoodUse() * 25 / 25) * 25);
      return [["food", foodT], ["clothing", partyN], ["wheel", 1], ["axle", 1], ["tongue", 1], ["medicine", 3], ["supplies", 3]];
    }
    return [["horse", 4], ["food", 400], ["clothing", partyN], ["wheel", 1], ["axle", 1], ["tongue", 1], ["medicine", 2], ["supplies", 2]]; // starter
  }
  /* Pure math: what buying this preset would cost/do, without mutating state. */
  function computePreset(name) {
    var lm = LANDMARKS[S.shopAt] || LANDMARKS[0];
    var RESERVE = 10, simMoney = S.money, bought = {}, order = [], spent = 0, partial = false;
    presetPlan(name).forEach(function (pair) {
      var id = pair[0], target = pair[1];
      var item = ITEMS.filter(function (x) { return x.id === id; })[0];
      if (!item) return;
      var stepCost = itemPrice(item, lm) * item.step;
      if (!bought[id]) { bought[id] = 0; order.push(id); }
      while (itemCount(id) + bought[id] < target && simMoney >= stepCost + RESERVE) {
        simMoney -= stepCost; bought[id] += item.step; spent += stepCost;
      }
      if (itemCount(id) + bought[id] < target) partial = true;
    });
    var lines = order.map(function (id) {
      var item = ITEMS.filter(function (x) { return x.id === id; })[0];
      var unit = itemPrice(item, lm);
      return { id: id, item: item, have: itemCount(id), buy: bought[id] || 0, unit: unit, cost: (bought[id] || 0) * unit };
    });
    return { name: name, lines: lines, spent: spent, moneyAfter: simMoney, partial: partial, lm: lm };
  }
  function previewPreset(name) {
    var c = computePreset(name);
    var def = PRESETS[name] || {};
    var rows = c.lines.map(function (l) {
      var haveTxt = l.have + (l.item.unit ? " " + l.item.unit : "");
      var buyTxt = l.buy > 0 ? "+" + l.buy + (l.item.unit ? " " + l.item.unit : "") : "—";
      return "<tr><td>" + esc(l.item.label) + "</td><td>" + haveTxt + "</td><td>" + buyTxt + "</td><td>" + money(l.unit) + "</td><td>" + money(l.cost) + "</td></tr>";
    }).join("");
    var html = "<p>" + esc(def.desc || "") + "</p>" +
      "<table class='cal-preset-table'><thead><tr><th>Item</th><th>You have</th><th>You'd buy</th><th>Unit price</th><th>Line total</th></tr></thead><tbody>" + rows + "</tbody></table>" +
      "<p><b>Total: " + money(c.spent) + "</b> &middot; Bankroll " + money(S.money) + " &rarr; " + money(c.moneyAfter) + " left (keeps a $10 reserve" + (c.partial ? ", so this is a partial buy in priority order" : "") + ") at " + esc(c.lm.name) + ".</p>" +
      ((S.cart && Object.keys(S.cart).length) ? "<p class='cal-note'>Your cart has staged items — buying this preset clears the cart.</p>" : "") + "<p class='cal-note'>Preview only — nothing has been bought yet. Buy this preset only if the math looks right.</p>";
    showModal({
      title: "Preset preview — " + presetLabel(name),
      html: html,
      buttons: [
        { label: "Buy this preset", cls: "primary", action: "buyPreset", arg: name },
        { label: "Keep shopping", action: "closeModal" }
      ]
    });
  }
  /* Confirm handler (only from the preview modal): applies computePreset's math. */
  function buyPreset(name) {
    var c = computePreset(name);
    closeModal();
    c.lines.forEach(function (l) { if (l.buy > 0) addItem(l.id, l.buy); });
    S.money = c.moneyAfter;
    S.cart = {};
    renderShop(); renderStatus(); renderActions();
    var parts = c.lines.filter(function (l) { return l.buy > 0; }).map(function (l) {
      return l.buy + " " + l.item.label.toLowerCase() + (l.item.unit ? " " + l.item.unit : "");
    });
    var msg = parts.length
      ? "Preset bought: " + parts.join(", ") + " — " + money(c.spent) + " spent, " + money(S.money) + " left (keeps a $10 reserve)."
      : "Preset: nothing bought — not enough money above the $10 reserve.";
    shopMsg(msg);
    if (S.started) log("Quick preset at " + c.lm.name + ": " + msg);
  }

  function renderShop() {
    var body = $("calShopBody"); if (!body) return;
    var lm = LANDMARKS[S.shopAt] || LANDMARKS[0];
    var pre = !S.started;
    $("calShopTitle").textContent = (pre ? "General Store — Kanawha Valley" : "Trading at " + lm.name);
    var rows = ITEMS.map(function (item) {
      var price = itemPrice(item, lm);
      var canSell = !pre && (lm.fort || lm.kind === "town");
      return '<div class="cal-shop-item"><div><b>' + esc(item.label) + "</b> <span class='cal-price'>" + money(price) +
        (item.unit ? "/" + item.unit : "") + "</span><br><span class='cal-small'>" + esc(item.desc) + "</span></div>" +
        "<div><div class='cal-qty'><span>" + (itemCount(item.id) + cartDelta(item.id)) + (item.unit ? " " + item.unit + (item.step > 1 ? "" : "s") : "") + "</span>" + (cartDelta(item.id) ? "<span class='cal-cart-badge'>" + (cartDelta(item.id) > 0 ? "+" : "") + cartDelta(item.id) + " in cart</span>" : "") + "</div>" +
        "<button class='cal-btn small' onclick=\"CalGame.buyItem('" + item.id + "')\">Add " + item.step + "</button>" +
        (canSell ? "<button class='cal-btn small ghost' onclick=\"CalGame.sellItem('" + item.id + "')\">Sell " + item.step + "</button>" : "") +
        "</div></div>";
    }).join("");
    var presetBtns = pre
      ? '<button class="cal-btn small primary" onclick="CalGame.previewPreset(\'starter\')">Recommended outfit</button>' +
        '<button class="cal-btn small" onclick="CalGame.previewPreset(\'lean\')">Lean start</button>' +
        '<button class="cal-btn small" onclick="CalGame.previewPreset(\'full\')">Fully stocked</button>' +
        '<button class="cal-btn small" onclick="CalGame.previewPreset(\'team\')">Horse team</button>'
      : '<button class="cal-btn small primary" onclick="CalGame.previewPreset(\'restock\')">Restock for the trail</button>' +
        '<button class="cal-btn small" onclick="CalGame.previewPreset(\'provisions\')">Food &amp; medicine top-up</button>' +
        '<button class="cal-btn small" onclick="CalGame.previewPreset(\'full\')">Fully stocked</button>' +
        '<button class="cal-btn small" onclick="CalGame.previewPreset(\'team\')">Fresh team</button>';
    var presetRow = '<div class="cal-preset-row"><div class="cal-preset-line"><b class="cal-preset-label">Quick presets (preview first):</b>' + presetBtns + '</div>' +
      '<span class="cal-note">' + (pre
        ? "Tap a preset to preview its math — item by item, with your bankroll after — nothing is bought until you confirm. Manual buying below still works."
        : "Tap a preset to preview its math before buying anything. Manual buying below still works.") + "</span></div>";
    body.innerHTML = "<p><b>Bankroll: " + money(S.money) + "</b> &middot; Prices at " + esc(lm.name) + " (" + Math.round((lm.price || 1) * 100) + "% of Kanawha Valley prices)" + (S.shopAt === 0 && !S.started ? " — salt-works town: horses and dry goods run 10% cheaper here." : "") + "</p>" + presetRow + cartHtml(lm) + rows +
      '<div class="cal-output" id="calShopMsg"></div>';
    var foot = $("calShopFoot");
    if (pre) {
      foot.innerHTML = '<div class="cal-actions" style="margin-top:12px"><button class="cal-btn primary" onclick="CalGame.beginJourney()">Set Out on the Trail</button>' +
        '<button class="cal-btn ghost" onclick="CalGame.backToSetup()">Change role / party</button></div>' +
        '<p class="cal-note">You need at least 2 horses to pull the wagon — 4 to 6 is wiser. Spare wheels, axles and tongues have saved many a journey.</p>';
    } else {
      foot.innerHTML = '<div class="cal-actions" style="margin-top:12px"><button class="cal-btn ghost" onclick="CalGame.closeShop()">Close trading</button></div>';
    }
  }
  function backToSetup() {
    $("calShopPanel").classList.add("cal-hidden");
    $("calSetupPanel").classList.remove("cal-hidden");
  }
  function closeShop() { $("calShopPanel").classList.add("cal-hidden"); var p = $("calShopPanel"); if (p) p.classList.add("cal-hidden"); }

  function beginJourney() {
    if (S.cart && Object.keys(S.cart).length) { shopMsg("Checkout your cart (or clear it) before setting out — staged items are not loaded until checkout."); return; }
    if (aliveHorses().length < 2) { shopMsg("You need at least 2 horses to pull the wagon. Buy more horses first."); return; }
    if (S.food < 50) { shopMsg("That is very little food for " + TOTAL_MILES.toLocaleString("en-US") + " miles. Buy at least 50 lb — more is wiser."); return; }
    S.started = true; S.shopAt = 0; S.atLandmarkIdx = 0;
    $("calShopPanel").classList.add("cal-hidden");
    var grid = $("calMainGrid"); grid.hidden = false;
    if ($("calPaceSel")) $("calPaceSel").value = S.pace;
    if ($("calRationSel")) $("calRationSel").value = S.rations;
    log("The wagon creaks out of the Kanawha Valley. " + aliveHorses().length + " horses, " + aliveParty().length + " travelers, and California " + TOTAL_MILES.toLocaleString("en-US") + " miles west. Good luck, " + esc(S.party[0].name) + "!", "good");
    var nx0 = nextLandmark();
    log("First crossing ahead: " + (nx0 ? nx0.name + ", " + Math.round(nx0.miles - S.miles) + " miles" : "") + ". Follow the Kanawha down to the Ohio, then west to join the main trail at Independence. Scout says: keep the horses rested and the food stretching.");
    rollDailyLoot(); // day-1 scavenged finds
    renderAll();
    paintOrGenerateScene(LANDMARKS[0]); // auto-generated opening scene; preloads Kanawha River next
    $("calMainGrid").scrollIntoView({ behavior: "smooth" });
  }

  /* ---------------- Rendering ---------------- */
  function bar(v) {
    var cls = v < 30 ? "cal-bar low" : (v < 60 ? "cal-bar mid" : "cal-bar");
    return '<div class="' + cls + '"><div style="width:' + clamp(Math.round(v), 0, 100) + '%"></div></div>';
  }
  function renderStatus() {
    var el = $("calStatusBody"); if (!el) return;
    if (!S.party.length) { el.innerHTML = "<p>Outfit your wagon to see the party.</p>"; return; }
    var partyHtml = S.party.map(function (p) {
      return "<div style='margin:6px 0'><b>" + esc(p.name) + "</b>" + (p.alive ? "" : " — <i>did not survive the trail</i>") +
        (p.alive ? bar(p.health) : "") + "</div>";
    }).join("");
    var horseHtml = S.horses.filter(function (h) { return h.health > 0; }).map(function (h) {
      return "<div style='margin:6px 0'><b>" + esc(h.name) + "</b> <span class='cal-small'>health " + Math.round(h.health) + " &middot; wind " + Math.round(h.stamina) + "</span>" + bar((h.health + h.stamina) / 2) + "</div>";
    }).join("") || "<p><i>No horses left!</i></p>";
    el.innerHTML =
      "<div class='cal-kv'>" +
      "<div class='cal-stat'>Money<b>" + money(S.money) + "</b></div>" +
      "<div class='cal-stat'>Food<b>" + Math.round(S.food) + " lb</b></div>" +
      "<div class='cal-stat'>Food lasts<b>" + foodDaysLeft() + " days</b></div>" +
      "<div class='cal-stat'>Clothing<b>" + S.clothing + " sets</b></div>" +
      "<div class='cal-stat'>Medicine<b>" + S.medicine + "</b></div>" +
      "<div class='cal-stat'>Supplies<b>" + S.supplies + "</b></div>" +
      "<div class='cal-stat'>Spares<b>" + S.wheels + " wheel &middot; " + S.axles + " axle &middot; " + S.tongues + " tongue</b></div>" +
      "<div class='cal-stat'>Horses<b>" + aliveHorses().length + "</b></div>" +
      "<div class='cal-stat'>Avg. horse wind<b>" + avgStamina() + "</b></div>" +
      "</div><h3>Party</h3>" + partyHtml + "<h3>Horses</h3>" + horseHtml +
      "<p class='cal-small'>Weather today: <b>" + esc(S.weather) + "</b> &middot; Pace: <b>" + PACE[S.pace].label + "</b> &middot; Rations: <b>" + RATIONS[S.rations].label + "</b></p>";
  }
  function renderLog() {
    var el = $("calLog"); if (!el) return;
    el.innerHTML = S.log.slice(-60).map(function (l) {
      return "<p class='" + esc(l.cls) + "'><span class='cal-day'>Day " + l.day + " — " + esc(l.date) + ":</span> " + l.msg + "</p>";
    }).join("");
    el.scrollTop = el.scrollHeight;
  }
  function renderProgress() {
    var b = $("calDateBadge"); if (b) b.textContent = dateStr() + " · Day " + S.day;
    var t = $("calProgressText"), f = $("calProgressFill"), n = $("calNextText");
    if (t) t.textContent = currentLandmark().name + " — " + Math.round(S.miles) + " of " + TOTAL_MILES + " miles";
    if (f) f.style.width = clamp(S.miles / TOTAL_MILES * 100, 0, 100) + "%";
    var nx = nextLandmark();
    if (n) n.textContent = nx ? ("Next: " + nx.name + ", " + Math.max(0, Math.round(nx.miles - S.miles)) + " miles") : "California!";
    var sub = $("calStageSub");
    if (sub) sub.textContent = S.started ? ("Now near " + currentLandmark().name + " · " + aliveHorses().length + " horses · " + foodDaysLeft() + " days of food") : "From the Kanawha River in West Virginia to California · 1849";
  }
  function renderActions() {
    var el = $("calActionBtns"); if (!el) return;
    if (!S.started || S.gameOver) { el.innerHTML = ""; return; }
    var sick = aliveParty().filter(function (p) { return p.health < 85; });
    var atFort = S.atLandmarkIdx != null && LANDMARKS[S.atLandmarkIdx] && LANDMARKS[S.atLandmarkIdx].fort;
    var html = "";
    if (S.atRiverIdx != null) {
      html += '<button class="cal-btn primary" onclick="CalGame.openRiverModal()">Cross the ' + esc(LANDMARKS[S.atRiverIdx].name) + '</button>';
    } else {
      html += '<button class="cal-btn primary" onclick="CalGame.travelDay()">Travel 1 Day</button>';
    }
    html += '<button class="cal-btn" onclick="CalGame.restDay()">Rest 1 Day</button>';
    html += '<button class="cal-btn ghost" ' + (S.medicine > 0 && sick.length ? "" : "disabled") + ' onclick="CalGame.treatSick()">Treat the sick (' + S.medicine + " medicine)</button>";
    html += '<button class="cal-btn ghost" onclick="CalGame.openGraves()">Trail Graves (' + S.graves.length + ")</button>";
    html += '<button class="cal-btn ghost" onclick="CalGame.openPlaques()">Mile Plaques (' + S.plaques.length + ")</button>";
    html += '<button class="cal-btn ghost" onclick="CalGame.openEggs()">Oregon Eggs (' + (S.eggs ? S.eggs.length : 0) + '/3)</button>';
    if (atFort && S.atRiverIdx == null) html += '<button class="cal-btn ghost" onclick="CalGame.openFortShop()">Trade at ' + esc(LANDMARKS[S.atLandmarkIdx].name) + "</button>";
    el.innerHTML = html;
  }
  function huntHabitatFor(lm) {
    var n = lm.name;
    if (/Kanawha|Point Pleasant|Cincinnati|Wabash/.test(n)) return { label: "Ohio Valley woods", ids: ["rabbit", "deer", "duck", "bear"] };
    if (/Illinois|St\. Louis|Independence,|Kansas|Big Blue|Fort Kearny|Chimney/.test(n)) return { label: "prairie & plains", ids: ["buffalo", "deer", "rabbit", "duck"] };
    if (/Fort Laramie|Independence Rock|South Pass/.test(n)) return { label: "high plains", ids: ["deer", "buffalo", "rabbit", "bear"] };
    if (/Fort Bridger|Fort Hall/.test(n)) return { label: "mountain valleys", ids: ["rabbit", "deer", "bear"] };
    if (/Humboldt River/.test(n)) return { label: "Humboldt River", ids: ["duck", "rabbit", "deer"] };
    if (/Humboldt Sink/.test(n)) return { label: "Humboldt Sink desert", ids: ["rabbit", "deer"] };
    if (/Truckee/.test(n)) return { label: "Truckee Meadows", ids: ["duck", "rabbit", "deer", "bear"] };
    if (/Sierra/.test(n)) return { label: "Sierra Nevada", ids: ["deer", "bear", "rabbit"] };
    if (/Sutter/.test(n)) return { label: "California valley", ids: ["bear", "deer", "duck", "rabbit"] };
    return { label: "the trail", ids: ["rabbit", "deer"] };
  }
  function renderHunt() {
    var el = $("calHuntBody"); if (!el) return;
    if (!S.started) { el.innerHTML = ""; return; }
    var dis = S.huntedToday || S.gameOver;
    var lm = currentLandmark(), hab = huntHabitatFor(lm), loot = ensureLoot();
    var possible = hab.ids.map(function (id) {
      var h = HUNTS.filter(function (x) { return x.id === id; })[0];
      return h ? h.label + " (" + h.yield[0] + "–" + h.yield[1] + " lb a hit)" : id;
    }).join(" · ");
    el.innerHTML = "<p class='cal-small'>Game near <b>" + esc(lm.name) + "</b> (" + esc(hab.label) + ") — <b>one animal is rolled at random per hunt</b> (common game likelier): " + esc(possible) + ". Point &amp; shoot the rolled quarry only (20 seconds, 1 supply, one hunt or forage per day). " +
      (S.role === "farmer" ? "Farmer bonus: bigger hauls." : "") +
      (S.huntedToday ? "You have hunted/foraged today — travel or rest to try again tomorrow." : "") + "</p>" +
      "<p class='cal-small'><b>Scavenged loot:</b> Bullet casings <b>" + loot.casing + "</b> · Sulfur <b>" + loot.sulfur + "</b> · Ore <b>" + loot.ore + "</b> — new finds roll every day (max 3 finds/day, 1–3 pieces a find). Craft ammo: 1 casing + 2 sulfur + 3 ore (6 pieces) → +3 supplies.</p>" +
      "<div class='cal-actions' style='margin-top:8px'>" +
      "<button class='cal-btn primary' " + (dis ? "disabled" : "") + " onclick='CalGame.huntGame()'>Hunt — roll for quarry (1 supply)</button> " +
      "<button class='cal-btn small' " + (dis ? "disabled" : "") + " onclick='CalGame.forage()'>Forage berries &amp; herbs</button> " +
      "<button class='cal-btn small' " + (S.gameOver ? "disabled" : "") + " onclick='CalGame.craftAmmo()'>Craft ammo — 6 pieces → +3 supplies</button></div>" +
      (S.huntMsg ? "<div class='cal-output'>" + S.huntMsg + "</div>" : "");
  }
  function renderAll() { renderProgress(); renderStatus(); renderLog(); renderActions(); renderHunt(); if (!$("calShopPanel").classList.contains("cal-hidden")) renderShop(); }

  /* ---------------- Day cycle ---------------- */
  function rollWeather() {
    var lm = currentLandmark();
    var month = new Date(1849, 3, 1 + S.day).getMonth(); // 0-based-ish from Apr
    var r = Math.random();
    if ((lm.kind === "mountains" || lm.kind === "pass") && (month >= 9 || month <= 1) && r < 0.35) return "Snow flurries on the heights";
    if (month >= 5 && month <= 8 && r < 0.18) return "Scorching heat";
    if (r < 0.42) return "Clear and cool";
    if (r < 0.62) return "Cloudy and mild";
    if (r < 0.8) return "Steady rain";
    if (r < 0.92) return "Thunderstorms rolling over";
    return "Dust and wind";
  }
  function weatherFactor(w) {
    if (w.indexOf("Thunder") === 0) return 0.35;
    if (w.indexOf("Snow") === 0) return 0.45;
    if (w.indexOf("rain") > -1) return 0.7;
    if (w.indexOf("Scorching") === 0) return 0.8;
    if (w.indexOf("Dust") === 0) return 0.75;
    return 1;
  }
  function consumeFood() {
    var use = dailyFoodUse();
    var ate = Math.min(use, S.food);
    S.food = Math.max(0, S.food - use);
    return { use: use, short: use - ate };
  }
  function recordPartyGrave(p) {
    var surname = (S.party[0] && S.party[0].name.split(" ").pop()) || "Trail";
    S.graves.push({
      id: "party-" + hashStr(p.name + S.day), party: true, surname: surname,
      title: p.name, near: currentLandmark().name, milesAt: Math.round(S.miles), day: S.day, date: dateStr(),
      epitaph: "Here rests " + p.name + ", who travelled " + S.day + " days toward California.",
      cause: "Died on the trail",
      tldr: p.name + " — died day " + S.day + " near " + currentLandmark().name + " and rests beside the trail.",
      story: p.name + " set out from the Kanawha Valley with this wagon party and died on day " + S.day + " near " + currentLandmark().name + " (" + Math.round(S.miles) + " miles out). The party buried a marker here; their name is kept in the Trail Graves record below.",
      members: S.party.map(function (q, i) { return { name: q.name, rel: i === 0 ? "Party leader" : "Traveler", years: q.alive ? "living" : "died day " + S.day, note: q.name === p.name ? "Rests here" : (q.alive ? "Still travelling" : "Fallen earlier"), dead: !q.alive }; })
    });
  }
  function recordHorseGrave(h) {
    S.graves.push({
      id: "horse-" + hashStr(h.name + S.day) + "-" + S.graves.length, horse: true, surname: h.name,
      title: h.name + " (horse)", near: currentLandmark().name, milesAt: Math.round(S.miles), day: S.day, date: dateStr(),
      epitaph: "Here rests " + h.name + ", who pulled the wagon " + Math.round(S.miles) + " miles.",
      cause: "Died on the trail",
      tldr: h.name + " the horse — died day " + S.day + " near " + currentLandmark().name + ".",
      story: h.name + " pulled this wagon from the Kanawha Valley and died on day " + S.day + " near " + currentLandmark().name + ". A marker stands where the team was unhitched for the last time.",
      members: S.horses.map(function (q) { return { name: q.name, rel: "Wagon horse", years: q.health > 0 ? "living" : "fell day " + S.day, note: q.name === h.name ? "Rests here" : "Still pulling", dead: q.health <= 0 }; })
    });
  }
  function partyHealthDaily(shortfall) {
    var msgs = [];
    var rat = RATIONS[S.rations];
    aliveParty().forEach(function (p) {
      var d = rat.health;
      if (shortfall > 0) d -= 6;
      if (S.clothing < aliveParty().length && (S.weather.indexOf("Snow") === 0 || S.weather.indexOf("rain") > -1 || S.weather.indexOf("Dust") === 0)) d -= 3;
      if (S.weather.indexOf("Scorching") === 0) d -= 2;
      p.health = clamp(p.health + d, 0, 100);
      if (p.health <= 0 && p.alive) { p.alive = false; recordPartyGrave(p); msgs.push(esc(p.name) + " has died on the trail. The wagon rolls on, quieter. (See Trail Graves.)"); }
    });
    return msgs;
  }
  function horseDaily(drain, rested) {
    var msgs = [];
    aliveHorses().forEach(function (h) {
      if (rested) { h.stamina = clamp(h.stamina + 50, 0, 100); if (h.stamina > 45) h.health = clamp(h.health + 6, 0, 100); }
      else {
        h.stamina = clamp(h.stamina - drain, 0, 100);
        if (h.stamina <= 0) { h.health = clamp(h.health - 12, 0, 100); }
        else if (h.stamina < 20) { h.health = clamp(h.health - 5, 0, 100); }
        else h.health = clamp(h.health + 1, 0, 100);
      }
      if (h.health <= 0) { recordHorseGrave(h); msgs.push("Your horse " + esc(h.name) + " has died. The team is smaller now. (See Trail Graves.)"); }
    });
    return msgs;
  }
  function checkEndConditions() {
    if (S.gameOver) return true;
    if (!aliveParty().length) { endGame(false, "Every traveler has died on the trail. The wagon stands empty under the western sky."); return true; }
    if (S.started && aliveHorses().length === 0) {
      var lm = currentLandmark();
      if (S.atLandmarkIdx != null && lm.fort && S.money >= 20) { log("You have no horses — but you are at " + lm.name + ". Trade for a fresh team!", "bad"); return false; }
      endGame(false, "Your horses are gone and the wagon cannot move. The trail wins this time."); return true;
    }
    return false;
  }
  function endGame(won, reason) {
    S.gameOver = true; S.won = won;
    log(reason, won ? "good" : "bad");
    renderAll();
    showModal({
      title: won ? "California!" : "The Trail Ends",
      html: (S.sceneDataUrl ? '<img class="cal-scene" src="' + S.sceneDataUrl + '" alt="Final trail scene">' : "") +
        "<p>" + esc(reason) + "</p><p><b>Day " + S.day + " (" + esc(dateStr()) + ")</b> &middot; " + Math.round(S.miles) + " miles &middot; " +
        aliveParty().length + " of " + S.party.length + " travelers alive &middot; " + aliveHorses().length + " horses left &middot; " + money(S.money) + " remaining.</p>" +
        (won ? "<p>Grade: " + (S.day < 150 ? "Trail-blazing legend" : S.day < 210 ? "Seasoned emigrant" : "Patient pioneer") + ". Thanks for traveling the California Path.</p>" : ""),
      buttons: [{ label: "Start a new journey", cls: "primary", action: "doRestart" }]
    });
  }

  function advanceDayCommon(travelled) {
    S.day++; S.huntedToday = false; S.huntMsg = "";
    S.weather = rollWeather();
    var ate = consumeFood();
    var msgs = partyHealthDaily(ate.short);
    msgs.forEach(function (m) { log(m, "bad"); });
    if (ate.short > 0.5) log("You ran short of food today. Bellies growl and tempers shorten.", "bad");
    rollDailyLoot(); // scavenged loot finds for the new day (max 3 finds)
  }

  function travelDay() {
    if (!S.started || S.gameOver || S.atRiverIdx != null || S.pendingEvent || S.pendingEgg) return;
    S.atLandmarkIdx = null;
    var lmNext = nextLandmark();
    var terrain = lmNext ? (lmNext.terrain || 1) : 1;
    var horses = aliveHorses().length;
    var horseFactor = clamp(0.55 + (avgStamina() / 100) * 0.55, 0.55, 1.1) * clamp(0.7 + horses * 0.08, 0.7, 1.05);
    var loadFactor = clamp(1 - Math.max(0, S.food - 1200) / 6000, 0.82, 1);
    var pace = PACE[S.pace];
    var moved = Math.max(2, Math.round(pace.speed * horseFactor * terrain * weatherFactor(S.weather) * loadFactor * rnd(0.85, 1.15)));
    S.miles = Math.min(TOTAL_MILES, S.miles + moved);
    var drain = pace.drain * (S.weather.indexOf("Scorching") === 0 ? 1.3 : 1);
    horseDaily(drain, false).forEach(function (m) { log(m, "bad"); });
    advanceDayCommon(true);
    log("Traveled <b>" + moved + " miles</b> (" + PACE[S.pace].label.toLowerCase() + " pace). Weather: " + esc(S.weather) + ". " + Math.round(S.food) + " lb food left.");

    // breakdown chance
    if (Math.random() < (S.pace === "strenuous" ? 0.16 : 0.08) && !checkEndConditions()) {
      if (rollBreakdown()) { renderAll(); return; }
    }
    // landmark / river / win
    var reached = null;
    LANDMARKS.forEach(function (L) { if (Math.abs(S.miles - L.miles) < 0.5 || (S.miles >= L.miles && S.visited.indexOf(LANDMARKS.indexOf(L)) === -1 && L.miles > 0)) { if (!reached || L.miles > reached.miles) reached = L; } });
    // simpler: nearest landmark at/behind us not yet visited (excluding 0)
    reached = null;
    LANDMARKS.forEach(function (L, i) {
      if (i > 0 && S.miles >= L.miles && S.visited.indexOf(i) === -1) reached = L;
    });
    if (S.miles >= TOTAL_MILES) {
      var fi = LANDMARKS.length - 1;
      if (S.visited.indexOf(fi) === -1) S.visited.push(fi);
      S.landmarkIdx = fi; S.atLandmarkIdx = fi;
      renderAll();
      arriveAtLandmark(fi, true);
      return;
    }
    if (reached) {
      var ri = LANDMARKS.indexOf(reached);
      if (reached.river) {
        S.atRiverIdx = ri; S.miles = reached.miles;
        log("You reach the <b>" + esc(reached.name) + "</b>. Time to get the wagon across.", "");
        renderAll();
        openRiverModal();
        return;
      }
      S.visited.push(ri); S.landmarkIdx = ri; S.atLandmarkIdx = ri;
      renderAll();
      arriveAtLandmark(ri, false);
      return;
    }
    // hidden Oregon Trail Easter egg (deterministic mileage waymarks)
    if (maybeEgg()) { renderAll(); return; }
    // random mile-marker plaque pops up here and there
    if (maybePlaque()) { renderAll(); return; }
    // random event
    if (Math.random() < 0.34 && !checkEndConditions()) { maybeEvent(); }
    renderAll();
    checkEndConditions();
  }

  function rollBreakdown() {
    var roll = Math.random();
    var kinds = ["wheel", "axle", "tongue"];
    var kind = roll < 0.4 ? "wheel" : (roll < 0.75 ? "axle" : "tongue");
    var spare = kind === "wheel" ? S.wheels : (kind === "axle" ? S.axles : S.tongues);
    var label = kind === "wheel" ? "A wheel gives out" : (kind === "axle" ? "The axle snaps" : "The tongue cracks");
    if (spare > 0) {
      removeItem(kind, 1);
      log("<b>" + label + ".</b> Out comes the spare " + kind + " — trail carpentry saves the day. (" + (kind === "wheel" ? S.wheels : kind === "axle" ? S.axles : S.tongues) + " spare left.)", "");
      return true;
    }
    if (S.role === "carpenter" && Math.random() < 0.75) {
      log("<b>" + label + ".</b> No spare — but the carpenter whittles, braces and patches a repair that holds. Slow going today.", "");
      aliveHorses().forEach(function (h) { h.stamina = clamp(h.stamina - 8, 0, 100); });
      return true;
    }
    log("<b>" + label + " — and you carry no spare " + kind + ".</b> The wagon limps on at a crawl. Buy spares at the next fort, and mind the Scout's advice.", "bad");
    aliveHorses().forEach(function (h) { h.stamina = clamp(h.stamina - 12, 0, 100); });
    aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health - 3, 0, 100); });
    return true;
  }

  function restDay() {
    if (!S.started || S.gameOver || S.pendingEvent || S.pendingEgg) return;
    S.atLandmarkIdx = S.atLandmarkIdx; // resting here keeps fort access
    horseDaily(0, true).forEach(function (m) { log(m, "bad"); });
    aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health + 4, 0, 100); });
    advanceDayCommon(false);
    log("A day of rest. Horses graze, the party mends seams and tempers. Horse wind is back up.");
    if (Math.random() < 0.12 && !checkEndConditions()) maybeEvent();
    renderAll(); checkEndConditions();
  }

  function treatSick() {
    if (S.medicine <= 0) return;
    var sick = aliveParty().filter(function (p) { return p.health < 100; }).sort(function (a, b) { return a.health - b.health; })[0];
    if (!sick) return;
    S.medicine--;
    sick.health = clamp(sick.health + 35, 0, 100);
    log("Medicine for " + esc(sick.name) + " — health back up to " + Math.round(sick.health) + ". (" + S.medicine + " bottles left.)", "good");
    renderAll();
  }

  /* ---------------- River crossings ---------------- */
  function openRiverModal() {
    if (S.atRiverIdx == null) return;
    var L = LANDMARKS[S.atRiverIdx];
    showModal({
      title: "Crossing the " + L.name,
      html: "<p>" + esc(L.desc) + "</p><p>Weather: <b>" + esc(S.weather) + "</b> &middot; Horses: <b>" + aliveHorses().length +
        "</b> &middot; Current: " + (S.weather.indexOf("rain") > -1 ? "swollen and pushy" : "steady") + "</p><p>How will you get the wagon over?</p>",
      buttons: [
        { label: "Ford the river", cls: "primary", action: "riverChoice", arg: "ford" },
        { label: "Caulk the wagon & float", action: "riverChoice", arg: "caulk" },
        { label: "Hire the ferry ($12)", action: "riverChoice", arg: "ferry" },
        { label: "Wait a day for better weather", action: "riverChoice", arg: "wait" }
      ]
    });
  }
  function riverChoice(how) {
    if (S.atRiverIdx == null) return;
    var idx = S.atRiverIdx, L = LANDMARKS[idx];
    closeModal();
    var wet = S.weather.indexOf("rain") > -1 || S.weather.indexOf("Thunder") === 0;
    if (how === "wait") {
      advanceDayCommon(false);
      S.weather = "Clear and cool";
      horseDaily(0, true);
      log("You camp by the " + esc(L.name) + " and wait. Tomorrow dawns clear — a better crossing day.", "");
      S.atRiverIdx = idx;
      renderAll();
      openRiverModal();
      return;
    }
    var ok = true, lostFood = 0;
    if (how === "ford") {
      var chance = 0.72 + (aliveHorses().length >= 4 ? 0.08 : 0) - (wet ? 0.18 : 0) - (S.pace === "strenuous" ? 0.06 : 0);
      ok = Math.random() < chance;
      if (!ok) {
        lostFood = ri(30, 90);
        S.food = Math.max(0, S.food - lostFood);
        aliveHorses().forEach(function (h) { h.health = clamp(h.health - ri(8, 22), 0, 100); h.stamina = clamp(h.stamina - 25, 0, 100); });
        aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health - 8, 0, 100); });
        if (Math.random() < 0.4 && S.supplies > 0) { S.supplies--; log("A supply bundle washes downstream.", "bad"); }
        log("The ford goes wrong — water pours in, " + lostFood + " lb of food is lost, and man and beast are soaked and shaken.", "bad");
      } else log("Forcing the ford, the team leans into the current and hauls the wagon through. Wet boots, dry cargo — mostly.", "good");
    } else if (how === "caulk") {
      lostFood = ri(10, 30);
      S.food = Math.max(0, S.food - lostFood);
      ok = Math.random() < 0.92;
      log(ok ? "Caulked tight with tar and rags, the wagon floats across like a boat. Some flour got damp (" + lostFood + " lb lost)." : "The caulking fails mid-stream and the wagon takes water — " + lostFood + " lb lost, tempers soaked peels.", ok ? "good" : "bad");
      if (!ok) aliveHorses().forEach(function (h) { h.stamina = clamp(h.stamina - 18, 0, 100); });
    } else if (how === "ferry") {
      if (S.money < 12) {
        log("The ferryman wants $12 and you have " + money(S.money) + ". You'll have to ford or float it.", "bad");
        S.atRiverIdx = idx; renderAll(); openRiverModal(); return;
      }
      S.money -= 12;
      aliveHorses().forEach(function (h) { h.stamina = clamp(h.stamina - 6, 0, 100); });
      log("The ferryman poles you across for $12. Horses ride the flatboat, munching hay, scandalized.", "good");
    }
    S.atRiverIdx = null;
    if (S.visited.indexOf(idx) === -1) S.visited.push(idx);
    S.landmarkIdx = idx; S.atLandmarkIdx = idx;
    advanceDayCommon(false);
    renderAll();
    if (checkEndConditions()) return;
    arriveAtLandmark(idx, false);
  }

  /* ---------------- Milestones & cutscenes ----------------
     Each arrival plays a 3-beat cutscene (Approach / Arrival / Onward).
     Beat images are pre-prompted variants of the landmark scene; beat 0 is
     auto-generated (or served instantly from the preload cache). */
  var BEAT_TAGS = ["Approach", "Arrival", "Onward"];
  var BEAT_SUFFIXES = [
    "seen from the trail as the wagon approaches at dawn",
    "the wagon arriving at midday, horses resting in shade and travelers unloading supplies",
    "evening golden-hour light, the wagon being loaded to depart onward at first light next morning"
  ];
  function cutsceneBeats(L) {
    var nx = LANDMARKS[LANDMARKS.indexOf(L) + 1] || null;
    return [
      L.desc,
      "Day " + S.day + " (" + dateStr() + ") — " + aliveParty().length + " travelers and " + aliveHorses().length + " horses roll in. Horse wind averages " + avgStamina() + ", and the food barrel holds about " + foodDaysLeft() + " days. " +
        (L.fort ? "Trading is available here before you move on." : L.river ? "The river is behind you; dry land and the next milestone lie ahead." : "A moment to rest the team, hunt, forage, or press on."),
      nx ? ("Onward: " + nx.name + " lies " + Math.max(0, Math.round(nx.miles - S.miles)) + " miles west" + (nx.river ? ", with a river crossing waiting there" : "") + ". " + (L.fort ? "Stock up here while prices are known." : "Keep the pace steady and the horses rested.")) : "California is within reach."
    ];
  }
  function renderCutscene() {
    var cs = S._cutscene; if (!cs) return;
    ensureCutsceneMusic();
    var L = LANDMARKS[cs.idx];
    var beats = cutsceneBeats(L);
    var last = cs.step >= beats.length - 1;
    var buttons = [];
    if (!last) buttons.push({ label: "Next scene beat", cls: "primary", action: "cutsceneNext" });
    else {
      if (L.fort && S.atLandmarkIdx != null) buttons.push({ label: "Trade here", cls: "primary", action: "modalTrade" });
      buttons.push({ label: "Press on", cls: "primary", action: "closeModal" });
    }
    buttons.push({ label: "Regenerate scene", action: "modalRegenScene" });
    showModal({
      title: "Milestone — " + L.name,
      html: '<img class="cal-scene" id="calModalScene" alt="Cutscene view of ' + esc(L.name) + '">' +
        "<p class='cal-small'><b>Scene beat " + (cs.step + 1) + " of " + beats.length + " — " + esc(BEAT_TAGS[cs.step] || "") + "</b> &middot; Mile " + L.miles + " of " + TOTAL_MILES + " &middot; Day " + S.day + "</p>" +
        "<p id='calCutsceneText'>" + esc(beats[cs.step]) + "</p><p class='cal-note' id='calModalSceneNote'></p>",
      buttons: buttons
    });
    var img = $("calModalScene");
    if (img && S.sceneDataUrl) img.src = S.sceneDataUrl;
    paintOrGenerateScene(L, img, $("calModalSceneNote"), { suffix: BEAT_SUFFIXES[cs.step] || "", cacheKey: cs.idx + ":beat" + cs.step });
  }
  function cutsceneNext() {
    if (!S._cutscene) return;
    if (S._cutscene.step < 2) S._cutscene.step++;
    renderCutscene();
  }
  function arriveAtLandmark(idx, isFinal) {
    var L = LANDMARKS[idx];
    log("<b>Reached " + esc(L.name) + "</b> — mile " + L.miles + ".", "good");
    renderAll();
    startCutsceneMusic(); // random one of the 3 loops, ducking the main track
    if (isFinal) {
      paintOrGenerateScene(L);
      endGame(true, "You roll into Sutter's Fort, California! The horses are turned out onto green grass and the whole party shouts itself hoarse.");
      return;
    }
    S._cutscene = { idx: idx, step: 0 };
    renderCutscene();
  }

  /* ---------------- Mile-marker plaques ------------------------------- */
  var currentPlaque = null;
  var plaqueSceneCache = {};
  async function generatePlaqueScene(rec) {
    var R = aiRoot();
    if (!R.generateImage || typeof R.generateImage !== "function") return null;
    if (S.sceneGenerating) return null;
    var L = currentLandmark();
    var prompt = "Scenic 1849 California Trail landscape at a weathered mile-marker plaque near " + L.name + " (mile " + Math.round(rec.mileShown) + "): " + L.scene + ", a bronze trail plaque on a wooden post beside the wagon track, pioneer covered wagon with horses in the far distance, warm late afternoon light, oil painting, rich colour, no people, no faces, no text, no watermark, no modern objects";
    if (!safetyCheck(prompt).ok) return null;
    S.sceneGenerating = true;
    try {
      var imgPromise = R.generateImage({ prompt: prompt, resolution: "768x512", negativePrompt: "people, faces, text, watermark, modern objects, gore" });
      var result = await Promise.race([imgPromise, new Promise(function (res) { setTimeout(function () { res(null); }, 120000); })]);
      var url = result && result.dataUrl ? result.dataUrl : (result ? String(result || "") : "");
      return url && url.indexOf("data:") === 0 ? url : null;
    } catch (e) {
      if (window.console) console.warn("plaque scene generation failed", e);
      return null;
    } finally {
      S.sceneGenerating = false;
    }
  }
  async function plaqueGenScene() {
    var rec = currentPlaque; if (!rec) return;
    var note = $("calPlaqueSceneNote");
    var _R = aiRoot();
    if (!_R.generateImage || typeof _R.generateImage !== "function") { if (note) note.textContent = "AI scenes load on Perchance — this plaque shows the pre-loaded offline scene near " + rec.near + "."; return; }
    var btn = null;
    var btns = document.querySelectorAll(".cal-modal-back .cal-actions button");
    for (var i = 0; i < btns.length; i++) if (btns[i].textContent.indexOf("AI scene") > -1) btn = btns[i];
    if (!SETTINGS.autoScene) { if (note) note.textContent = "AI scenes are off — turn on “Auto-generate scenes” in the settings bar above, then try again."; return; }
    var waited = 0;
    while (S.sceneGenerating && waited < 90000) {
      if (note) note.innerHTML = '<span class="cal-spinner"></span>Another scene is being painted — waiting for it to finish...';
      await new Promise(function (r) { setTimeout(r, 2000); });
      waited += 2000;
      if (!document.querySelector(".cal-modal-back")) return; // modal closed meanwhile
    }
    if (S.sceneGenerating) { if (note) note.textContent = "Another scene is taking a while — try again in a moment."; return; }
    if (btn) btn.disabled = true;
    if (note) note.innerHTML = '<span class="cal-spinner"></span>Painting an AI scene of this spot...';
    var url = await generatePlaqueScene(rec);
    if (url) {
      plaqueSceneCache[rec.id] = url;
      var img = $("calPlaqueScene");
      if (img) { img.src = url; img.classList.remove("cal-hidden"); }
      if (note) note.textContent = "AI scene of the trail near " + rec.near + ".";
      if (btn) { btn.disabled = false; btn.textContent = "Regenerate AI scene"; }
    } else {
      if (note) note.textContent = "AI scene unavailable right now — this spot keeps its painted kind.";
      if (btn) btn.disabled = false;
    }
  }
  function showPlaque(rec) {
    currentPlaque = rec;
    var cached = plaqueSceneCache[rec.id] || "";
    var fallback = cached ? "" : (preloadedSceneUrl(currentLandmark(), 1) || "");
    var shown = cached || fallback;
    showModal({
      title: "Mile-Marker Plaque — Mile " + Math.round(rec.mileShown),
      html: "<img id='calPlaqueScene' class='cal-scene" + (shown ? "" : " cal-hidden") + "' alt='Scene near this plaque'" + (shown ? " src='" + esc(shown) + "'" : "") + ">" +
        "<p class='cal-note' id='calPlaqueSceneNote'>" + (cached ? "AI scene of the trail near " + esc(rec.near) + "." : shown ? "Pre-loaded offline scene of the trail near " + esc(rec.near) + " (AI scenes load on Perchance)." : "No scene yet for this spot.") + "</p>" +
        "<div class='cal-plaque'>" +
        "<div class='cal-plaque-cat'>" + esc(rec.cat) + " &middot; near " + esc(rec.near) + "</div>" +
        "<h3>" + esc(rec.title) + "</h3>" +
        "<p>" + esc(rec.body) + "</p>" +
        "<p class='cal-plaque-tldr'>" + esc(rec.tldr) + "</p>" +
        "</div><p class='cal-note'>Collected in your Mile Plaques record — re-read it anytime from the Trail panel.</p>",
      buttons: [{ label: cached ? "Regenerate AI scene" : "Generate AI scene", action: "plaqueGenScene" }, { label: "Continue west", cls: "primary", action: "closeModal" }]
    });
  }
  function maybePlaque() {
    if (!S.started || S.gameOver || S.miles < (S.nextPlaqueAt == null ? 55 : S.nextPlaqueAt)) return false;
    var unseen = PLAQUES.filter(function (p) { return !S.plaques.some(function (x) { return x.id === p.id; }); });
    if (!unseen.length) { S.nextPlaqueAt = S.miles + 99999; return false; }
    var inWindow = unseen.filter(function (p) { return S.miles >= p.min && S.miles <= p.max; });
    var p = pick(inWindow.length ? inWindow : unseen);
    var rec = { id: p.id, cat: p.cat, title: p.title, body: p.body, tldr: p.tldr, mileShown: Math.round(S.miles), near: currentLandmark().name };
    S.plaques.push(rec);
    S.nextPlaqueAt = Math.round(S.miles + ri(90, 260));
    log("A mile-marker plaque pops up beside the trail: <b>" + esc(rec.title) + "</b> (" + esc(rec.cat) + ").", "good");
    showPlaque(rec);
    renderActions();
    return true;
  }
  function openPlaques() {
    if (!S.plaques.length) {
      showModal({
        title: "Mile Plaques",
        html: "<p><b>TL;DR:</b> None yet. Bronze mile-marker plaques about wars, famous dead and trail history pop up at random miles as you travel — the first usually within the opening stretch.</p>",
        buttons: [{ label: "Close", cls: "primary", action: "closeModal" }]
      });
      return;
    }
    var buttons = S.plaques.map(function (rec, i) {
      return { label: rec.title + " — mile " + rec.mileShown + " (" + rec.cat + ")", action: "showPlaque", arg: i };
    });
    buttons.push({ label: "Close", cls: "primary", action: "closeModal" });
    showModal({
      title: "Mile Plaques — collected",
      html: "<p><b>TL;DR:</b> " + S.plaques.length + " plaque(s) collected so far — wars, famous dead and trail history, popped up at random miles. Open any to re-read it.</p>",
      buttons: buttons
    });
  }
  function showPlaqueByIndex(i) { var rec = S.plaques[i]; if (rec) showPlaque(rec); }

  /* ---------------- Oregon Trail Easter eggs ------------------------------- */
  function showEgg(rec) {
    showModal({
      title: "Oregon Trail Easter Egg " + rec.num + " of 3 — Mile " + Math.round(rec.mileShown),
      html: "<div class='cal-plaque'>" +
        "<div class='cal-plaque-cat'>Oregon Trail Easter egg &middot; near " + esc(rec.near) + "</div>" +
        "<h3>" + esc(rec.title) + "</h3>" +
        "<p>" + esc(rec.body) + "</p>" +
        "<p class='cal-plaque-tldr'>" + esc(rec.tldr) + "</p>" +
        "</div><p class='cal-note'>Egg " + rec.num + " of 3 collected — re-read all of them anytime from the Oregon Eggs button.</p>",
      buttons: [{ label: "Continue west", cls: "primary", action: "closeModal" }]
    });
  }
  function maybeEgg() {
    if (!S.started || S.gameOver || S.pendingEgg) return false;
    if (!S.eggs) S.eggs = [];
    var egg = null;
    for (var i = 0; i < OREGON_EGGS.length; i++) {
      var e = OREGON_EGGS[i];
      if (S.miles >= e.miles && !S.eggs.some(function (x) { return x.id === e.id; })) { egg = e; break; }
    }
    if (!egg) return false;
    S.pendingEgg = egg.id;
    showModal({
      title: "Hidden Oregon Trail Easter Egg — Found!",
      html: "<div class='cal-plaque'>" +
        "<div class='cal-plaque-cat'>Egg " + egg.num + " of 3 &middot; near " + esc(egg.near) + " &middot; mile " + egg.miles + "</div>" +
        "<h3>" + esc(egg.title) + "</h3>" +
        "<p>" + esc(egg.body) + "</p>" +
        "<p class='cal-plaque-tldr'>" + esc(egg.tldr) + "</p>" +
        "</div><p class='cal-note'>A hidden waymark to a classic Oregon Trail milestone, tucked between here and California. Choose what to do, and this egg is yours to keep.</p>",
      buttons: egg.choices.map(function (c, i) { return { label: c.label, cls: i === 0 ? "primary" : "", action: "eggChoice", arg: i }; })
    });
    renderActions();
    return true;
  }
  function eggChoice(i) {
    var egg = null;
    for (var k = 0; k < OREGON_EGGS.length; k++) if (OREGON_EGGS[k].id === S.pendingEgg) egg = OREGON_EGGS[k];
    S.pendingEgg = null;
    closeModal();
    if (!egg) { renderAll(); return; }
    if (!S.eggs) S.eggs = [];
    if (!S.eggs.some(function (x) { return x.id === egg.id; })) {
      S.eggs.push({ id: egg.id, num: egg.num, title: egg.title, body: egg.body, tldr: egg.tldr, mileShown: egg.miles, near: egg.near });
    }
    if (egg.choices[i]) egg.choices[i].apply();
    log("Oregon Trail Easter egg found (<b>" + S.eggs.length + " of 3</b>): <b>" + esc(egg.title) + "</b>. Open the Oregon Eggs button to re-read it.", "good");
    renderAll();
    checkEndConditions();
  }
  function openEggs() {
    if (!S.eggs) S.eggs = [];
    var found = OREGON_EGGS.filter(function (e) { return S.eggs.some(function (x) { return x.id === e.id; }); });
    var missing = OREGON_EGGS.filter(function (e) { return !S.eggs.some(function (x) { return x.id === e.id; }); });
    var clueHtml = missing.map(function (e) { return "<li><b>Egg " + e.num + ":</b> " + esc(e.clue) + "</li>"; }).join("");
    var buttons = S.eggs.map(function (rec, i) {
      return { label: "Egg " + rec.num + " — " + rec.title + " (mile " + rec.mileShown + ")", action: "showEgg", arg: i };
    });
    buttons.push({ label: "Close", cls: "primary", action: "closeModal" });
    showModal({
      title: "Oregon Eggs — " + S.eggs.length + " of 3 found",
      html: "<p><b>TL;DR:</b> Three hidden Easter eggs, hinting at classic Oregon Trail milestones, are tucked between here (Kanawha Valley) and there (Sutter's Fort). Each pops up as you travel past its waymark and offers a small choice. Found so far: <b>" + S.eggs.length + " of 3</b>.</p>" +
        (missing.length ? "<p><b>Still hidden — clues:</b></p><ul class='cal-list'>" + clueHtml + "</ul>" : "<p>All three eggs found — every Oregon milestone between here and there has shown itself. Fine hunting, traveler.</p>"),
      buttons: buttons
    });
  }
  function showEggByIndex(i) { var rec = S.eggs && S.eggs[i]; if (rec) showEgg(rec); }

  /* ---------------- Trail graves -------------------------------------- */
  function discoverGrave() {
    var fresh = GRAVE_FAMILIES.filter(function (f) { return !S.graves.some(function (g) { return g.id === f.id; }); });
    if (!fresh.length) return null;
    var f = pick(fresh);
    var rec = {
      id: f.id, surname: f.surname, origin: f.origin, year: f.year,
      epitaph: f.epitaph, cause: f.cause, tldr: f.tldr, story: f.story,
      members: f.members, near: currentLandmark().name, milesAt: Math.round(S.miles), day: S.day, date: dateStr()
    };
    S.graves.push(rec);
    return rec;
  }
  function graveTitle(rec) {
    if (rec.party) return rec.title + " — wagon party grave";
    if (rec.horse) return rec.title + " — horse grave";
    return "The " + rec.surname + " family of " + rec.origin + " (" + rec.year + ")";
  }
  function renderFamilyTree(members) {
    function person(m) {
      return "<div class='cal-tree-person" + (m.dead ? " cal-tree-dead" : "") + "'><b>" + esc(m.name) + "</b>" +
        "<span class='cal-tree-rel'>" + esc(m.rel || "") + "</span>" +
        "<span class='cal-tree-years'>" + esc(m.years || "") + (m.dead ? " †" : "") + "</span>" +
        (m.note ? "<span class='cal-tree-note'>" + esc(m.note) + "</span>" : "") + "</div>";
    }
    var top = members.slice(0, 2), kids = members.slice(2);
    var html = "<div class='cal-tree'><div class='cal-tree-row'>" + top.map(person).join("<div class='cal-tree-couple-link'></div>") + "</div>";
    if (kids.length) html += "<div class='cal-tree-link'></div><div class='cal-tree-row'>" + kids.map(person).join("") + "</div>";
    return html + "</div>";
  }
  function openGraves() {
    if (!S.graves.length) {
      showModal({
        title: "Trail Graves",
        html: "<p><b>TL;DR:</b> No graves found yet. Old family graves appear as trail events, and fallen travelers and horses are remembered here.</p><p>Keep travelling west — weathered markers of earlier emigrant families turn up beside the path, and every loss on your own journey is recorded here with its story.</p>",
        buttons: [{ label: "Close", cls: "primary", action: "closeModal" }]
      });
      return;
    }
    var buttons = S.graves.map(function (rec, i) {
      return { label: graveTitle(rec) + " — near " + rec.near, action: "showGrave", arg: i };
    });
    buttons.push({ label: "Close", cls: "primary", action: "closeModal" });
    showModal({
      title: "Trail Graves — those who went before",
      html: "<p><b>TL;DR:</b> " + S.graves.length + " grave(s) recorded. Earlier emigrant families rest beside the trail; your own fallen are kept here too. Open one for its scene, epitaph and family tree.</p>",
      buttons: buttons
    });
  }
  function showGrave(i) {
    var rec = S.graves[i]; if (!rec) return;
    var pseudo = {
      name: (rec.surname || "Trail") + " family graves", miles: rec.milesAt || Math.round(S.miles),
      kind: "plains", paint: "graves",
      scene: "a somber macabre old emigrant trail cemetery with weathered gravestones and wooden crosses in a row, a bare twisted tree, prairie grass and an overcast sky, quiet, eerie and peaceful, no bodies"
    };
    showModal({
      title: "Grave Marker — " + graveTitle(rec),
      html: '<img class="cal-scene" id="calModalScene" alt="Trail grave markers">' +
        "<p><b>TL;DR:</b> " + esc(rec.tldr || "") + "</p>" +
        "<blockquote class='cal-grave-stone'>“" + esc(rec.epitaph) + "”</blockquote>" +
        "<p>" + esc(rec.story) + "</p>" +
        "<p class='cal-small'><b>Cause:</b> " + esc(rec.cause || "") + " &middot; <b>Found:</b> day " + rec.day + " (" + esc(rec.date || "") + "), near " + esc(rec.near || "") + " at mile " + (rec.milesAt != null ? rec.milesAt : "?") + "</p>" +
        "<h3 style='margin:10px 0 4px'>Family tree</h3>" + renderFamilyTree(rec.members || []) +
        "<p class='cal-note' id='calModalSceneNote'></p>",
      buttons: [
        { label: "Leave flowers & rest a moment", cls: "primary", action: "graveFlowers", arg: i },
        { label: "Close", action: "closeModalRepaint" }
      ]
    });
    var img = $("calModalScene");
    paintSceneFor(pseudo);
    if (img) img.src = S.sceneDataUrl;
    paintOrGenerateScene(pseudo, img, $("calModalSceneNote"), { suffix: "weathered stone and wooden grave markers in a row, faded carvings, bare tree, muted grey-green palette", cacheKey: "grave:" + rec.id, noPreload: true });
  }
  function graveFlowers(i) {
    var rec = S.graves[i];
    closeModalRepaint();
    aliveParty().forEach(function (p) { p.health = clamp(p.health + 3, 0, 100); });
    aliveHorses().forEach(function (h) { h.stamina = clamp(h.stamina + 5, 0, 100); });
    log("You leave flowers at " + (rec ? graveTitle(rec) : "the grave") + " and rest a quiet moment. The party steadies (+3 health).", "good");
    renderAll();
  }
  function closeModalRepaint() {
    closeModal();
    var c = S.started ? currentLandmark() : LANDMARKS[0];
    var idx = landmarkIndexOf(c);
    var cached = S.sceneCache[idx + ":base"] || S.sceneCache[idx + ":beat0"];
    if (cached) setStageSceneImage(cached, c);
    else paintSceneFor(c);
  }

  /* ---------------- Random events ---------------- */
  var EVENTS = {
    stray: {
      title: "A horse is missing at dawn",
      text: "One of the team wandered in the night, picket rope snapped clean.",
      choices: [
        { label: "Search the grass (costs time & wind)", apply: function () {
            if (Math.random() < 0.65) log("Found! The stray was grazing a half-mile off, unrepentant. The party is worn out but whole.", "good");
            else { var h = aliveHorses().pop(); log("No sign of " + esc(h ? h.name : "a horse") + ". The team is one horse shorter.", "bad"); renderAll(); }
          } },
        { label: "Roll on without it", apply: function () {
            var h = aliveHorses().pop(); log("You roll on, " + aliveHorses().length + " horses strong. " + esc(h ? h.name : "The stray") + " stays with the prairie.", "bad"); renderAll();
          } }
      ]
    },
    trader: {
      title: "A trader coming the other way",
      text: function () { return "A weathered trader with pack mules waves you down. 'Fresh flour, good medicine — cheaper than the next fort, friend.'"; },
      choices: [
        { label: "Buy 100 lb food for $20", apply: function () {
            if (S.money >= 20) { S.money -= 20; S.food += 100; log("100 lb of food bought for $20.", "good"); } else log("You cannot afford $20. The trader shrugs and rolls on.", "bad");
          } },
        { label: "Trade supplies for medicine", apply: function () {
            if (S.supplies >= 1) { S.supplies--; S.medicine += 2; log("Traded 1 supply for 2 bottles of medicine.", "good"); } else log("You have no supplies to trade.", "bad");
          } },
        { label: "Decline politely", apply: function () { log("You exchange trail news and part friends.", ""); } }
      ]
    },
    snake: {
      title: "Snakebite!",
      text: "A rattler strikes near the wagon wheel. One of the party yelps and clasps a bloody ankle.",
      choices: [
        { label: "Use medicine (1 bottle)", apply: function () {
            var p = pick(aliveParty());
            if (S.medicine > 0 && p) { S.medicine--; p.health = clamp(p.health - 8, 0, 100); log("Medicine and a tight bandage. " + esc(p.name) + " will walk it off — (-8 health).", "good"); }
            else log("No medicine! You do your clumsy best with water and rags.", "bad"), p && (p.health = clamp(p.health - 18, 0, 100));
          } },
        { label: "Rest it out", apply: function () {
            var p = pick(aliveParty()); if (p) p.health = clamp(p.health - 16, 0, 100);
            log((p ? esc(p.name) : "The bitten traveler") + " rests a shaky hour. It will be a limping week (-16 health).", "bad");
          } }
      ]
    },
    berries: {
      title: "Wild berries and greens",
      text: "A lush patch of wild plums and greens lines the trail — free food, if it is safe.",
      choices: [
        { label: "Gather a mess (food + lunch)", apply: function () {
            if (Math.random() < 0.78) { var g = ri(15, 40); S.food += g; log("Gathered " + g + " lb of wild food. Tart, but it fills bellies.", "good"); }
            else { aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health - 7, 0, 100); }); log("Bad berries. Everyone feels dreadful for a day (-7 health all).", "bad"); }
          } },
        { label: "Leave them be", apply: function () { log("You roll past, trusting the flour barrel instead.", ""); } }
      ]
    },
    sick: {
      title: "Fever on the trail",
      text: function () { var p = pick(aliveParty()); return p ? esc(p.name) + " is burning with fever and can barely sit upright." : "Fever strikes the party."; },
      choices: [
        { label: "Treat with medicine", apply: function () {
            var p = aliveParty().sort(function (a, b) { return a.health - b.health; })[0];
            if (S.medicine > 0 && p) { S.medicine--; p.health = clamp(p.health + 28, 0, 100); log("Medicine works its slow magic on " + esc(p.name) + ".", "good"); }
            else if (p) { p.health = clamp(p.health - 14, 0, 100); log("No medicine. " + esc(p.name) + " suffers on (-14).", "bad"); }
          } },
        { label: "Push on — miles wait for no one", apply: function () {
            aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health - 6, 0, 100); });
            log("The feverish ride in the wagon, miserably (-6 health all).", "bad");
          } }
      ]
    },
    lame: {
      title: "A horse comes up lame",
      text: function () { var h = aliveHorses()[0]; return h ? esc(h.name) + " is limping badly on a foreleg." : "A horse is lame."; },
      choices: [
        { label: "Rest the horse a day", apply: function () {
            var h = aliveHorses().sort(function (a, b) { return a.health - b.health; })[0];
            if (h) { h.health = clamp(h.health + 18, 0, 100); h.stamina = clamp(h.stamina + 25, 0, 100); }
            log("A rest day for the lame horse. The leg mends (%s).".replace("%s", h ? esc(h.name) : ""), "good"); renderAll();
          } },
        { label: "Push on regardless", apply: function () {
            var h = aliveHorses().sort(function (a, b) { return a.health - b.health; })[0];
            if (h) h.health = clamp(h.health - 20, 0, 100);
            log("You push on. " + (h ? esc(h.name) : "The horse") + " limps along, getting worse (-20 health).", "bad");
          } },
        { label: "Use medicine on the horse", apply: function () {
            var h = aliveHorses().sort(function (a, b) { return a.health - b.health; })[0];
            if (S.medicine > 0 && h) { S.medicine--; h.health = clamp(h.health + 30, 0, 100); log("Liniment and rest work wonders for " + esc(h.name) + ".", "good"); }
            else log("No medicine to spare for horses.", "bad");
          } }
      ]
    },
    abandoned: {
      title: "An abandoned wagon",
      text: "A broken-down wagon sits by the trail, canvas flapping. Its owners walked on — or did not.",
      choices: [
        { label: "Search it", apply: function () {
            S.food += ri(20, 50); S.supplies += 1;
            if (Math.random() < 0.3) { S.clothing = Math.max(0, S.clothing - 1); log("Useful stores salvaged — but rats in the bedding took a coat. (+food & supplies, -1 clothing)", "bad"); }
            else log("Salvaged food and a bundle of supplies from the old wagon.", "good");
          } },
        { label: "Leave it untouched", apply: function () { log("You tip your hat and roll on. Some things are better left.", ""); } }
      ]
    },
    storm: {
      title: "Storm wall on the horizon",
      text: "Black clouds boil up fast. Hail the size of marbles is on its way.",
      choices: [
        { label: "Shelter the wagon & horses", apply: function () {
            aliveHorses().forEach(function (h) { h.stamina = clamp(h.stamina - 5, 0, 100); });
            log("You huddle under canvas while hail drums the wagon cover. Everyone is damp, nobody is hurt.", "");
          } },
        { label: "Outrun it", apply: function () {
            aliveHorses().forEach(function (h) { h.stamina = clamp(h.stamina - 22, 0, 100); h.health = clamp(h.health - 6, 0, 100); });
            aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health - 6, 0, 100); });
            log("You outrun the worst of it, barely — hail-battered and winded. Horses and party pay (-stamina, some health).", "bad");
          } }
      ]
    },
    guide: {
      title: "A traveler headed your way",
      text: "An experienced emigrant, California-bound a season ahead of you, offers trail news for a small fee — or a shared meal.",
      choices: [
        { label: "Share a meal & swap news (free)", apply: function () {
            var shortcut = Math.random() < 0.5;
            if (shortcut) { S.miles = Math.min(TOTAL_MILES - 1, S.miles + ri(8, 22)); log("Over supper you learn a shortcut cut. The wagon banks 8–22 miles by noon tomorrow.", "good"); }
            else { S.food += ri(10, 25); log("They leave you a sack of dried meat 'for the kids' and good advice. (+food)", "good"); }
          } },
        { label: "Wave on by", apply: function () { log("You wave as they stride on. The trail is long and gossip is short.", ""); } }
      ]
    },
    oldgraves: {
      title: "Old trail graves beside the path",
      text: "Weathered stones and wooden markers stand in a crooked row off the trail — an earlier emigrant family, buried here and mostly forgotten. Macabre, quiet, and waiting to be read.",
      choices: [
        { label: "Read the markers & family history", apply: function () {
            var rec = discoverGrave();
            if (rec) {
              log("Found the graves of <b>" + esc(graveTitle(rec)) + "</b>. Their story is kept in Trail Graves.", "good");
              showGrave(S.graves.length - 1);
            } else log("You read the stones again — every-markered family on this stretch is already in your Trail Graves record.", "");
          } },
        { label: "Leave flowers & rest a moment", apply: function () {
            aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health + 3, 0, 100); });
            log("You leave wildflowers on the old graves and rest a quiet moment (+3 health). The dead, like the living, deserve a pause.", "good");
          } },
        { label: "Ride on quietly", apply: function () { log("Hats off, you roll on. The stones keep their story for the next wagon.", ""); } }
      ]
    }
  };
  function maybeEvent() {
    var ids = Object.keys(EVENTS);
    var id = pick(ids);
    var ev = EVENTS[id];
    // conditions
    if (id === "snake" && !aliveParty().length) return;
    if (id === "lame" && !aliveHorses().length) return;
    if (id === "stray" && aliveHorses().length <= 2) return;
    S.pendingEvent = id;
    showModal({
      title: ev.title,
      html: "<p>" + esc(typeof ev.text === "function" ? ev.text() : ev.text) + "</p>",
      buttons: ev.choices.map(function (c, i) { return { label: c.label, cls: i === 0 ? "primary" : "", action: "eventChoice", arg: i }; })
    });
    renderAll();
  }
  function eventChoice(i) {
    var id = S.pendingEvent; if (!id) return;
    S.pendingEvent = null;
    closeModal();
    var ev = EVENTS[id];
    if (ev && ev.choices[i]) ev.choices[i].apply();
    renderAll();
    checkEndConditions();
  }

  /* ---------------- Hunting & foraging ---------------- */
  /* ---------------- Hunting: point-and-shoot SVG mini-game ---------------- */
  var HUNT_MIN = {
    rabbit: { label: "Rabbit", lbs: [2, 4.5], r: 38, scale: 0.85 },
    deer: { label: "Deer", lbs: [17.5, 32.5], r: 56, scale: 0.95 },
    buffalo: { label: "Buffalo", lbs: [130, 200], r: 68, scale: 1.5 },
    bear: { label: "Bear", lbs: [130, 200], r: 64, scale: 1.25 },
    duck: { label: "Duck", lbs: [1.5, 3], r: 34, scale: 0.9 }
  };
  var huntState = null;
  var huntAudioCtx = null;
  function huntShotSound(hit) {
    if (musicMuted) return;
    try {
      huntAudioCtx = huntAudioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var ctx = huntAudioCtx, t = ctx.currentTime, dur = hit ? 0.16 : 0.12;
      var buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
      var src = ctx.createBufferSource(); src.buffer = buf;
      var f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = hit ? 850 : 1500;
      var g = ctx.createGain(); g.gain.setValueAtTime(hit ? 0.45 : 0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
    } catch (e) {}
  }
  function huntAnimalArt(sp) {
    if (sp === "rabbit") return '<ellipse cx="-20" cy="-25" rx="36" ry="21" fill="#b49b78" transform="rotate(-6 -20 -25)"/>' +
      '<ellipse cx="-36" cy="-19" rx="20" ry="15" fill="#a68c68"/>' +
      '<circle cx="-52" cy="-30" r="9" fill="#e9e1cf"/>' +
      '<path d="M12,-12 L20,-12 L23,0 L14,0 Z" fill="#9a7f5e"/>' +
      '<ellipse cx="24" cy="-1" rx="7" ry="2.6" fill="#8f7355"/>' +
      '<ellipse cx="-30" cy="-1" rx="14" ry="3.4" fill="#9a7f5e"/>' +
      '<ellipse cx="4" cy="-58" rx="6" ry="21" fill="#a68c68" transform="rotate(16 4 -58)"/>' +
      '<ellipse cx="4" cy="-58" rx="2.8" ry="13" fill="#d9a7a0" transform="rotate(16 4 -58)"/>' +
      '<ellipse cx="18" cy="-60" rx="6.5" ry="22" fill="#bfae8e" transform="rotate(7 18 -60)"/>' +
      '<ellipse cx="18" cy="-60" rx="3" ry="14" fill="#e3b3ab" transform="rotate(7 18 -60)"/>' +
      '<circle cx="22" cy="-42" r="15" fill="#bfae8e"/>' +
      '<circle cx="28" cy="-45" r="2.5" fill="#2b1d0e"/>' +
      '<circle cx="36" cy="-39" r="2.1" fill="#c98a8a"/>';
    if (sp === "deer") return '<path d="M-52,-50 L-44,-50 L-42,0 L-50,0 Z" fill="#6e4a26"/>' +
      '<path d="M-38,-50 L-31,-50 L-28,0 L-35,0 Z" fill="#7d5836"/>' +
      '<path d="M34,-50 L42,-50 L45,0 L37,0 Z" fill="#6e4a26"/>' +
      '<path d="M20,-50 L27,-50 L30,0 L23,0 Z" fill="#7d5836"/>' +
      '<rect x="-51" y="-4" width="9" height="4" fill="#33241a"/><rect x="36" y="-4" width="9" height="4" fill="#33241a"/>' +
      '<path d="M-58,-60 Q-62,-88 -22,-91 L24,-89 Q54,-87 52,-63 Q50,-45 18,-44 L-22,-44 Q-54,-45 -58,-60 Z" fill="#a06c42"/>' +
      '<path d="M-40,-52 Q0,-42 42,-52 Q20,-44 -20,-44 Q-38,-46 -40,-52 Z" fill="#c49a68" opacity="0.85"/>' +
      '<circle cx="-22" cy="-70" r="2.6" fill="#ecd3a0" opacity="0.85"/><circle cx="0" cy="-77" r="2.6" fill="#ecd3a0" opacity="0.85"/><circle cx="18" cy="-68" r="2.6" fill="#ecd3a0" opacity="0.85"/><circle cx="-38" cy="-63" r="2.3" fill="#ecd3a0" opacity="0.85"/>' +
      '<path d="M-57,-76 Q-71,-68 -68,-48 Q-60,-50 -54,-64 Z" fill="#8a5a34"/>' +
      '<path d="M36,-82 L56,-106 L73,-97 L54,-64 Q42,-66 36,-82 Z" fill="#a06c42"/>' +
      '<g class="cal-hunt-head">' +
      '<path d="M60,-108 Q54,-130 42,-142 M52,-122 Q44,-128 38,-128 M47,-133 Q40,-138 36,-138" stroke="#6e4a26" stroke-width="3.2" fill="none" stroke-linecap="round"/>' +
      '<path d="M68,-110 Q62,-128 54,-138 M62,-124 Q55,-130 50,-130" stroke="#7d5836" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="72" cy="-102" rx="20" ry="11" fill="#a97848" transform="rotate(-16 72 -102)"/>' +
      '<ellipse cx="88" cy="-95" rx="9" ry="6" fill="#8a5f38" transform="rotate(-16 88 -95)"/>' +
      '<circle cx="95" cy="-96" r="3" fill="#33241a"/>' +
      '<circle cx="70" cy="-106" r="2.8" fill="#241708"/>' +
      '<ellipse cx="56" cy="-110" rx="9" ry="4.5" fill="#8a5a34" transform="rotate(-32 56 -110)"/>' +
      "</g>";
    if (sp === "buffalo") return '<path d="M-52,-38 L-39,-38 L-38,0 L-51,0 Z" fill="#3f2d1b"/>' +
      '<path d="M24,-38 L37,-38 L38,0 L25,0 Z" fill="#3f2d1b"/>' +
      '<path d="M-66,-38 L-53,-38 L-52,0 L-65,0 Z" fill="#4a3520"/>' +
      '<path d="M38,-38 L51,-38 L52,0 L39,0 Z" fill="#4a3520"/>' +
      '<path d="M-78,-52 Q-88,-92 -42,-100 Q-8,-116 28,-107 Q66,-100 76,-68 Q80,-42 52,-38 L-38,-38 Q-72,-40 -78,-52 Z" fill="#6d5136"/>' +
      '<path d="M-40,-98 Q-4,-110 26,-102 Q0,-96 -38,-92 Z" fill="#86684a" opacity="0.7"/>' +
      '<path d="M24,-104 Q62,-114 76,-86 Q88,-60 76,-38 Q58,-26 42,-40 Q30,-62 32,-84 Q33,-96 24,-104 Z" fill="#4e3823"/>' +
      '<path d="M60,-64 Q86,-60 89,-38 Q87,-17 67,-15 L54,-21 Q49,-44 60,-64 Z" fill="#3f2d1b"/>' +
      '<path d="M64,-54 Q54,-64 58,-76 Q69,-68 71,-55 Q68,-50 64,-54 Z" fill="#d8c9a8"/>' +
      '<ellipse cx="54" cy="-58" rx="7" ry="4" fill="#332514" transform="rotate(24 54 -58)"/>' +
      '<path d="M62,-17 L73,-17 L68,3 Z" fill="#332514"/>' +
      '<circle cx="72" cy="-44" r="2.6" fill="#120b04"/>' +
      '<path d="M-77,-66 Q-90,-38 -85,-12" stroke="#4a3520" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<circle cx="-85" cy="-8" r="6" fill="#332514"/>';
    if (sp === "bear") return '<path d="M-46,-30 L-33,-30 L-32,0 L-45,0 Z" fill="#54381f"/>' +
      '<path d="M22,-30 L35,-30 L36,0 L23,0 Z" fill="#54381f"/>' +
      '<path d="M-72,-46 Q-74,-80 -32,-87 L28,-87 Q66,-84 70,-52 Q69,-27 30,-25 L-32,-25 Q-68,-27 -72,-46 Z" fill="#77522f"/>' +
      '<path d="M2,-83 Q26,-95 46,-86 Q28,-79 4,-78 Z" fill="#71502e"/>' +
      '<path d="M-54,-28 L-40,-28 L-39,0 L-53,0 Z" fill="#644226"/>' +
      '<path d="M34,-28 L48,-28 L49,0 L35,0 Z" fill="#644226"/>' +
      '<circle cx="-71" cy="-54" r="7" fill="#644226"/>' +
      '<circle cx="56" cy="-90" r="8" fill="#644226"/><circle cx="56" cy="-90" r="3.6" fill="#a07b4e"/>' +
      '<circle cx="84" cy="-92" r="7" fill="#644226"/><circle cx="84" cy="-92" r="3" fill="#a07b4e"/>' +
      '<circle cx="70" cy="-70" r="24" fill="#7d5836"/>' +
      '<ellipse cx="90" cy="-62" rx="14" ry="10" fill="#a87f52"/>' +
      '<ellipse cx="102" cy="-66" rx="5" ry="4" fill="#2b1d0e"/>' +
      '<path d="M94,-55 Q100,-52 104,-56" stroke="#4a3018" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<circle cx="77" cy="-75" r="3" fill="#201305"/>';
    return '<path d="M-36,-1 L-56,-8 L-50,7 Z" fill="#67737f"/>' +
      '<path d="M-40,0 Q-34,-17 4,-16 Q36,-12 45,3 Q32,15 -4,13 Q-34,11 -40,0 Z" fill="#93a1ab"/>' +
      '<path d="M16,-12 Q38,-9 45,3 Q37,13 16,11 Q23,0 16,-12 Z" fill="#7a4a32"/>' +
      '<g class="cal-hunt-wing"><path d="M-10,-8 Q-24,-36 6,-44 Q24,-30 16,-7 Q4,1 -10,-8 Z" fill="#aeb9c2" stroke="#7d8a94" stroke-width="1.5"/>' +
      '<path d="M-2,-22 Q8,-20 12,-14 L2,-12 Q-4,-16 -2,-22 Z" fill="#3f6fb5"/></g>' +
      '<path d="M34,-12 Q40,-8 38,-2" stroke="#f2ead8" stroke-width="3" fill="none"/>' +
      '<circle cx="42" cy="-17" r="12" fill="#2e7d4f"/>' +
      '<path d="M51,-19 L68,-14 L51,-9 Q48,-14 51,-19 Z" fill="#e8a33d"/>' +
      '<circle cx="46" cy="-19" r="2.2" fill="#f5efdd"/><circle cx="46" cy="-19" r="1.2" fill="#1c1c1c"/>';
  }
  function huntSceneSvg() {
    return '<svg id="calHuntSvg" class="cal-hunt-svg" viewBox="0 0 720 400" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Hunting scene. Click an animal to shoot it.">' +
      '<defs><linearGradient id="calHuntSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fbcd8"/><stop offset="0.55" stop-color="#d9e6c4"/><stop offset="1" stop-color="#f2dfae"/></linearGradient>' +
      '<linearGradient id="calHuntGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7da35c"/><stop offset="1" stop-color="#5c7f42"/></linearGradient></defs>' +
      '<rect width="720" height="400" fill="url(#calHuntSky)"/>' +
      '<circle cx="628" cy="58" r="24" fill="#f7d774" stroke="#e8b93e" stroke-width="3"/>' +
      '<g fill="#ffffff" opacity="0.85"><ellipse cx="120" cy="56" rx="42" ry="14"/><ellipse cx="150" cy="47" rx="30" ry="12"/><ellipse cx="330" cy="38" rx="36" ry="11"/><ellipse cx="355" cy="31" rx="24" ry="9"/></g>' +
      '<path d="M0,238 Q170,192 350,224 T720,212 V400 H0 Z" fill="#9db380" opacity="0.75"/>' +
      '<path d="M0,282 Q230,248 440,272 T720,260 V400 H0 Z" fill="#86ab66"/>' +
      '<rect x="0" y="300" width="720" height="100" fill="url(#calHuntGround)"/>' +
      '<g fill="#4d7d3c"><path d="M28,300 L48,238 L68,300 Z"/><path d="M20,272 L48,214 L76,272 Z"/><path d="M14,246 L48,192 L82,246 Z"/></g>' +
      '<rect x="44" y="296" width="8" height="22" fill="#6b4423"/>' +
      '<g fill="#3f6b34"><path d="M646,302 L666,242 L686,302 Z"/><path d="M638,274 L666,216 L694,274 Z"/><path d="M632,248 L666,196 L700,248 Z"/></g>' +
      '<rect x="662" y="298" width="8" height="22" fill="#6b4423"/>' +
      '<g stroke="#55763f" stroke-width="3" stroke-linecap="round" fill="none"><path d="M120,352 q-3,-14 -8,-20 M120,352 q1,-15 5,-22 M120,352 q6,-12 12,-16"/><path d="M300,378 q-3,-14 -8,-20 M300,378 q1,-15 5,-22 M300,378 q6,-12 12,-16"/><path d="M520,360 q-3,-14 -8,-20 M520,360 q1,-15 5,-22 M520,360 q6,-12 12,-16"/><path d="M620,384 q-3,-14 -8,-20 M620,384 q1,-15 5,-22"/></g>' +
      '<g fill="#8d8d84"><ellipse cx="210" cy="372" rx="16" ry="7"/><ellipse cx="470" cy="386" rx="20" ry="8"/><ellipse cx="90" cy="388" rx="12" ry="5"/></g>' +
      '<g id="calHuntAnimals"></g><g id="calHuntFx"></g></svg>';
  }
  function huntPickSpecies(q) {
    // Only the one RNG-rolled quarry for this hunt appears — no filler species.
    return q;
  }
  function huntSpawn() {
    var hs = huntState; if (!hs) return;
    var layer = $("calHuntAnimals"); if (!layer) return;
    var sp = huntPickSpecies(hs.h.id), cfg = HUNT_MIN[sp];
    var fromLeft = Math.random() < 0.5, dir = fromLeft ? 1 : -1;
    var x = fromLeft ? -90 : 810;
    var scale = cfg.scale * (0.85 + Math.random() * 0.3) * (sp === "duck" ? 1 : 0.5);
    var baseY = sp === "duck" ? 55 + Math.random() * 85 : 318 + Math.random() * 42;
    var speed = sp === "duck" ? 180 + Math.random() * 90 : sp === "rabbit" ? 140 + Math.random() * 100 : sp === "deer" ? 224 + Math.random() * 112 : sp === "buffalo" ? 240 + Math.random() * 120 : 176 + Math.random() * 80; // rabbit back to its original (undoubled) speed, buffalo +25% faster; all other speeds unchanged
    layer.insertAdjacentHTML("beforeend", '<g class="cal-hunt-animal cal-hunt-' + sp + '" data-sp="' + sp + '" transform="translate(' + x + "," + baseY + ") scale(" + (dir * scale) + "," + scale + ')">' + huntAnimalArt(sp) + "</g>");
    hs.animals.push({ el: layer.lastElementChild, sp: sp, x: x, baseY: baseY, cy: baseY, dir: dir, speed: speed, scale: scale, phase: Math.random() * 6.28, hop: Math.random() * 3, age: 0, life: sp === "duck" ? 9 : 11 + Math.random() * 5, fleeUntil: 0, leaving: false, dead: false });
  }
  function huntHud(remain) {
    var hs = huntState; if (!hs) return;
    if (typeof remain !== "number") remain = Math.max(0, hs.endsAt - Date.now());
    var st = $("calHuntStat"), bar = $("calHuntBarFill");
    if (st) st.textContent = Math.ceil(remain / 1000) + "s · Shots " + hs.shots + " · Hits " + hs.hits + " · Bag " + hs.totalLbs + " lb";
    if (bar) bar.style.width = Math.max(0, remain / 20000 * 100) + "%";
  }
  function huntShootAt(x, y) {
    var hs = huntState; if (!hs || hs.done) return;
    var now = Date.now();
    if (now - hs.lastShot < 230) return; // bolt-action reload
    hs.lastShot = now; hs.shots++;
    var best = null, bestD = 1e9;
    hs.animals.forEach(function (a) {
      if (a.dead) return;
      var cfg = HUNT_MIN[a.sp];
      var cy = a.cy + (a.sp === "duck" ? 0 : -26 * a.scale);
      var dx = (x - a.x) / (cfg.r * a.scale * 1.2), dy = (y - cy) / (cfg.r * a.scale * 0.9);
      var d = dx * dx + dy * dy;
      if (d < 1 && d < bestD) { bestD = d; best = a; }
    });
    var fx = $("calHuntFx");
    if (best) {
      best.dead = true;
      best.el.classList.add("cal-hunt-hit");
      var cfg2 = HUNT_MIN[best.sp];
      var got = Math.round(ri(cfg2.lbs[0], cfg2.lbs[1]) * (S.role === "farmer" ? 1.4 : 1));
      hs.hits++; hs.bag[best.sp] = (hs.bag[best.sp] || 0) + 1; hs.totalLbs += got;
      var buffaloDrop = false;
      if (best.sp === "buffalo") {
        // Buffalo drop: exactly 3 RNG crafting pieces (same type weights as daily loot) into scavenged loot.
        var loot = ensureLoot();
        hs.lootDrops = hs.lootDrops || { casing: 0, sulfur: 0, ore: 0 };
        for (var di = 0; di < 3; di++) {
          var mr = Math.random();
          var lt = mr < 0.3 ? "casing" : mr < 0.65 ? "sulfur" : "ore";
          loot[lt]++; hs.lootDrops[lt]++;
        }
        hs.lootPieces = (hs.lootPieces || 0) + 3;
        buffaloDrop = true;
      }
      huntShotSound(true);
      if (fx) {
        fx.insertAdjacentHTML("beforeend", '<text class="cal-hunt-pop" x="' + x + '" y="' + (y - 12) + '" text-anchor="middle">+' + got + " lb</text>");
        var pop = fx.lastElementChild;
        hs.timers.push(setTimeout(function () { if (pop.parentNode) pop.parentNode.removeChild(pop); }, 950));
        if (buffaloDrop) {
          fx.insertAdjacentHTML("beforeend", '<text class="cal-hunt-pop" x="' + x + '" y="' + (y - 36) + '" text-anchor="middle">+3 crafting supplies</text>');
          var pop2 = fx.lastElementChild;
          hs.timers.push(setTimeout(function () { if (pop2.parentNode) pop2.parentNode.removeChild(pop2); }, 950));
        }
      }
      var el = best.el;
      hs.timers.push(setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 620));
    } else {
      huntShotSound(false);
      if (fx) {
        fx.insertAdjacentHTML("beforeend", '<g class="cal-hunt-puff" transform="translate(' + x + "," + y + ')"><circle r="5"/><circle cx="-13" cy="-4" r="3.5"/><circle cx="12" cy="-6" r="4"/></g>');
        var puff = fx.lastElementChild;
        hs.timers.push(setTimeout(function () { if (puff.parentNode) puff.parentNode.removeChild(puff); }, 540));
      }
      hs.animals.forEach(function (a) {
        if (a.dead || a.leaving) return;
        if (Math.abs(a.x - x) < 135) { a.dir = a.x <= x ? -1 : 1; a.fleeUntil = now + 800; }
      });
    }
    huntHud();
  }
  function huntSvgPoint(evt) {
    var svg = $("calHuntSvg"); if (!svg || !svg.getScreenCTM) return null;
    try {
      var pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY;
      var p = pt.matrixTransform(svg.getScreenCTM().inverse());
      return { x: p.x, y: p.y };
    } catch (e) { return null; }
  }
  function huntTick() {
    var hs = huntState; if (!hs) return;
    var now = Date.now(), remain = hs.endsAt - now;
    if (remain <= 0) { finishHunt(); return; }
    var dt = 0.05;
    var alive = hs.animals.filter(function (a) { return !a.dead; }).length;
    if (now >= hs.spawnAt && alive < 2) { huntSpawn(); hs.spawnAt = now + 650 + Math.random() * 750; } // max 2 animals on screen at a time
    for (var i = hs.animals.length - 1; i >= 0; i--) {
      var a = hs.animals[i];
      if (a.dead) continue;
      a.age += dt;
      var flee = now < a.fleeUntil ? 3.2 : 1;
      if (a.leaving) flee *= 1.5;
      if (a.sp === "duck") {
        a.x += a.dir * a.speed * flee * dt;
        a.cy = a.baseY + Math.sin(now / 140 + a.phase) * 9;
      } else if (a.sp === "rabbit") {
        a.hop += dt * 15;
        var go = Math.sin(now / 425 + a.phase) > -0.25 ? 1 : 0.12;
        a.x += a.dir * a.speed * flee * go * dt;
        a.cy = a.baseY - Math.abs(Math.sin(a.hop)) * 15 * (go > 0.5 ? 1 : 0.3);
      } else {
        a.x += a.dir * a.speed * flee * dt;
        a.cy = a.baseY + Math.sin(now / 310 + a.phase) * 1.6;
      }
      if (!a.leaving && a.age > a.life) { a.leaving = true; a.dir = a.x < 360 ? -1 : 1; }
      if (a.x < -120 || a.x > 840) { if (a.el.parentNode) a.el.parentNode.removeChild(a.el); hs.animals.splice(i, 1); continue; }
      a.el.setAttribute("transform", "translate(" + a.x.toFixed(1) + "," + a.cy.toFixed(1) + ") scale(" + (a.dir * a.scale).toFixed(3) + "," + a.scale.toFixed(3) + ")");
    }
    // keep ground animals from bunching up: enforce a minimum gap between them
    var ground = hs.animals.filter(function (a) { return !a.dead && a.sp !== "duck"; });
    for (var gi = 0; gi < ground.length; gi++) for (var gj = gi + 1; gj < ground.length; gj++) {
      var ga = ground[gi], gb = ground[gj];
      var gdx = gb.x - ga.x, minD = 95;
      if (Math.abs(gb.cy - ga.cy) < 55 && Math.abs(gdx) < minD) {
        var push = (gdx >= 0 ? 1 : -1) * (minD - Math.abs(gdx)) / 2;
        ga.x -= push; gb.x += push;
      }
    }
    huntHud(remain);
  }
  function stopHuntMini(applyPending) {
    if (!huntState) return;
    var hs = huntState; huntState = null;
    if (hs.tick) clearInterval(hs.tick);
    (hs.timers || []).forEach(function (t) { clearTimeout(t); });
    if (applyPending && hs.totalLbs > 0) S.food += hs.totalLbs;
  }
  function finishHunt() {
    if (!huntState || huntState.done) return;
    var hs = huntState; hs.done = true;
    stopHuntMini(false);
    var h = hs.h, total = hs.totalLbs;
    S.food += total;
    var bagStr = Object.keys(hs.bag).map(function (k) { return hs.bag[k] + " " + HUNT_MIN[k].label.toLowerCase() + (hs.bag[k] > 1 ? "s" : ""); }).join(", ");
    var lootStr = "";
    if (hs.lootPieces > 0 && hs.lootDrops) {
      var lparts = LOOT_TYPES.filter(function (t) { return hs.lootDrops[t.id] > 0; }).map(function (t) {
        return "+" + hs.lootDrops[t.id] + " " + (t.id === "casing" && hs.lootDrops[t.id] === 1 ? "bullet casing" : t.label);
      }).join(", ");
      lootStr = " Buffalo dropped " + hs.lootPieces + " crafting supplies (" + lparts + ") — added to your scavenged loot.";
    }
    if (total > 0) {
      S.huntMsg = "Point-and-shoot hunt (" + esc(h.label) + "): " + bagStr + " — +" + total + " lb of meat (" + hs.shots + " shots, 1 supply)." + lootStr;
      log("Hunted with a point-and-shoot game: " + bagStr + " — +" + total + " lb food." + lootStr, "good");
    } else {
      S.huntMsg = "Point-and-shoot hunt came up empty — " + hs.shots + " shots spent, nothing bagged. The " + esc(h.label.toLowerCase()) + " wins today.";
      log("Hunting (" + h.label.toLowerCase() + ") came up empty.", "");
    }
    if (Math.random() < h.risk) {
      var p = pick(aliveParty());
      if (p) { p.health = clamp(p.health - 14, 0, 100); S.huntMsg += " " + esc(p.name) + " was hurt in the effort (-14 health)."; log(esc(p.name) + " was hurt hunting (-14 health).", "bad"); }
    }
    renderAll(); checkEndConditions();
    showModal({
      title: "Hunt over — " + h.label,
      html: "<p>" + S.huntMsg + "</p><p class='cal-note'>Bagged: " + (bagStr || "nothing") + " · Shots fired: " + hs.shots + "</p>",
      buttons: [{ label: "Back to the trail", action: "closeModal" }]
    });
  }
  function startHuntMinigame(h) {
    huntState = { h: h, animals: [], shots: 0, hits: 0, bag: {}, totalLbs: 0, lootDrops: { casing: 0, sulfur: 0, ore: 0 }, lootPieces: 0, endsAt: Date.now() + 20000, lastShot: 0, spawnAt: Date.now() + 1300, timers: [], tick: null, done: false };
    var hud = "<div class='cal-hunt-hud'><span id='calHuntStat'>20s · Shots 0 · Hits 0 · Bag 0 lb</span><div class='cal-hunt-bar'><div id='calHuntBarFill'></div></div></div>";
    showModal({
      title: "Point-and-shoot hunt — " + h.label,
      html: hud + huntSceneSvg() + "<p class='cal-note'>Click an animal to shoot it (one shot at a time — work the bolt). Misses kick up dust and spook nearby critters (only 1–2 animals on screen at a time). Rolled quarry: " + esc(h.label) + (S.role === "farmer" ? " · farmer bonus applies" : "") + (h && h.id === "buffalo" ? " · Buffalo drop 3 random crafting supplies (bullet casings / sulfur / ore) when bagged" : "") + ".</p>",
      buttons: [{ label: "Done hunting", action: "huntFinish" }]
    });
    var svg = $("calHuntSvg");
    if (svg) {
      // Rapid/double shooting must never start a text selection: swallow the
      // pointerdown default (shooting still registers), plus dblclick/selectstart.
      svg.addEventListener("pointerdown", function (evt) { evt.preventDefault(); var p = huntSvgPoint(evt); if (p) huntShootAt(p.x, p.y); });
      svg.addEventListener("dblclick", function (evt) { evt.preventDefault(); });
      svg.addEventListener("selectstart", function (evt) { evt.preventDefault(); });
      var huntModal = document.querySelector(".cal-modal");
      if (huntModal) {
        huntModal.addEventListener("selectstart", function (evt) { evt.preventDefault(); });
        huntModal.addEventListener("dblclick", function (evt) { evt.preventDefault(); });
      }
    }
    huntSpawn();
    huntState.tick = setInterval(huntTick, 50);
    huntHud();
  }
  /* One random animal per hunt game (and one hunt/forage roll per day):
     weighted by each species' encounter chance in the current habitat. */
  function rollHuntQuarry(hab) {
    var pool = (hab && hab.ids ? hab.ids : []).map(function (id) { return HUNTS.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean);
    if (!pool.length) pool = HUNTS.slice();
    var total = pool.reduce(function (s, h) { return s + (h.chance || 1); }, 0);
    var r = Math.random() * total;
    for (var i = 0; i < pool.length; i++) { r -= (pool[i].chance || 1); if (r <= 0) return pool[i]; }
    return pool[pool.length - 1];
  }
  function huntGame() {
    if (!S.started || S.gameOver || S.huntedToday) return;
    if (S.supplies < 1) { S.huntMsg = "You need supplies (shot & powder) to hunt. Buy or trade for supplies first — or craft ammo from scavenged loot (1 casing + 2 sulfur + 3 ore)."; renderHunt(); return; }
    var h = rollHuntQuarry(huntHabitatFor(currentLandmark()));
    if (!h) return;
    S.supplies--; S.huntedToday = true;
    startHuntMinigame(h);
  }
  function forage() {
    if (!S.started || S.gameOver || S.huntedToday) return;
    S.huntedToday = true;
    var roll = Math.random();
    var bonus = S.role === "farmer" ? 1.5 : 1;
    if (roll < 0.7) {
      var got = Math.round(ri(6, 26) * bonus); S.food += got;
      S.huntMsg = "Berries, roots and a lucky cache of greens: +" + got + " lb food.";
      log("Foraged +" + got + " lb of wild food.", "good");
    } else if (roll < 0.85) {
      S.medicine += 1; S.huntMsg = "Found medicinal herbs worth bottling (+1 medicine).";
      log("Foraged medicinal herbs (+1 medicine).", "good");
    } else {
      aliveParty().forEach(function (p) { if (p.alive) p.health = clamp(p.health - 6, 0, 100); });
      S.huntMsg = "Something sampled was not food. Everyone feels rough (-6 health).";
      log("Bad forage — the party feels ill (-6 health).", "bad");
    }
    renderAll(); checkEndConditions();
  }

  /* ---------------- Daily scavenged loot & ammo crafting ----------------
     Every day (turn) rolls max 3 finds; each find is 1–3 pieces of a random
     material (bullet casings / sulfur / ore). Crafting ammo costs exactly
     1 casing + 2 sulfur + 3 ore = 6 pieces and yields +3 supplies (ammo). */
  var LOOT_TYPES = [
    { id: "casing", label: "bullet casings" },
    { id: "sulfur", label: "sulfur" },
    { id: "ore", label: "ore" }
  ];
  var AMMO_RECIPE = { casing: 1, sulfur: 2, ore: 3 }; // 6 pieces total
  var AMMO_YIELD = 3; // supplies per craft
  var lootLastRoll = null;
  function ensureLoot() {
    if (!S.loot || typeof S.loot !== "object") S.loot = { casing: 0, sulfur: 0, ore: 0 };
    ["casing", "sulfur", "ore"].forEach(function (k) { S.loot[k] = Math.max(0, Math.floor(S.loot[k] || 0)); });
    return S.loot;
  }
  function canCraftAmmo() {
    var l = ensureLoot();
    return l.casing >= AMMO_RECIPE.casing && l.sulfur >= AMMO_RECIPE.sulfur && l.ore >= AMMO_RECIPE.ore;
  }
  function rollDailyLoot() {
    if (!S.started || S.gameOver) return null;
    var loot = ensureLoot();
    var fr = Math.random();
    var finds = fr < 0.2 ? 1 : fr < 0.55 ? 2 : 3; // 1–3 finds/day, never more than 3
    var got = [], totals = { casing: 0, sulfur: 0, ore: 0 };
    for (var i = 0; i < finds; i++) {
      var mr = Math.random();
      var type = mr < 0.3 ? "casing" : mr < 0.65 ? "sulfur" : "ore";
      var n = ri(1, 3);
      loot[type] += n; totals[type] += n;
      got.push({ id: type, n: n });
    }
    lootLastRoll = { day: S.day, finds: got, totals: totals };
    var parts = LOOT_TYPES.filter(function (t) { return totals[t.id] > 0; }).map(function (t) {
      return "+" + totals[t.id] + " " + (t.id === "casing" && totals[t.id] === 1 ? "bullet casing" : t.label);
    }).join(", ");
    var text = "Daily loot found: " + parts + " (" + finds + (finds > 1 ? " finds" : " find") + ", max 3/day).";
    S.huntMsg = text + " Craft ammo with 1 casing + 2 sulfur + 3 ore (6 pieces) when you have them.";
    log(text, "good");
    return lootLastRoll;
  }
  function craftAmmo() {
    if (!S.started || S.gameOver) return;
    var l = ensureLoot();
    if (!canCraftAmmo()) {
      S.huntMsg = "Not enough pieces to craft ammo — need 1 bullet casing, 2 sulfur and 3 ore (6 pieces). New finds roll every day (max 3/day).";
      renderHunt(); return;
    }
    l.casing -= AMMO_RECIPE.casing; l.sulfur -= AMMO_RECIPE.sulfur; l.ore -= AMMO_RECIPE.ore;
    S.supplies += AMMO_YIELD;
    S.huntMsg = "Crafted ammo: −1 bullet casing, −2 sulfur, −3 ore (6 pieces) → +" + AMMO_YIELD + " supplies (now " + S.supplies + ").";
    log("Crafted +" + AMMO_YIELD + " ammo supplies from scavenged loot (−1 casing, −2 sulfur, −3 ore).", "good");
    renderAll();
  }

  /* ---------------- Fort shop open ---------------- */
  function openFortShop() {
    if (S.atLandmarkIdx == null) return;
    S.shopAt = S.atLandmarkIdx;
    var p = $("calShopPanel"); p.classList.remove("cal-hidden");
    renderShop();
    p.scrollIntoView({ behavior: "smooth" });
  }

  /* ---------------- Modal system ---------------- */
  function showModal(opts) {
    var root = $("calModalRoot"); if (!root) return;
    var btns = (opts.buttons || []).map(function (b, i) {
      return '<button class="cal-btn ' + esc(b.cls || "") + '" onclick="CalGame.modalAction(' + i + ')">' + esc(b.label) + "</button>";
    }).join(" ");
    root.innerHTML = '<div class="cal-modal-back"><div class="cal-modal" role="dialog" aria-modal="true"><h2>' + esc(opts.title) +
      "</h2><div>" + opts.html + "</div><div class='cal-actions' style='margin-top:14px'>" + btns + "</div></div></div>";
    S._modalButtons = opts.buttons;
  }
  function closeModal() { stopCutsceneMusic(); stopHuntMini(true); var r = $("calModalRoot"); if (r) r.innerHTML = ""; S._modalButtons = null; }
  function modalAction(i) {
    var b = (S._modalButtons || [])[i]; if (!b) return;
    if (b.action === "closeModal") { closeModal(); return; }
    if (b.action === "closeModalRepaint") { closeModalRepaint(); return; }
    if (b.action === "eventChoice") { eventChoice(b.arg); return; }
    if (b.action === "eggChoice") { eggChoice(b.arg); return; }
    if (b.action === "riverChoice") { riverChoice(b.arg); return; }
    if (CalGame[b.action]) CalGame[b.action](b.arg);
  }

  /* ---------------- Scenes: AI image or painted fallback ---------------- */
  function scenePrompt(L, suffix) {
    return "Scenic 1849 California Trail landscape at " + L.name + ": " + L.scene +
      ", pioneer covered wagon with horses in the far distance, warm late afternoon light, oil painting, rich colour" +
      (suffix ? ", " + suffix : "") +
      ", no people, no faces, no text, no watermark, no modern objects";
  }
  function landmarkIndexOf(L) { return LANDMARKS.indexOf(L); }
  /* Pre-loaded offline scene items (src/images/scenes/*.webp + manifest.json):
     beat0 Approach/dawn, beat1 Arrival/base, beat2 Onward/evening per landmark
     (+ graves). Shown instantly with no AI; enabled AI still replaces them. */
  var SCENE_SLUGS = ["kanawha-valley", "kanawha-river", "point-pleasant", "cincinnati", "wabash-river", "illinois-prairie", "st-louis", "independence", "kansas-river", "big-blue-river", "fort-kearny", "chimney-rock", "fort-laramie", "independence-rock", "south-pass", "fort-bridger", "fort-hall", "humboldt-river", "humboldt-sink", "truckee-meadows", "sierra-nevada-pass", "sutters-fort", "graves"];
  function sceneSlugFor(L) { if (!L) return null; if (L.paint === "graves") return "graves"; var i = landmarkIndexOf(L); return i >= 0 ? SCENE_SLUGS[i] : null; }
  function preloadedSceneUrl(L, beat) { var s = sceneSlugFor(L); if (!s) return null; var b = (beat == null ? 1 : beat); b = b < 0 ? 0 : (b > 2 ? 2 : b); return (window.CAL_ASSET_BASE || "") + "src/images/scenes/" + s + "-beat" + b + ".webp"; }
  function beatFromOpts(opts) { if (!opts) return null; var m = opts.cacheKey ? String(opts.cacheKey).match(/:beat(\d)/) : null; if (m) return +m[1]; if (opts.suffix) { var i = BEAT_SUFFIXES.indexOf(opts.suffix); if (i >= 0) return i; } return null; }
  function preloadSceneItems() { SCENE_SLUGS.forEach(function (s) { var im = new Image(); im.src = (window.CAL_ASSET_BASE || "") + "src/images/scenes/" + s + "-beat1.webp"; }); }
  /* Core AI generation (serialized via S.sceneGenerating). Returns dataUrl or null. */
  async function generateAiSceneDataUrl(L, suffix) {
    if (!SETTINGS.autoScene || S.sceneGenerating) return null;
    var R = aiRoot();
    if (!R.generateImage || typeof R.generateImage !== "function") return null;
    var prompt = scenePrompt(L, suffix || "");
    if (!safetyCheck(prompt).ok) return null;
    S.sceneGenerating = true;
    try {
      var imgPromise = R.generateImage({ prompt: prompt, resolution: "768x512", negativePrompt: "people, faces, text, watermark, modern objects, gore" });
      var result = await Promise.race([imgPromise, new Promise(function (res) { setTimeout(function () { res(null); }, 120000); })]);
      var url = result && result.dataUrl ? result.dataUrl : (result ? String(result || "") : "");
      return url && url.indexOf("data:") === 0 ? url : null;
    } catch (e) {
      if (window.console) console.warn("generateImage failed", e);
      return null;
    } finally {
      S.sceneGenerating = false;
      var regen = $("calRegenBtn"); if (regen) { regen.disabled = false; regen.textContent = "Regenerate scene"; }
    }
  }
  /* Pre-generate the NEXT landmark's base scene in the background (one at a time). */
  function maybePreloadNext() {
    if (!SETTINGS.autoScene || !SETTINGS.preload || S._preloading || S.sceneGenerating) return;
    var curIdx = landmarkIndexOf(currentLandmark());
    var nextIdx = curIdx + 1;
    if (nextIdx >= LANDMARKS.length) return;
    var key = nextIdx + ":beat0";
    var baseKey = nextIdx + ":base";
    if (S.sceneCache[key] || S.sceneCache[baseKey]) { setPreloadStatus("Next scene ready: " + LANDMARKS[nextIdx].name); return; }
    var R = aiRoot();
    if (!R.generateImage || typeof R.generateImage !== "function") {
      var nw = new Image(); nw.src = preloadedSceneUrl(LANDMARKS[nextIdx], 0);
      setPreloadStatus("Next scene pre-loaded: " + LANDMARKS[nextIdx].name + " (offline item).");
      return;
    }
    S._preloading = true;
    setPreloadStatus("Preloading next scene: " + LANDMARKS[nextIdx].name + "...");
    generateAiSceneDataUrl(LANDMARKS[nextIdx], BEAT_SUFFIXES[0]).then(function (url) {
      if (url) { S.sceneCache[key] = url; S.sceneCache[baseKey] = url; setPreloadStatus("Next scene ready: " + LANDMARKS[nextIdx].name); }
      else setPreloadStatus("Next-scene preload unavailable right now.");
    }).finally(function () { S._preloading = false; });
  }
  async function paintOrGenerateScene(L, modalImg, modalNote, opts) {
    opts = opts || {};
    if (S.sceneGenerating && !opts.force) {
      // another generation (e.g. next-landmark preload) is running: queue a retry
      if (!opts._retries || opts._retries < 16) {
        var retryOpts = Object.assign({}, opts, { _retries: (opts._retries || 0) + 1 });
        var retryL = L;
        setTimeout(function () {
          paintOrGenerateScene(retryL, document.getElementById("calModalScene"), document.getElementById("calModalSceneNote"), retryOpts);
        }, 2500);
      }
      return;
    }
    var idx = landmarkIndexOf(L);
    var key = opts.cacheKey || (idx + ":base");
    // painted fallback shows instantly while AI renders
    paintSceneFor(L);
    if (modalImg) modalImg.src = S.sceneDataUrl;
    var _beat = beatFromOpts(opts);
    var _purl = _beat != null ? preloadedSceneUrl(L, _beat) : null;
    if (_purl) { setStageSceneImage(_purl, L); if (modalImg) modalImg.src = _purl; }
    if (!SETTINGS.autoScene) {
      if (modalNote) modalNote.textContent = "Pre-loaded scene of " + L.name + " (offline item — auto-generate scenes is off).";
      return;
    }
    if (!opts.force && S.sceneCache[key]) {
      var cached = S.sceneCache[key];
      setStageSceneImage(cached, L);
      if (modalImg) modalImg.src = cached;
      if (modalNote) modalNote.textContent = "Preloaded scene of " + L.name + ".";
      if (!opts.noPreload) maybePreloadNext();
      return;
    }
    var R = aiRoot();
    if (!R.generateImage || typeof R.generateImage !== "function") {
      if (modalNote) modalNote.textContent = "Pre-loaded scene of " + L.name + " (offline item — AI scenes load on Perchance).";
      else setPreloadStatus("AI scenes load on Perchance — showing the pre-loaded offline scene of " + L.name + ".");
      if (!opts.noPreload) maybePreloadNext();
      return;
    }
    var prompt = scenePrompt(L, opts.suffix || "");
    var chk = safetyCheck(prompt);
    if (!chk.ok) { if (modalNote) modalNote.textContent = chk.message; return; }
    var regen = $("calRegenBtn"); if (regen) { regen.disabled = true; regen.textContent = "Painting..."; }
    if (modalNote) modalNote.innerHTML = '<span class="cal-spinner"></span>Auto-generating a scenic view of ' + esc(L.name) + "...";
    try {
      var url = await generateAiSceneDataUrl(L, opts.suffix || "");
      if (url) {
        S.sceneCache[key] = url;
        setStageSceneImage(url, L);
        if (modalImg) modalImg.src = url;
        if (modalNote) modalNote.textContent = "AI scene of " + L.name + " — ask for a change below, or use Regenerate.";
      } else if (modalNote) modalNote.textContent = "Showing the pre-loaded scene of " + L.name + " (AI scene unavailable right now).";
    } finally {
      if (regen) { regen.disabled = false; regen.textContent = "Regenerate scene"; }
      if (!opts.noPreload) maybePreloadNext();
    }
  }
  function regenerateScene() {
    var L = currentLandmark();
    if (!S.started && !S.party.length) L = LANDMARKS[0];
    paintOrGenerateScene(L, null, null, { force: true });
  }
  /* Questions regenerate images: the typed request becomes a scene-change suffix. */
  function regenFromQuestion() {
    var inp = $("calSceneAskInput"), out = $("calSceneAskOut");
    var q = inp ? inp.value.trim() : "";
    if (!out) return;
    if (!q) { out.textContent = "Describe the scene change first — e.g. “sunset over the Kanawha River, ferry crossing”. "; return; }
    var _R = aiRoot();
    if (!_R.generateImage || typeof _R.generateImage !== "function") { out.textContent = "AI scene questions load on Perchance — here the game shows its 69 pre-loaded offline scenes (no AI needed)."; paintSceneFor((!S.started && !S.party.length) ? LANDMARKS[0] : currentLandmark()); return; }
    var chk = safetyCheck(q);
    if (!chk.ok) { out.textContent = chk.message + " (Checked by the family-safe filter before anything was sent.)"; return; }
    if (!SETTINGS.autoScene) { out.textContent = "Turn on “Auto-generate scenes” above to regenerate images from questions."; return; }
    var L = (!S.started && !S.party.length) ? LANDMARKS[0] : currentLandmark();
    var suffix = "traveler-requested scene change: " + q;
    var key = landmarkIndexOf(L) + ":q:" + hashStr(q);
    paintOrGenerateScene(L, null, out, { suffix: suffix, cacheKey: key, noPreload: true });
  }
  function seededRand(seed) {
    var s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }
  function paintSceneFor(L) {
    var cvs = $("calStageCanvas"); if (!cvs) return;
    var purl = preloadedSceneUrl(L, 1);
    var bg0 = $("calStageBg");
    if (purl && bg0) {
      bg0.onerror = function () { bg0.onerror = null; bg0.classList.add("cal-hidden"); paintScene(cvs, L); S.sceneDataUrl = cvs.toDataURL("image/png"); cvs.classList.remove("cal-hidden"); };
      bg0.src = purl; bg0.classList.remove("cal-hidden"); cvs.classList.add("cal-hidden");
      S.sceneDataUrl = purl;
      return;
    }
    paintScene(cvs, L);
    S.sceneDataUrl = cvs.toDataURL("image/png");
    var bg = $("calStageBg"); if (bg) bg.classList.add("cal-hidden");
    cvs.classList.remove("cal-hidden");
  }
  function paintScene(cvs, L) {
    var ctx = cvs.getContext("2d"); if (!ctx) return;
    var W = cvs.width, H = cvs.height;
    var rndS = seededRand(1000 + L.miles * 7 + L.name.length * 131);
    var kind = L.kind;
    var sky = ctx.createLinearGradient(0, 0, 0, H * 0.7);
    if (L.paint === "graves") { sky.addColorStop(0, "#7e838a"); sky.addColorStop(1, "#c4c2b2"); }
    else if (kind === "desert") { sky.addColorStop(0, "#e8b26a"); sky.addColorStop(1, "#f6dfae"); }
    else if (kind === "mountains" || kind === "pass") { sky.addColorStop(0, "#8fb0cc"); sky.addColorStop(1, "#dfe9e2"); }
    else { sky.addColorStop(0, "#93b8d4"); sky.addColorStop(1, "#f3e2b3"); }
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // sun (not over the graves — overcast there)
    if (L.paint !== "graves") { ctx.fillStyle = "rgba(255,233,160,0.95)"; ctx.beginPath(); ctx.arc(W * 0.78, H * 0.2, Math.max(14, W * 0.028), 0, 7); ctx.fill(); }
    // far mountains
    function ridge(baseY, amp, color) {
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
      for (var x = 0; x <= W; x += 60) ctx.lineTo(x, baseY - rndS() * amp);
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    }
    if (L.paint === "kanawha") {
      // steep forested Kanawha gorge hills on both sides of the river bend
      ridge(H * 0.55, H * 0.2, "#728c66"); ridge(H * 0.63, H * 0.14, "#55704c");
    } else if (kind === "mountains" || kind === "pass" || kind === "desert" || L.paint === "boulder") {
      ridge(H * 0.52, H * 0.22, "#7d8aa0"); ridge(H * 0.62, H * 0.16, "#5f7263");
    } else if (kind === "rock" || kind === "fort" || kind === "town") {
      ridge(H * 0.58, H * 0.1, "#93a37c");
    }
    // ground
    var ground = ctx.createLinearGradient(0, H * 0.62, 0, H);
    if (kind === "desert") { ground.addColorStop(0, "#dcbd84"); ground.addColorStop(1, "#b98d4f"); }
    else { ground.addColorStop(0, "#9db877"); ground.addColorStop(1, "#63783f"); }
    ctx.fillStyle = ground; ctx.fillRect(0, H * 0.62, W, H * 0.38);
    // river (the Kanawha bend also winds through the valley town scene)
    if (kind === "river" || L.paint === "kanawha") {
      ctx.strokeStyle = "#6f9fc4"; ctx.lineWidth = 26; ctx.beginPath();
      ctx.moveTo(0, H * 0.78); ctx.bezierCurveTo(W * 0.3, H * 0.7, W * 0.55, H * 0.88, W, H * 0.76); ctx.stroke();
    }
    // Kanawha salt-furnace stacks with drifting smoke (valley town only)
    if (L.paint === "kanawha" && kind === "town") {
      ctx.fillStyle = "#7a6a55";
      for (var fi = 0; fi < 3; fi++) {
        var fx = W * (0.12 + fi * 0.09);
        ctx.fillRect(fx, H * 0.56, 9, H * 0.12);
        ctx.fillStyle = "rgba(235,235,225,0.55)";
        ctx.beginPath(); ctx.arc(fx + 8, H * 0.53, 9, 0, 7); ctx.arc(fx + 18, H * 0.5, 13, 0, 7); ctx.fill();
        ctx.fillStyle = "#7a6a55";
      }
    }
    // chimney rock / boulder
    if (L.paint === "chimney") {
      ctx.fillStyle = "#9a7a5c"; ctx.beginPath();
      ctx.moveTo(W * 0.44, H * 0.62); ctx.lineTo(W * 0.47, H * 0.22); ctx.lineTo(W * 0.5, H * 0.22); ctx.lineTo(W * 0.52, H * 0.62); ctx.closePath(); ctx.fill();
    }
    if (L.paint === "boulder") {
      ctx.fillStyle = "#8d8578"; ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.64, W * 0.14, H * 0.148, 0, 0, 7); ctx.fill();
    }
    // macabre trail graves: tilted weathered markers, a bare tree, prairie tufts
    if (L.paint === "graves") {
      ctx.strokeStyle = "#3c3428"; ctx.lineWidth = 7; ctx.lineCap = "round";
      var tx0 = W * 0.14, ty0 = H * 0.72;
      ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.lineTo(tx0 + 8, ty0 - H * 0.2);
      ctx.moveTo(tx0 + 8, ty0 - H * 0.14); ctx.lineTo(tx0 - 26, ty0 - H * 0.2);
      ctx.moveTo(tx0 + 8, ty0 - H * 0.17); ctx.lineTo(tx0 + 38, ty0 - H * 0.24);
      ctx.moveTo(tx0 + 3, ty0 - H * 0.1); ctx.lineTo(tx0 - 18, ty0 - H * 0.13); ctx.stroke();
      function stone(sx, sy, sw, sh, tilt) {
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(tilt);
        ctx.fillStyle = "#9d9d94"; ctx.strokeStyle = "#66665e"; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-sw / 2, 0); ctx.lineTo(-sw / 2, -sh + sw / 2);
        ctx.arc(0, -sh + sw / 2, sw / 2, Math.PI, 0);
        ctx.lineTo(sw / 2, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "rgba(70,70,62,0.8)"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, -sh + 14); ctx.lineTo(0, -sh + 34); ctx.moveTo(-8, -sh + 21); ctx.lineTo(8, -sh + 21); ctx.stroke();
        ctx.restore();
      }
      stone(W * 0.38, H * 0.74, 54, 92, -0.06); stone(W * 0.5, H * 0.76, 62, 108, 0.04);
      stone(W * 0.63, H * 0.74, 48, 84, 0.1); stone(W * 0.73, H * 0.77, 40, 68, -0.12);
      ctx.strokeStyle = "#55663c"; ctx.lineWidth = 2;
      for (var gi = 0; gi < 40; gi++) {
        var gx = rndS() * W, gy = H * (0.7 + rndS() * 0.24);
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 4, gy - 9); ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 11); ctx.stroke();
      }
    }
    // fort / town blocks
    if (kind === "fort" || kind === "town") {
      ctx.fillStyle = "#8a6a45";
      for (var i = 0; i < 5; i++) { var bx = W * (0.16 + i * 0.07), bw = 46 + rndS() * 20, bh = 26 + rndS() * 16; ctx.fillRect(bx, H * 0.66 - bh, bw, bh); }
      ctx.fillStyle = "#6e5232"; ctx.fillRect(W * 0.14, H * 0.6, 10, H * 0.12);
    }
    // pines on forest/mountain
    if (kind === "mountains" || kind === "pass" || L.name.indexOf("Truckee") === 0) {
      ctx.fillStyle = "#35543a";
      for (var j = 0; j < 26; j++) {
        var tx = rndS() * W, ty = H * (0.64 + rndS() * 0.2), th = 22 + rndS() * 30;
        ctx.beginPath(); ctx.moveTo(tx, ty - th); ctx.lineTo(tx - 9, ty); ctx.lineTo(tx + 9, ty); ctx.closePath(); ctx.fill();
      }
    }
    if (kind === "desert") {
      ctx.strokeStyle = "#5d7a3a"; ctx.lineWidth = 7;
      for (var k = 0; k < 5; k++) {
        var cx = W * (0.12 + k * 0.18), cy = H * 0.8;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 46); ctx.moveTo(cx, cy - 26); ctx.lineTo(cx - 16, cy - 36); ctx.moveTo(cx, cy - 30); ctx.lineTo(cx + 16, cy - 40); ctx.stroke();
      }
    }
    // wagon silhouette on the trail (not among the graves)
    if (L.paint !== "graves") {
    var wy = H * 0.8, wx = W * 0.44;
    ctx.strokeStyle = "#3a2a16"; ctx.fillStyle = "#e9ddc0"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(wx, wy, 22, Math.PI, 0); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(wx - 14, wy + 12, 9, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(wx + 16, wy + 12, 9, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wx - 22, wy + 12); ctx.lineTo(wx + 28, wy + 12); ctx.stroke();
    }
  }
  function setStageSceneImage(dataUrl, L) {
    var bg = $("calStageBg"), cvs = $("calStageCanvas");
    if (bg && dataUrl) { bg.src = dataUrl; bg.classList.remove("cal-hidden"); if (cvs) cvs.classList.add("cal-hidden"); }
    S.sceneDataUrl = dataUrl || "";
  }
  function saveScene() {
    var url = S.sceneDataUrl || "";
    var bg = $("calStageBg");
    if (!url && bg && bg.src) url = bg.src;
    if (!url) { paintSceneFor(currentLandmark()); url = S.sceneDataUrl; }
    if (!url) return;
    var a = document.createElement("a");
    a.href = url; a.download = "california-path-milestone.png"; a.click();
  }

  /* ---------------- AI Trail Scout ---------------- */
  function wagonContext() {
    var nx = nextLandmark();
    var lines = [
      "Date/day: " + dateStr() + " (day " + S.day + ")",
      "Location: near " + currentLandmark().name + ", " + Math.round(S.miles) + " of " + TOTAL_MILES + " miles; next is " + (nx ? nx.name + " in " + Math.round(nx.miles - S.miles) + " miles" : "California"),
      "Party: " + aliveParty().map(function (p) { return p.name + " health " + Math.round(p.health); }).join(", "),
      "Horses: " + aliveHorses().map(function (h) { return h.name + " health " + Math.round(h.health) + " wind " + Math.round(h.stamina); }).join(", "),
      "Food: " + Math.round(S.food) + " lb (" + foodDaysLeft() + " days at " + RATIONS[S.rations].label + " rations)",
      "Clothing sets: " + S.clothing + " for " + aliveParty().length + " people; medicine: " + S.medicine + "; supplies: " + S.supplies,
      "Spare parts: " + S.wheels + " wheels, " + S.axles + " axles, " + S.tongues + " tongues; money: " + money(S.money),
      "Pace: " + PACE[S.pace].label + "; weather: " + S.weather + "; role: " + (S.roleName || S.role)
    ];
    var recent = S.log.slice(-6).map(function (l) { return "Day " + l.day + ": " + l.msg.replace(/<[^>]+>/g, ""); });
    return lines.join("\n") + (recent.length ? "\nRecent trail log:\n" + recent.join("\n") : "");
  }
  function localAdvisor(question) {
    var bits = [];
    var fd = foodDaysLeft();
    var nx = nextLandmark();
    bits.push("Scout's read on your wagon:");
    if (currentLandmark().name.indexOf("Kanawha") === 0 || currentLandmark().name.indexOf("Point Pleasant") === 0) bits.push("You are in Kanawha country, just started. Cross the Kanawha, ferry the Ohio at Point Pleasant if the water allows, and aim for supplies at Cincinnati, then St. Louis and the main trail at Independence.");
    if (fd <= 3) bits.push("Your food lasts about " + fd + " days — that is dire. Hunt or forage today, buy at the next fort, and do not waste a crumb.");
    else if (fd < 10) bits.push("You have roughly " + fd + " days of food. Enough to reach " + (nx ? nx.name : "California") + " if nothing goes wrong — hunt when you can to stretch it.");
    else bits.push("Food looks sound: about " + fd + " days of it.");
    var st = avgStamina();
    if (!aliveHorses().length) bits.push("You have no horses! Trade for a team at the next fort if you can; a wagon without horses does not move.");
    else if (st < 30) bits.push("Your horses are blown — average wind " + st + ". Rest a day before you push on; tired horses die on this trail.");
    else if (st < 60) bits.push("Horse wind is middling (" + st + "). A rest day soon will pay for itself in miles.");
    else bits.push("The horses look fresh (wind " + st + "). This is a good stretch to travel.");
    if (S.wheels === 0 || S.axles === 0 || S.tongues === 0) bits.push("Missing spares: " + [S.wheels ? "" : "wheels", S.axles ? "" : "axles", S.tongues ? "" : "tongues"].filter(Boolean).join(", ") + ". A breakdown with no spare costs days and temper — buy at the next fort.");
    if (S.clothing < aliveParty().length) bits.push("Not everyone is properly clothed. Cold, rain and dust will bite harder — buy clothing at a fort.");
    if (aliveParty().some(function (p) { return p.alive && p.health < 55; })) bits.push("Someone in the party is in poor health. Medicine or a rest day, soon.");
    if (nx) bits.push("Next landmark: " + nx.name + ", about " + Math.round(nx.miles - S.miles) + " miles — roughly " + Math.max(1, Math.round((nx.miles - S.miles) / 16)) + " travel days if the weather behaves.");
    bits.push("TL;DR: " + (fd <= 3 ? "get food NOW — hunt, forage, or trade at the next fort." : st < 30 ? "rest the horses before another mile." : "travel steady, watch the food barrel, and keep the horses rested."));
    if (S.atRiverIdx != null) bits.push("You are at a river. In good weather, ford it; in rain, caulk the wagon or pay the ferry.");
    if (/rest|horse/i.test(question)) bits.push("On horses specifically: rest when wind drops under 35, never drive a lame horse on, and a team of four-plus pulls far better than a tired two.");
    if (/food|eat|hungry|ration/i.test(question)) bits.push("On food: meager rations stretch the barrel but sicken the party; generous rations keep everyone strong but burn through stores. Match rations to the miles ahead.");
    if (/money|buy|sell|trade|fort|store/i.test(question)) bits.push("On trading: forts deep in the mountains charge more — stock up cheap at Fort Kearny or Fort Laramie while you can, and sell surplus horses where the price is kind.");
    return bits.join(" ");
  }
  async function askScoutWith(question, extraContext) {
    var out = $("calScoutOut"); if (!out) return;
    var chk = safetyCheck(question);
    if (!chk.ok) { out.textContent = chk.message + " (Checked by the family-safe filter before anything was sent.)"; return; }
    var btn = $("calScoutBtn"); if (btn) btn.disabled = true;
    out.innerHTML = '<span class="cal-spinner"></span>Scout is studying your wagon...';
    var ctx = wagonContext();
    var instruction =
      "You are a seasoned California Trail scout in 1849 advising emigrants. Be practical, warm and brief (under 160 words). End with a single-line \"TL;DR:\" summary. Keep it family-friendly. Ground every claim in the wagon state below; if the question is about trail history, answer from general knowledge of the 1840s emigrant trail.\n" +
      "<WAGON>\n" + ctx + (extraContext ? "\n" + extraContext : "") + "\n</WAGON>\n" +
      "Question: " + question + "\nTASK: Answer the question using the wagon state above.";
    var R = aiRoot();
    if (R.generateText && typeof R.generateText === "function") {
      try {
        var streamed = "";
        var result = await R.generateText({
          instruction: instruction,
          onChunk: function (d) { streamed = d.fullTextSoFar; out.textContent = streamed; }
        });
        out.textContent = (result && result.text ? result.text : streamed) || localAdvisor(question);
        if (btn) btn.disabled = false;
        return;
      } catch (e) {
        if (window.console) console.warn("generateText unavailable, using local scout", e);
      }
    }
    // Graceful fallback (GitHub Pages / plugin absent)
    await new Promise(function (r) { setTimeout(r, 450); });
    out.textContent = localAdvisor(question) + (extraContext ? "" : "");
    if (btn) btn.disabled = false;
  }
  function askScout(preset) {
    var q = typeof preset === "string" && preset ? preset : (($("calScoutInput") || {}).value || "").trim();
    if (!q) { var o = $("calScoutOut"); if (o) o.textContent = "Ask the Scout a question first — about resting horses, food, rivers, or what to do next."; return; }
    askScoutWith(q, "");
  }
  function askScoutAboutWiki() {
    if (!S.lastWiki) return;
    var w = S.lastWiki;
    var extra = "Wikipedia article \"" + w.title + "\" excerpt (factual background): " + w.extract;
    askScoutWith("Explain this trail topic helpfully for our journey, using the Wikipedia excerpt in the wagon context: " + w.question, extra);
    var o = $("calScoutOut"); if (o) o.scrollIntoView({ behavior: "smooth" });
  }

  /* ---------------- Wikipedia panel ---------------- */
  function wikiTopic(q) {
    var inp = $("calWikiInput"); if (inp) inp.value = q;
    askWiki();
  }
  /* Real-AI layer for Wikipedia results, each part behind a user toggle:
     aiSearch = grounded AI answer from the excerpt; aiImages = AI illustration. */
  async function fillWikiAi(w) {
    var wrap = $("calWikiAiWrap"), img = $("calWikiAiImg"), note = $("calWikiAiNote");
    var R = aiRoot();
    try {
      if (SETTINGS.aiSearch && wrap) {
        if (!R.generateText || typeof R.generateText !== "function") {
          wrap.innerHTML = "<b>AI answer:</b> AI answers load on Perchance — showing the Wikipedia excerpt above.";
        } else if (!safetyCheck(w.extract.slice(0, 2000)).ok) {
          wrap.innerHTML = "<b>AI answer:</b> Skipped by the family-safe filter.";
        } else {
          wrap.innerHTML = '<span class="cal-spinner"></span><b>AI answer:</b> reading the article...';
          var instruction =
            "You are a helpful California Trail historian. Answer the reader's question in under 120 words, grounded ONLY in the Wikipedia excerpt below, and end with a single-line \"TL;DR:\" summary. Be accurate and family-friendly; if the excerpt does not answer it, say what it does cover.\n" +
            "<EXCERPT title=\"" + w.title + "\">\n" + w.extract.slice(0, 2200) + "\n</EXCERPT>\n" +
            "Reader question: " + w.question + "\nTASK: Answer using the excerpt.";
          var streamed = "";
          var res = await R.generateText({
            instruction: instruction,
            onChunk: function (d) { streamed = d.fullTextSoFar; wrap.textContent = ""; wrap.appendChild(document.createTextNode("")); wrap.innerHTML = "<b>AI answer:</b> " + esc(streamed); }
          });
          wrap.innerHTML = "<b>AI answer:</b> " + esc((res && res.text ? res.text : streamed) || "No answer generated.");
        }
      }
      if (SETTINGS.autoScene && SETTINGS.aiImages && img) {
        if (!R.generateImage || typeof R.generateImage !== "function") {
          var _match = null;
          for (var _li = 0; _li < LANDMARKS.length; _li++) { var _nm = LANDMARKS[_li].name.split(" — ")[0].toLowerCase(); if (_nm.length > 3 && (String(w.title || "").toLowerCase().indexOf(_nm) > -1 || String(w.question || "").toLowerCase().indexOf(_nm) > -1)) { _match = LANDMARKS[_li]; break; } }
          var _purl = _match ? preloadedSceneUrl(_match, 1) : null;
          if (_purl) { img.src = _purl; img.classList.remove("cal-hidden"); if (note) note.textContent = "Pre-loaded offline scene of " + _match.name + " — AI illustrations load on Perchance."; }
          else if (note) note.textContent = "AI illustrations load on Perchance — the excerpt and picture above carry this stop.";
        } else {
          if (note) note.innerHTML = '<span class="cal-spinner"></span>Painting an AI illustration of ' + esc(w.title) + " (about 20 seconds)...";
          var prompt = "Scenic educational illustration of " + w.title + " in 1849, connected to the California Trail emigrant journey (" + w.question + "), frontier landscape, oil painting, rich colour, no people, no faces, no text, no watermark, no modern objects";
          if (safetyCheck(prompt).ok && safetyCheck(w.question).ok) {
            var ires = await Promise.race([
              R.generateImage({ prompt: prompt, resolution: "768x512", negativePrompt: "people, faces, text, watermark, modern objects, gore" }),
              new Promise(function (res) { setTimeout(function () { res(null); }, 120000); })
            ]);
            var iurl = ires && ires.dataUrl ? ires.dataUrl : String(ires || "");
            if (iurl && iurl.indexOf("data:") === 0) {
              img.src = iurl; img.classList.remove("cal-hidden");
              if (note) note.textContent = "AI illustration of " + w.title + " (generated from your question).";
            } else if (note) note.textContent = "";
          } else if (note) note.textContent = "Illustration skipped by the family-safe filter.";
        }
      }
    } catch (e) {
      if (window.console) console.warn("Wiki AI layer failed", e);
      if (wrap && SETTINGS.aiSearch) wrap.innerHTML = "<b>AI answer:</b> unavailable right now — the Wikipedia excerpt above still applies.";
      if (note) note.textContent = "";
    }
  }
  async function askWiki() {
    var out = $("calWikiOut"); var inp = $("calWikiInput");
    var q = inp ? inp.value.trim() : "";
    if (!q) { out.textContent = "Type a landmark, river, fort or trail topic to look up."; return; }
    var chk = safetyCheck(q);
    if (!chk.ok) { out.textContent = chk.message; return; }
    out.innerHTML = '<span class="cal-spinner"></span>Searching Wikipedia for "' + esc(q) + '"...';
    $("calWikiFollowWrap").classList.add("cal-hidden");
    try {
      var searchUrl = "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=" + encodeURIComponent(q) +
        "&format=json&origin=*&srlimit=5";
      var sr = await fetch(searchUrl).then(function (r) { return r.json(); });
      var hits = (sr && sr.query && sr.query.search) || [];
      if (!hits.length) {
        // retry with trail context
        var sr2 = await fetch("https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=" + encodeURIComponent(q + " California Trail emigrant") + "&format=json&origin=*&srlimit=5").then(function (r) { return r.json(); });
        hits = (sr2 && sr2.query && sr2.query.search) || [];
      }
      if (!hits.length) { out.textContent = "No Wikipedia article found for that. Try a landmark name like Chimney Rock or South Pass."; return; }
      var hit = hits.filter(function (h) { return !/disambiguation/i.test(h.title); })[0] || hits[0];
      var title = hit.title;
      var sum = await fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(title), { headers: { "Accept": "application/json" } }).then(function (r) { return r.json(); });
      var extract = (sum && sum.extract) || hit.snippet.replace(/<[^>]+>/g, "");
      var url = (sum && sum.content_urls && sum.content_urls.desktop && sum.content_urls.desktop.page) || ("https://en.wikipedia.org/wiki/" + encodeURIComponent(title));
      var thumb = sum && sum.thumbnail && sum.thumbnail.source ? sum.thumbnail.source : "";
      S.lastWiki = { title: title, extract: extract, url: url, question: q };
      out.innerHTML = (thumb ? '<img class="cal-wiki-thumb" src="' + esc(thumb) + '" alt="">' : "") +
        "<b>" + esc(title) + "</b> " + (hits.length > 1 ? "<span class='cal-small'>(top result of " + hits.length + ")</span>" : "") +
        "<p>" + esc(extract.slice(0, 1100)) + (extract.length > 1100 ? "..." : "") + "</p>" +
        '<div class="cal-output" id="calWikiAiWrap"></div>' +
        '<img class="cal-scene cal-hidden" id="calWikiAiImg" alt="AI illustration">' +
        '<p class="cal-note" id="calWikiAiNote"></p>' +
        '<p><a href="' + esc(url) + '" target="_blank" rel="noopener">Read on Wikipedia</a></p>';
      $("calWikiFollowWrap").classList.remove("cal-hidden");
      await fillWikiAi(S.lastWiki);
    } catch (e) {
      out.textContent = "Wikipedia lookup failed (network?). You can still ask the Scout about the topic.";
      if (window.console) console.warn(e);
    }
  }

  /* ---------------- Save / load ---------------- */
  function saveGame() {
    try {
      var copy = JSON.parse(JSON.stringify(S));
      delete copy._modalButtons; delete copy.pendingEvent; delete copy.pendingEgg; delete copy.sceneGenerating; delete copy.sceneCache; delete copy._cutscene; delete copy._preloading;
      copy.pendingEvent = null; copy.pendingEgg = null;
      localStorage.setItem(SAVE_KEY, JSON.stringify(copy));
      log("Journey saved on this device.", "good");
    } catch (e) { if (window.console) console.warn(e); }
  }
  function loadSave() {
    var msg = $("calSetupMsg");
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) { if (msg) msg.textContent = "No saved journey found on this device yet."; return false; }
      var data = JSON.parse(raw);
      if (!data || !data.party || !data.started) { if (msg) msg.textContent = "That save looks incomplete. Starting fresh is safest."; return false; }
      var keepScene = S.sceneDataUrl;
      S = Object.assign(freshState(), data);
      S.pendingEvent = null; S.pendingEgg = null; S.sceneGenerating = false;
      if (!S.eggs) S.eggs = [];
      if (keepScene) S.sceneDataUrl = keepScene;
      $("calSetupPanel").classList.add("cal-hidden");
      $("calShopPanel").classList.add("cal-hidden");
      var grid = $("calMainGrid"); grid.hidden = false;
      if ($("calPaceSel")) $("calPaceSel").value = S.pace;
      if ($("calRationSel")) $("calRationSel").value = S.rations;
      closeModal();
      renderAll();
      paintSceneFor(currentLandmark());
      log("Saved journey restored. Day " + S.day + ", near " + currentLandmark().name + ".", "good");
      return true;
    } catch (e) { if (msg) msg.textContent = "Could not load the saved journey."; return false; }
  }
  function confirmRestart() {
    showModal({
      title: "Start over?",
      html: "<p>Your current journey will be abandoned (a saved copy on this device, if any, is kept until you save again).</p>",
      buttons: [
        { label: "Yes, start over", cls: "primary", action: "doRestart" },
        { label: "Keep traveling", action: "closeModal" }
      ]
    });
  }
  function doRestart() {
    closeModal();
    S = freshState();
    var grid = $("calMainGrid"); if (grid) grid.hidden = true;
    $("calShopPanel").classList.add("cal-hidden");
    $("calSetupPanel").classList.remove("cal-hidden");
    renderRoles(); renderProgress(); renderStatus();
    var bg = $("calStageBg"); if (bg) bg.classList.add("cal-hidden");
    paintSceneFor(LANDMARKS[0]);
    ["calScoutOut", "calWikiOut", "calSetupMsg"].forEach(function (id) { var e = $(id); if (e) e.innerHTML = ""; });
    if ($("calWikiFollowWrap")) $("calWikiFollowWrap").classList.add("cal-hidden");
  }

  /* ---------------- Game audio: preloaded track, both tracks capped at 5% volume, mute pill ---------------- */
  var MUSIC_KEY = "california-path-music-muted-v1";
  var musicMuted = false;
  try { musicMuted = localStorage.getItem(MUSIC_KEY) === "1"; } catch (e) {}
  function updateMusicBtn() {
    var btn = $("calMusicBtn"); if (!btn) return;
    btn.classList.toggle("cal-music-muted", musicMuted);
    btn.setAttribute("aria-pressed", musicMuted ? "true" : "false");
    btn.setAttribute("aria-label", musicMuted ? "Unmute music" : "Mute music");
    btn.title = (musicMuted ? "Unmute music" : "Mute music") + " (main music at 5% volume)";
    btn.innerHTML = (musicMuted
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><line x1="16" y1="9" x2="22" y2="15"/><line x1="22" y1="9" x2="16" y2="15"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.6 5.4a9 9 0 0 1 0 13.2"/></svg>') +
      '<span class="cal-music-label">' + (musicMuted ? "Music off" : "Music on") + "</span>";
  }
  function startMusic() {
    var a = $("calMusic");
    if (!a || musicMuted || cutsceneOn || !a.paused) return;
    try { var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  /* Cutscene music: the short copper-canyon-quest.mp3 (about a minute) played
     whole on a loop at 5% volume while a milestone cutscene is open, ducking
     the main track. No segment cutting. */
  var cutsceneOn = false;
  function startCutsceneMusic() {
    var a = $("calCutsceneMusic"); if (!a) return;
    cutsceneOn = true;
    var main = $("calMusic"); if (main) main.pause();
    a.volume = 0.05; a.muted = musicMuted;
    try { var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  function ensureCutsceneMusic() {
    var a = $("calCutsceneMusic"); if (!a) return;
    if (!cutsceneOn) { startCutsceneMusic(); return; }
    if (a.paused) {
      a.volume = 0.05; a.muted = musicMuted;
      try { var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    }
  }
  function stopCutsceneMusic() {
    var a = $("calCutsceneMusic");
    if (a && !a.paused) a.pause();
    if (cutsceneOn) {
      cutsceneOn = false;
      var main = $("calMusic");
      if (main && !musicMuted) startMusic();
    }
  }
  function toggleMusic() {
    musicMuted = !musicMuted;
    try { localStorage.setItem(MUSIC_KEY, musicMuted ? "1" : "0"); } catch (e) {}
    var a = $("calMusic");
    if (a) { a.muted = musicMuted; if (!musicMuted) startMusic(); }
    var ca = $("calCutsceneMusic");
    if (ca) ca.muted = musicMuted;
    updateMusicBtn();
  }
  function initMusic() {
    var a = $("calMusic"); if (!a) return;
    a.src = (window.CAL_ASSET_BASE || "") + "src/music/sunlight-at-the-outpost.mp3";
    a.loop = true;
    a.volume = 0.05;
    a.muted = musicMuted;
    a.preload = "auto";
    try { a.load(); } catch (e) {}
    var ca = $("calCutsceneMusic");
    if (ca) {
      ca.src = (window.CAL_ASSET_BASE || "") + "src/music/copper-canyon-quest.mp3";
      ca.loop = true;
      ca.volume = 0.05;
      ca.muted = musicMuted;
      ca.preload = "auto";
      try { ca.load(); } catch (e) {}
    }
    updateMusicBtn();
    startMusic(); // rejected before the first user gesture (autoplay rules); listeners retry below
    var kick = function () { startMusic(); };
    document.addEventListener("pointerdown", kick);
    document.addEventListener("keydown", kick);
  }

  /* ---------------- Fullscreen expand button (top-right) ---------------- */
  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function updateFullscreenBtn() {
    var btn = $("calFullscreenBtn"); if (!btn) return;
    var on = isFullscreen() || document.body.classList.contains("cal-fs-fallback");
    btn.classList.toggle("cal-fs-active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.setAttribute("aria-label", on ? "Exit full screen" : "Expand to full screen");
    btn.title = on ? "Exit full screen" : "Expand to full screen";
    btn.innerHTML = (on
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>') +
      '<span class="cal-fs-label">' + (on ? "Exit fullscreen" : "Fullscreen") + "</span>";
  }
  function exitFallbackFullscreen() {
    document.body.classList.remove("cal-fs-fallback");
    var r = $("cal-root"); if (r) r.classList.remove("cal-fs-fallback");
    updateFullscreenBtn();
  }
  function toggleFullscreen() {
    if (isFullscreen()) {
      try { var p = document.exitFullscreen(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      return;
    }
    if (document.body.classList.contains("cal-fs-fallback")) { exitFallbackFullscreen(); return; }
    function fallback() {
      document.body.classList.add("cal-fs-fallback");
      var r = $("cal-root"); if (r) r.classList.add("cal-fs-fallback");
      updateFullscreenBtn();
    }
    var target = document.documentElement;
    var req = target.requestFullscreen || target.webkitRequestFullscreen;
    if (!req || (!document.fullscreenEnabled && !document.webkitFullscreenEnabled)) { fallback(); return; }
    try {
      var res = req.call(target);
      if (res && res.catch) res.catch(fallback);
    } catch (e) { fallback(); }
  }

  /* ---------------- Init ---------------- */
  function init() {
    renderRoles();
    applySettingsUI();
    var paceSel = $("calPaceSel");
    if (paceSel) paceSel.onchange = function () { S.pace = this.value; renderStatus(); };
    var rationSel = $("calRationSel");
    if (rationSel) rationSel.onchange = function () { S.rations = this.value; renderStatus(); };
    var foot = $("calFooter");
    if (foot) foot.textContent = "California Path v" + VERSION + " · Horses, not oxen · AI questions are checked by the family-safe filter before sending.";
    paintSceneFor(LANDMARKS[0]);
    preloadSceneItems();
    renderProgress();
    // Enter key in wiki/scout fields
    var wi = $("calWikiInput"); if (wi) wi.addEventListener("keydown", function (e) { if (e.key === "Enter") askWiki(); });
    var si = $("calScoutInput"); if (si) si.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) askScout(); });
    document.addEventListener("fullscreenchange", updateFullscreenBtn);
    document.addEventListener("webkitfullscreenchange", updateFullscreenBtn);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("cal-fs-fallback")) exitFallbackFullscreen(); });
    updateFullscreenBtn();
    initMusic();
    if (window.console) console.log("California Path " + VERSION + " ready. AI text: " + typeof (aiRoot().generateText) + ", AI image: " + typeof (aiRoot().generateImage));
  }

  var CalGame = {
    init: init,
    // setup/shop
    roleChanged: function () { /* money is applied in toShop */ },
    toShop: toShop, backToSetup: backToSetup, beginJourney: beginJourney,
    buyItem: buyItem, sellItem: sellItem, stageBuy: buyItem, stageSell: sellItem, checkoutCart: checkoutCart, clearCart: clearCart, buyPreset: buyPreset, previewPreset: previewPreset, closeShop: closeShop, openFortShop: openFortShop,
    // trail
    setPace: function (v) { S.pace = v; renderStatus(); },
    setRations: function (v) { S.rations = v; renderStatus(); },
    travelDay: travelDay, restDay: restDay, treatSick: treatSick,
    huntGame: huntGame, forage: forage, craftAmmo: craftAmmo, huntFinish: finishHunt, plaqueGenScene: plaqueGenScene,
    _huntState: function () { return huntState ? { shots: huntState.shots, hits: huntState.hits, totalLbs: huntState.totalLbs, bag: huntState.bag, lootDrops: huntState.lootDrops, lootPieces: huntState.lootPieces, alive: huntState.animals.filter(function (a) { return !a.dead; }).length } : null; },
    _lootState: function () { return { loot: ensureLoot(), last: lootLastRoll, canCraft: canCraftAmmo() }; },
    openRiverModal: openRiverModal, riverChoice: riverChoice,
    eventChoice: eventChoice, modalAction: modalAction, closeModal: closeModal,
    modalTrade: function () { closeModal(); openFortShop(); },
    modalRegenScene: function () {
      var cs = S._cutscene; var L = cs ? LANDMARKS[cs.idx] : currentLandmark();
      var step = cs ? cs.step : 0;
      paintOrGenerateScene(L, $("calModalScene"), $("calModalSceneNote"), { suffix: BEAT_SUFFIXES[step] || "", cacheKey: (cs ? cs.idx : landmarkIndexOf(L)) + ":beat" + step, force: true });
    },
    cutsceneNext: cutsceneNext,
    openGraves: openGraves, showGrave: showGrave, graveFlowers: graveFlowers,
    openPlaques: openPlaques, showPlaque: showPlaqueByIndex,
    openEggs: openEggs, showEgg: showEggByIndex, eggChoice: eggChoice,
    _debugEgg: function () {
      if (!S.eggs) S.eggs = [];
      S.pendingEgg = null;
      for (var i = 0; i < OREGON_EGGS.length; i++) {
        var e = OREGON_EGGS[i];
        if (!S.eggs.some(function (x) { return x.id === e.id; })) { S.miles = Math.max(S.miles, e.miles); break; }
      }
      return maybeEgg();
    }, _oregonEggs: OREGON_EGGS,
    _debugPlaque: function () { S.nextPlaqueAt = 0; return maybePlaque(); }, _plaquesData: PLAQUES,
    _discoverGrave: function () { return discoverGrave(); }, _graveFamilies: GRAVE_FAMILIES,
    setSetting: setSetting, regenFromQuestion: regenFromQuestion,
    _settings: function () { return SETTINGS; },
    // ai / wiki / scenes
    askScout: askScout, askWiki: askWiki, wikiTopic: wikiTopic, askScoutAboutWiki: askScoutAboutWiki,
    regenerateScene: regenerateScene, saveScene: saveScene,
    // save
    saveGame: saveGame, loadSave: loadSave, confirmRestart: confirmRestart, doRestart: doRestart,
    toggleFullscreen: toggleFullscreen, toggleMusic: toggleMusic,
    _cutsceneMusicState: function () { var ca = $("calCutsceneMusic"); return { on: cutsceneOn, volume: ca ? ca.volume : null, loop: ca ? ca.loop : null }; },
    // test/debug hooks (used by automated playtest in page_eval)
    _state: function () { return S; },
    _landmarks: LANDMARKS, _items: ITEMS, _roles: ROLES,
    _paintSceneFor: paintSceneFor, _generateScene: function () { return paintOrGenerateScene(currentLandmark()); }
    , _preloadedSceneUrl: preloadedSceneUrl, _sceneSlugs: SCENE_SLUGS, _preloadSceneItems: preloadSceneItems
  };
  window.CalGame = CalGame;
})();
