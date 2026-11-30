'use strict';
// GEO (division, district and river geometry) comes from geo.js
const $ = id => document.getElementById(id);
const TICK_MS = 350;
const TICKS_PER_DAY = 8;
const STRIKE_RADIUS = 10;  // grid cells hit by an airstrike
const MISSILE_RADIUS = 7;  // grid cells turned neutral by a missile
const BD_AREA_KM2 = 147570;
const BD_VILLAGES = 70000;
const CELLS_PER_VILLAGE = 4;

const canvas = $('map');
const ctx = canvas.getContext('2d');
const spark = $('spark');
const sctx = spark.getContext('2d');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const NAMES = {
  en: ['You', 'Crimson', 'Amber', 'Violet', 'Azure', 'Copper', 'Rose'],
  bn: ['আপনি', 'রক্তিম', 'সোনালি', 'বেগুনি', 'নীল', 'তামাটে', 'গোলাপি'],
};
const names = NAMES.en.slice(); // display names; swapped in place when the language changes
const colors = ['#4fe3b0', '#e2534f', '#f0b44c', '#a98bf5', '#4f9cf0', '#c9875a', '#f07ab4'];
const neutralShades = ['#a9bf8c', '#9fb784', '#b3c695', '#98b07f', '#a4bb88'];

function shadeRGB(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.round(Math.min(255, Math.max(0, amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return [f(n >> 16), f(n >> 8 & 255), f(n & 255)];
}
const neutralRGB = neutralShades.map(c => shadeRGB(c, 0));
const ownRGB = colors.map(c => [shadeRGB(c, 0), shadeRGB(c, -.1), shadeRGB(c, .08)]);
const frontRGB = colors.map((c, i) => i ? shadeRGB(c, .55) : [225, 255, 242]);

const DIFFS = {
  easy:   {label: 'Easy',   cd: [10, 8], ratio: .22, cityP: .03, fortP: 0,  boost: .6,  start: 320, milP: .03, actP: .01, pboost: 1.4,  grace: 40, gang: 1, aiStart: 120, cheap: .8, hitP: .35},
  normal: {label: 'Normal', cd: [4, 5], ratio: .45, cityP: .06, fortP: .04, boost: 1,   start: 180, milP: .15, actP: .06, pboost: 1.1, grace: 10, gang: 2},
  hard:   {label: 'Hard',   cd: [2, 4], ratio: .55, cityP: .1,  fortP: .1,  boost: 1.2, start: 160, milP: .3,  actP: .12, pboost: 1,   grace: 5,  gang: 6},
};

const BRANCHES = [['army', 'Army'], ['navy', 'Navy'], ['air', 'Air'], ['missile', 'Missiles']];
const UNITS = {
  infantry: {branch: 'army', name: 'Infantry', cost: 30, time: 4, desc: '+40 troops, plus 1 per 5 villages you hold'},
  tank: {branch: 'army', name: 'Tank', cost: 110, time: 12, desc: 'Land attacks cost 8% less each (max 40%)'},
  gunboat: {branch: 'navy', name: 'Gunboat', cost: 90, time: 10, desc: 'Unlocks naval landings on river & coastal villages; each cuts landing cost'},
  frigate: {branch: 'navy', name: 'Frigate', cost: 150, time: 16, desc: '+8 defense each on your river & coastal villages (max 5)'},
  fighter: {branch: 'air', name: 'Fighter', cost: 140, time: 14, desc: '12% chance each to halve an enemy attack on you (max 60%)'},
  bomber: {branch: 'air', name: 'Bomber', cost: 180, time: 20, desc: 'Unlocks airstrikes on enemy areas; each shortens the reload'},
  missile: {branch: 'missile', name: 'Missile', cost: 120, time: 8, desc: 'One-shot: turns enemy villages in a wide area neutral and kills 60+ troops'},
  launcher: {branch: 'missile', name: 'Anti-missile', cost: 160, time: 14, desc: 'Each launcher has a 25% chance to shoot down an enemy missile (max 75%)'},
};
const MAX_FRONTS = 5;  // your fronts at once, manual and automatic together
const QUEUE_MAX = 50;  // units waiting per branch (army, navy, air, missiles)
// Unit icons: game-icons.net (CC BY 3.0) by Skoll, Lorc, Delapouite and Cathelineau.
const GI = {
"infantry": "M256 74.246c-87.892 0-159.154 61.235-159.154 136.786 0 33.817 88.216 54.075 171.766 54.075 75.156 0 146.49-16.393 146.49-54.075.05-70.7-71.208-136.786-159.1-136.786zm172.12 107.03a124.91 124.91 0 0 1 3.657 29.703c0 17.66-9.82 41.857-56.59 56.984-27.346 8.84-65.194 13.715-106.565 13.715-44.06 0-88.442-5.467-121.782-15.005-18.7-5.34-33.6-11.843-44.383-19.333-10.14-7.044-22.224-19.075-22.224-36.363a135.414 135.414 0 0 1 3.263-29.59C50.74 195.395 31 213.275 31 232.797c0 44.216 100.776 80.07 225 80.07 124.226 0 225-35.812 225-80.07 0-19.605-19.894-37.59-52.88-51.52zM118.613 313.46c20.176 64.746 73.618 111.165 136.213 111.165 62.336 0 115.675-46.066 136.006-110.46a416.83 416.83 0 0 1-19.096 4.384c-20.145 52.662-64.963 89.42-116.91 89.42-52.133 0-97.1-37.016-117.11-90.002a413.867 413.867 0 0 1-19.103-4.508z",
"tank": "M213.3 91.24l-67.2 24.26v65.7l67.2-24.2zm250.4 8.7L279.4 154.8h-1.3c0 1 0 3.3 1.2 6.3 1.2 3.4 3.5 7.1 6 9.5 2.1 2.1 3.9 2.8 5.2 3.1L470.7 120zm-232 16.86v53l-48.2 17.4-11.4 24.7h178.3l-8.1-33.8-49.6 14.7h-1.4c-7.9 0-14.5-3.9-19.3-8.6-4.8-4.7-8.4-10.5-10.6-16.6-2.3-6-3.5-12.4-1.3-19.1 1.9-6.2 8.6-11.6 15.9-12.5l52.4-15.6-1-3.6zm-136.33 114l-10.71 38h92.64l-5.4 57.1h168l-5.3-57.1h83.8l-10.6-38zm-46.56 56.9l-25.83 76.2H149.3l7.1-76.2zm306.69 0l7.1 76.2H489l-26-76.2zm-184.3 57.1l3 38.1h162.3l2.9-38.1zM61 382.8l10.79 38h86.31l-3-38zm294.6 0l-2.9 38h86.2l10.7-38z",
"gunboat": "M157.936 170.44c34.704 30.84 60.676 41.057 64.574 66.86-44.922-28.557-74.454-35.404-120.55-24.94 34.698 15.008 61.532 39.41 61.128 67.585C122.04 252.54 81.49 244.095 33.49 259.37c47.32 15.773 60.156 31.302 45.78 65.935l19.033 7.142-3.033 8.084c38.96-3.31 88.642-9.652 139.994-17.178L200.8 277.4 190 263h84.492l71.46 42.875c2.615-.438 5.27-.877 7.86-1.314-64.466-85.384-102.083-116.213-195.876-134.12zM226 281l33.918 45.223 66.492-11.082L269.508 281H226zm243.992 21.143c-45.566 8.635-116.498 21.22-190.61 32.75-69.577 10.823-139.832 20.412-191.093 24.244l-8.9 23.722L116.815 439H352c26 0 61.605-29.436 88.896-64.525 13.646-17.545 25.395-36.16 33.604-52.096l.234-.468c-77.016 62.68-213.816 84.28-355.404 84.28v-18c144.212 0 281.44-25.07 350.662-86.05zM18 306.088v41.48a79.124 79.124 0 0 1 3.49-6.144c7.413-11.725 18.567-21.03 33.217-23.717-13.384-4.862-25.65-8.858-36.707-11.62zm38.297 29.822c-8.354 2-14.408 6.934-19.592 15.133-5.605 8.866-9.643 21.322-12.275 35.016-4.567 23.75-5.04 49.47-5.996 68.94h8.09l23.85-46.05 24.753-65.973-18.83-7.067zM71.6 403.623l-4.748 12.654L55.084 439h40.1L71.6 403.623zM45.762 457l-8.287 16H18v21h476v-37H45.762z",
"frigate": "M247 32v23h-23v18h23v22h-39v18h39v22h-46.027l-2.54 10.154-18.408-9.205-8.05 16.102 21.988 10.994-10.578 42.312-25.592 13.96 23.691 110.564c-49.074 3.341-98.15 8.946-145.6 16.453l2.813 17.777a1639.075 1639.075 0 0 1 121.096-14.529l-.078.31c112.547 28.156 190.551 43.088 306.816-8.958l-7.355-16.43a485.085 485.085 0 0 1-26.844 11.092c-32.405-4.352-66.372-7.09-101.246-8.381l23.121-107.899-25.592-13.959-10.578-42.312 21.988-10.994-8.05-16.102-18.409 9.205L311.027 135H265v-22h39V95h-39V73h23V55h-23V32h-18zm-31.973 121h81.946l10.16 40.639L256 165.748l-51.133 27.89L215.027 153zM256 186.252v140.346c-5.41.103-10.833.238-16.262.402h-40.46l-21.071-98.316L256 186.252zM224 208a16 16 0 0 0-16 16 16 16 0 0 0 16 16 16 16 0 0 0 16-16 16 16 0 0 0-16-16zm68.17 0a16 16 0 0 1 16 16 16 16 0 0 1-16 16 16 16 0 0 1-16-16 16 16 0 0 1 16-16zm-50.92 137h82.404c22.502.709 44.618 2.01 66.149 3.96-58.924 14.561-109.381 9.793-169.532-3.194A1523.33 1523.33 0 0 1 241.25 345zm-132.865 29.363c-7.943-.023-15.667.234-23.084.842l1.469 17.941c54.39-4.455 133.014 12.49 189.199 17.202 55.64 4.665 109.966-1.684 168.654-13.512l-3.557-17.645c-57.8 11.65-110.279 17.692-163.591 13.221-47.153-3.954-113.49-17.885-169.09-18.049zm20.22 35.285c-12.198-.079-25.387.615-38.517 1.873-26.26 2.518-51.6 7.157-67.865 14.26l7.203 16.496c12.302-5.372 37.244-10.427 62.38-12.838 25.138-2.41 51.157-2.311 65.846.625 32.956 6.589 91.409 16.938 138.62 15.444l-.569-17.99c-44.053 1.394-102.073-8.619-134.523-15.106-9.17-1.833-20.376-2.684-32.575-2.764z",
"fighter": "M461.5 31.85c-5 1.2-10.4 3.4-16.4 6.4-12 6-26.7 15.3-42.1 26.1-26.7 18.7-55.5 41.75-75 59.95l39.8 19.9 19.9 39.8c18.2-19.5 41.2-48.3 59.9-75 10.8-15.35 20.1-30.05 26.2-42.15 3-6 5.2-11.3 6.3-16.3 1.2-5 1.9-10.9-2.9-15.7-4.8-4.56-10-4.25-15.7-3zm-14.8 33.4c4.9 4.71 5.6 12.1 3.8 18.7-1.8 6.6-6.1 13.3-12.9 20.15l-42.2 42.2-29.6-29.7L408 74.45c6.8-6.8 13.5-11.06 20.1-12.9 6.1-1.71 14.3-.44 18.6 3.7zM183.2 109.5l-21.3 21.2 45.6 5v-26.2zm129.9 25.2l-43.5 21.8-153 200.1 13.7 13.8 97.5-97.5 11.3 11.3c-32.5 32.5-65 65.1-97.5 97.6l13.8 13.6 200.1-153 21.8-43.5-21.4-42.8zm-256.59.4l7.4 22.2 120.99 83.5 64.5-84.3zm38.1 62.8l-13.1 13.2 24.39 24.3 17.6-17.5zm260.89 64.7l-84.3 64.5 83.5 121 22.2 7.3zm-190.9 4.8l-110.99 9.1-22.6 22.6 82.39 35.4zm212.1 41.2l4.6 41.5 17.1-17.2v-24.3zm-132.1 38.8l-67 51.2 35.3 82.4 22.6-22.6zm-138.7 21.2l-13.09 13.1 37.49 37.4 13.1-13zm188.2 19.9l-17.5 17.6 24.3 24.3 13.2-13.1z",
"bomber": "M256 32L20 400l60 64 52.1-75.9L176 432l50.5-50.5L256 448l29.5-66.5L336 432l43.9-43.9L432 464l60-64L256 32zm-9 47v78l-39-13 39-65zm18 0l39 65-39 13V79z",
"missile": "M18.78 25.97c2.6 25.278 9.316 48.72 19.532 69.75l-21.218-6.564L73.53 146.72l-.843-1.782c16.737 17.29 36.797 31.38 59.438 41.593-13.546-18.845-21.597-41.677-22.03-69.28 27.78.35 50.396 8.56 69.25 22.063-.627-1.4-1.284-2.776-1.94-4.157l.72.625-34.438-86.655-2.53 33.844c-30.974-31.598-73.044-52.084-122.376-57zm236.814 31.593L217.22 160.875c-30.663 7.52-54.566 32.236-60.907 63.344l-.188-.22-106.563 39.563 74.313 74.312 93-8.03.375-.033 23.03-2.468-77.31-94.938 13.28-13.28 89.406 109.75 10.875 13.374-17.124 1.844-28.22 3.03c14.52 17.126 30.304 33.143 47.22 47.907 7.62-56.784 52.175-102.042 108.625-110.717-14.72-16.738-30.68-32.346-47.75-46.688l-2.78 26.125-1.844 17.125L321.28 270l-107.874-88.03 13.25-13.25 93.094 75.905 2.22-20.844 7.905-91.936-74.28-74.28zM401.53 301.625c-8.783.408-17.306 1.827-25.436 4.156l13.875 16.908c7.51-2.534 15.37-4.323 23.467-5.282-3.863-5.344-7.814-10.62-11.906-15.78zm-43.78 11.25c-7.323 3.61-14.204 7.994-20.5 13.063l15.75 17.28c5.92-4.876 12.318-9.16 19.125-12.812l-14.375-17.53zm68 22.438c-7.92.117-15.616 1.157-22.97 3.03l14.5 17.688c6.108-1.82 12.447-3.043 18.97-3.686-3.387-5.76-6.865-11.445-10.5-17.03zm-102.03 3.53c-6.713 7.584-12.4 16.116-16.845 25.344l17.313 14.125c4.28-7.958 9.44-15.37 15.375-22.093l-15.844-17.376zm60.467 6.282c-6.67 3.247-12.908 7.267-18.625 11.875l16.282 17.875c5.34-4.382 11.15-8.233 17.312-11.47l-14.97-18.28zm-32 24.938c-5.204 6.153-9.673 12.96-13.25 20.28l17.97 14.688c3.305-6.06 7.202-11.76 11.624-17l-16.342-17.967zm94.094.218v.22c-45.915 0-82.96 36.985-83.06 82.875 39.248 20.8 81.966 35.93 127.06 44.313-8.284-45.328-23.3-88.145-44-127.407zM299.94 382.626c-2.38 8.6-3.743 17.625-3.97 26.938 4.937 3.885 9.96 7.664 15.063 11.343.93-8.58 2.75-16.88 5.44-24.812l-16.533-13.47zm32.156 26.25c-2 7.785-3.073 15.96-3.094 24.375 5.28 3.43 10.632 6.727 16.063 9.938.72-6.992 2.156-13.776 4.218-20.282l-17.186-14.03z",
"launcher": "M490.74 21.411c-8.947.782-20.72 3.22-33.566 7.781-16.386 5.82-34.345 14.758-50.969 25.893l26.783 36.525c15.712-12.52 29.853-26.925 40.428-40.757 8.265-10.811 14.055-21.243 17.324-29.442zm-99.265 44.026L57.609 310.24l8.28 11.291 83.062-60.906 10.643 14.516-83.063 60.906 8.28 11.29 333.865-244.806zm-18.252 92.746L203.164 282.876l13.924 7.15L375.855 173.61zm-48.602 75.316l-35.775 26.234c3.899 3.046 8.821 4.856 14.213 4.856 12.809 0 23-10.191 23-23 0-2.855-.51-5.579-1.438-8.09zm-255.267 7.527L21.26 260.67l25.705 35.057 65.54-48.057zm226.705 40.948v30.615h14v-30.615a40.734 40.734 0 0 1-7 .615c-2.386 0-4.723-.219-7-.615zm-135.065 31.822l-65.54 48.058 25.706 35.06 33.194-39.964zm-117.9 7.09l-11.291 8.279 27.2 37.096 11.29-8.28zm236.965 9.703v78h46v-78zm-18 54.336l-61.426 71.664h23.709l37.717-44.004zm82 0v27.66l37.716 44.004h23.71zm-192 89.664v16h94v-16zm208 0v16h94v-16z"
};
// Base markers use the same icons: army base = tank, air base = jet, naval base = warship, missile base = rocket, defense = AA launcher.
const BICON = {barracks: 'tank', airport: 'fighter', port: 'frigate', silo: 'missile', defense: 'launcher'};
const GIP = {};
const giPath = k => GIP[k] ||= new Path2D(GI[k]);
const bIcon = (key, cls = 'gi mini') => BICON[key] ? giSvg(BICON[key], cls) : BUILDINGS[key].glyph;
const giSvg = (k, cls = 'gi') => `<svg class="${cls}" viewBox="0 0 512 512" aria-hidden="true"><path d="${GI[k]}"/></svg>`;

// District buildings: only buildable once you hold every village in the district.
const BUILDINGS = {
  city:     {name: 'City', cost: 100, glyph: '●', desc: '+10% troop growth & cap each for your first 10 cities, then +3% each'},
  barracks: {name: 'Army base', cost: 90, glyph: '★', desc: 'Trains tanks'},
  airport:  {name: 'Air base', cost: 150, glyph: '✈', desc: 'Trains fighters & bombers; faster airstrikes'},
  port:     {name: 'Naval base', cost: 120, glyph: '⚓', desc: 'Trains gunboats & frigates', water: true},
  defense:  {name: 'Defense', cost: 80, glyph: '◆', desc: '+25 troops per village to attack here; +25% missile intercept; houses anti-missiles'},
  silo:     {name: 'Missile base', cost: 200, glyph: '▲', desc: 'Builds and stores missiles'},
};
// Research: pay gold, wait some game days, get a permanent bonus. One project at a time.
const TECHS = {
  irrigation:  {en: 'Irrigation', bn: 'সেচব্যবস্থা', cost: 120, days: 3, eff: ['+15% troop growth', '+১৫% সৈন্য বৃদ্ধি']},
  jute:        {en: 'Jute trade', bn: 'পাট বাণিজ্য', cost: 150, days: 4, eff: ['+25% gold income', '+২৫% সোনার আয়']},
  embank:      {en: 'Embankments', bn: 'বাঁধ', cost: 150, days: 4, eff: ['Villages cost 15% more to capture; floods can’t wash them away', 'গ্রাম দখলে ১৫% বেশি সৈন্য লাগে; বন্যায় গ্রাম ভেসে যায় না']},
  shelters:    {en: 'Cyclone shelters', bn: 'ঘূর্ণিঝড় আশ্রয়কেন্দ্র', cost: 200, days: 4, need: 'embank', eff: ['Cyclones can’t empty your villages or wreck your buildings', 'ঘূর্ণিঝড়ে আপনার গ্রাম জনশূন্য হয় না, স্থাপনাও ভাঙে না']},
  conscript:   {en: 'Conscription', bn: 'সৈন্য ভর্তি', cost: 220, days: 5, need: 'irrigation', eff: ['+20% troop cap', '+২০% সৈন্যসীমা']},
  drill:       {en: 'Drill & discipline', bn: 'কুচকাওয়াজ ও শৃঙ্খলা', cost: 220, days: 5, need: 'irrigation', eff: ['Your attacks cost 10% fewer troops', 'আপনার আক্রমণে ১০% কম সৈন্য লাগে']},
  engineering: {en: 'Engineering', bn: 'প্রকৌশল', cost: 250, days: 5, need: 'embank', eff: ['Buildings cost 25% less', 'স্থাপনার খরচ ২৫% কম']},
  banking:     {en: 'Banking', bn: 'ব্যাংকিং', cost: 350, days: 6, need: 'jute', eff: ['Another +25% gold income', 'আরও +২৫% সোনার আয়']},
  pilots:      {en: 'River pilots', bn: 'নদী পাইলট', cost: 280, days: 6, need: 'jute', eff: ['Naval landings reload faster and cost 10% less', 'নৌ-অবতরণ দ্রুত প্রস্তুত ও ১০% কম খরচ']},
  academy:     {en: 'Military academy', bn: 'সামরিক একাডেমি', cost: 300, days: 6, need: 'drill', eff: ['Units train 30% faster', 'ইউনিট ৩০% দ্রুত প্রশিক্ষিত হয়']},
  radar:       {en: 'Radar', bn: 'রাডার', cost: 380, days: 7, need: 'academy', eff: ['Airstrikes reload 25% faster; +15% intercept', 'বিমান হামলা ২৫% দ্রুত; +১৫% প্রতিহত']},
  guidance:    {en: 'Missile guidance', bn: 'ক্ষেপণাস্ত্র নির্দেশনা', cost: 450, days: 8, need: 'radar', eff: ['Missiles hit a wider area', 'ক্ষেপণাস্ত্র আরও বড় এলাকায় আঘাত হানে']},
  fortress:    {en: 'Fortress doctrine', bn: 'দুর্গ নীতি', cost: 450, days: 8, need: 'engineering', eff: ['Your villages cost another 15% more to capture', 'আপনার গ্রাম দখলে আরও ১৫% বেশি সৈন্য লাগে']},
};
// Rival personalities: each AI faction gets one at the start of a game.
const PERSONAS = {
  warlord:  {icon: '⚔', en: 'Warlord', bn: 'যুদ্ধবাজ', desc: ['Attacks often with big armies and rarely makes peace.', 'প্রায়ই বড় বাহিনী নিয়ে আক্রমণ করে, সহজে শান্তি চায় না।'], ratio: 1.3, calm: 0, trust: -.2, gold: 1, mil: 1.5, build: 1},
  merchant: {icon: '💰', en: 'Merchant', bn: 'বণিক', desc: ['Rich, researches a lot, happy to trade and make peace.', 'ধনী, বেশি গবেষণা করে, বাণিজ্য ও শান্তিতে আগ্রহী।'], ratio: .85, calm: .3, trust: .25, gold: 1.4, mil: .7, build: 1},
  turtle:   {icon: '🛡', en: 'Turtle', bn: 'রক্ষণশীল', desc: ['Builds defences and cities, expands slowly.', 'প্রতিরক্ষা ও শহর গড়ে, ধীরে বাড়ে।'], ratio: .7, calm: .4, trust: .1, gold: 1.1, mil: .8, build: 2},
  striker:  {icon: '🚀', en: 'Striker', bn: 'ঝটিকা', desc: ['Loves airstrikes, naval landings and missiles.', 'বিমান হামলা, নৌ-অবতরণ ও ক্ষেপণাস্ত্র পছন্দ করে।'], ratio: 1, calm: .1, trust: 0, gold: 1, mil: 2.5, build: 1},
};
const persona = o => PERSONAS[factions?.[o]?.persona] || PERSONAS.turtle;
const personaTag = o => { const P = persona(o); return `<span class="ptag" title="${L(P.desc[0], P.desc[1])}">${P.icon} ${L(P.en, P.bn)}</span>`; };
function dealPersonas() {
  const keys = Object.keys(PERSONAS);
  const deck = [...keys, pick(keys), pick(keys)].sort(() => Math.random() - .5);
  factions.forEach((f, o) => { if (o) f.persona = deck[(o - 1) % deck.length]; });
}

const tech = (o, k) => !!factions?.[o]?.tech?.[k];
const techName = k => L(TECHS[k].en, TECHS[k].bn);
const techCost = k => TECHS[k].cost;
// Building price after Engineering.
const bcost = key => Math.round(BUILDINGS[key].cost * (tech(0, 'engineering') ? .75 : 1));
const missileRadius = () => MISSILE_RADIUS + (tech(0, 'guidance') ? 3 : 0);

// What each district is known for. Whoever holds more than half of a district gets its bonus.
const RESOURCES = {
  garments: {icon: '🏭', name: 'Garment industry', gold: 4},
  port:     {icon: '🚢', name: 'Seaport trade', gold: 3},
  gas:      {icon: '🔥', name: 'Gas field', gold: 3, growth: .05},
  tea:      {icon: '🍃', name: 'Tea gardens', gold: 2},
  jute:     {icon: '🌿', name: 'Jute', gold: 2},
  rice:     {icon: '🌾', name: 'Rice bowl', growth: .06},
  fish:     {icon: '🐟', name: 'Hilsa fishing', gold: 2},
  mango:    {icon: '🥭', name: 'Mango orchards', gold: 2},
  tourism:  {icon: '🏖', name: 'Tourism', gold: 2},
};
const DIST_RES = {
  Dhaka: ['garments'], Gazipur: ['garments'], Narayanganj: ['garments'], Chattogram: ['garments', 'port'],
  Khulna: ['port', 'fish'], Bagerhat: ['port'], Patuakhali: ['port', 'fish'], "Cox's Bazar": ['tourism', 'fish'],
  Sylhet: ['gas', 'tea'], Habiganj: ['gas', 'tea'], Brahmanbaria: ['gas'], Bhola: ['gas', 'fish'], Moulvibazar: ['tea'],
  Faridpur: ['jute'], Rajbari: ['jute'], Tangail: ['jute'], Jamalpur: ['jute'], Kishoreganj: ['jute'], Madaripur: ['jute'],
  Dinajpur: ['rice'], Naogaon: ['rice'], Rangpur: ['rice'], Bogura: ['rice'], Mymensingh: ['rice'], Netrokona: ['rice'],
  Sunamganj: ['rice'], Thakurgaon: ['rice'], Sherpur: ['rice'],
  Barishal: ['fish'], Barguna: ['fish'], Satkhira: ['fish'], Chandpur: ['fish'],
  Rajshahi: ['mango'], Chapainawabganj: ['mango'], Bandarban: ['tourism'], Rangamati: ['tourism'],
};

// District wonders: one landmark per district, buildable once you hold the whole district.
// Whoever controls the district (holds more than half) owns its wonder and gets the bonus.
const WONDER_COST = 300;
const WONDER_FX = {gold: {gold: 5}, growth: {growth: .08}, def: {def: 20}};
const WONDERS = {
  Dhaka: ['Lalbagh Fort', 'লালবাগ কেল্লা', 'def'],
  Gazipur: ['Bhawal National Park', 'ভাওয়াল জাতীয় উদ্যান', 'growth'],
  Narayanganj: ['Panam Nagar, Sonargaon', 'পানাম নগর, সোনারগাঁ', 'gold'],
  Tangail: ['Atia Mosque', 'আতিয়া মসজিদ', 'growth'],
  Faridpur: ['Jasimuddin’s House', 'জসীমউদ্দীনের বাড়ি', 'growth'],
  Narsingdi: ['Wari-Bateshwar', 'উয়ারী-বটেশ্বর', 'gold'],
  Kishoreganj: ['Sholakia Eidgah', 'শোলাকিয়া ঈদগাহ', 'growth'],
  Manikganj: ['Baliati Palace', 'বালিয়াটি জমিদার বাড়ি', 'gold'],
  Madaripur: ['Shakuni Lake', 'শকুনি লেক', 'growth'],
  Gopalganj: ['Orakandi Thakurbari', 'ওড়াকান্দি ঠাকুরবাড়ি', 'growth'],
  Shariatpur: ['Padma Bridge', 'পদ্মা সেতু', 'gold'],
  Munshiganj: ['Idrakpur Fort', 'ইদ্রাকপুর কেল্লা', 'def'],
  Rajbari: ['Goalanda Ghat', 'গোয়ালন্দ ঘাট', 'gold'],
  Chattogram: ['Karnaphuli Tunnel', 'কর্ণফুলী টানেল', 'gold'],
  "Cox's Bazar": ['Cox’s Bazar Sea Beach', 'কক্সবাজার সমুদ্র সৈকত', 'gold'],
  Cumilla: ['Shalban Vihara', 'শালবন বিহার', 'gold'],
  Feni: ['Muhuri Project', 'মুহুরী প্রজেক্ট', 'growth'],
  Noakhali: ['Gandhi Ashram', 'গান্ধী আশ্রম', 'growth'],
  Brahmanbaria: ['Kal Bhairab Temple', 'কালভৈরব মন্দির', 'growth'],
  Rangamati: ['Kaptai Lake Hanging Bridge', 'কাপ্তাই হ্রদের ঝুলন্ত সেতু', 'gold'],
  Bandarban: ['Nilgiri', 'নীলগিরি', 'def'],
  Khagrachhari: ['Alutila Cave', 'আলুটিলা গুহা', 'def'],
  Chandpur: ['Padma–Meghna Confluence', 'পদ্মা-মেঘনার মোহনা', 'growth'],
  Lakshmipur: ['Khoa Sagar Dighi', 'খোয়া সাগর দিঘি', 'growth'],
  Rajshahi: ['Puthia Temples', 'পুঠিয়া মন্দির', 'gold'],
  Bogura: ['Mahasthangarh', 'মহাস্থানগড়', 'def'],
  Pabna: ['Hardinge Bridge', 'হার্ডিঞ্জ ব্রিজ', 'gold'],
  Naogaon: ['Paharpur Buddhist Vihara', 'পাহাড়পুর বৌদ্ধ বিহার', 'gold'],
  Natore: ['Uttara Ganabhaban', 'উত্তরা গণভবন', 'gold'],
  Sirajganj: ['Jamuna Bridge', 'যমুনা সেতু', 'gold'],
  Chapainawabganj: ['Choto Sona Mosque', 'ছোট সোনা মসজিদ', 'growth'],
  Joypurhat: ['Joypurhat Sugar Mill', 'জয়পুরহাট চিনিকল', 'gold'],
  Khulna: ['Rupsha Bridge', 'রূপসা সেতু', 'gold'],
  Bagerhat: ['Sixty Dome Mosque', 'ষাট গম্বুজ মসজিদ', 'growth'],
  Satkhira: ['Sundarbans', 'সুন্দরবন', 'def'],
  Jashore: ['Benapole Land Port', 'বেনাপোল স্থলবন্দর', 'gold'],
  Kushtia: ['Lalon’s Akhra', 'লালনের আখড়া', 'growth'],
  Jhenaidah: ['Naldanga Temples', 'নলডাঙ্গা মন্দির', 'growth'],
  Magura: ['Raja Sitaram’s Palace', 'রাজা সীতারামের রাজবাড়ি', 'def'],
  Chuadanga: ['Carew & Co., Darshana', 'কেরু অ্যান্ড কোং, দর্শনা', 'gold'],
  Meherpur: ['Mujibnagar Memorial', 'মুজিবনগর স্মৃতিসৌধ', 'def'],
  Narail: ['S. M. Sultan Museum', 'এস এম সুলতান সংগ্রহশালা', 'gold'],
  Barishal: ['Durga Sagar', 'দুর্গাসাগর', 'growth'],
  Patuakhali: ['Kuakata Beach', 'কুয়াকাটা সৈকত', 'gold'],
  Bhola: ['Monpura Island', 'মনপুরা দ্বীপ', 'growth'],
  Pirojpur: ['Rayerkathi Zamindar Bari', 'রায়েরকাঠি জমিদার বাড়ি', 'gold'],
  Barguna: ['Tengragiri Forest', 'টেংরাগিরি বন', 'def'],
  Jhalokathi: ['Bhimruli Floating Market', 'ভীমরুলী ভাসমান বাজার', 'gold'],
  Sylhet: ['Shah Jalal’s Dargah', 'হযরত শাহজালালের মাজার', 'growth'],
  Moulvibazar: ['Lawachara National Park', 'লাউয়াছড়া জাতীয় উদ্যান', 'growth'],
  Habiganj: ['Satchari National Park', 'সাতছড়ি জাতীয় উদ্যান', 'def'],
  Sunamganj: ['Tanguar Haor', 'টাঙ্গুয়ার হাওর', 'growth'],
  Rangpur: ['Tajhat Palace', 'তাজহাট জমিদার বাড়ি', 'gold'],
  Dinajpur: ['Kantajew Temple', 'কান্তজিউ মন্দির', 'gold'],
  Kurigram: ['Chilmari River Port', 'চিলমারী নদীবন্দর', 'gold'],
  Lalmonirhat: ['Tin Bigha Corridor', 'তিনবিঘা করিডোর', 'def'],
  Nilphamari: ['Teesta Barrage', 'তিস্তা ব্যারেজ', 'growth'],
  Gaibandha: ['Bardhan Kuthi', 'বর্ধনকুঠি', 'def'],
  Thakurgaon: ['Balia Mosque', 'বালিয়া মসজিদ', 'growth'],
  Panchagarh: ['Kanchenjunga View, Tetulia', 'তেঁতুলিয়া থেকে কাঞ্চনজঙ্ঘা', 'gold'],
  Mymensingh: ['Shashi Lodge', 'শশী লজ', 'gold'],
  Jamalpur: ['Lauchapra Hills', 'লাউচাপড়া পাহাড়', 'def'],
  Netrokona: ['Birishiri Clay Hills', 'বিরিশিরির চীনামাটির পাহাড়', 'gold'],
  Sherpur: ['Gajni Hills', 'গজনী অবকাশ', 'def'],
};
const wonderOf = k => WONDERS[dinfo[k]?.en];
const wonderName = k => { const w = wonderOf(k); return w ? L(w[0], w[1]) : ''; };
const wonderBonus = k => {
  const t = wonderOf(k)?.[2];
  return t === 'gold' ? L('+5 gold', '+৫ সোনা') : t === 'growth' ? L('+8% troop growth', '+৮% সৈন্য বৃদ্ধি')
    : t === 'def' ? L('+20 troops to take each village in the district', 'জেলার প্রতিটি গ্রাম নিতে +২০ সৈন্য লাগে') : '';
};

// Which base each unit needs, and how many of that unit one base supports.
const NEEDS = {tank: 'barracks', fighter: 'airport', bomber: 'airport', gunboat: 'port', frigate: 'port', missile: 'silo', launcher: 'defense'};
const PER_BASE = {tank: 6, fighter: 4, bomber: 3, gunboat: 5, frigate: 3, missile: 4, launcher: 4};

// Min-heap keyed by a number (used to aim attacks at the clicked point).
class Heap {
  constructor() { this.v = []; this.k = []; }
  get size() { return this.v.length; }
  push(item, key) {
    const v = this.v, k = this.k;
    let i = v.length;
    v.push(item); k.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      v[i] = v[p]; k[i] = k[p]; i = p;
    }
    v[i] = item; k[i] = key;
  }
  pop() {
    const v = this.v, k = this.k, top = v[0];
    const lastV = v.pop(), lastK = k.pop();
    if (v.length) {
      let i = 0;
      const n = v.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lastK) break;
        v[i] = v[c]; k[i] = k[c]; i = c;
      }
      v[i] = lastV; k[i] = lastK;
    }
    return top;
  }
  drain() { const items = this.v; this.v = []; this.k = []; return items; }
}

const pick = list => list[Math.floor(Math.random() * list.length)];
const minBy = (list, fn) => list.reduce((a, b) => fn(b) < fn(a) ? b : a);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// ---------- Language (English / Bangla) ----------
let lang = 'en';
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const bnNum = str => String(str).replace(/[0-9]/g, d => BN_DIGITS[d]);
const L = (en, bn) => lang === 'bn' ? bnNum(bn) : en;   // pick a string; Bangla gets Bangla digits
const N = n => lang === 'bn' ? bnNum(n) : String(n);
const fmt = n => Math.round(n).toLocaleString(lang === 'bn' ? 'bn-BD' : undefined);
const fmtShort = n => n >= 1e6 ? N((n / 1e6).toFixed(1)) + 'M' : n >= 1e4 ? N((n / 1e3).toFixed(1)) + 'k' : fmt(n);
const BN = {
  branches: {army: 'সেনা', navy: 'নৌ', air: 'বিমান', missile: 'ক্ষেপণাস্ত্র'},
  diffs: {easy: 'সহজ', normal: 'সাধারণ', hard: 'কঠিন'},
  units: {
    infantry: ['পদাতিক', '+৪০ সৈন্য, আর আপনার প্রতি ৫টি গ্রামে +১'],
    tank: ['ট্যাংক', 'প্রতিটি স্থল আক্রমণের খরচ ৮% কমায় (সর্বোচ্চ ৪০%)'],
    gunboat: ['গানবোট', 'নদী ও উপকূলের গ্রামে নৌ-অবতরণ খোলে; প্রতিটি অবতরণের খরচ কমায়'],
    frigate: ['ফ্রিগেট', 'আপনার নদী ও উপকূলের গ্রামে প্রতিটি +৮ প্রতিরক্ষা (সর্বোচ্চ ৫)'],
    fighter: ['যুদ্ধবিমান', 'প্রতিটি শত্রু আক্রমণ অর্ধেক করার ১২% সম্ভাবনা (সর্বোচ্চ ৬০%)'],
    bomber: ['বোমারু বিমান', 'শত্রু এলাকায় বিমান হামলা খোলে; প্রতিটি পুনঃপ্রস্তুতির সময় কমায়'],
    missile: ['ক্ষেপণাস্ত্র', 'একবারের অস্ত্র: বড় এলাকার শত্রু গ্রাম নিরপেক্ষ করে ও ৬০+ সৈন্য মারে'],
    launcher: ['ক্ষেপণাস্ত্র-প্রতিরোধী', 'প্রতিটি লঞ্চারের শত্রু ক্ষেপণাস্ত্র ভূপাতিত করার ২৫% সম্ভাবনা (সর্বোচ্চ ৭৫%)'],
  },
  buildings: {
    city: ['শহর', 'প্রথম ১০টি শহরে প্রতিটি +১০% সৈন্য বৃদ্ধি ও সীমা, এরপর প্রতিটি +৩%'],
    barracks: ['সেনানিবাস', 'ট্যাংক তৈরি করে'],
    airport: ['বিমানঘাঁটি', 'যুদ্ধবিমান ও বোমারু বিমান তৈরি করে; দ্রুত বিমান হামলা'],
    port: ['নৌঘাঁটি', 'গানবোট ও ফ্রিগেট তৈরি করে'],
    defense: ['প্রতিরক্ষা', 'এখানে আক্রমণে গ্রামপ্রতি +২৫ সৈন্য লাগে; +২৫% ক্ষেপণাস্ত্র প্রতিরোধ; ক্ষেপণাস্ত্র-প্রতিরোধী রাখে'],
    silo: ['ক্ষেপণাস্ত্র ঘাঁটি', 'ক্ষেপণাস্ত্র তৈরি ও মজুত করে'],
  },
  resources: {garments: 'পোশাক শিল্প', port: 'সমুদ্রবন্দর বাণিজ্য', gas: 'গ্যাসক্ষেত্র', tea: 'চা বাগান', jute: 'পাট',
    rice: 'ধানের ভান্ডার', fish: 'ইলিশ আহরণ', mango: 'আমবাগান', tourism: 'পর্যটন'},
  divisions: {Dhaka: 'ঢাকা', Chattogram: 'চট্টগ্রাম', Rajshahi: 'রাজশাহী', Khulna: 'খুলনা', Barishal: 'বরিশাল',
    Sylhet: 'সিলেট', Rangpur: 'রংপুর', Mymensingh: 'ময়মনসিংহ'},
  districts: {
    Dhaka: 'ঢাকা', Gazipur: 'গাজীপুর', Narayanganj: 'নারায়ণগঞ্জ', Tangail: 'টাঙ্গাইল', Faridpur: 'ফরিদপুর',
    Narsingdi: 'নরসিংদী', Kishoreganj: 'কিশোরগঞ্জ', Manikganj: 'মানিকগঞ্জ', Madaripur: 'মাদারীপুর', Gopalganj: 'গোপালগঞ্জ',
    Shariatpur: 'শরীয়তপুর', Munshiganj: 'মুন্সীগঞ্জ', Rajbari: 'রাজবাড়ী',
    Chattogram: 'চট্টগ্রাম', "Cox's Bazar": 'কক্সবাজার', 'Cox’s Bazar': 'কক্সবাজার', Cumilla: 'কুমিল্লা', Feni: 'ফেনী',
    Noakhali: 'নোয়াখালী', Brahmanbaria: 'ব্রাহ্মণবাড়িয়া', Rangamati: 'রাঙ্গামাটি', Bandarban: 'বান্দরবান',
    Khagrachhari: 'খাগড়াছড়ি', Chandpur: 'চাঁদপুর', Lakshmipur: 'লক্ষ্মীপুর',
    Rajshahi: 'রাজশাহী', Bogura: 'বগুড়া', Pabna: 'পাবনা', Naogaon: 'নওগাঁ', Natore: 'নাটোর', Sirajganj: 'সিরাজগঞ্জ',
    Chapainawabganj: 'চাঁপাইনবাবগঞ্জ', Joypurhat: 'জয়পুরহাট',
    Khulna: 'খুলনা', Jashore: 'যশোর', Satkhira: 'সাতক্ষীরা', Kushtia: 'কুষ্টিয়া', Bagerhat: 'বাগেরহাট',
    Jhenaidah: 'ঝিনাইদহ', Magura: 'মাগুরা', Chuadanga: 'চুয়াডাঙ্গা', Meherpur: 'মেহেরপুর', Narail: 'নড়াইল',
    Barishal: 'বরিশাল', Patuakhali: 'পটুয়াখালী', Bhola: 'ভোলা', Pirojpur: 'পিরোজপুর', Barguna: 'বরগুনা', Jhalokathi: 'ঝালকাঠি',
    Sylhet: 'সিলেট', Moulvibazar: 'মৌলভীবাজার', Habiganj: 'হবিগঞ্জ', Sunamganj: 'সুনামগঞ্জ',
    Rangpur: 'রংপুর', Dinajpur: 'দিনাজপুর', Kurigram: 'কুড়িগ্রাম', Lalmonirhat: 'লালমনিরহাট', Nilphamari: 'নীলফামারী',
    Gaibandha: 'গাইবান্ধা', Thakurgaon: 'ঠাকুরগাঁও', Panchagarh: 'পঞ্চগড়',
    Mymensingh: 'ময়মনসিংহ', Jamalpur: 'জামালপুর', Netrokona: 'নেত্রকোণা', Sherpur: 'শেরপুর',
  },
  storms: ['আষাঢ়', 'বিজলি', 'ঝড়', 'তুফান', 'মেঘ', 'শ্রাবণ', 'কালবৈশাখী', 'নদী', 'বর্ষা', 'ধোঁয়া'],
};
const dn = name => lang === 'bn' ? BN.districts[name] || name : name;
const divName = i => L(DIVS[i], BN.divisions[DIVS[i]]);
const mapName = m => m.div < 0 ? L('Bangladesh', 'বাংলাদেশ') : L(DIVS[m.div] + ' Division', BN.divisions[DIVS[m.div]] + ' বিভাগ');
const mapTitle = m => mapName(m) + (m.div < 0 && m.sub === 'Quick' ? L(' · Quick', ' · দ্রুত') : '');

// ---------- Geography ----------
const DIVS = ['Dhaka', 'Chattogram', 'Rajshahi', 'Khulna', 'Barishal', 'Sylhet', 'Rangpur', 'Mymensingh'];
const seats = [
  [0, 'Dhaka', 90.41, 23.81], [0, 'Gazipur', 90.42, 24.0], [0, 'Narayanganj', 90.5, 23.62], [0, 'Tangail', 89.92, 24.25],
  [0, 'Faridpur', 89.84, 23.61], [0, 'Narsingdi', 90.72, 23.92], [0, 'Kishoreganj', 90.78, 24.43], [0, 'Manikganj', 90.0, 23.86],
  [0, 'Madaripur', 90.19, 23.17], [0, 'Gopalganj', 89.83, 23.01], [0, 'Shariatpur', 90.34, 23.21], [0, 'Munshiganj', 90.53, 23.54],
  [0, 'Rajbari', 89.64, 23.76],
  [1, 'Chattogram', 91.83, 22.36], [1, 'Cox’s Bazar', 91.98, 21.43], [1, 'Cumilla', 91.18, 23.46], [1, 'Feni', 91.4, 23.01],
  [1, 'Noakhali', 91.1, 22.87], [1, 'Brahmanbaria', 91.11, 23.96], [1, 'Rangamati', 92.17, 22.65], [1, 'Bandarban', 92.22, 22.2],
  [1, 'Khagrachhari', 91.98, 23.12], [1, 'Chandpur', 90.67, 23.23], [1, 'Lakshmipur', 90.84, 22.94],
  [2, 'Rajshahi', 88.6, 24.37], [2, 'Bogura', 89.37, 24.85], [2, 'Pabna', 89.24, 24.0], [2, 'Naogaon', 88.93, 24.8],
  [2, 'Natore', 88.99, 24.42], [2, 'Sirajganj', 89.7, 24.45], [2, 'Chapainawabganj', 88.27, 24.6], [2, 'Joypurhat', 89.03, 25.1],
  [3, 'Khulna', 89.56, 22.82], [3, 'Jashore', 89.21, 23.17], [3, 'Satkhira', 89.07, 22.72], [3, 'Kushtia', 89.12, 23.9],
  [3, 'Bagerhat', 89.79, 22.65], [3, 'Jhenaidah', 89.15, 23.54], [3, 'Magura', 89.42, 23.49], [3, 'Chuadanga', 88.84, 23.64],
  [3, 'Meherpur', 88.63, 23.76], [3, 'Narail', 89.51, 23.17],
  [4, 'Barishal', 90.35, 22.7], [4, 'Patuakhali', 90.33, 22.35], [4, 'Bhola', 90.65, 22.69], [4, 'Pirojpur', 89.97, 22.58],
  [4, 'Barguna', 90.11, 22.15], [4, 'Jhalokathi', 90.2, 22.64],
  [5, 'Sylhet', 91.87, 24.89], [5, 'Moulvibazar', 91.78, 24.48], [5, 'Habiganj', 91.41, 24.37], [5, 'Sunamganj', 91.4, 25.07],
  [6, 'Rangpur', 89.25, 25.74], [6, 'Dinajpur', 88.64, 25.63], [6, 'Kurigram', 89.64, 25.81], [6, 'Lalmonirhat', 89.45, 25.91],
  [6, 'Nilphamari', 88.86, 25.93], [6, 'Gaibandha', 89.53, 25.33], [6, 'Thakurgaon', 88.46, 26.03], [6, 'Panchagarh', 88.55, 26.34],
  [7, 'Mymensingh', 90.4, 24.75], [7, 'Jamalpur', 89.94, 24.92], [7, 'Netrokona', 90.73, 24.88], [7, 'Sherpur', 90.02, 25.02],
].map(([div, name, lon, lat]) => ({div, name, lon, lat, major: name === DIVS[div] || name === 'Cox’s Bazar'}));

const COS_LAT = Math.cos(23.7 * Math.PI / 180);
const ringArea = r => {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
  return Math.abs(a) / 2e6; // degrees²
};
const featureArea = f => f.rings.reduce((a, r) => a + ringArea(r), 0);
const divArea = GEO.divisions.map(featureArea);
const totalArea = divArea.reduce((a, b) => a + b, 0);

const MAPS = [
  {id: 'bd', name: 'Bangladesh', sub: 'Real scale', div: -1, target: BD_VILLAGES},
  {id: 'bd-quick', name: 'Bangladesh', sub: 'Quick', div: -1, target: 6000},
  ...DIVS.map((d, i) => ({id: d.toLowerCase(), name: d + ' Division', sub: d, div: i, target: Math.round(BD_VILLAGES * divArea[i] / totalArea)})),
];

// Current map
let W, H, WORLD_W, WORLD_H, spacing, kmPerCell, currentMap, proj, maxZoom = 8;
let cellSize = 5;
let cellDist = new Int16Array(0);
let mapDistricts = [];
let cities = [];
let villageAt = new Int32Array(0);
const villages = [];
let regionPath, districtPath, divisionPath, outsidePath, contextPath, riverPaths = [];
let bleed = new Map();
let ferries = [];  // [villageA, villageB] links across water
let dinfo = [];   // static per-district info for the current map
let zinfo = [];   // static per-upazila info: buildings are placed per upazila
const terr = document.createElement('canvas');
const tctx = terr.getContext('2d');
let imgData = null, dirtyRect = null;

const gx = lon => (lon - proj.lon0) * COS_LAT / proj.g;
const gy = lat => (proj.lat0 - lat) / proj.g;

function ringsBBox(features) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const f of features) for (const r of f.rings) for (let i = 0; i < r.length; i += 2) {
    a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]);
  }
  return {minLon: a / 1000, minLat: b / 1000, maxLon: c / 1000, maxLat: d / 1000};
}

function pathOf(features) {
  const p = new Path2D();
  for (const f of features) for (const r of f.rings) {
    p.moveTo(gx(r[0] / 1000) * cellSize, gy(r[1] / 1000) * cellSize);
    for (let i = 2; i < r.length; i += 2) p.lineTo(gx(r[i] / 1000) * cellSize, gy(r[i + 1] / 1000) * cellSize);
    p.closePath();
  }
  return p;
}

// Scanline-fill each district polygon onto the grid.
function rasterize(features) {
  const grid = new Int16Array(W * H).fill(-1);
  features.forEach((f, k) => {
    const rings = f.rings.map(r => {
      const pts = [];
      for (let i = 0; i < r.length; i += 2) pts.push(gx(r[i] / 1000), gy(r[i + 1] / 1000));
      return pts;
    });
    let y0 = Infinity, y1 = -Infinity;
    for (const r of rings) for (let i = 1; i < r.length; i += 2) { y0 = Math.min(y0, r[i]); y1 = Math.max(y1, r[i]); }
    for (let j = Math.max(0, Math.floor(y0)); j <= Math.min(H - 1, Math.ceil(y1)); j++) {
      const y = j + .5;
      const xs = [];
      for (const r of rings) {
        const n = r.length;
        for (let i = 0; i < n; i += 2) {
          const x1 = r[i], y1 = r[i + 1], x2 = r[(i + 2) % n], y2 = r[(i + 3) % n];
          if ((y1 <= y) !== (y2 <= y)) xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let s = 0; s + 1 < xs.length; s += 2) {
        const from = Math.max(0, Math.ceil(xs[s] - .5)), to = Math.min(W - 1, Math.floor(xs[s + 1] - .5));
        for (let i = from; i <= to; i++) if (grid[j * W + i] < 0) grid[j * W + i] = k;
      }
    }
  });
  return grid;
}

function buildGrid(map) {
  const region = map.div < 0 ? GEO.divisions : [GEO.divisions[map.div]];
  mapDistricts = GEO.districts.filter(d => map.div < 0 || d.div === map.div);
  const bb = ringsBBox(region);
  const m = .05;
  const spanX = (bb.maxLon - bb.minLon + 2 * m) * COS_LAT;
  const spanY = bb.maxLat - bb.minLat + 2 * m;
  // Choose a grid fine enough for ~CELLS_PER_VILLAGE land cells per village.
  const landArea = region.reduce((a, f) => a + featureArea(f), 0) * COS_LAT;
  const g = Math.sqrt(landArea / (map.target * CELLS_PER_VILLAGE * 1.065)); // 1.065 offsets seed gaps and merges
  proj = {lon0: bb.minLon - m, lat0: bb.maxLat + m, g};
  W = Math.ceil(spanX / g);
  H = Math.ceil(spanY / g);
  cellSize = 720 / Math.max(W, H);
  WORLD_W = W * cellSize;
  WORLD_H = H * cellSize;
  kmPerCell = (g * 111.2) ** 2;
  spacing = 2;
  cellDist = rasterize(mapDistricts);

  // Land shape comes from the same district polygons the villages are rasterised from, so they always line up.
  districtPath = pathOf(mapDistricts);
  regionPath = districtPath;
  divisionPath = map.div < 0 ? pathOf(region) : null;
  outsidePath = new Path2D();
  outsidePath.rect(-WORLD_W, -WORLD_H, WORLD_W * 3, WORLD_H * 3);
  outsidePath.addPath(districtPath);
  contextPath = map.div < 0 ? null : pathOf(GEO.districts.filter(d => d.div !== map.div));
  riverPaths = GEO.rivers.map(r => {
    const p = new Path2D();
    for (let i = 0; i < r.pts.length; i += 2) p[i ? 'lineTo' : 'moveTo'](gx(r.pts[i] / 1000) * cellSize, gy(r.pts[i + 1] / 1000) * cellSize);
    return {w: r.w, p};
  }).sort((a, b) => a.w - b.w);
  buildRiverLines();
  cities = seats.filter(s => map.div < 0 || s.div === map.div)
    .map(s => ({name: s.name, major: map.div < 0 ? s.major : true, x: gx(s.lon), y: gy(s.lat)}));
}

// ---------- Persistent prefs (per browser) ----------
const store = (() => {
  try { return Object.assign({sound: true, diff: 'normal', best: {}}, JSON.parse(localStorage.getItem('bengalfront') || '{}')); }
  catch { return {sound: true, diff: 'normal', best: {}}; }
})();
function save() { try { localStorage.setItem('bengalfront', JSON.stringify(store)); } catch {} }

// ---------- Village generation ----------
function neighbors(cell) {
  const x = cell % W;
  const y = (cell - x) / W;
  return [x > 0 ? cell - 1 : -1, x < W - 1 ? cell + 1 : -1, y > 0 ? cell - W : -1, y < H - 1 ? cell + W : -1];
}

function generateVillages() {
  const N = W * H;
  const owner = new Int32Array(N).fill(-1);
  const q = new Int32Array(N);
  let qt = 0, count = 0;
  const seed = cell => { owner[cell] = count++; q[qt++] = cell; };

  for (let top = 0; top < H; top += spacing) {
    for (let left = 0; left < W; left += spacing) {
      const h = Math.imul(left + 1, 73856093) ^ Math.imul(top + 1, 19349663);
      const cx = left + ((h >>> 3) % spacing), cy = top + ((h >>> 13) % spacing);
      let best = -1, distance = Infinity;
      for (let y = top; y < Math.min(top + spacing, H); y++) {
        for (let x = left; x < Math.min(left + spacing, W); x++) {
          const d = (x - cx) ** 2 + (y - cy) ** 2;
          if (cellDist[y * W + x] >= 0 && d < distance) { best = y * W + x; distance = d; }
        }
      }
      if (best >= 0 && ((h >>> 20) & 15) !== 0) seed(best); // a few gaps make village sizes vary
    }
  }

  // Grow all seeds together; a village never crosses a district border.
  let head = 0;
  for (let cell = 0; cell < N; cell++) {
    while (head < qt) {
      const cur = q[head++];
      for (const next of neighbors(cur)) {
        if (next < 0 || owner[next] !== -1 || cellDist[next] !== cellDist[cur]) continue;
        owner[next] = owner[cur];
        q[qt++] = next;
      }
    }
    if (cellDist[cell] >= 0 && owner[cell] === -1) seed(cell);
  }

  // Merge single-cell slivers into a neighbour.
  const cellsOf = Array.from({length: count}, () => []);
  for (let c = 0; c < N; c++) if (owner[c] >= 0) cellsOf[owner[c]].push(c);
  for (let id = 0; id < count; id++) {
    const cells = cellsOf[id];
    if (cells.length !== 1) continue;
    let target = -1;
    for (const n of neighbors(cells[0])) {
      if (n >= 0 && owner[n] >= 0 && owner[n] !== id && cellsOf[owner[n]].length) {
        target = owner[n];
        if (cellDist[n] === cellDist[cells[0]]) break;
      }
    }
    if (target < 0) continue;
    owner[cells[0]] = target;
    cellsOf[target].push(cells[0]);
    cellsOf[id] = [];
  }

  villageAt = new Int32Array(N).fill(-1);
  villages.length = 0;
  for (const cells of cellsOf) {
    if (!cells.length) continue;
    const id = villages.length;
    let sx = 0, sy = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (const c of cells) {
      const x = c % W, y = (c - x) / W;
      sx += x; sy += y; villageAt[c] = id;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const mx = sx / cells.length, my = sy / cells.length;
    const core = minBy(cells, c => (c % W - mx) ** 2 + (Math.floor(c / W) - my) ** 2);
    villages.push({id, x: core % W, y: Math.floor(core / W), x0, y0, x1, y1, district: cellDist[core],
      cells, nb: new Set(), neighbors: null, owner: -1, city: false, fort: false, shaken: 0, num: 0,
      get districtName() { return dinfo[this.district].name; },
      get name() { const z = zinfo[this.zone]; return L(`${z.name} Village ${this.num}`, `${z.name} গ্রাম ${this.num}`); }});
  }
  for (let c = 0; c < N; c++) {
    const id = villageAt[c];
    if (id < 0) continue;
    if (c % W < W - 1) { const o = villageAt[c + 1]; if (o >= 0 && o !== id) { villages[id].nb.add(o); villages[o].nb.add(id); } }
    if (c + W < N) { const o = villageAt[c + W]; if (o >= 0 && o !== id) { villages[id].nb.add(o); villages[o].nb.add(id); } }
  }
  linkFerries();
  for (const v of villages) { v.neighbors = [...v.nb].map(i => villages[i]); v.nb = null; }
  ferries = ferries.map(([a, b]) => [villages[a], villages[b]]);
  for (const [a, b] of ferries) { a.ferry = b; b.ferry = a; }

  markWaterside();
  buildBleed();

  // Static district info: village count, area, centre village, waterside.
  dinfo = mapDistricts.map(d => ({en: d.name, get name() { return dn(this.en); }, div: d.div, res: DIST_RES[d.name] || [], total: 0, km2: 0, sx: 0, sy: 0, waterside: false, center: null, path: null}));

  const counts = new Map();
  for (const v of villages) {
    const district = mapDistricts[v.district].name;
    const n = (counts.get(district) || 0) + 1;
    counts.set(district, n);
    v.num = n;
    v.km2 = v.cells.length * kmPerCell;
    v.size = v.cells.length * 49 / CELLS_PER_VILLAGE; // normalised for costs
    const di = dinfo[v.district];
    di.total++; di.km2 += v.km2; di.sx += v.x; di.sy += v.y;
    if (v.waterside) di.waterside = true;
  }
  for (const [k, di] of dinfo.entries()) {
    const mx = di.sx / Math.max(1, di.total), my = di.sy / Math.max(1, di.total);
    let best = null, bd = Infinity;
    for (const v of villages) {
      if (v.district !== k) continue;
      const d = (v.x - mx) ** 2 + (v.y - my) ** 2;
      if (d < bd) { bd = d; best = v; }
    }
    di.center = best;
  }
  buildZones();
}

// Upazilas: each village joins the upazila under its centre. Pieces that fall in another district
// (border mismatch) or are tiny (city thanas, slivers) join a neighbouring upazila in the same district,
// so every upazila sits inside one district.
function buildZones() {
  const upa = rasterize(GEO.upazilas);
  const key = new Float64Array(villages.length).fill(-1);
  for (const v of villages) {
    let u = upa[v.y * W + v.x];
    if (u < 0) for (const c of v.cells) if (upa[c] >= 0) { u = upa[c]; break; }
    key[v.id] = u < 0 ? -1 : u * 100 + v.district;
  }
  const count = new Map();
  for (const v of villages) if (key[v.id] >= 0) count.set(key[v.id], (count.get(key[v.id]) || 0) + 1);
  const minSize = Math.max(4, Math.round(villages.length / Math.max(1, count.size) * .2));
  const small = kk => kk < 0 || (count.get(kk) || 0) < minSize;
  for (let pass = 0; pass < 40; pass++) {
    let changed = 0;
    for (const v of villages) {
      if (!small(key[v.id])) continue;
      const votes = new Map();
      for (const n of v.neighbors) if (n.district === v.district && !small(key[n.id])) votes.set(key[n.id], (votes.get(key[n.id]) || 0) + 1);
      if (!votes.size) continue;
      let best = -1, bv = 0;
      for (const [kk, c] of votes) if (c > bv) { bv = c; best = kk; }
      if (key[v.id] >= 0) count.set(key[v.id], count.get(key[v.id]) - 1);
      key[v.id] = best;
      count.set(best, count.get(best) + 1);
      changed++;
    }
    if (!changed) break;
  }
  // Leftovers with no usable neighbour (a stray piece across a district line): join the nearest real upazila in the district.
  const stray = villages.filter(v => small(key[v.id]));
  for (const v of stray) {
    let best = -1, bd = Infinity;
    for (const o of villages) {
      if (o.district !== v.district || small(key[o.id])) continue;
      const d = (o.x - v.x) ** 2 + (o.y - v.y) ** 2;
      if (d < bd) { bd = d; best = key[o.id]; }
    }
    if (best >= 0) key[v.id] = best;
  }
  const ids = new Map();
  zinfo = [];
  for (const di of dinfo) di.zones = [];
  for (const v of villages) {
    const kk = key[v.id] >= 0 ? key[v.id] : 1e7 + v.district;  // leftovers form a zone named after the district
    let z = ids.get(kk);
    if (z === undefined) {
      z = zinfo.length;
      ids.set(kk, z);
      const u = kk >= 1e7 ? -1 : Math.floor(kk / 100);
      zinfo.push({u, name: u >= 0 ? GEO.upazilas[u].name : dinfo[v.district].en, district: v.district, total: 0, sx: 0, sy: 0, waterside: false, center: null, cd: Infinity, path: null});
      dinfo[v.district].zones.push(z);
    }
    v.zone = z;
    const zi = zinfo[z];
    zi.total++; zi.sx += v.x; zi.sy += v.y;
    v.num = zi.total;
    if (v.waterside) zi.waterside = true;
  }
  for (const v of villages) {
    const zi = zinfo[v.zone];
    const d = (v.x - zi.sx / zi.total) ** 2 + (v.y - zi.sy / zi.total) ** 2;
    if (d < zi.cd) { zi.cd = d; zi.center = v; }
  }
}

// Connect every island (and any cut-off piece of the map) to the nearest land across the water.
// Borůvka rounds: each separate group links to its closest shore village in another group until all are joined.
function linkFerries() {
  ferries = [];
  const n = villages.length;
  const comp = new Int32Array(n).fill(-1);
  let groups = 0;
  for (const v of villages) {
    if (comp[v.id] >= 0) continue;
    const stack = [v.id];
    comp[v.id] = groups;
    while (stack.length) {
      const id = stack.pop();
      for (const o of villages[id].nb) if (comp[o] < 0) { comp[o] = groups; stack.push(o); }
    }
    groups++;
  }
  if (groups < 2) return;
  // Shore villages: any cell touching water or the map edge.
  const shore = [];
  for (const v of villages) {
    let wet = false;
    for (const c of v.cells) {
      for (const m of neighbors(c)) if (m < 0 || villageAt[m] < 0) { wet = true; break; }
      if (wet) break;
    }
    if (wet) shore.push(v.id);
  }
  const sx = Int32Array.from(shore, id => villages[id].x);
  const sy = Int32Array.from(shore, id => villages[id].y);
  const parent = Array.from({length: groups}, (_, i) => i);
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const sizes = new Array(groups).fill(0);
  for (let i = 0; i < n; i++) sizes[comp[i]]++;
  const main = sizes.indexOf(Math.max(...sizes));
  for (let round = 0; round < 20; round++) {
    const sets = new Set(Array.from({length: groups}, (_, i) => find(i)));
    if (sets.size < 2) break;
    const best = new Map(); // set -> [dist, a, b]
    for (let i = 0; i < shore.length; i++) {
      const si = find(comp[shore[i]]);
      if (si === find(main)) continue; // the mainland is reached by others
      let bd = best.has(si) ? best.get(si)[0] : Infinity, bj = -1;
      for (let j = 0; j < shore.length; j++) {
        const dx = sx[i] - sx[j], dy = sy[i] - sy[j], d = dx * dx + dy * dy;
        if (d < bd && find(comp[shore[j]]) !== si) { bd = d; bj = j; }
      }
      if (bj >= 0) best.set(si, [bd, shore[i], shore[bj]]);
    }
    if (!best.size) break;
    for (const [, a, b] of best.values()) {
      const ra = find(comp[a]), rb = find(comp[b]);
      if (ra === rb) continue;
      parent[ra] = rb;
      villages[a].nb.add(b);
      villages[b].nb.add(a);
      ferries.push([a, b]);
    }
  }
}

// Point-in-polygon against flattened (x1000) rings, even-odd.
function inRings(lon, lat, f) {
  const X = lon * 1000, Y = lat * 1000;
  let inside = false;
  for (const r of f.rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if ((r[i + 1] > Y) !== (r[j + 1] > Y) && X < (r[j] - r[i]) * (Y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
    }
  }
  return inside;
}
const divBoxes = GEO.divisions.map(d => ringsBBox([d]));

// "Waterside" villages touch the Bay of Bengal or a major river. Navies operate there.
function markWaterside() {
  const lonOf = x => (x + .5) * proj.g / COS_LAT + proj.lon0;
  const latOf = y => proj.lat0 - (y + .5) * proj.g;
  const isSea = (x, y) => {
    const lon = lonOf(x), lat = latOf(y);
    if (lat > 22.95 || lon < 88.95 || lon > 92.35) return false;
    return !GEO.divisions.some((d, i) => {
      const b = divBoxes[i];
      return lon >= b.minLon && lon <= b.maxLon && lat >= b.minLat && lat <= b.maxLat && inRings(lon, lat, d);
    });
  };
  const wet = new Uint8Array(W * H);
  for (let c = 0; c < W * H; c++) {
    if (cellDist[c] < 0) continue;
    const x = c % W, y = (c - x) / W;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const xx = x + dx, yy = y + dy;
      if ((xx < 0 || yy < 0 || xx >= W || yy >= H || cellDist[yy * W + xx] < 0) && isSea(xx, yy)) { wet[c] = 1; break; }
    }
  }
  const river = new Uint8Array(W * H);
  for (const r of GEO.rivers) {
    if (r.w < 2) continue;
    for (let i = 2; i < r.pts.length; i += 2) {
      const x1 = gx(r.pts[i - 2] / 1000), y1 = gy(r.pts[i - 1] / 1000), x2 = gx(r.pts[i] / 1000), y2 = gy(r.pts[i + 1] / 1000);
      const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2) + 1;
      for (let k = 0; k <= steps; k++) {
        const x = Math.floor(x1 + (x2 - x1) * k / steps), y = Math.floor(y1 + (y2 - y1) * k / steps);
        if (x >= 0 && y >= 0 && x < W && y < H) river[y * W + x] = 1;
      }
    }
  }
  for (const v of villages) {
    v.coastal = v.cells.some(c => wet[c]);
    v.riverside = !v.coastal && v.cells.some(c => river[c]);
    v.waterside = v.coastal || v.riverside;
  }
}

// Water cells within two steps of land borrow a land colour, so the vector clip never shows gaps.
function buildBleed() {
  bleed = new Map();
  const src = new Int32Array(W * H).fill(-1);
  for (let c = 0; c < W * H; c++) if (villageAt[c] >= 0) src[c] = c;
  for (let pass = 0; pass < 2; pass++) {
    const snap = src.slice();
    for (let c = 0; c < W * H; c++) {
      if (snap[c] >= 0) continue;
      for (const n of neighbors(c)) {
        if (n >= 0 && snap[n] >= 0) {
          src[c] = snap[n];
          if (!bleed.has(snap[n])) bleed.set(snap[n], []);
          bleed.get(snap[n]).push(c);
          break;
        }
      }
    }
  }
}

// ---------- Territory image ----------
function writeCell(c, rgb) {
  const d = imgData.data, i = c * 4;
  d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
}
function paintCell(c) {
  const v = villages[villageAt[c]];
  const o = v.owner;
  let rgb = o < 0 ? neutralRGB[v.id % neutralRGB.length] : ownRGB[o][v.id % 3];
  if (o >= 0) {
    for (const n of neighbors(c)) {
      if (n >= 0 && villageAt[n] >= 0 && villages[villageAt[n]].owner !== o) { rgb = frontRGB[o]; break; }
    }
  }
  writeCell(c, rgb);
  const b = bleed.get(c);
  if (b) for (const w of b) writeCell(w, rgb);
}
function paintVillage(v) {
  for (const c of v.cells) paintCell(c);
  const x0 = Math.max(0, v.x0 - 2), y0 = Math.max(0, v.y0 - 2), x1 = Math.min(W - 1, v.x1 + 2), y1 = Math.min(H - 1, v.y1 + 2);
  if (!dirtyRect) dirtyRect = [x0, y0, x1, y1];
  else {
    dirtyRect[0] = Math.min(dirtyRect[0], x0); dirtyRect[1] = Math.min(dirtyRect[1], y0);
    dirtyRect[2] = Math.max(dirtyRect[2], x1); dirtyRect[3] = Math.max(dirtyRect[3], y1);
  }
}
function paintAll() {
  imgData = tctx.createImageData(W, H);
  for (let c = 0; c < W * H; c++) if (villageAt[c] >= 0) paintCell(c);
  tctx.putImageData(imgData, 0, 0);
  dirtyRect = null;
}
function flushPaint() {
  if (!dirtyRect) return;
  const [x0, y0, x1, y1] = dirtyRect;
  tctx.putImageData(imgData, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  dirtyRect = null;
}

function loadMap(id) {
  currentMap = MAPS.find(m => m.id === id) || MAPS[0];
  store.map = currentMap.id;
  buildGrid(currentMap);
  generateVillages();
  terr.width = W;
  terr.height = H;
  maxZoom = clamp(Math.sqrt(villages.length) / 4, 8, 40);
  document.querySelectorAll('#maps button').forEach(b => b.classList.toggle('on', b.dataset.m === currentMap.id));
  mapTexts();
  if (cw > 1) resize();
}

function mapTexts() {
  $('mapkicker').textContent = L('CAMPAIGN MAP · ' + fmt(villages.length) + ' VILLAGES', 'অভিযানের মানচিত্র · ' + fmt(villages.length) + 'টি গ্রাম');
  $('mapname').textContent = mapTitle(currentMap);
  const avg = villages.reduce((a, v) => a + v.km2, 0) / villages.length;
  $('mapinfo').textContent = L(`${fmt(villages.length)} villages · avg ${avg.toFixed(1)} km²`, `${fmt(villages.length)}টি গ্রাম · গড় ${avg.toFixed(1)} বর্গকিমি`);
}

// ---------- Scenarios ----------
const SCENARIOS = {
  sylhet:  {en: 'Tea hills of Sylhet', bn: 'সিলেটের চা-বাগান', map: 'sylhet', start: 'Sylhet', rivals: 3,
    desc: ['Sylhet division, three rivals close by. Hold 75% to win.', 'সিলেট বিভাগ, কাছেই তিন প্রতিপক্ষ। ৭৫% দখলে জয়।']},
  coast:   {en: 'Hold the coast', bn: 'উপকূল রক্ষা', map: 'bd-quick', start: "Cox's Bazar", rivals: 6, deadline: 90,
    desc: ['Start in Cox’s Bazar. Own 60% of every coastal village by day 90.', 'কক্সবাজারে শুরু। ৯০ দিনের মধ্যে সব উপকূলীয় গ্রামের ৬০% দখল করুন।'],
    goal: () => L(`Coast ${Math.round(coastShare() * 100)}/60%`, `উপকূল ${N(Math.round(coastShare() * 100))}/৬০%`), check: () => coastShare() >= .6},
  capital: {en: 'March on Dhaka', bn: 'ঢাকা অভিমুখে', map: 'bd-quick', start: 'Panchagarh', rivals: 6, deadline: 100,
    desc: ['Start in the far north. Take all of Dhaka district by day 100.', 'সুদূর উত্তরে শুরু। ১০০ দিনের মধ্যে পুরো ঢাকা জেলা দখল করুন।'],
    goal: () => L(`Dhaka ${Math.round(share(distIdx('Dhaka'), 0) * 100)}%`, `ঢাকা ${N(Math.round(share(distIdx('Dhaka'), 0) * 100))}%`), check: () => secured(distIdx('Dhaka'), 0)},
  delta:   {en: 'Sundarbans delta', bn: 'সুন্দরবনের বদ্বীপ', map: 'khulna', start: 'Bagerhat', rivals: 6,
    desc: ['Six rivals crowd Khulna division. Start on the Sundarbans edge; hold 75%.', 'খুলনা বিভাগে ছয় প্রতিপক্ষ। সুন্দরবনের কিনারে শুরু; ৭৫% দখল করুন।']},
};
let scenId = '';
const scen = () => SCENARIOS[scenId] || null;
const distIdx = en => dinfo.findIndex(d => d.en === en);
let coastTotal = 0;
const coastShare = () => { let n = 0; for (const v of villages) if (v.coastal && v.owner === 0) n++; return n / Math.max(1, coastTotal); };
function startScenario() {
  const S = scen(), k = distIdx(S.start);
  const v = k >= 0 ? (dinfo[k].center || villages.find(x => x.district === k)) : pick(villages);
  selected = v;
  start(v, S.rivals);
  banner(L(S.en, S.bn), '#f6c95c');
  log(L('Scenario: ' + S.desc[0], 'দৃশ্যপট: ' + S.desc[1]), 0, true);
  $('status').textContent = L(S.desc[0], S.desc[1]);
  zoomToVillage(v, 3);
  updatePanel();
}

// ---------- Game state ----------
let conquerAll = false;
let autoConquer = false; // spare troops take neighbouring upazilas on their own
let freePlay = false; // after a victory: the game runs on with no goal, so you can keep building and training
let canKeep = false; // won, but villages remain: the player may keep playing
let mil, attacks = [], owned = [];
let wonders = [];  // per district: 1 once its wonder is built
let zbuild = [], zoneOwn = new Int32Array(0), distOwn = new Int32Array(0), selDistrict = -1, selZone = -1;
let factions, started, paused, over, speed, selected, hovered, ticks, stats, history, eliminated, difficulty, logs;
let dirty = true, logDirty = true;
let playerBorders = new Set(), playerHasPort = false, borderDistricts = new Set(), borderZones = new Set();
let lastClick = {v: null, t: 0};
let lastAlert = 0;
let helpWasPaused = false;
const effects = [];

const day = () => Math.floor(ticks / TICKS_PER_DAY) + 1;
const center = v => [(v.x + .5) * cellSize, (v.y + .5) * cellSize];
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const ownerName = o => o < 0 ? L('Neutral land', 'নিরপেক্ষ এলাকা') : names[o];

function reset() {
  for (const v of villages) { v.owner = -1; v.shaken = 0; }
  difficulty = DIFFS[store.diff] ? store.diff : 'normal';
  const d = DIFFS[difficulty];
  factions = names.map((_, i) => ({troops: i ? d.aiStart || 180 : d.start, gold: 100, cooldown: 0, units: {tank: 0, gunboat: 0, frigate: 0, fighter: 0, bomber: 0, missile: 0, launcher: 0}, navalCd: 0, airCd: 0, tech: {}, lab: null}));
  dealPersonas();
  owned = names.map(() => 0);
  zbuild = zinfo.map(() => ({}));
  wonders = dinfo.map(() => 0);
  zoneOwn = new Int32Array(zinfo.length * names.length);
  distOwn = new Int32Array(dinfo.length * names.length);
  selDistrict = selZone = -1;
  attacks = [];
  started = paused = over = false;
  speed = 1;
  selected = hovered = null;
  ticks = 0;
  stats = {captured: 0, lost: 0, peak: 0, built: 0, forts: 0, repelled: 0, strikes: 0, landings: 0};
  mil = {units: Object.fromEntries(Object.keys(UNITS).map(k => [k, 0])), queue: Object.fromEntries(BRANCHES.map(([b]) => [b, []])), airCd: 0, navalCd: 0, missileCd: 0};
  conquerAll = canKeep = freePlay = false;
  scenId = SCENARIOS[store.scen]?.map === currentMap.id ? store.scen : '';
  coastTotal = villages.reduce((a, v) => a + (v.coastal ? 1 : 0), 0);
  autoConquer = difficulty === 'easy';
  if (typeof setAim === 'function') setAim(null);
  if (typeof closeCoach === 'function' && tipNow) { tipNow = null; $('coach').hidden = true; }
  gameId++;
  boats = [];
  parts.length = 0;
  world = {};
  history = [];
  eliminated = new Set();
  effects.length = 0;
  logs = [];
  seenLogs = 0;
  dirty = logDirty = true;
  paintAll();
  $('speed').textContent = N(1) + '×';
  $('status').textContent = L('Choose a starting village on the map.', 'মানচিত্রে একটি শুরুর গ্রাম বেছে নিন।');
  $('end').hidden = true;
  openIntro(false);
  resetView();
  updatePanel();
}

// Grab a compact cluster of neutral villages around v.
function cluster(v, owner, n) {
  const list = [v], seen = new Set([v]);
  for (let i = 0; i < list.length && list.length < n; i++) {
    for (const nb of list[i].neighbors) if (!seen.has(nb) && nb.owner < 0) { seen.add(nb); list.push(nb); }
  }
  for (const c of list.slice(0, n)) take(c, owner, true);
}

function start(village, rivals = names.length - 1) {
  const size = Math.max(1, Math.round(villages.length * .0015));
  cluster(village, 0, size);
  factions[0].troops += size * 8;
  const minD = Math.sqrt(W * H) / 5;
  const starts = [village];
  store.life = store.life || {};
  store.life.games = (store.life.games || 0) + 1;
  save();
  for (let k = 1; k < names.length; k++) {
    if (k > rivals) { eliminated.add(k); continue; }
    let spot = null;
    for (let tries = 0; tries < 400 && !spot; tries++) {
      const c = pick(villages);
      if (c.owner < 0 && c.neighbors.length > 1 && starts.every(s => (s.x - c.x) ** 2 + (s.y - c.y) ** 2 > minD * minD)) spot = c;
    }
    if (!spot) { eliminated.add(k); continue; }
    starts.push(spot);
    cluster(spot, k, size);
    factions[k].troops += size * 8;
  }
  started = true;
  dirty = true;
  ring(village, colors[0], 900);
  log(L('Your banner rises over ' + village.districtName + '.', village.districtName + '-এ আপনার পতাকা উড়ল।'), 0, true);
  recordHistory();
  sound('start');
  setTimeout(tipTick, 1500);
  $('status').textContent = L('Click neutral land or a rival next to you, then Attack — or double-click it.', 'পাশের নিরপেক্ষ এলাকা বা প্রতিপক্ষে ক্লিক করে আক্রমণ দিন — অথবা ডাবল-ক্লিক করুন।');
}

const share = (k, o) => distOwn[k * names.length + o] / Math.max(1, dinfo[k].total);
const secured = (k, o) => o >= 0 && distOwn[k * names.length + o] === dinfo[k].total;
const zshare = (z, o) => zoneOwn[z * names.length + o] / Math.max(1, zinfo[z].total);
const zsecured = (z, o) => o >= 0 && zoneOwn[z * names.length + o] === zinfo[z].total;
const zlabel = z => zinfo[z].name + ', ' + dinfo[zinfo[z].district].name;
const hasBuilding = (o, key) => zbuild.some(b => b[key] === o);
const countBuilding = (o, key) => zbuild.reduce((a, b) => a + (b[key] === o ? 1 : 0), 0);
// Each side may build at most this many of one building per district.
// Cities, defenses and missile bases: one per upazila, any number per district.
const PER_DISTRICT = {barracks: 3, port: 3, airport: 1};
const perDistrictMax = key => PER_DISTRICT[key] ?? Infinity;
const builtInDistrict = (k, key, o) => dinfo[k].zones.reduce((a, z) => a + (zbuild[z][key] === o ? 1 : 0), 0);
const queued = key => Object.values(mil.queue).reduce((a, q) => a + q.filter(x => x.key === key).length, 0);
const unitCap = key => NEEDS[key] ? countBuilding(0, NEEDS[key]) * PER_BASE[key] : Infinity;
// Extra bases of the same type speed up training for that unit.
const trainTime = key => {
  const n = NEEDS[key] ? countBuilding(0, NEEDS[key]) : 1;
  return Math.max(2, Math.ceil(UNITS[key].time / (1 + .5 * Math.max(0, n - 1)) * (tech(0, 'academy') ? .7 : 1)));
};
function trainBlock(key) {
  const u = UNITS[key];
  if (!started || over) return 'start';
  if (NEEDS[key] && !hasBuilding(0, NEEDS[key])) return 'base';
  if (mil.units[key] + queued(key) >= unitCap(key)) return 'full';
  if (mil.queue[u.branch].length >= QUEUE_MAX) return 'queue';
  if (factions[0].gold < u.cost) return 'gold';
  return '';
}
const blockText = (code, key) => ({
  start: L('Not started', 'খেলা শুরু হয়নি'),
  base: NEEDS[key] && L('Need ' + BUILDINGS[NEEDS[key]].name, BUILDINGS[NEEDS[key]].name + ' দরকার'),
  full: L('Base full', 'ঘাঁটি পূর্ণ'), queue: L('Queue full', 'সারি পূর্ণ'), gold: L('Need gold', 'সোনা কম'),
}[code] || '');

function take(v, owner, quiet) {
  const prev = v.owner;
  if (prev === owner) return;
  const k = v.district, z = v.zone, NF = names.length;
  if (prev >= 0) { owned[prev]--; distOwn[k * NF + prev]--; zoneOwn[z * NF + prev]--; }
  if (owner >= 0) { owned[owner]++; distOwn[k * NF + owner]++; zoneOwn[z * NF + owner]++; }
  v.owner = owner;
  paintVillage(v);
  for (const n of v.neighbors) paintVillage(n);
  dirty = true;
  // Buildings fall when their owner drops below half the upazila.
  if (prev >= 0 && zshare(z, prev) < .5) {
    const b = zbuild[z];
    const lostKeys = Object.keys(b).filter(key => b[key] === prev);
    if (lostKeys.length) {
      for (const key of lostKeys) delete b[key];
      const list = lostKeys.map(key => BUILDINGS[key].name).join(', ');
      if (prev === 0) log(L(`You lost your ${list} in ${zlabel(z)}.`, `${zlabel(z)}-এ আপনার ${list} হাতছাড়া হলো।`), owner, true, true);
      else if (owner === 0) log(L(`You destroyed ${names[prev]}’s ${list} in ${zlabel(z)}.`, `${zlabel(z)}-এ ${names[prev]}-এর ${list} ধ্বংস করলেন।`), 0, true);
    }
  }
  if (owner === 0 && !quiet && zsecured(z, 0)) {
    log(L(`${zinfo[z].name} upazila secured — you can build there now.`, `${zinfo[z].name} উপজেলা দখলে — এখন সেখানে নির্মাণ করা যাবে।`), 0);
    if (zinfo[z].center) floatText(zinfo[z].center, L(zinfo[z].name + ' secured', zinfo[z].name + ' দখলে'), '#4fe3b0');
    if (secured(k, 0)) log(L(`All of ${dinfo[k].name} district is yours.`, `পুরো ${dinfo[k].name} জেলা এখন আপনার।`), 0, true);
  }
  if (quiet) return;
  if (owner === 0) stats.captured++;
  if (prev === 0) stats.lost++;
}

function controller(k) {
  const N = names.length;
  for (let o = 0; o < N; o++) if (distOwn[k * N + o] * 2 > dinfo[k].total) return o;
  return -1;
}

function standings() {
  const counts = names.map((_, o) => ({o, villages: owned[o], cities: 0, defenses: 0, districts: 0, resGold: 0, resGrowth: 0}));
  for (const [k, di] of dinfo.entries()) {
    if (!di.res.length) continue;
    const o = controller(k);
    if (o < 0) continue;
    for (const r of di.res) { counts[o].resGold += RESOURCES[r].gold || 0; counts[o].resGrowth += RESOURCES[r].growth || 0; }
  }
  for (const [k, built] of wonders.entries()) {
    if (!built) continue;
    const o = controller(k), fx = WONDER_FX[wonderOf(k)?.[2]];
    if (o < 0 || !fx) continue;
    counts[o].wonders = (counts[o].wonders || 0) + 1;
    counts[o].resGold += fx.gold || 0;
    counts[o].resGrowth += fx.growth || 0;
  }
  for (const b of zbuild) {
    if (b.city >= 0) counts[b.city].cities++;
    if (b.defense >= 0) counts[b.defense].defenses++;
  }
  for (let k = 0; k < dinfo.length; k++) for (let o = 0; o < names.length; o++) if (secured(k, o)) counts[o].districts++;
  return counts;
}

// First 10 cities give +10% each, the next 40 give +3% each.
const cityBoost = c => 1 + .1 * Math.min(10, c.cities) + .03 * clamp(c.cities - 10, 0, 40);
const troopCap = c => (180 + c.villages * 8) * cityBoost(c) * (tech(c.o, 'conscript') ? 1.2 : 1);
const regen = c => (2 + c.villages / 7) * (cityBoost(c) + (c.resGrowth || 0)) * (tech(c.o, 'irrigation') ? 1.15 : 1) * (world.fest > ticks ? 1.25 : 1);
const income = c => (1 + Math.floor(Math.sqrt(c.villages) / 2) + (c.resGold || 0)) * (1 + (tech(c.o, 'jute') ? .25 : 0) + (tech(c.o, 'banking') ? .25 : 0)) * (c.o > 0 ? persona(c.o).gold : world.boom > ticks ? 1.5 : 1);

const tankDiscount = () => Math.min(.4, mil.units.tank * .08);
const landingMult = () => Math.max(1, 1.3 - .06 * mil.units.gunboat) * (tech(0, 'pilots') ? .9 : 1);
const interceptChance = () => Math.min(.75, mil.units.launcher * .25);
const repelChance = () => Math.min(.75, mil.units.fighter * .12 + (tech(0, 'radar') ? .15 : 0));
const airReload = () => Math.max(5, Math.round((36 - 6 * mil.units.bomber) * (1 - .2 * Math.min(3, countBuilding(0, 'airport'))) * (tech(0, 'radar') ? .75 : 1)));

// Troops `attacker` spends to take one village.
function captureCost(v, attacker = 0, mode = 'land') {
  let cost;
  if (v.owner < 0) cost = 12 + Math.ceil(v.size / 8);
  else {
    const density = factions[v.owner].troops / Math.max(1, owned[v.owner]);
    cost = 24 + Math.ceil(v.size / 5) + Math.min(30, Math.floor(density * 1.5));
    const b = zbuild[v.zone];
    if (b.defense === v.owner) cost += 25;
    if (wonders[v.district] && wonderOf(v.district)?.[2] === 'def' && controller(v.district) === v.owner) cost += 20;
    if (b.city === v.owner) cost += 10;
    if (v.owner === 0 && attacker > 0 && v.waterside) cost += Math.min(5, mil.units.frigate) * 8;
    else if (v.owner > 0 && attacker !== v.owner && v.waterside) cost += Math.min(5, factions[v.owner].units?.frigate || 0) * 8;
  }
  if (v.owner >= 0) cost *= 1 + (tech(v.owner, 'embank') ? .15 : 0) + (tech(v.owner, 'fortress') ? .15 : 0);
  if (attacker >= 0 && tech(attacker, 'drill')) cost *= .9;
  cost = Math.ceil(cost);
  if (monsoon() && v.waterside) cost = Math.ceil(cost * 1.25);
  else if (winter()) cost = Math.ceil(cost * .9);
  if (v.shaken > ticks) cost = Math.ceil(cost / 2);
  if (attacker === 0) cost = Math.ceil(cost * (mode === 'naval' ? landingMult() : 1 - tankDiscount()) * (DIFFS[difficulty].cheap || 1));
  else if (attacker > 0) cost = Math.ceil(cost * (mode === 'naval' ? 1.3 : 1 - Math.min(.4, (factions[attacker].units?.tank || 0) * .08)));
  return cost;
}

// ---------- Fronts (attacks) ----------
// District conquest: take every village in district k that isn't yours, whoever owns it.
const inArea = (kind, id, v) => kind === 'z' ? v.zone === id : v.district === id;
function areaFront(kind, id, attacker) {
  const list = [];
  for (const v of villages) if (inArea(kind, id, v) && v.owner !== attacker && v.neighbors.some(n => n.owner === attacker)) list.push(v);
  return list;
}
function areaEstimate(kind, id, attacker = 0) {
  let sum = 0;
  for (const v of villages) if (inArea(kind, id, v) && v.owner !== attacker) sum += captureCost(v, attacker);
  return Math.ceil(sum);
}
const districtEstimate = (k, attacker = 0) => areaEstimate('d', k, attacker);
const areaName = (kind, id) => kind === 'z' ? L(zinfo[id].name + ' upazila', zinfo[id].name + ' উপজেলা') : L(dinfo[id].name + ' district', dinfo[id].name + ' জেলা');

// Attack `target` (owner id, -1 = neutral). With a focus point the front drives toward it, nearest villages first.
// Is there room for one more of your fronts? An order joining an existing front always fits;
// a new manual order bumps the newest automatic front if all slots are full.
const sameFront = (x, target, district, zone) => zone !== null ? x.zone === zone : district !== null ? x.district === district : x.district == null && x.zone == null && x.target === target;
function frontRoom(target, district, zone, force = false) {
  const mine = attacks.filter(x => x.attacker === 0);
  if (mine.some(x => sameFront(x, target, district, zone)) || mine.length < MAX_FRONTS) return true;
  const auto = mine.filter(x => x.auto);
  if (auto.length) { endAttack(auto[auto.length - 1], true); return true; }
  return force;
}
const fullMsg = () => L(`You already have ${MAX_FRONTS} fronts. Recall one (✕ in Orders) or wait for one to finish.`, `আপনার ইতিমধ্যে ${N(MAX_FRONTS)}টি ফ্রন্ট চলছে। আদেশ ট্যাবে ✕ চেপে একটি ফেরান বা শেষ হওয়া পর্যন্ত অপেক্ষা করুন।`);

function launchAttack(attacker, target, troops, from = null, paid = false, focus = null, district = null, zone = null) {
  if (troops < 1 || (target !== null && atPeace(attacker, target))) return null;
  if (attacker === 0 && !frontRoom(target, district, zone, paid)) return null;
  if (!paid) factions[attacker].troops -= troops;
  if (attacker > 0 && target === 0 && Math.random() < repelChance()) {
    troops = Math.floor(troops / 2);
    stats.repelled++;
    log(L('Your fighters intercepted ' + names[attacker] + '’s attack, halving it.', 'আপনার যুদ্ধবিমান ' + names[attacker] + '-এর আক্রমণ অর্ধেক করে দিল।'), 0);
  }
  if (attacker === 0 && target > 0 && Math.random() < Math.min(.6, (factions[target].units?.fighter || 0) * .12)) {
    troops = Math.floor(troops / 2);
    log(L(names[target] + '’s fighters intercepted your attack, halving it.', names[target] + '-এর যুদ্ধবিমান আপনার আক্রমণ অর্ধেক করে দিল।'), target, false, true);
  }
  let a = attacks.find(x => x.attacker === attacker && (zone !== null ? x.zone === zone : district !== null ? x.district === district : x.district == null && x.zone == null && x.target === target));
  const isNew = !a;
  if (isNew) a = {attacker, target, district, zone, troops: 0, heap: new Heap(), seen: new Set(), taken: 0, focus, order: 0};
  else if (focus) {
    a.focus = focus;
    for (const v of a.heap.drain()) a.heap.push(v, prio(a, v));
  }
  const enqueue = v => { if (wants(a, v) && !a.seen.has(v)) { a.seen.add(v); a.heap.push(v, prio(a, v)); } };
  if (from) for (const s of from) for (const n of s.neighbors) enqueue(n);
  else if (isNew && zone !== null) for (const v of areaFront('z', zone, attacker)) enqueue(v);
  else if (isNew && district !== null) for (const v of areaFront('d', district, attacker)) enqueue(v);
  else if (isNew) for (const v of villages) if (v.owner === target && v.neighbors.some(n => n.owner === attacker)) enqueue(v);
  if (isNew) {
    if (!a.heap.size) { factions[attacker].troops += troops; return null; }
    attacks.push(a);
    if (attacker > 0 && target === 0 && performance.now() - lastAlert > 4000) {
      lastAlert = performance.now();
      if (focus) { const fv = villages[villageAt[focus.y * W + focus.x]]; if (fv) march(attacker, fv); }
      log(L(names[attacker] + ' launched an attack on you (' + fmt(troops) + ' troops).', names[attacker] + ' আপনার ওপর আক্রমণ করেছে (' + fmt(troops) + ' সৈন্য)।'), attacker, false, true);
      sound('lost');
    }
  }
  a.troops += troops;
  return a;
}

const wants = (a, v) => !atPeace(a.attacker, v.owner) && (a.zone != null ? v.zone === a.zone && v.owner !== a.attacker
  : a.district != null ? v.district === a.district && v.owner !== a.attacker : v.owner === a.target);

function prio(a, v) {
  if (!a.focus) return a.order++;
  return (v.x - a.focus.x) ** 2 + (v.y - a.focus.y) ** 2;
}

function advance(a) {
  // Villages per tick scale with the force left, so big armies move faster.
  const k = clamp(Math.ceil(a.troops / 20 / 8), 3, 400);
  for (let i = 0; i < k && a.heap.size; i++) {
    const v = a.heap.pop();
    if (!wants(a, v) || !v.neighbors.some(n => n.owner === a.attacker)) { a.seen.delete(v); continue; }
    const cost = captureCost(v, a.attacker);
    if (a.troops < cost) { a.heap.push(v, -1); a.done = true; break; }
    a.troops -= cost;
    if (v.owner >= 0) factions[v.owner].troops = Math.max(0, factions[v.owner].troops - cost / 2);
    take(v, a.attacker);
    a.head = v;
    a.taken++;
    for (const n of v.neighbors) if (wants(a, n) && !a.seen.has(n)) { a.seen.add(n); a.heap.push(n, prio(a, n)); }
  }
  if (!a.heap.size) a.done = true;
  if (!owned[a.attacker]) { a.done = true; a.troops = 0; }
  if (a.done) endAttack(a);
}

function endAttack(a, recalled) {
  attacks = attacks.filter(x => x !== a);
  factions[a.attacker].troops += Math.max(0, a.troops);
  if (a.attacker === 0 && a.auto && !recalled) return;
  if (a.attacker === 0) {
    const area = a.zone != null ? areaName('z', a.zone) : a.district != null ? areaName('d', a.district) : null;
    const what = area || ownerName(a.target);
    log(L((recalled ? 'Recalled attack on ' : 'Attack on ') + what + (recalled ? '' : ' ended') + ': +' + fmt(a.taken) + ' villages.',
      (area ? area + 'য়' : ownerName(a.target) + '-এর বিরুদ্ধে') + (recalled ? ' আক্রমণ ফিরিয়ে আনা হলো' : ' আক্রমণ শেষ') + ': +' + fmt(a.taken) + 'টি গ্রাম।'), 0);
  } else if (a.target === 0 && a.taken) {
    log(L(names[a.attacker] + ' took ' + fmt(a.taken) + ' of your villages.', names[a.attacker] + ' আপনার ' + fmt(a.taken) + 'টি গ্রাম দখল করেছে।'), a.attacker, false, true);
  }
}

function checkEliminations() {
  owned.forEach((n, o) => {
    if (!o || n || eliminated.has(o) || !started) return;
    eliminated.add(o);
    attacks = attacks.filter(a => a.attacker !== o);
    log(L(names[o] + ' has been eliminated.', names[o] + ' নির্মূল হয়েছে।'), o, true);
    banner(L(names[o] + ' eliminated', names[o] + ' নির্মূল'), colors[o]);
  });
}

function checkOutcome() {
  if (over) return;
  const held = owned[0];
  stats.peak = Math.max(stats.peak, held);
  if (freePlay) {
    if (held) return;
    over = true;
    endGame(false);
    return;
  }
  if (conquerAll) {
    if (held && held < villages.length) return;
    over = true;
    endGame(!!held, true);
    return;
  }
  const S = scen();
  if (S?.check && held) {
    if (S.check()) { over = true; endGame(true); return; }
    if (S.deadline && day() > S.deadline) { world.timeout = true; over = true; endGame(false); }
    return;
  }
  const rivalsAlive = owned.some((n, o) => o && n && !factions[o].ally);
  if (held && held < villages.length * .75 && rivalsAlive) return;
  over = true;
  endGame(!!held);
}

function keepBuilding() {
  if (!over || !owned[0]) return;
  freePlay = true;
  canKeep = over = paused = false;
  $('end').hidden = true;
  banner(L('Free play', 'মুক্ত খেলা'), colors[0]);
  log(L('Free play: the campaign is won. Keep building, training and conquering as long as you like.', 'মুক্ত খেলা: অভিযান জয় হয়েছে। যত খুশি নির্মাণ, প্রশিক্ষণ ও দখল চালিয়ে যান।'), 0, true);
  $('status').textContent = L('Free play: no goal, no time limit. Build and train freely.', 'মুক্ত খেলা: কোনো লক্ষ্য বা সময়সীমা নেই। ইচ্ছেমতো নির্মাণ ও প্রশিক্ষণ করুন।');
  updatePanel();
  saveGame();
}

function continueConquest() {
  if (!canKeep) return;
  conquerAll = true;
  canKeep = over = false;
  $('end').hidden = true;
  banner(L('Conquer them all', 'সব দখল করুন'), colors[0]);
  log(L('The campaign continues: take every last village.', 'অভিযান চলছে: প্রতিটি গ্রাম দখল করুন।'), 0, true);
  for (const [o, f] of factions.entries()) if (o && f.ally && owned[o]) {
    f.ally = false;
    f.truceUntil = ticks + 2 * TICKS_PER_DAY;
    log(L(`${names[o]} leaves the alliance — the war for the whole delta begins in 2 days.`, `${names[o]} মিত্রতা ছেড়েছে — ২ দিন পর পুরো বদ্বীপের যুদ্ধ।`), o, true);
  }
  $('status').textContent = L('Total conquest: hold 100% of the map to finish.', 'সম্পূর্ণ বিজয়: শেষ করতে মানচিত্রের 100% দখল করুন।');
  updatePanel();
}

function aiTurn(o, d) {
  const f = factions[o];
  if (f.ally && owned[0] > villages.length * .6 && Math.random() < .03) leaveAlliance(o, true);
  const border = new Map();
  const sample = new Map();
  let any = false;
  for (const v of villages) {
    if (v.owner !== o) continue;
    any = true;
    for (const n of v.neighbors) {
      if (n.owner === o) continue;
      const c = (border.get(n.owner) || 0) + 1;
      border.set(n.owner, c);
      if (Math.random() * c < 1) sample.set(n.owner, n);
    }
  }
  if (!any) return;
  const P = persona(o);
  aiBuild(o, d);
  aiTrain(o, d);
  if (ticks > 20 * TICKS_PER_DAY && aiMilitary(o, d)) return;
  if (attacks.some(a => a.attacker === o) && Math.random() < .6) return;
  if (Math.random() < P.calm && !border.has(-1)) return;
  let target = null;
  const onPlayer = attacks.filter(a => a.target === 0 && a.attacker !== o).length;
  const sparePlayer = ticks < d.grace * TICKS_PER_DAY || onPlayer >= d.gang;
  // On Easy, rivals often leave you alone even when they could attack (hitP).
  const enemies = [...border.keys()].filter(k => k >= 0 && !atPeace(o, k) && !(k === 0 && (sparePlayer || Math.random() > (d.hitP ?? 1))));
  // Allies join your wars first: hit a rival you're fighting (or one attacking you), if they border it.
  let shared = [];
  if (f.ally) {
    const foes = new Set();
    for (const a of attacks) {
      if (a.attacker === 0 && a.target > 0) foes.add(a.target);
      if (a.target === 0 && a.attacker > 0) foes.add(a.attacker);
    }
    shared = enemies.filter(e => foes.has(e));
  }
  // An ally you asked to strike a rival goes after it first.
  if (f.ally && f.focusUntil > ticks && owned[f.focus] && !atPeace(o, f.focus) && border.has(f.focus) && Math.random() < .8) target = f.focus;
  else if (shared.length && Math.random() < .7) target = pick(shared);
  else if (border.has(-1) && (Math.random() < .8 || !enemies.length)) target = -1;
  else if (enemies.length) {
    if (enemies.includes(0) && ((difficulty === 'hard' && Math.random() < .35) || (f.persona === 'warlord' && difficulty !== 'easy' && Math.random() < .25))) target = 0;
    else target = minBy(enemies, e => factions[e].troops / Math.max(1, owned[e]));
  }
  if (target === null) return;
  const troops = Math.floor(f.troops * Math.min(.9, d.ratio * P.ratio));
  const aim = sample.get(target);
  if (troops >= 20) launchAttack(o, target, troops, null, false, aim ? {x: aim.x, y: aim.y} : null);
}

function step() {
  if (!started || paused || over) return;
  const d = DIFFS[difficulty];
  for (let s = 0; s < speed && !over; s++) {
    ticks++;
    const counts = standings();
    factions.forEach((faction, o) => {
      const c = counts[o];
      if (!c.villages) return;
      const cap = troopCap(c);
      const gain = regen(c) * (o ? d.boost : d.pboost);
      if (faction.troops < cap) faction.troops = Math.min(cap, faction.troops + gain);
      faction.gold += income(c);
      if (!o || faction.cooldown-- > 0) return;
      aiResearch(o, d);
      aiTurn(o, d);
      faction.cooldown = d.cd[0] + Math.floor(Math.random() * d.cd[1]);
    });
    if (autoConquer && difficulty !== 'hard' && ticks % 4 === 0) autoTick();
    for (const a of [...attacks]) advance(a);
    trainTick();
    researchTick();
    weatherTick();
    if (ticks % TICKS_PER_DAY === 0) { eventTick(); achCheck(); tipTick(); }
    checkEliminations();
    if (ticks % 5 === 0) recordHistory();
    checkOutcome();
  }
  updatePanel();
}

// Auto-conquer: keep several automatic orders going (more as your army grows), each taking a whole neighbouring upazila.
// Neutral land first, then the rival upazila with the fewest villages left; a reserve stays home.
function autoTick() {
  if (!active() || !owned[0]) return;
  if (dirty) refreshLists();
  const running = attacks.filter(a => a.attacker === 0 && a.auto);
  const manual = attacks.filter(a => a.attacker === 0 && !a.auto).length;
  const maxFronts = Math.min(MAX_FRONTS - manual, clamp(Math.floor(factions[0].troops / 1500) + 3, 3, MAX_FRONTS));
  if (running.length >= maxFronts) return;
  const cap = troopCap(standings()[0]);
  const reserve = Math.max(80, cap * .25);
  let spare = factions[0].troops - reserve;
  if (spare < 30) return;
  const N7 = names.length;
  const options = [];
  for (const z of borderZones) {
    if (zsecured(z, 0) || attacks.some(a => a.attacker === 0 && a.zone === z)) continue;
    let rival = 0;
    for (let o = 1; o < N7; o++) rival += zoneOwn[z * N7 + o];
    options.push({z, left: zinfo[z].total - zoneOwn[z * N7], rival});
  }
  options.sort((a, b) => (a.rival > 0) - (b.rival > 0) || a.left - b.left);
  for (const {z} of options.slice(0, maxFronts - running.length)) {
    const need = areaEstimate('z', z);
    const send = Math.min(spare, Math.max(25, Math.ceil(need * 1.1)));
    if (send < 25 || send < need * .5) break;
    const c = zinfo[z].center;
    const a = launchAttack(0, null, send, null, false, c ? {x: c.x, y: c.y} : null, null, z);
    if (!a) continue;
    a.auto = true;
    spare -= send;
  }
}

function recordHistory() {
  history.push(owned.slice());
  if (history.length > 160) history.shift();
}

// ---------- Player actions ----------
const ratio = () => Number($('power').value) / 100;
const active = () => started && !paused && !over;
const committedTroops = () => Math.floor(factions[0].troops * ratio());
const canAttack = v => active() && !!v && v.owner !== 0 && playerBorders.has(v.owner) && !atPeace(0, v.owner);
const canLanding = v => active() && !!v && v.owner !== 0 && !atPeace(0, v.owner) && v.waterside && mil.units.gunboat > 0 && mil.navalCd <= 0 && playerHasPort;
const canAirstrike = v => active() && !!v && v.owner > 0 && mil.units.bomber > 0 && mil.airCd <= 0 && !atPeace(0, v.owner);

function doAttack(v = selected) {
  if (!canAttack(v)) return;
  const troops = committedTroops();
  if (troops < captureCost(v)) {
    $('status').textContent = L(`Send at least ${captureCost(v)} troops — raise the commitment.`, `কমপক্ষে ${captureCost(v)} সৈন্য পাঠাতে হবে — সংখ্যা বাড়ান।`);
    shake(); sound('deny'); return;
  }
  if (!launchAttack(0, v.owner, troops, null, false, {x: v.x, y: v.y})) { $('status').textContent = fullMsg(); sound('deny'); return; }
  march(0, v);
  ring(v, colors[0], 700);
  floatText(v, '⚔ ' + fmt(troops), '#ffffff');
  $('status').textContent = L(`Sent ${fmt(troops)} troops against ${ownerName(v.owner)}. The front is moving.`, `${fmt(troops)} সৈন্য পাঠানো হলো → ${ownerName(v.owner)}। ফ্রন্ট এগোচ্ছে।`);
  sound('capture');
  updatePanel();
}

const canConquer = k => active() && k >= 0 && !!dinfo[k] && !secured(k, 0) && borderDistricts.has(k);
const canConquerZ = z => active() && z >= 0 && !!zinfo[z] && !zsecured(z, 0) && borderZones.has(z);

// Send just enough troops (or your committed share, if less) to take a whole upazila or district.
function doConquer(id = selDistrict, kind = 'd') {
  const info = kind === 'z' ? zinfo[id] : dinfo[id];
  const ok = kind === 'z' ? canConquerZ(id) : canConquer(id);
  const name = info?.name;
  if (!ok) {
    if (info && active() && !(kind === 'z' ? zsecured(id, 0) : secured(id, 0))) { $('status').textContent = L(`${name} doesn’t touch your land yet — push closer or use a naval landing.`, `${name} এখনো আপনার এলাকার পাশে নয় — কাছে এগোন বা নৌ-অবতরণ করুন।`); sound('deny'); }
    return;
  }
  const need = areaEstimate(kind, id);
  // Send what it takes (at least a small squad), capped by your committed share.
  const troops = Math.min(Math.floor(factions[0].troops * ratio()), Math.max(25, Math.ceil(need * 1.1)));
  if (troops < 20) { $('status').textContent = L('Not enough troops — raise the slider or wait.', 'যথেষ্ট সৈন্য নেই — স্লাইডার বাড়ান বা অপেক্ষা করুন।'); sound('deny'); return; }
  const c = info.center;
  if (!frontRoom(null, kind === 'd' ? id : null, kind === 'z' ? id : null)) { $('status').textContent = fullMsg(); sound('deny'); return; }
  if (!launchAttack(0, null, troops, null, false, c ? {x: c.x, y: c.y} : null, kind === 'd' ? id : null, kind === 'z' ? id : null)) {
    $('status').textContent = L(`Nothing in ${areaName(kind, id)} touches your land right now.`, `${areaName(kind, id)}-এর কোনো অংশ এখন আপনার এলাকার পাশে নেই।`);
    sound('deny');
    dirty = true;
    return;
  }
  if (c) { march(0, c); ring(c, colors[0], 800); floatText(c, '⚔ ' + fmt(troops), '#ffffff'); }
  $('status').textContent = troops >= need
    ? L(`Sent ${fmt(troops)} troops to take all of ${areaName(kind, id)}.`, `পুরো ${areaName(kind, id)} দখলে ${fmt(troops)} সৈন্য পাঠানো হলো।`)
    : L(`Sent ${fmt(troops)} of ~${fmt(need)} troops needed for ${areaName(kind, id)}. It will take part of it.`, `${areaName(kind, id)}-এর জন্য দরকার ~${fmt(need)}, পাঠানো হলো ${fmt(troops)}। এতে আংশিক দখল হবে।`);
  sound('capture');
  updatePanel();
}
const conquerHere = () => { const z = selected ? selected.zone : selZone; if (z >= 0) doConquer(z, 'z'); };
const conquerDistrictHere = () => doConquer(selected ? selected.district : selDistrict, 'd');

// ---------- Wonders ----------
function canWonder(k, o = 0) {
  if (!active() || k < 0 || !wonderOf(k)) return 'run';
  if (wonders[k]) return 'built';
  if (!secured(k, o)) return 'hold';
  if (factions[o].gold < WONDER_COST) return 'gold';
  return '';
}
function buildWonder(k = selDistrict, o = 0) {
  if (canWonder(k, o)) { if (!o) sound('deny'); return; }
  factions[o].gold -= WONDER_COST;
  wonders[k] = 1;
  if (!o) stats.wonders = (stats.wonders || 0) + 1;
  dirty = true;
  const c = dinfo[k].center;
  if (c) {
    const [x, y] = center(c);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, v = .05 + Math.random() * .15;
      particle({k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .05, r: 2.4, c: i % 3 ? '#ffe58a' : '#ffffff', t: performance.now(), d: 900 + Math.random() * 700});
    }
    ring(c, '#ffe58a', 1200);
    ring(c, '#ffe58a', 1200, 300);
  }
  banner(L('Wonder: ' + wonderName(k), 'বিস্ময়: ' + wonderName(k)), o ? colors[o] : '#f6c95c');
  log(L(`${o ? names[o] + ' completed' : 'You completed'} the ${wonderName(k)} in ${dinfo[k].name}: ${wonderBonus(k)}.`,
    `${o ? names[o] : 'আপনি'} ${dinfo[k].name}-এ ${wonderName(k)} নির্মাণ ${o ? 'করেছে' : 'করলেন'}: ${wonderBonus(k)}।`), o, true);
  if (!o) { sound('win'); $('status').textContent = L(`${wonderName(k)} built. Hold over half of ${dinfo[k].name} to keep it.`, `${wonderName(k)} নির্মিত। ধরে রাখতে ${dinfo[k].name}-এর অর্ধেকের বেশি দখলে রাখুন।`); }
  updatePanel();
}

function recall(i) {
  const a = attacks.filter(x => x.attacker === 0)[i];
  if (a) { endAttack(a, true); updatePanel(); }
}

function canBuild(z, key) {
  const B = BUILDINGS[key];
  if (!active() || z < 0) return 'run';
  if (!zsecured(z, 0)) return 'hold';
  if (zbuild[z][key] !== undefined) return 'built';
  if (B.water && !zinfo[z].waterside) return 'water';
  if (builtInDistrict(zinfo[z].district, key, 0) >= perDistrictMax(key)) return 'limit';
  if (factions[0].gold < bcost(key)) return 'gold';
  return '';
}
const buildText = (code, k, key) => ({
  built: L('Already built', 'আগেই নির্মিত'), water: L('Needs a river or coast', 'নদী বা উপকূল দরকার'),
  limit: L(`Max ${perDistrictMax(key)} per district`, `জেলায় সর্বোচ্চ ${perDistrictMax(key)}টি`),
  gold: L(`Needs ${bcost(key)} gold`, `${bcost(key)} সোনা দরকার`),
}[code] || '');

function build(key, z = selZone) {
  if (canBuild(z, key)) { sound('deny'); return; }
  const B = BUILDINGS[key];
  factions[0].gold -= bcost(key);
  zbuild[z][key] = 0;
  if (key === 'city') stats.built++;
  dirty = true;
  if (zinfo[z].center) ring(zinfo[z].center, '#ffe58a', 900);
  const nm = B.name.toLowerCase();
  log(L(`Built ${/^[aeiou]/.test(nm) ? 'an' : 'a'} ${nm} in ${zlabel(z)}.`, `${zlabel(z)}-এ ${B.name} নির্মিত হলো।`), 0, true);
  $('status').textContent = L(`${B.name} built in ${zlabel(z)}: ${B.desc}.`, `${zlabel(z)}-এ ${B.name} তৈরি: ${B.desc}।`);
  sound('build');
  updatePanel();
}

function togglePause(force) {
  if (over && canKeep) { continueConquest(); return; }
  if (!started || over) return;
  paused = force ?? !paused;
  updatePanel();
}

function cycleSpeed() {
  speed = speed === 4 ? 1 : speed * 2;
  $('speed').textContent = N(speed) + '×';
  updatePanel();
}

function setPower(p) {
  $('power').value = p;
  updatePanel();
}

// ---------- Armed forces ----------
function train(key) {
  const u = UNITS[key];
  const q = mil.queue[u.branch];
  const why = trainBlock(key);
  if (why) { $('status').textContent = u.name + ': ' + L(blockText(why, key).toLowerCase() + '.', blockText(why, key) + '।'); sound('deny'); return; }
  factions[0].gold -= u.cost;
  const t = trainTime(key);
  q.push({key, left: t, total: t});
  sound('click');
  updatePanel();
}

function researchBlock(k, o = 0) {
  const f = factions[o], T = TECHS[k];
  if (!started || over) return 'start';
  if (f.tech[k]) return 'done';
  if (f.lab) return 'busy';
  if (T.need && !f.tech[T.need]) return 'need';
  if (f.gold < T.cost) return 'gold';
  return '';
}
function startResearch(k) {
  const why = researchBlock(k);
  if (why) {
    $('status').textContent = why === 'busy' ? L('Your scholars are busy: one project at a time.', 'গবেষকরা ব্যস্ত: একবারে একটি প্রকল্প।')
      : why === 'need' ? L(`Research ${techName(TECHS[k].need)} first.`, `আগে ${techName(TECHS[k].need)} গবেষণা করুন।`)
      : why === 'gold' ? L(`Needs ${TECHS[k].cost} gold.`, `${TECHS[k].cost} সোনা দরকার।`) : '';
    sound('deny');
    return;
  }
  factions[0].gold -= TECHS[k].cost;
  const t = TECHS[k].days * TICKS_PER_DAY;
  factions[0].lab = {k, left: t, total: t};
  $('status').textContent = L(`Researching ${techName(k)}: ready in ${TECHS[k].days} days.`, `${techName(k)} গবেষণা চলছে: ${TECHS[k].days} দিনে শেষ হবে।`);
  sound('click');
  updatePanel();
}
function researchTick() {
  for (const [o, f] of factions.entries()) {
    if (!f.lab || !owned[o]) continue;
    if (--f.lab.left > 0) continue;
    const k = f.lab.k;
    f.tech[k] = 1;
    f.lab = null;
    dirty = true;
    if (o === 0) {
      banner(L('Research: ' + TECHS[k].en, 'গবেষণা: ' + TECHS[k].bn), '#9cc8ff');
      log(L(`Research complete: ${TECHS[k].en} (${TECHS[k].eff[0]}).`, `গবেষণা সম্পন্ন: ${TECHS[k].bn} (${TECHS[k].eff[1]})।`), 0, true);
      sound('build');
    } else if (Math.random() < .5) log(L(`${names[o]} researched ${TECHS[k].en}.`, `${names[o]} ${TECHS[k].bn} গবেষণা করেছে।`), o);
  }
}
// Rivals pick a random available project when they have gold to spare.
function aiResearch(o, d) {
  const f = factions[o];
  if (f.lab || Math.random() > (d.milP ?? .05) * 2 * (f.persona === 'merchant' ? 2 : 1)) return;
  const opts = Object.keys(TECHS).filter(k => !f.tech[k] && (!TECHS[k].need || f.tech[TECHS[k].need]) && f.gold >= TECHS[k].cost + 60);
  if (!opts.length) return;
  const k = pick(opts);
  f.gold -= TECHS[k].cost;
  const t = TECHS[k].days * TICKS_PER_DAY;
  f.lab = {k, left: t, total: t};
}

function trainTick() {
  if (mil.airCd > 0) mil.airCd--;
  if (mil.navalCd > 0) mil.navalCd--;
  if (mil.missileCd > 0) mil.missileCd--;
  for (const [branch] of BRANCHES) {
    const q = mil.queue[branch];
    if (!q.length || --q[0].left > 0) continue;
    const {key} = q.shift();
    if (key === 'infantry') {
      const add = 40 + Math.floor(owned[0] / 5);
      factions[0].troops += add;
      log(L('Infantry joined (+' + fmt(add) + ' troops).', 'পদাতিক যোগ দিল (+' + fmt(add) + ' সৈন্য)।'), 0);
    } else {
      mil.units[key]++;
      log(L(UNITS[key].name + ' ready for service.', UNITS[key].name + ' প্রস্তুত।'), 0);
      sound('build');
    }
  }
}

function nearestPort(v) {
  let best = null, bd = Infinity;
  for (const p of villages) {
    if (p.owner !== 0 || !p.waterside) continue;
    const d = (p.x - v.x) ** 2 + (p.y - v.y) ** 2;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// ---------- Aim mode: press a strike button, then click the target on the map ----------
let aim = null;  // 'landing' | 'air' | 'missile'
const landingReady = () => active() && mil.units.gunboat > 0 && mil.navalCd <= 0 && playerHasPort;
const airReady = () => active() && mil.units.bomber > 0 && mil.airCd <= 0;
const missileReady = () => active() && mil.units.missile > 0 && mil.missileCd <= 0;
const AIMS = {
  landing: {ready: landingReady, can: v => canLanding(v), fire: v => doLanding(v), r: 0, color: '#9cc8ff',
    why: () => !mil.units.gunboat ? L('Train a Gunboat first: build a Naval base in a river or coast upazila, then Forces → Navy.', 'আগে গানবোট তৈরি করুন: নদী বা উপকূলের উপজেলায় নৌঘাঁটি গড়ে বাহিনী → নৌ।')
      : mil.navalCd > 0 ? L('Your gunboats are still reloading.', 'গানবোট এখনো প্রস্তুত হচ্ছে।') : L('You need at least one village on a river or the coast.', 'আপনার অন্তত একটি নদী বা উপকূলের গ্রাম দরকার।'),
    prompt: () => L('Naval landing: click a river or coast village that isn’t yours — it can be far away. Esc cancels.', 'নৌ-অবতরণ: আপনার নয় এমন নদী বা উপকূলের যেকোনো গ্রামে ক্লিক করুন — দূরে হলেও চলবে। Esc চাপলে বাতিল।'),
    bad: () => L('Pick a river or coast village that isn’t yours (and not an ally’s).', 'আপনার বা মিত্রের নয় এমন নদী বা উপকূলের গ্রাম বাছুন।')},
  air: {ready: airReady, can: v => canAirstrike(v), fire: v => doAirstrike(v), r: STRIKE_RADIUS, color: '#ffb347',
    why: () => !mil.units.bomber ? L('Train a Bomber first: build an Air base, then Forces → Air.', 'আগে বোমারু বিমান তৈরি করুন: বিমানঘাঁটি গড়ে বাহিনী → বিমান।') : L('Your bombers are still reloading.', 'বোমারু বিমান এখনো প্রস্তুত হচ্ছে।'),
    prompt: () => L('Airstrike: click an enemy village. The circle shows the area hit. Esc cancels.', 'বিমান হামলা: শত্রুর একটি গ্রামে ক্লিক করুন। বৃত্তটি আঘাতের এলাকা দেখায়। Esc চাপলে বাতিল।'),
    bad: () => L('Pick a village owned by a rival you’re at war with.', 'যুদ্ধরত প্রতিপক্ষের একটি গ্রাম বাছুন।')},
  missile: {ready: missileReady, can: v => canMissile(v), fire: v => doMissile(v), get r() { return missileRadius(); }, color: '#ff5a4d',
    why: () => !mil.units.missile ? L('Train a Missile first: build a Missile base, then Forces → Missiles.', 'আগে ক্ষেপণাস্ত্র তৈরি করুন: ক্ষেপণাস্ত্র ঘাঁটি গড়ে বাহিনী → ক্ষেপণাস্ত্র।') : L('Your launchers are still reloading.', 'লঞ্চার এখনো প্রস্তুত হচ্ছে।'),
    prompt: () => L('Missile strike: click an enemy village. Every enemy village in the circle turns neutral. Esc cancels.', 'ক্ষেপণাস্ত্র হামলা: শত্রুর একটি গ্রামে ক্লিক করুন। বৃত্তের ভেতরের সব শত্রু গ্রাম নিরপেক্ষ হবে। Esc চাপলে বাতিল।'),
    bad: () => L('Pick a village owned by a rival you’re at war with.', 'যুদ্ধরত প্রতিপক্ষের একটি গ্রাম বাছুন।')},
};
function setAim(kind) {
  aim = kind;
  canvas.classList.toggle('aiming', !!kind);
  for (const [k, id] of [['landing', 'landing'], ['air', 'airstrike'], ['missile', 'missile']]) $(id).classList.toggle('armed', aim === k);
}
// Press a strike: fire at the selected village if it's a valid target, otherwise wait for a click on the map.
function useStrike(kind) {
  const A = AIMS[kind];
  if (aim === kind) { setAim(null); $('status').textContent = ''; updatePanel(); return; }
  if (!A.ready()) { $('status').textContent = A.why(); sound('deny'); return; }
  if (selected && A.can(selected)) { setAim(null); A.fire(selected); return; }
  setAim(kind);
  $('status').textContent = A.prompt();
  sound('click');
  updatePanel();
}

function doLanding(v = selected) {
  if (!canLanding(v)) return;
  const troops = committedTroops();
  const cost = captureCost(v, 0, 'naval');
  if (troops < cost) {
    $('status').textContent = L('A landing needs at least ' + cost + ' troops committed.', 'অবতরণে কমপক্ষে ' + cost + ' সৈন্য লাগবে।');
    sound('deny'); return;
  }
  const prev = v.owner;
  factions[0].troops -= troops;
  if (prev >= 0) factions[prev].troops = Math.max(0, factions[prev].troops - cost / 2);
  sail(nearestPort(v), v, 0);
  take(v, 0);
  launchAttack(0, prev, troops - cost, [v], true, {x: v.x, y: v.y});
  mil.navalCd = tech(0, 'pilots') ? 5 : 8;
  stats.landings++;
  log(L('Naval landing in ' + v.districtName + '.', v.districtName + '-এ নৌ-অবতরণ।'), 0, true);
  $('status').textContent = L('Beachhead taken in ' + v.districtName + '. The landing force is pushing inland.', v.districtName + '-এ সৈকত দখল। অবতরণ বাহিনী ভেতরে এগোচ্ছে।');
  sound('capture');
  checkEliminations();
  checkOutcome();
  updatePanel();
}

function doAirstrike(v = selected) {
  if (!canAirstrike(v)) return;
  const enemy = v.owner;
  mil.airCd = airReload();
  stats.strikes++;
  const delay = flyover(airOrigin(0, v), v, colors[0], '#ffb347');
  $('status').textContent = L(`Bombers inbound to ${v.districtName}…`, `বোমারু বিমান ${v.districtName}-এর দিকে যাচ্ছে…`);
  sound('plane');
  updatePanel();
  later(delay, () => {
    let hit = 0;
    for (const o of villages) {
      if (o.owner !== enemy || (o.x - v.x) ** 2 + (o.y - v.y) ** 2 > STRIKE_RADIUS * STRIKE_RADIUS) continue;
      o.shaken = ticks + 24;
      hit++;
    }
    factions[enemy].troops = Math.max(0, factions[enemy].troops - 30 - hit * 2);
    if (zbuild[v.zone].defense === enemy) { delete zbuild[v.zone].defense; log(L(`Airstrike destroyed ${names[enemy]}’s defense in ${v.districtName}.`, `বিমান হামলায় ${v.districtName}-এ ${names[enemy]}-এর প্রতিরক্ষা ধ্বংস।`), 0); }
    dirty = true;
    floatText(v, '−' + N(30 + hit * 2), '#ffb347');
    log(L(`Airstrike on ${names[enemy]} in ${v.districtName}: ${hit} villages hit.`, `${v.districtName}-এ ${names[enemy]}-এর ওপর বিমান হামলা: ${hit}টি গ্রামে আঘাত।`), 0, true);
    $('status').textContent = L(`Airstrike hit ${hit} ${names[enemy]} villages. Their defenses are halved for 3 days.`, `বিমান হামলায় ${names[enemy]}-এর ${hit}টি গ্রামে আঘাত। ৩ দিন তাদের প্রতিরক্ষা অর্ধেক।`);
    sound('strike');
  });
}

// ---------- Missiles ----------
const canMissile = v => active() && !!v && v.owner > 0 && mil.units.missile > 0 && mil.missileCd <= 0 && !atPeace(0, v.owner);

// Turn every `enemy` village within MISSILE_RADIUS of v neutral. Returns villages hit.
function missileImpact(v, enemy) {
  let hit = 0;
  const r2 = missileRadius() ** 2;
  for (const o of villages) {
    if (o.owner !== enemy || (o.x - v.x) ** 2 + (o.y - v.y) ** 2 > r2) continue;
    take(o, -1, enemy !== 0);
    hit++;
  }
  factions[enemy].troops = Math.max(0, factions[enemy].troops - 60 - hit);
  const b = zbuild[v.zone];
  for (const key of Object.keys(b)) if (b[key] === enemy) delete b[key];
  dirty = true;
  return hit;
}

function nearestOf(o, v) {
  let from = null, bd = Infinity;
  for (const x of villages) {
    if (x.owner !== o) continue;
    const d = (x.x - v.x) ** 2 + (x.y - v.y) ** 2;
    if (d < bd) { bd = d; from = x; }
  }
  return from;
}

function doMissile(v = selected) {
  if (!canMissile(v)) return;
  const enemy = v.owner;
  mil.units.missile--;
  mil.missileCd = 3;
  stats.missiles = (stats.missiles || 0) + 1;
  const aaa = Math.min(.75, (factions[enemy].units?.launcher || 0) * .25) + (zbuild[v.zone].defense === enemy ? .25 : 0);
  const intercepted = Math.random() < aaa;
  const delay = launchMissile(nearestOf(0, v), v, '#ff5a4d', intercepted);
  $('status').textContent = L(`Missile launched at ${v.districtName}…`, `${v.districtName}-এর দিকে ক্ষেপণাস্ত্র ছোড়া হলো…`);
  sound('launch');
  updatePanel();
  later(delay, () => {
    if (intercepted) {
      floatText(v, L('Intercepted', 'প্রতিহত'), '#8fd3ff');
      log(L(`${names[enemy]} shot down your missile over ${v.districtName}.`, `${names[enemy]} ${v.districtName}-এর আকাশে আপনার ক্ষেপণাস্ত্র ভূপাতিত করেছে।`), enemy, true, true);
      $('status').textContent = L('Your missile was intercepted.', 'আপনার ক্ষেপণাস্ত্র প্রতিহত হয়েছে।');
      sound('deny');
      return;
    }
    const hit = missileImpact(v, enemy);
    log(L(`Missile hit ${names[enemy]} in ${v.districtName}: ${hit} villages destroyed.`, `${v.districtName}-এ ${names[enemy]}-এর ওপর ক্ষেপণাস্ত্র: ${hit}টি গ্রাম ধ্বংস।`), 0, true);
    banner(L('Missile strike', 'ক্ষেপণাস্ত্র হামলা'), '#ff5a4d');
    $('status').textContent = L(`Missile wiped out ${hit} ${names[enemy]} villages and ${60 + hit} troops.`, `ক্ষেপণাস্ত্রে ${names[enemy]}-এর ${hit}টি গ্রাম ও ${60 + hit} সৈন্য নিশ্চিহ্ন।`);
    sound('strike');
    checkEliminations();
    checkOutcome();
  });
}

// Rivals build in upazilas they fully hold: cities first, then defense and bases.
function aiBuild(o, d) {
  const f = factions[o];
  if (Math.random() > d.cityP * 4 * persona(o).build) return;
  if (f.gold >= WONDER_COST + 60 && Math.random() < .5) {
    const k = dinfo.findIndex((_, i) => !canWonder(i, o));
    if (k >= 0) { buildWonder(k, o); return; }
  }
  const mine = [];
  for (let z = 0; z < zinfo.length; z++) if (zsecured(z, o)) mine.push(z);
  if (!mine.length) return;
  const z = pick(mine), b = zbuild[z], k = zinfo[z].district;
  const order = difficulty === 'easy' ? ['city', 'defense'] : f.persona === 'turtle' ? ['defense', 'city', 'barracks', 'port'] : f.persona === 'striker' ? ['airport', 'port', 'silo', 'city', 'defense', 'barracks'] : ['city', 'defense', 'barracks', 'airport', 'port', 'silo'];
  const want = order.filter(key => b[key] === undefined && (!BUILDINGS[key].water || zinfo[z].waterside)
    && builtInDistrict(k, key, o) < perDistrictMax(key)
    && (key === 'city' || key === 'defense' || !hasBuilding(o, key)));
  if (!want.length) return;
  const key = want[0] === 'city' || Math.random() < .5 ? want[0] : pick(want);
  if (f.gold < BUILDINGS[key].cost) return;
  f.gold -= BUILDINGS[key].cost;
  b[key] = o;
  dirty = true;
  if (key !== 'defense') log(L(`${names[o]} built ${/^[aeiou]/i.test(BUILDINGS[key].name) ? 'an' : 'a'} ${BUILDINGS[key].name.toLowerCase()} in ${zlabel(z)}.`, `${names[o]} ${zlabel(z)}-এ ${BUILDINGS[key].name} নির্মাণ করেছে।`), o);
}

// Rivals train units their bases support.
function aiTrain(o, d) {
  const f = factions[o];
  if (Math.random() > d.milP * persona(o).mil) return;
  const options = Object.keys(NEEDS).filter(key => {
    const n = countBuilding(o, NEEDS[key]);
    return n && f.units[key] < n * PER_BASE[key] && f.gold >= UNITS[key].cost + 40;
  });
  if (!options.length) return;
  const key = pick(options);
  f.gold -= UNITS[key].cost;
  f.units[key]++;
}

// Rivals use their forces: missiles at you, airstrikes and naval landings at whoever is weakest.
function aiMilitary(o, d) {
  const f = factions[o];
  if (f.airCd > 0) f.airCd--;
  if (f.navalCd > 0) f.navalCd--;
  if (Math.random() > d.actP * 4 * persona(o).mil) return false;
  const roll = Math.random();
  if (f.units.missile > 0 && owned[0] > 50 && !atPeace(o, 0) && ticks > d.grace * TICKS_PER_DAY && roll < .3) { aiMissile(o); return true; }
  const enemies = owned.map((n, e) => e).filter(e => e !== o && owned[e] > 0 && !atPeace(o, e) && !(e === 0 && ticks < d.grace * TICKS_PER_DAY));
  if (!enemies.length) return false;
  const foe = difficulty === 'hard' && enemies.includes(0) && Math.random() < .5 ? 0 : minBy(enemies, e => factions[e].troops / Math.max(1, owned[e]));
  if (f.units.bomber > 0 && f.airCd <= 0 && roll < .65) {
    const targets = villages.filter(v => v.owner === foe);
    if (targets.length) { aiAirstrike(o, pick(targets)); f.airCd = Math.max(10, 36 - 6 * f.units.bomber); return true; }
  }
  if (f.units.gunboat > 0 && f.navalCd <= 0) {
    const ports = villages.filter(v => v.owner === o && v.waterside);
    if (!ports.length) return false;
    const port = pick(ports);
    const prey = Math.random() < .6 ? -1 : foe;
    const shore = villages.filter(v => v.owner === prey && v.waterside && !v.neighbors.some(n => n.owner === o));
    if (!shore.length) return false;
    const v = minBy(shore, s => (s.x - port.x) ** 2 + (s.y - port.y) ** 2);
    const cost = captureCost(v, o, 'naval');
    const troops = Math.floor(f.troops * d.ratio);
    if (troops < cost * 3) return false;
    f.troops -= troops;
    if (prey >= 0) factions[prey].troops = Math.max(0, factions[prey].troops - cost / 2);
    sail(port, v, o);
    take(v, o);
    launchAttack(o, prey, troops - cost, [v], true, {x: v.x, y: v.y});
    f.navalCd = 10;
    if (prey === 0) { log(L(`${names[o]} landed troops at ${v.districtName}!`, `${names[o]} ${v.districtName}-এ সৈন্য নামিয়েছে!`), o, true, true); sound('lost'); }
    return true;
  }
  return false;
}

function aiAirstrike(o, v) {
  const enemy = v.owner;
  const delay = flyover(airOrigin(o, v), v, colors[o], colors[o]);
  if (enemy === 0) sound('plane');
  later(delay, () => {
    let hit = 0;
    for (const x of villages) {
      if (x.owner !== enemy || (x.x - v.x) ** 2 + (x.y - v.y) ** 2 > STRIKE_RADIUS * STRIKE_RADIUS) continue;
      x.shaken = ticks + 24;
      hit++;
    }
    factions[enemy].troops = Math.max(0, factions[enemy].troops - 30 - hit * 2);
    if (zbuild[v.zone].defense === enemy) delete zbuild[v.zone].defense;
    dirty = true;
    if (enemy === 0) { log(L(`${names[o]} airstrike on ${v.districtName}: ${hit} of your villages weakened.`, `${v.districtName}-এ ${names[o]}-এর বিমান হামলা: আপনার ${hit}টি গ্রাম দুর্বল।`), o, true, true); sound('strike'); }
  });
}

// A rival fires at you; anti-missile launchers may shoot it down.
function aiMissile(o) {
  const mine = villages.filter(v => v.owner === 0);
  if (!mine.length) return;
  const cityTargets = mine.filter(v => zbuild[v.zone].city === 0);
  const target = cityTargets.length && Math.random() < .5 ? pick(cityTargets) : pick(mine);
  factions[o].units.missile--;
  const intercepted = Math.random() < interceptChance() + (zbuild[target.zone].defense === 0 ? .25 : 0);
  const delay = launchMissile(nearestOf(o, target), target, colors[o], intercepted);
  banner(L(`${names[o]} launched a missile!`, `${names[o]} ক্ষেপণাস্ত্র ছুড়েছে!`), colors[o]);
  sound('launch');
  later(delay, () => {
    if (intercepted) {
      stats.intercepted = (stats.intercepted || 0) + 1;
      floatText(target, L('Intercepted', 'প্রতিহত'), '#8fd3ff');
      log(L('Anti-missile shot down ' + names[o] + '’s missile over ' + target.districtName + '.', 'ক্ষেপণাস্ত্র-প্রতিরোধী ব্যবস্থা ' + target.districtName + '-এর আকাশে ' + names[o] + '-এর ক্ষেপণাস্ত্র ভূপাতিত করেছে।'), 0, true);
      return;
    }
    const hit = missileImpact(target, 0);
    log(L(`${names[o]} missile hit ${target.districtName}: you lost ${hit} villages.`, `${names[o]}-এর ক্ষেপণাস্ত্র ${target.districtName}-এ আঘাত হেনেছে: আপনি ${hit}টি গ্রাম হারালেন।`), o, true, true);
    banner(L('Incoming missile hit', 'শত্রুর ক্ষেপণাস্ত্র আঘাত হেনেছে'), colors[o]);
    sound('lost');
    checkEliminations();
    checkOutcome();
  });
}

// World-level state that later systems (weather, diplomacy) keep; saved with the game.
let world = {};
const worldState = () => world;
function loadWorldState(w) { world = w || {}; }

// ---------- Weather: cyclones and floods ----------
const STORM_NAMES = ['Ashar', 'Bijli', 'Jhor', 'Toofan', 'Megh', 'Shrabon', 'Kalboishakhi', 'Nodi', 'Borsha', 'Dhoa'];
const WARNING_TICKS = 2 * TICKS_PER_DAY;
const stormName = w => w.type !== 'cyclone' ? L('Monsoon flood', 'বর্ষার বন্যা')
  : w.si >= 0 ? L('Cyclone ' + STORM_NAMES[w.si], 'ঘূর্ণিঝড় ' + BN.storms[w.si]) : w.name;

function weatherTick() {
  const w = world.weather;
  if (w) {
    if (ticks >= w.at) landfall(w);
    return;
  }
  const sx = seasonIdx();
  if (ticks < 12 * TICKS_PER_DAY || Math.random() > (sx === 0 || sx === 1 || sx === 3 ? 1.6 : .4) / (TICKS_PER_DAY * 18)) return;
  const coastal = dinfo.map((d, k) => k).filter(k => villages.some(v => v.district === k && v.coastal));
  const river = dinfo.map((d, k) => k).filter(k => dinfo[k].waterside && !coastal.includes(k));
  const cyclone = coastal.length && sx !== 1 && (sx === 0 || sx === 3 || Math.random() < .3 || !river.length);
  const pool = cyclone ? coastal : river;
  if (!pool.length) return;
  const k = pick(pool), c = dinfo[k].center;
  if (!c) return;
  const type = cyclone ? 'cyclone' : 'flood';
  const si = Math.floor(Math.random() * STORM_NAMES.length);
  const r = type === 'cyclone' ? Math.round(Math.sqrt(W * H) / 9) : Math.round(Math.sqrt(W * H) / 16);
  world.weather = {type, k, si, x: c.x, y: c.y, r, at: ticks + WARNING_TICKS};
  const name = stormName(world.weather);
  log(L(`${name} warning: expected to hit ${dinfo[k].name} in 2 days.`, `${name} সতর্কতা: ২ দিনের মধ্যে ${dinfo[k].name}-এ আঘাত হানতে পারে।`), -1, true, owned[0] > 0 && villages.some(v => v.owner === 0 && (v.x - c.x) ** 2 + (v.y - c.y) ** 2 < r * r));
  banner(L(name + ' warning · ' + dinfo[k].name, name + ' সতর্কতা · ' + dinfo[k].name), type === 'cyclone' ? '#9cc8ff' : '#6fb7d8');
}

function landfall(w) {
  world.weather = null;
  const r2 = w.r * w.r;
  const hitBy = names.map(() => 0);
  const districts = new Set();
  const hit = [];
  for (const v of villages) {
    if ((v.x - w.x) ** 2 + (v.y - w.y) ** 2 > r2) continue;
    if (w.type === 'flood' && !v.waterside && Math.random() < .5) continue;
    districts.add(v.zone);
    if (v.owner >= 0) { hitBy[v.owner]++; v.shaken = ticks + 24; hit.push(v); }
  }
  // Villages with no shelter are abandoned and become unclaimed land. A Defense in the upazila protects them,
  // and so does research: Embankments against floods, Cyclone shelters against cyclones.
  const guard = w.type === 'cyclone' ? 'shelters' : 'embank';
  const lost = names.map(() => 0), floor = owned.map(n => Math.max(5, Math.ceil(n * .6)));
  for (const v of hit) {
    const o = v.owner;
    if (o < 0 || zbuild[v.zone].defense === o || tech(o, guard) || owned[o] <= floor[o]) continue;
    if (Math.random() > (w.type === 'cyclone' ? .35 : .25)) continue;
    take(v, -1, true);
    v.shaken = 0;
    lost[o]++;
  }
  hitBy.forEach((n, o) => {
    if (!n) return;
    factions[o].troops = Math.max(0, factions[o].troops - n * (w.type === 'cyclone' ? 4 : 2));
    if (w.type === 'flood') factions[o].gold = Math.max(0, factions[o].gold - n);
  });
  const wrecked = [];
  if (w.type === 'cyclone') {
    for (const z of districts) {
      const b = zbuild[z];
      if (b.defense !== undefined) continue; // shelters and embankments protect the upazila
      for (const key of Object.keys(b)) {
        if (!tech(b[key], 'shelters') && Math.random() < .4) { if (b[key] === 0) wrecked.push(L(BUILDINGS[key].name + ' in ' + zinfo[z].name, zinfo[z].name + '-এর ' + BUILDINGS[key].name)); delete b[key]; }
      }
    }
  }
  dirty = true;
  effects.push({k: 'storm', x: (w.x + .5) * cellSize, y: (w.y + .5) * cellSize, r: w.r * cellSize, t: performance.now(), d: 2600, flood: w.type === 'flood'});
  const yours = hitBy[0], gone = lost[0], goneAll = lost.reduce((a, n) => a + n, 0);
  const name = stormName(w);
  log(L(`${name} hit ${dinfo[w.k].name}` + (yours ? `: ${fmt(yours)} of your villages battered` : '') + (gone ? `, ${fmt(gone)} abandoned and now unclaimed` : '') + (wrecked.length ? `; destroyed your ${wrecked.join(', ')}` : '') + (goneAll - gone > 0 ? `. Rivals lost ${fmt(goneAll - gone)} villages to it` : '') + '.',
    `${name} ${dinfo[w.k].name}-এ আঘাত হেনেছে` + (yours ? `: আপনার ${fmt(yours)}টি গ্রাম ক্ষতিগ্রস্ত` : '') + (gone ? `, ${fmt(gone)}টি জনশূন্য হয়ে এখন কারো নয়` : '') + (wrecked.length ? `; ধ্বংস: ${wrecked.join(', ')}` : '') + (goneAll - gone > 0 ? `। প্রতিপক্ষরা হারিয়েছে ${fmt(goneAll - gone)}টি গ্রাম` : '') + '।'), -1, true, yours > 0);
  banner(L(name + ' makes landfall', name + ' আঘাত হেনেছে'), w.type === 'cyclone' ? '#9cc8ff' : '#6fb7d8');
  if (yours) { sound('lost'); if (w.type === 'cyclone') stats.storms = (stats.storms || 0) + 1; }
}

// ---------- Seasons and events ----------
// The Bengali year has six seasons; here a game year is 60 days, 10 per season.
const SEASONS = [
  {icon: '☀', en: 'Summer', bn: 'গ্রীষ্ম', fx: ['Cyclone season on the coast', 'উপকূলে ঘূর্ণিঝড়ের মৌসুম']},
  {icon: '🌧', en: 'Monsoon', bn: 'বর্ষা', fx: ['Rivers flood: attacks on river and coast villages cost 25% more', 'নদীতে বন্যা: নদী ও উপকূলের গ্রামে আক্রমণে ২৫% বেশি সৈন্য লাগে']},
  {icon: '⛅', en: 'Early autumn', bn: 'শরৎ', fx: ['Calm weather', 'শান্ত আবহাওয়া']},
  {icon: '🌾', en: 'Late autumn', bn: 'হেমন্ত', fx: ['Aman harvest brings gold; cyclones return', 'আমন ধান কাটায় সোনা আসে; আবার ঘূর্ণিঝড়']},
  {icon: '❄', en: 'Winter', bn: 'শীত', fx: ['Dry roads: all attacks cost 10% less', 'শুকনো পথ: সব আক্রমণে ১০% কম সৈন্য লাগে']},
  {icon: '🌸', en: 'Spring', bn: 'বসন্ত', fx: ['Pleasant weather', 'মনোরম আবহাওয়া']},
];
const seasonIdx = () => Math.floor(((day() - 1) % 60) / 10);
const season = () => SEASONS[seasonIdx()];
const monsoon = () => started && seasonIdx() === 1;
const winter = () => started && seasonIdx() === 4;

// Runs once per game day: season changes and random events.
function eventTick() {
  const si = seasonIdx();
  if (world.season !== si) {
    const first = world.season === undefined;
    world.season = si;
    if (!first) {
      const S = SEASONS[si];
      banner(S.icon + ' ' + L(S.en, S.bn), '#9cc8ff');
      log(L(`${S.en} begins. ${S.fx[0]}.`, `${S.bn} শুরু। ${S.fx[1]}।`), -1, true);
      if (si === 0) {   // Pohela Boishakh
        world.fest = ticks + 5 * TICKS_PER_DAY;
        log(L('Pohela Boishakh! New-year festivities: +25% troop growth for 5 days.', 'পহেলা বৈশাখ! নববর্ষের উৎসব: ৫ দিন সৈন্য বৃদ্ধি +২৫%।'), 0, true);
      }
      if (si === 3) {   // Aman harvest
        factions.forEach((f, o) => { if (owned[o]) f.gold += Math.round(30 + owned[o] * .4); });
        if (owned[0]) log(L(`Aman harvest: +${fmt(Math.round(30 + owned[0] * .4))} gold.`, `আমন ধান কাটা: +${fmt(Math.round(30 + owned[0] * .4))} সোনা।`), 0, true);
      }
    }
  }
  if (!world.nextEvent) world.nextEvent = ticks + (8 + Math.floor(Math.random() * 6)) * TICKS_PER_DAY;
  if (ticks < world.nextEvent || !owned[0]) return;
  world.nextEvent = ticks + (8 + Math.floor(Math.random() * 7)) * TICKS_PER_DAY;
  const wet = villages.reduce((a, v) => a + (v.owner === 0 && v.waterside ? 1 : 0), 0);
  const pool = ['jute', 'volunteers', 'cholera'];
  if (wet > 5) pool.push('hilsa', 'hilsa');
  const ev = pick(pool);
  if (ev === 'hilsa') {
    const g = Math.min(400, 20 + wet * 2);
    factions[0].gold += g;
    log(L(`Hilsa season: your river and coast villages land a big catch, +${fmt(g)} gold.`, `ইলিশের মৌসুম: আপনার নদী ও উপকূলের গ্রামে প্রচুর মাছ, +${fmt(g)} সোনা।`), 0, true);
    banner(L('🐟 Hilsa season', '🐟 ইলিশের মৌসুম'), '#9cc8ff');
  } else if (ev === 'jute') {
    world.boom = ticks + 5 * TICKS_PER_DAY;
    log(L('Jute boom: prices soar, +50% gold income for 5 days.', 'পাটের দাম চড়া: ৫ দিন সোনার আয় +৫০%।'), 0, true);
    banner(L('🌿 Jute boom', '🌿 পাটের সুদিন'), '#f6c95c');
  } else if (ev === 'volunteers') {
    const add = Math.round(troopCap(standings()[0]) * .12);
    factions[0].troops += add;
    log(L(`Volunteers rally to your banner: +${fmt(add)} troops.`, `স্বেচ্ছাসেবকরা আপনার পতাকাতলে: +${fmt(add)} সৈন্য।`), 0, true);
    banner(L('✊ Volunteers rally', '✊ স্বেচ্ছাসেবকদের যোগদান'), colors[0]);
  } else {
    // Cholera strikes you or a rival
    const alive = factions.map((f, o) => o).filter(o => owned[o]);
    const o = Math.random() < .4 ? 0 : pick(alive);
    const lost = Math.round(factions[o].troops * .12);
    factions[o].troops -= lost;
    log(o ? L(`Cholera outbreak among ${names[o]}’s troops (−${fmt(lost)}).`, `${names[o]}-এর সেনাদলে কলেরা (−${fmt(lost)})।`)
      : L(`Cholera outbreak in your camps: −${fmt(lost)} troops.`, `আপনার শিবিরে কলেরা: −${fmt(lost)} সৈন্য।`), o, o === 0, o === 0);
  }
}

// ---------- Diplomacy ----------
const TRUCE_TICKS = 10 * TICKS_PER_DAY;
const friendly = o => !!factions[o].ally || factions[o].truceUntil > ticks;
const atPeace = (a, b) => (a === 0 && b > 0 && friendly(b)) || (b === 0 && a > 0 && friendly(a));
const ALLY_COST = 150, AID_TICKS = 5 * TICKS_PER_DAY;
const strength = o => factions[o].troops + owned[o] * 8;

function offerTruce(o) {
  const f = factions[o];
  if (!active() || !owned[o] || atPeace(0, o) || (f.truceCd || 0) > ticks || factions[0].gold < 50) { sound('deny'); return; }
  factions[0].gold -= 50;
  const ratioS = strength(0) / Math.max(1, strength(o));
  const fighting = attacks.some(a => (a.attacker === o && a.target === 0) || (a.attacker === 0 && a.target === o));
  const chance = clamp(.3 + (ratioS - 1) * .35 + (fighting ? .1 : 0) - (world.betrayals || 0) * .15 + persona(o).trust, .05, .9);
  if (Math.random() < chance) {
    makeTruce(o);
    log(L(`${names[o]} accepted a 10-day truce.`, `${names[o]} ১০ দিনের যুদ্ধবিরতিতে রাজি হয়েছে।`), o, true);
  } else {
    f.truceCd = ticks + 3 * TICKS_PER_DAY;
    log(L(`${names[o]} refused your truce (${Math.round(chance * 100)}% chance).`, `${names[o]} যুদ্ধবিরতি প্রত্যাখ্যান করেছে (সম্ভাবনা ছিল ${Math.round(chance * 100)}%)।`), o);
    sound('deny');
  }
  updatePanel();
}

function makeTruce(o) {
  factions[o].truceUntil = ticks + TRUCE_TICKS;
  for (const a of [...attacks]) if ((a.attacker === o && a.target === 0) || (a.attacker === 0 && a.target === o)) endAttack(a, a.attacker === 0);
  banner(L('Truce with ' + names[o], names[o] + '-এর সঙ্গে যুদ্ধবিরতি'), colors[o]);
  sound('build');
}

// Tribute: pay enough gold and any rival takes a 10-day truce, no dice roll. Merchants are cheaper, warlords dearer.
const tributeCost = o => Math.round((60 + strength(o) / 25) * ({merchant: .7, warlord: 1.5}[factions[o].persona] || 1));
function payTribute(o) {
  const cost = tributeCost(o);
  if (!active() || !owned[o] || atPeace(0, o) || factions[0].gold < cost) { sound('deny'); return; }
  factions[0].gold -= cost;
  makeTruce(o);
  log(L(`You paid ${names[o]} ${fmt(cost)} gold in tribute: 10 days of peace.`, `আপনি ${names[o]}-কে ${fmt(cost)} সোনা কর দিলেন: ১০ দিনের শান্তি।`), o, true);
  updatePanel();
}

// Buy an upazila from a rival you're at peace with. Warlords never sell; nobody sells a big share of their land.
function zoneSeller(z) {
  if (z < 0 || !zinfo[z] || !started || over) return -1;
  let best = -1, n = 0;
  for (let o = 1; o < names.length; o++) { const c = zoneOwn[z * names.length + o]; if (c > n && atPeace(0, o)) { n = c; best = o; } }
  return best;
}
const zonePrice = (z, o) => Math.round((80 + zoneOwn[z * names.length + o] * 3) * (factions[o].persona === 'merchant' ? .8 : 1));
function sellBlock(z, o) {
  const f = factions[o];
  if (f.persona === 'warlord') return 'never';
  if ((f.sellCd || 0) > ticks) return 'cd';
  if (zoneOwn[z * names.length + o] > owned[o] * .3) return 'big';
  if (factions[0].gold < zonePrice(z, o)) return 'gold';
  return '';
}
function buyZone(z = selZone) {
  const o = zoneSeller(z);
  if (o < 0 || sellBlock(z, o)) { sound('deny'); return; }
  const price = zonePrice(z, o);
  factions[0].gold -= price;
  factions[o].gold += price;
  factions[o].sellCd = ticks + 3 * TICKS_PER_DAY;
  const keep = Object.keys(zbuild[z]).filter(k => zbuild[z][k] === o);
  let n = 0;
  for (const v of villages) if (v.zone === z && v.owner === o) { take(v, 0, true); n++; }
  for (const k of keep) zbuild[z][k] = 0;
  stats.bought = (stats.bought || 0) + 1;
  if (zinfo[z].center) ring(zinfo[z].center, '#ffe58a', 900);
  log(L(`You bought ${fmt(n)} villages of ${zinfo[z].name} from ${names[o]} for ${fmt(price)} gold.`, `আপনি ${names[o]}-এর কাছ থেকে ${fmt(price)} সোনায় ${zinfo[z].name}-এর ${fmt(n)}টি গ্রাম কিনলেন।`), 0, true);
  banner(L('Bought ' + zinfo[z].name, zinfo[z].name + ' কেনা হলো'), '#ffe58a');
  sound('build');
  updatePanel();
}

// Ask every ally to go after one rival for 8 days; those that border it attack at once.
function callAllies(target) {
  if (!active() || !owned[target] || atPeace(0, target)) return;
  let sent = 0;
  for (const [o, f] of factions.entries()) {
    if (!o || !f.ally || !owned[o] || (f.callCd || 0) > ticks) continue;
    f.focus = target;
    f.focusUntil = ticks + 8 * TICKS_PER_DAY;
    f.callCd = ticks + 3 * TICKS_PER_DAY;
    const v = villages.find(x => x.owner === target && x.neighbors.some(n => n.owner === o));
    if (v && f.troops > 60) { launchAttack(o, target, Math.floor(f.troops * .35), null, false, {x: v.x, y: v.y}); sent++; }
  }
  log(sent ? L(`Your allies march on ${names[target]}.`, `আপনার মিত্ররা ${names[target]}-এর দিকে এগোচ্ছে।`)
    : L(`Your allies will hit ${names[target]} once they reach its border.`, `সীমান্তে পৌঁছালেই আপনার মিত্ররা ${names[target]}-এ আঘাত হানবে।`), 0, true);
  sound('click');
  updatePanel();
}

function breakTruce(o) {
  if (!atPeace(0, o) || factions[o].ally) return;
  factions[o].truceUntil = 0;
  factions[o].truceCd = ticks + 6 * TICKS_PER_DAY;
  world.betrayals = (world.betrayals || 0) + 1;
  log(L(`You broke the truce with ${names[o]}. Other factions will trust you less.`, `আপনি ${names[o]}-এর সঙ্গে যুদ্ধবিরতি ভাঙলেন। অন্যরা আপনাকে কম বিশ্বাস করবে।`), 0, true, true);
  banner(L('War with ' + names[o], names[o] + '-এর সঙ্গে যুদ্ধ'), colors[o]);
  updatePanel();
}

// ---------- Alliances ----------
// An alliance grows out of a truce. Allies never attack you, fight the rivals you fight, and send troops when asked.
function offerAlliance(o) {
  const f = factions[o];
  if (!active() || !owned[o] || f.ally || !(f.truceUntil > ticks) || (f.allyCd || 0) > ticks || factions[0].gold < ALLY_COST) { sound('deny'); return; }
  factions[0].gold -= ALLY_COST;
  const ratioS = strength(0) / Math.max(1, strength(o));
  const bigger = owned.some((n, x) => x && x !== o && n > owned[o]);   // a common threat makes friends
  const allies = factions.filter((x, i) => i && x.ally).length;
  const chance = clamp(.35 + (ratioS - 1) * .25 + (bigger ? .15 : 0) - (world.betrayals || 0) * .2 - allies * .1 + persona(o).trust, .05, .85);
  if (Math.random() < chance) {
    f.ally = true;
    log(L(`${names[o]} joined you in an alliance.`, `${names[o]} আপনার সঙ্গে মিত্রতা করেছে।`), o, true);
    banner(L('Alliance with ' + names[o], names[o] + '-এর সঙ্গে মিত্রতা'), colors[o]);
    sound('win');
  } else {
    f.allyCd = ticks + 4 * TICKS_PER_DAY;
    log(L(`${names[o]} turned down an alliance (${Math.round(chance * 100)}% chance).`, `${names[o]} মিত্রতা প্রত্যাখ্যান করেছে (সম্ভাবনা ছিল ${Math.round(chance * 100)}%)।`), o);
    sound('deny');
  }
  updatePanel();
}

function leaveAlliance(o, byThem = false) {
  const f = factions[o];
  if (!f.ally) return;
  f.ally = false;
  f.truceUntil = byThem ? ticks + 2 * TICKS_PER_DAY : 0;   // they give you two days' notice
  f.truceCd = f.allyCd = ticks + 8 * TICKS_PER_DAY;
  if (byThem) {
    log(L(`${names[o]} left the alliance, fearing your power. War resumes in 2 days.`, `আপনার শক্তিতে ভয় পেয়ে ${names[o]} মিত্রতা ছেড়েছে। ২ দিন পর যুদ্ধ।`), o, true, true);
    banner(L(names[o] + ' left the alliance', names[o] + ' মিত্রতা ছেড়েছে'), colors[o]);
  } else {
    world.betrayals = (world.betrayals || 0) + 2;
    log(L(`You left the alliance with ${names[o]}. Others will trust you much less.`, `আপনি ${names[o]}-এর সঙ্গে মিত্রতা ভাঙলেন। অন্যরা আপনাকে অনেক কম বিশ্বাস করবে।`), 0, true, true);
    banner(L('War with ' + names[o], names[o] + '-এর সঙ্গে যুদ্ধ'), colors[o]);
  }
  updatePanel();
}

function requestAid(o) {
  const f = factions[o];
  if (!active() || !f.ally || (f.aidCd || 0) > ticks) { sound('deny'); return; }
  const amount = Math.floor(f.troops * .15);
  f.aidCd = ticks + AID_TICKS;
  if (amount < 20) {
    log(L(`${names[o]} has no troops to spare right now.`, `${names[o]}-এর এখন দেওয়ার মতো সৈন্য নেই।`), o);
    sound('deny');
    updatePanel();
    return;
  }
  f.troops -= amount;
  factions[0].troops += amount;
  const allyVillage = villages.find(v => v.owner === o);
  const meet = allyVillage && nearestOf(0, allyVillage);
  if (meet) { march(o, meet); floatText(meet, '+' + fmt(amount), colors[o]); }
  log(L(`${names[o]} sent you ${fmt(amount)} troops.`, `${names[o]} আপনাকে ${fmt(amount)} সৈন্য পাঠিয়েছে।`), o, true);
  sound('build');
  updatePanel();
}

function dipButton(o) {
  if (!o || !owned[o] || !started || over) return '';
  const f = factions[o];
  if (f.ally) {
    const ready = (f.aidCd || 0) <= ticks, d = Math.ceil(((f.aidCd || 0) - ticks) / TICKS_PER_DAY);
    return `<span class="ally">🤝 ${L('Ally', 'মিত্র')}</span><button class="dip" data-aid="${o}" ${ready ? '' : 'disabled'}>${ready ? L('Troops', 'সৈন্য চান') : L(`Aid ${d}d`, `সাহায্য ${d} দিন`)}</button><button class="dip war" data-leave="${o}" title="${L('Leave the alliance', 'মিত্রতা ছাড়ুন')}">${L('Leave', 'ছাড়ুন')}</button>`;
  }
  if (atPeace(0, o)) {
    const d = ((f.truceUntil - ticks) / TICKS_PER_DAY).toFixed(1);
    const allyBtn = (f.allyCd || 0) > ticks ? '' : `<button class="dip" data-ally="${o}" ${factions[0].gold < ALLY_COST ? 'disabled' : ''} title="${L('Offer an alliance for 150 gold', '১৫০ সোনায় মিত্রতার প্রস্তাব')}">${L('Ally 150g', 'মিত্রতা ১৫০')}</button>`;
    return `<span class="peace">🕊 ${L(d + 'd', d + ' দিন')}</span>${allyBtn}<button class="dip war" data-war="${o}" title="${L('Declare war', 'যুদ্ধ ঘোষণা')}">${L('War', 'যুদ্ধ')}</button>`;
  }
  const tc = tributeCost(o);
  const tribute = `<button class="dip" data-tribute="${o}" ${factions[0].gold < tc ? 'disabled' : ''} title="${L('Pay tribute: a guaranteed 10-day truce', 'কর দিন: নিশ্চিত ১০ দিনের যুদ্ধবিরতি')}">${L('Tribute ' + fmt(tc) + 'g', 'কর ' + fmt(tc))}</button>`;
  const call = factions.some((x, i) => i && x.ally && owned[i] && (x.callCd || 0) <= ticks) ? `<button class="dip" data-call="${o}" title="${L('Ask your allies to attack this rival', 'মিত্রদের এই প্রতিপক্ষে আক্রমণ করতে বলুন')}">${L('⚔ Allies', '⚔ মিত্র')}</button>` : '';
  if ((f.truceCd || 0) > ticks) { const d = Math.ceil((f.truceCd - ticks) / TICKS_PER_DAY); return `<span class="refused">${L(`Closed ${d}d`, `বন্ধ ${d} দিন`)}</span>${tribute}${call}`; }
  return `<button class="dip" data-truce="${o}" ${factions[0].gold < 50 ? 'disabled' : ''} title="${L('Offer a 10-day truce for 50 gold (may be refused)', '৫০ সোনায় ১০ দিনের যুদ্ধবিরতি প্রস্তাব (প্রত্যাখ্যান হতে পারে)')}">${L('Truce 50g', 'বিরতি ৫০')}</button>${tribute}${call}`;
}

// ---------- Rules page ----------
const RULES = [
  ['🎯', ['Goal', 'লক্ষ্য'], [
    ['Click any village to plant your banner, or start a <b>scenario</b>.', 'যেকোনো গ্রামে ক্লিক করে পতাকা গাড়ুন, অথবা একটি <b>দৃশ্যপট</b> শুরু করুন।'],
    ['<b>Win:</b> hold 75% of the map, or remove every rival (allies win with you).', '<b>জয়:</b> মানচিত্রের ৭৫% দখল, অথবা সব প্রতিপক্ষ নির্মূল (মিত্ররা আপনার সঙ্গে জেতে)।'],
    ['After winning: <b>Keep playing</b> to take everything, or <b>Free play</b> to keep building.', 'জয়ের পর: সব দখলে <b>খেলা চালান</b>, অথবা নির্মাণ চালাতে <b>মুক্ত খেলা</b>।'],
    ['You lose when your last village falls, or a scenario’s time runs out.', 'শেষ গ্রাম হাতছাড়া হলে বা দৃশ্যপটের সময় ফুরালে পরাজয়।']]],
  ['⚔', ['Attacking', 'আক্রমণ'], [
    ['Click land next to your border, then <b>Attack</b> (C): the slider sets how many troops go.', 'সীমান্তের পাশের এলাকায় ক্লিক করে <b>আক্রমণ</b> (C): স্লাইডারে সৈন্যসংখ্যা ঠিক করুন।'],
    ['<b>Double-click</b> or <b>D</b> takes a whole upazila; <b>Shift+D</b> a whole district.', '<b>ডাবল-ক্লিক</b> বা <b>D</b> চাপলে পুরো উপজেলা; <b>Shift+D</b> পুরো জেলা।'],
    ['At most <b>5 fronts</b> at once. Recall one with ✕ in Orders.', 'একসঙ্গে সর্বোচ্চ <b>৫টি ফ্রন্ট</b>। আদেশ ট্যাবে ✕ চেপে ফেরান।'],
    ['<b>Auto-conquer:</b> on in Easy, optional in Normal, none in Hard.', '<b>স্বয়ংক্রিয় দখল:</b> সহজে চালু, সাধারণে ঐচ্ছিক, কঠিনে নেই।'],
    ['Rival land costs more than neutral; defenses, cities and wonders add more.', 'নিরপেক্ষের চেয়ে প্রতিপক্ষের জমিতে বেশি সৈন্য লাগে; প্রতিরক্ষা, শহর ও বিস্ময়ে আরও বেশি।']]],
  ['🏙', ['Building', 'নির্মাণ'], [
    ['Take <b>every village</b> of an upazila, then use the <b>Build</b> tab.', 'কোনো উপজেলার <b>সব গ্রাম</b> দখল করে <b>নির্মাণ</b> ট্যাব খুলুন।'],
    ['<b>City</b>: more troops and growth. <b>Defense</b>: harder to capture, stops missiles and storms.', '<b>শহর</b>: বেশি সৈন্য ও বৃদ্ধি। <b>প্রতিরক্ষা</b>: দখল কঠিন, ক্ষেপণাস্ত্র ও ঝড় ঠেকায়।'],
    ['Per district: 3 army bases, 3 naval bases (river/coast), 1 air base. Missile bases anywhere.', 'প্রতি জেলায়: ৩টি সেনানিবাস, ৩টি নৌঘাঁটি (নদী/উপকূল), ১টি বিমানঘাঁটি। ক্ষেপণাস্ত্র ঘাঁটি যেকোনো উপজেলায়।'],
    ['Hold a whole district to raise its <b>wonder</b> (300 gold); it pays while you hold over half.', 'পুরো জেলা দখলে তার <b>বিস্ময়</b> গড়ুন (৩০০ সোনা); অর্ধেকের বেশি দখলে থাকলে সুবিধা।'],
    ['Buildings fall if you drop below half of their upazila.', 'উপজেলার অর্ধেকের নিচে নামলে স্থাপনা হাতছাড়া হয়।']]],
  ['🚀', ['Forces & strikes', 'বাহিনী ও হামলা'], [
    ['Train units in <b>Forces</b> (up to 50 queued per branch).', '<b>বাহিনী</b> ট্যাবে ইউনিট প্রশিক্ষণ (প্রতি শাখায় ৫০টি পর্যন্ত)।'],
    ['<b>Tanks</b> make attacks cheaper; <b>fighters</b> blunt enemy attacks; <b>frigates</b> guard the coast.', '<b>ট্যাংক</b> আক্রমণ সস্তা করে; <b>যুদ্ধবিমান</b> শত্রুর আক্রমণ কমায়; <b>ফ্রিগেট</b> উপকূল রক্ষা করে।'],
    ['<b>Gunboat</b> → naval landing (L) on any river or coast village.', '<b>গানবোট</b> → যেকোনো নদী/উপকূলের গ্রামে নৌ-অবতরণ (L)।'],
    ['<b>Bomber</b> → airstrike (A). <b>Missile</b> → turns a circle of enemy land neutral (R).', '<b>বোমারু</b> → বিমান হামলা (A)। <b>ক্ষেপণাস্ত্র</b> → শত্রুর একটি বৃত্ত নিরপেক্ষ করে (R)।'],
    ['Press a strike, then <b>click the target</b>. Esc cancels.', 'হামলার বোতাম চেপে <b>লক্ষ্যে ক্লিক</b> করুন। Esc চাপলে বাতিল।']]],
  ['💰', ['Gold & research', 'সোনা ও গবেষণা'], [
    ['Gold comes from villages, district resources (hold over half) and wonders.', 'সোনা আসে গ্রাম, জেলার সম্পদ (অর্ধেকের বেশি দখলে) ও বিস্ময় থেকে।'],
    ['<b>Research</b>: one project at a time; each gives a permanent bonus.', '<b>গবেষণা</b>: একবারে একটি প্রকল্প; প্রতিটি স্থায়ী সুবিধা দেয়।'],
    ['Random events: hilsa catch, jute boom, volunteers, cholera.', 'আকস্মিক ঘটনা: ইলিশ, পাটের সুদিন, স্বেচ্ছাসেবক, কলেরা।']]],
  ['🌦', ['Seasons & storms', 'ঋতু ও ঝড়'], [
    ['Six seasons of 10 days. <b>Monsoon</b>: river/coast attacks +25%. <b>Winter</b>: all attacks −10%.', 'ছয় ঋতু, প্রতিটি ১০ দিন। <b>বর্ষা</b>: নদী/উপকূলে আক্রমণ +২৫%। <b>শীত</b>: সব আক্রমণ −১০%।'],
    ['Pohela Boishakh: +25% growth. Aman harvest: gold for all.', 'পহেলা বৈশাখ: +২৫% বৃদ্ধি। আমন ধান: সবার সোনা।'],
    ['Floods and cyclones come with 2 days’ warning; they kill troops and can turn villages <b>unclaimed</b>.', 'বন্যা ও ঘূর্ণিঝড়ের ২ দিন আগে সতর্কতা; সৈন্য মরে, গ্রাম <b>জনশূন্য</b> হতে পারে।'],
    ['Protect with a <b>Defense</b>, or research <b>Embankments</b> (floods) and <b>Cyclone shelters</b>.', 'রক্ষা পেতে <b>প্রতিরক্ষা</b> গড়ুন, বা <b>বাঁধ</b> (বন্যা) ও <b>ঘূর্ণিঝড় আশ্রয়কেন্দ্র</b> গবেষণা করুন।'],
    ['Hit villages cost half to capture for 3 days.', 'আক্রান্ত গ্রাম ৩ দিন অর্ধেক সৈন্যে দখল করা যায়।']]],
  ['🤝', ['Diplomacy', 'কূটনীতি'], [
    ['In <b>Ranks</b>: offer a truce (50 gold, may fail) or pay <b>tribute</b> (sure peace).', '<b>র‍্যাংক</b> ট্যাবে: যুদ্ধবিরতি প্রস্তাব (৫০ সোনা, ব্যর্থ হতে পারে) বা <b>কর</b> দিন (নিশ্চিত শান্তি)।'],
    ['During a truce, offer an <b>alliance</b> (150): allies fight with you and send troops.', 'যুদ্ধবিরতির সময় <b>মিত্রতা</b> (১৫০): মিত্ররা একসঙ্গে লড়ে ও সৈন্য পাঠায়।'],
    ['<b>Allies: attack</b> sends your allies at one rival. Buy upazilas from rivals at peace.', '<b>মিত্ররা আক্রমণ করুক</b> চাপলে মিত্ররা এক প্রতিপক্ষে চড়াও হয়। শান্তিতে থাকা প্রতিপক্ষের উপজেলা কেনা যায়।'],
    ['Rivals: ⚔ Warlord, 💰 Merchant, 🛡 Turtle, 🚀 Striker. Breaking deals costs trust.', 'প্রতিপক্ষ: ⚔ যুদ্ধবাজ, 💰 বণিক, 🛡 রক্ষণশীল, 🚀 ঝটিকা। চুক্তি ভাঙলে বিশ্বাস কমে।']]],
  ['⌨', ['Keys', 'কী-বোর্ড'], [
    ['<kbd>Space</kbd> pause · <kbd>S</kbd> speed · <kbd>Esc</kbd> cancel', '<kbd>Space</kbd> বিরতি · <kbd>S</kbd> গতি · <kbd>Esc</kbd> বাতিল'],
    ['<kbd>D</kbd> upazila · <kbd>Shift+D</kbd> district · <kbd>C</kbd> attack', '<kbd>D</kbd> উপজেলা · <kbd>Shift+D</kbd> জেলা · <kbd>C</kbd> আক্রমণ'],
    ['<kbd>L</kbd> landing · <kbd>A</kbd> airstrike · <kbd>R</kbd> missile', '<kbd>L</kbd> অবতরণ · <kbd>A</kbd> বিমান · <kbd>R</kbd> ক্ষেপণাস্ত্র'],
    ['<kbd>1–4</kbd> troop share · <kbd>+ −</kbd> zoom · <kbd>0</kbd> whole map', '<kbd>1–4</kbd> সৈন্যের ভাগ · <kbd>+ −</kbd> জুম · <kbd>0</kbd> পুরো মানচিত্র'],
    ['<kbd>H</kbd> rules · <kbd>M</kbd> sound · drag to move the map', '<kbd>H</kbd> নিয়ম · <kbd>M</kbd> শব্দ · টেনে মানচিত্র সরান']]],
];
let rulesWasPaused = false;
function openRules() {
  const bn = lang === 'bn';
  $('rulesbody').innerHTML = RULES.map(([icon, title, items]) => `<section class="rule"><h3>${icon} ${title[bn ? 1 : 0]}</h3><ul>${items.map(i => `<li>${bn ? bnNum(i[1]) : i[0]}</li>`).join('')}</ul></section>`).join('');
  if ($('rules').hidden) { rulesWasPaused = paused; if (started && !over) paused = true; }
  $('rules').hidden = false;
  updatePanel();
}
function closeRules() {
  if ($('rules').hidden) return;
  $('rules').hidden = true;
  if (started && !over) paused = rulesWasPaused;
  updatePanel();
}
$('closerules').onclick = closeRules;
$('openrules').onclick = openRules;
$('openach').onclick = () => { renderAch(); $('achov').hidden = false; };
$('closeach').onclick = () => { $('achov').hidden = true; };
for (const id of ['rules', 'achov']) $(id).addEventListener('pointerdown', e => { if (e.target === $(id)) id === 'rules' ? closeRules() : ($('achov').hidden = true); });

// ---------- Achievements ----------
const ACH = {
  first:    {en: ['First victory', 'Win any campaign'], bn: ['প্রথম বিজয়', 'যেকোনো অভিযানে জয়'], win: () => true},
  normal:   {en: ['Seasoned general', 'Win on Normal or Hard'], bn: ['অভিজ্ঞ সেনাপতি', 'সাধারণ বা কঠিন স্তরে জয়'], win: () => difficulty !== 'easy'},
  hard:     {en: ['Iron will', 'Win on Hard'], bn: ['লৌহ সংকল্প', 'কঠিন স্তরে জয়'], win: () => difficulty === 'hard'},
  blitz:    {en: ['Blitz', 'Win on Hard by day 100'], bn: ['ঝটিকা অভিযান', 'কঠিন স্তরে ১০০ দিনের মধ্যে জয়'], win: () => difficulty === 'hard' && day() <= 100},
  swift:    {en: ['Swift campaign', 'Win any game by day 60'], bn: ['দ্রুত অভিযান', '৬০ দিনের মধ্যে যেকোনো জয়'], win: () => day() <= 60},
  clean:    {en: ['No missiles needed', 'Win without firing a missile'], bn: ['ক্ষেপণাস্ত্র ছাড়াই', 'একটিও ক্ষেপণাস্ত্র না ছুড়ে জয়'], win: () => !stats.missiles},
  total:    {en: ['The whole delta', 'Take every village on a map'], bn: ['পুরো বদ্বীপ', 'মানচিত্রের প্রতিটি গ্রাম দখল'], win: x => x.total},
  allied:   {en: ['Band of brothers', 'Win together with an ally'], bn: ['ভ্রাতৃত্ব', 'মিত্রের সঙ্গে মিলে জয়'], win: x => x.allied},
  storm:    {en: ['Weathered', 'Be hit by a cyclone and still win'], bn: ['ঝড় পেরিয়ে', 'ঘূর্ণিঝড়ের আঘাত সয়েও জয়'], win: () => stats.storms > 0},
  wonders5: {en: ['Wonder builder', 'Build 5 wonders in one game'], bn: ['বিস্ময়ের কারিগর', 'এক খেলায় ৫টি বিস্ময় নির্মাণ'], live: () => stats.wonders >= 5},
  wonders:  {en: ['Wonders of Bengal', 'Hold all 64 wonders at once'], bn: ['বাংলার বিস্ময়', 'একসঙ্গে ৬৪টি বিস্ময়ের মালিক'], live: () => dinfo.length >= 64 && wonders.every((b, k) => b && controller(k) === 0)},
  cities:   {en: ['City planner', 'Own 25 cities at once'], bn: ['নগর পরিকল্পনাবিদ', 'একসঙ্গে ২৫টি শহর'], live: () => countBuilding(0, 'city') >= 25},
  scholar:  {en: ['Scholar', 'Finish every research project'], bn: ['পণ্ডিত', 'সব গবেষণা সম্পন্ন'], live: () => Object.keys(TECHS).every(k => tech(0, k))},
  admiral:  {en: ['Admiral', 'Make 5 naval landings in one game'], bn: ['নৌ-সেনাপতি', 'এক খেলায় ৫টি নৌ-অবতরণ'], live: () => stats.landings >= 5},
  marshal:  {en: ['Sky marshal', 'Launch 10 airstrikes in one game'], bn: ['আকাশের অধিপতি', 'এক খেলায় ১০টি বিমান হামলা'], live: () => stats.strikes >= 10},
  diplomat: {en: ['Diplomat', 'Have 2 allies at the same time'], bn: ['কূটনীতিক', 'একসঙ্গে ২টি মিত্র'], live: () => factions.filter((f, o) => o && f.ally && owned[o]).length >= 2},
  deal:     {en: ['Land deal', 'Buy an upazila from a rival'], bn: ['জমির সওদা', 'প্রতিপক্ষের কাছ থেকে উপজেলা কেনা'], live: () => stats.bought > 0},
  stories:  {en: ['Storyteller', 'Complete every scenario'], bn: ['গল্পকার', 'সব দৃশ্যপট সম্পন্ন'], live: () => Object.keys(SCENARIOS).every(k => store.scenDone?.[k])},
};
function achCheck(win = null) {
  if (!started || !factions) return;
  store.ach = store.ach || {};
  for (const [id, A] of Object.entries(ACH)) {
    if (store.ach[id]) continue;
    if (!(win ? (A.win ? A.win(win) : A.live()) : A.live?.())) continue;
    store.ach[id] = Date.now();
    save();
    const [t, d] = lang === 'bn' ? A.bn : A.en;
    later(win ? 1600 : 0, () => banner('🏆 ' + t, '#f6c95c'));
    log(L(`Achievement unlocked: ${t} (${d}).`, `অর্জন: ${t} (${d})।`), 0, true);
  }
}
function renderAch() {
  const got = store.ach || {}, life = store.life || {};
  const ids = Object.keys(ACH);
  $('achcount').textContent = `${N(ids.filter(i => got[i]).length)}/${N(ids.length)}`;
  $('achlist').innerHTML = ids.map(id => { const [t, d] = lang === 'bn' ? ACH[id].bn : ACH[id].en; return `<div class="ach${got[id] ? ' got' : ''}"><b>${got[id] ? '🏆' : '🔒'} ${t}</b><small>${d}</small></div>`; }).join('');
  $('lifestats').textContent = L(`Games ${fmt(life.games || 0)} · Wins ${fmt(life.wins || 0)} · Villages captured ${fmt(life.captured || 0)} · Wonders built ${fmt(life.wonders || 0)}`,
    `খেলা ${fmt(life.games || 0)} · জয় ${fmt(life.wins || 0)} · দখল করা গ্রাম ${fmt(life.captured || 0)} · নির্মিত বিস্ময় ${fmt(life.wonders || 0)}`);
}

// ---------- Tips for the first games ----------
const TIPS = [
  ['start', () => started && owned[0] > 0, ['Your banner is planted', 'Double-click land next to your border to take a whole upazila. Auto-conquer in the Orders tab can expand for you too.'],
    ['আপনার পতাকা উড়ছে', 'সীমান্তের পাশের এলাকায় ডাবল-ক্লিক করলে পুরো উপজেলা দখলের আদেশ যাবে। আদেশ ট্যাবের স্বয়ংক্রিয় দখলও আপনার হয়ে এলাকা বাড়াতে পারে।']],
  ['zone', () => zinfo.some((_, z) => zsecured(z, 0)), ['An upazila is yours', 'Click inside it and open the Build tab to put up buildings. A City adds troops; bases unlock tanks, ships, planes and missiles.'],
    ['একটি উপজেলা আপনার', 'এর ভেতরে ক্লিক করে নির্মাণ ট্যাবে স্থাপনা গড়ুন। শহর সৈন্য বাড়ায়; ঘাঁটি থেকে ট্যাংক, জাহাজ, বিমান ও ক্ষেপণাস্ত্র আসে।']],
  ['research', () => factions[0].gold >= 150 && !factions[0].lab && !Object.keys(factions[0].tech).length, ['Spend your gold', 'The Research tab gives permanent bonuses. Irrigation or Jute trade are good first picks.'],
    ['সোনা কাজে লাগান', 'গবেষণা ট্যাব স্থায়ী সুবিধা দেয়। শুরুতে সেচব্যবস্থা বা পাট বাণিজ্য ভালো।']],
  ['attacked', () => attacks.some(a => a.target === 0 && a.attacker > 0), ['You’re under attack', 'Red rows in Orders are enemy fronts. Build a Defense, or open Ranks to offer a truce or pay tribute.'],
    ['আপনি আক্রান্ত', 'আদেশ ট্যাবের লাল সারিগুলো শত্রুর ফ্রন্ট। প্রতিরক্ষা গড়ুন, অথবা র‍্যাংক ট্যাবে যুদ্ধবিরতি বা কর দিন।']],
  ['base', () => ['barracks', 'airport', 'port', 'silo'].some(k => hasBuilding(0, k)), ['Base built', 'Open Forces to train units. For strikes, press a strike button in Orders, then click a target on the map.'],
    ['ঘাঁটি তৈরি', 'বাহিনী ট্যাবে ইউনিট প্রশিক্ষণ দিন। হামলার জন্য আদেশ ট্যাবে হামলার বোতাম চেপে মানচিত্রে লক্ষ্যে ক্লিক করুন।']],
  ['district', () => dinfo.some((_, k) => secured(k, 0)), ['A whole district', 'Select it to raise its famous wonder (300 gold): a lasting bonus while you hold over half the district.'],
    ['পুরো একটি জেলা', 'জেলাটি বেছে এর বিখ্যাত বিস্ময় গড়ুন (৩০০ সোনা): জেলার অর্ধেকের বেশি দখলে থাকলে স্থায়ী সুবিধা।']],
  ['rivals', () => day() >= 10, ['Know your rivals', 'Ranks shows each rival’s character. Merchants trade and make peace easily; Warlords rarely do. Buy land from rivals at peace with you.'],
    ['প্রতিপক্ষকে চিনুন', 'র‍্যাংক ট্যাবে প্রত্যেক প্রতিপক্ষের স্বভাব দেখা যায়। বণিক সহজে শান্তি ও বাণিজ্য করে; যুদ্ধবাজ কদাচিৎ। শান্তিতে থাকা প্রতিপক্ষের জমি কেনা যায়।']],
  ['monsoon', () => monsoon(), ['Monsoon', 'Rivers flood: attacks on river and coast villages cost 25% more until the rains end. Winter is the best season to attack.'],
    ['বর্ষা', 'নদীতে বন্যা: বর্ষা শেষ না হওয়া পর্যন্ত নদী ও উপকূলের গ্রামে আক্রমণে ২৫% বেশি সৈন্য লাগে। আক্রমণের সেরা সময় শীত।']],
  ['storm', () => !!world.weather, ['Storm warning', 'Villages hit by a storm can be abandoned and turn unclaimed. A Defense in the upazila protects them; so does research: Embankments (floods) and Cyclone shelters (cyclones).'],
    ['ঝড়ের সতর্কতা', 'ঝড়ে আক্রান্ত গ্রাম জনশূন্য হয়ে কারো দখলে না-ও থাকতে পারে। উপজেলায় প্রতিরক্ষা থাকলে রক্ষা পায়; গবেষণাও রক্ষা করে: বাঁধ (বন্যা) ও ঘূর্ণিঝড় আশ্রয়কেন্দ্র (ঘূর্ণিঝড়)।']],
];
let tipNow = null;
function tipTick() {
  if (store.tipsOff || tipNow || !started || over) return;
  const seen = store.tipsSeen || {};
  const t = TIPS.find(([id, when]) => !seen[id] && when());
  if (t) showCoach(t);
}
function showCoach(t) {
  tipNow = t;
  const [title, text] = lang === 'bn' ? t[3] : t[2];
  $('coachtitle').textContent = '💡 ' + title;
  $('coachtext').textContent = text;
  $('coach').hidden = false;
}
function closeCoach(off) {
  if (tipNow) { store.tipsSeen = store.tipsSeen || {}; store.tipsSeen[tipNow[0]] = 1; }
  if (off) store.tipsOff = true;
  save();
  tipNow = null;
  $('coach').hidden = true;
}
$('coachok').onclick = () => { closeCoach(false); tipTick(); };
$('coachoff').onclick = () => closeCoach(true);

// ---------- Save & resume ----------
const SAVE_KEY = 'bengalfront-save';
const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const fromB64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));

function snapshot() {
  const fac = factions.map(f => JSON.parse(JSON.stringify(f)));
  for (const a of attacks) fac[a.attacker].troops += Math.max(0, a.troops); // troops on the march go home
  const own = new Uint8Array(villages.length);
  villages.forEach((v, i) => { own[i] = v.owner + 1; });
  return {
    v: 2, map: currentMap.id, n: villages.length, difficulty, ticks, speed, conquerAll, autoConquer, freePlay, scen: scenId,
    factions: fac, owners: toB64(own), zbuild, wonders, mil, stats, history, logs: logs.slice(0, 40),
    eliminated: [...eliminated], shaken: villages.filter(v => v.shaken > ticks).map(v => [v.id, v.shaken]),
    world: worldState(), savedAt: Date.now(),
  };
}

function saveGame() {
  if (!started || over) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch {}
}

function readSave() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return s && (s.v === 1 || s.v === 2) ? s : null; } catch { return null; }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch {} }

function resumeGame() {
  const s = readSave();
  if (!s) return;
  if (s.map !== currentMap.id) loadMap(s.map);
  if (villages.length !== s.n) { clearSave(); $('status').textContent = L('That save no longer matches this map version.', 'এই সেভটি মানচিত্রের এই সংস্করণের সঙ্গে মেলে না।'); return; }
  store.diff = s.difficulty;
  reset();
  const own = fromB64(s.owners), NF = names.length;
  villages.forEach((v, i) => {
    v.owner = own[i] - 1;
    if (v.owner >= 0) { owned[v.owner]++; distOwn[v.district * NF + v.owner]++; zoneOwn[v.zone * NF + v.owner]++; }
  });
  for (const [id, until] of s.shaken) villages[id].shaken = until;
  ticks = s.ticks; speed = s.speed || 1; conquerAll = !!s.conquerAll; freePlay = !!s.freePlay; scenId = SCENARIOS[s.scen] ? s.scen : ''; autoConquer = s.difficulty !== 'hard' && (s.autoConquer ?? s.difficulty === 'easy');
  if (s.wonders) wonders = s.wonders;
  if (s.zbuild) zbuild = s.zbuild;
  else (s.dbuild || []).forEach((b, k) => { const c = dinfo[k]?.center; if (c) Object.assign(zbuild[c.zone], b); });
  factions = s.factions; for (const f of factions) { f.tech ||= {}; f.lab ??= null; f.persona ||= pick(Object.keys(PERSONAS)); } mil = s.mil; stats = s.stats; history = s.history; logs = s.logs;
  for (const [b] of BRANCHES) mil.queue[b] ||= [];
  for (const f of factions) { f.units ||= {tank: 0, gunboat: 0, frigate: 0, fighter: 0, bomber: 0, missile: 0, launcher: 0}; f.navalCd ||= 0; f.airCd ||= 0; }
  eliminated = new Set(s.eliminated);
  loadWorldState(s.world);
  seenLogs = logs.length;
  started = true; paused = true; dirty = logDirty = true;
  paintAll();
  $('speed').textContent = N(speed) + '×';
  $('intro').hidden = true;
  log(L('Campaign resumed — press Resume or Space when ready.', 'অভিযান ফিরে এসেছে — প্রস্তুত হলে চালু করুন বা Space চাপুন।'), 0, true);
  $('status').textContent = L('Campaign resumed (paused).', 'অভিযান ফিরে এসেছে (বিরতিতে)।');
  updatePanel();
}

function updateContinue() {
  const s = readSave();
  const btn = $('continue');
  btn.hidden = !s || started;
  if (!s) return;
  const map = MAPS.find(m => m.id === s.map);
  let held = 0;
  try { for (const b of fromB64(s.owners)) if (b === 1) held++; } catch {}
  const sd = Math.floor(s.ticks / TICKS_PER_DAY) + 1;
  btn.innerHTML = `${L('Continue campaign', 'অভিযান চালিয়ে যান')} <small>${esc(map ? mapTitle(map) : s.map)} · ${L('Day ' + sd, 'দিন ' + sd)} · ${L(fmt(held) + ' villages', fmt(held) + 'টি গ্রাম')} · ${DIFFS[s.difficulty]?.label || ''}</small>`;
}

// ---------- Game over ----------
function endGame(won, total = false) {
  const d = day();
  clearSave();
  attacks = [];
  canKeep = won && !total && owned[0] < villages.length;
  $('status').textContent = won ? L('Victory! The delta is yours.', 'বিজয়! বদ্বীপ এখন আপনার।') + (canKeep ? L(' Press Keep playing to take the rest.', ' বাকিটা দখল করতে "খেলা চালান" চাপুন।') : '')
    : L('Defeated. Start a new game to try again.', 'পরাজয়। আবার চেষ্টা করতে নতুন খেলা শুরু করুন।');
  log(won ? L('Victory on day ' + d + '!', 'দিন ' + d + '-এ বিজয়!') : L('Your last village has fallen.', 'আপনার শেষ গ্রামটিও হাতছাড়া হয়েছে।'), won ? 0 : -1, true, !won);
  banner(won ? L('Victory', 'বিজয়') : L('Defeat', 'পরাজয়'), won ? '#f6c95c' : '#ff7a70');
  sound(won ? 'win' : 'lose');
  if (won) achCheck({total, allied: factions.some((f, o) => o && f.ally && owned[o])});
  const key = (scenId ? 'scen:' + scenId : currentMap.id) + ':' + difficulty + (total ? ':all' : '');
  store.life = store.life || {};
  store.life.captured = (store.life.captured || 0) + stats.captured;
  store.life.wonders = (store.life.wonders || 0) + (stats.wonders || 0);
  if (won) store.life.wins = (store.life.wins || 0) + 1;
  if (won && scenId) { store.scenDone = store.scenDone || {}; store.scenDone[scenId] = 1; }
  save();
  const prev = store.best[key];
  let bestLine = '';
  if (won) {
    if (!prev || d < prev) {
      store.best[key] = d;
      save();
      bestLine = prev ? L(`New record! Previous best: day ${prev}.`, `নতুন রেকর্ড! আগের সেরা: দিন ${prev}।`) : L(`First ${DIFFS[difficulty].label} victory on this map.`, `এই মানচিত্রে প্রথম ${DIFFS[difficulty].label} বিজয়।`);
    } else bestLine = L(`Best ${DIFFS[difficulty].label} victory: day ${prev}.`, `সেরা ${DIFFS[difficulty].label} বিজয়: দিন ${prev}।`);
  } else if (prev) bestLine = L(`Best ${DIFFS[difficulty].label} victory: day ${prev}.`, `সেরা ${DIFFS[difficulty].label} বিজয়: দিন ${prev}।`);
  const held = owned[0];
  $('endkick').textContent = (scen() ? L(scen().en, scen().bn) + ' · ' : '') + mapName(currentMap) + ' · ' + DIFFS[difficulty].label;
  $('endtitle').textContent = won ? (total ? L('Total conquest', 'সম্পূর্ণ বিজয়') : factions.some((f, o) => o && f.ally && owned[o]) ? L('Allied victory', 'মিত্রজোটের বিজয়') : L('Victory', 'বিজয়')) : L('Defeat', 'পরাজয়');
  $('conquer').hidden = !canKeep;
  $('freeplay').hidden = !won;
  $('endtitle').style.color = won ? 'var(--gold)' : 'var(--danger)';
  const allied = won && !total && factions.some((f, o) => o && f.ally && owned[o]);
  $('endsub').textContent = allied ? L(`You and your allies hold the delta. Every enemy is gone by day ${d}.`, `আপনি ও আপনার মিত্ররা বদ্বীপ জয় করেছেন। দিন ${d}-এ সব শত্রু নির্মূল।`) : won
    ? (total ? L(`Every one of ${fmt(villages.length)} villages in ${mapName(currentMap)} is yours, on day ${d}.`, `দিন ${d}-এ ${mapName(currentMap)}-এর ${fmt(villages.length)}টি গ্রামের সবই এখন আপনার।`)
      : L(`You united ${Math.round(held / villages.length * 100)}% of ${mapName(currentMap)} in ${d} days. Keep going to take it all?`, `${d} দিনে আপনি ${mapName(currentMap)}-এর ${Math.round(held / villages.length * 100)}% একত্র করেছেন। বাকিটাও দখল করবেন?`))
    : world.timeout ? L(`Time ran out on day ${d}: the scenario goal wasn’t met.`, `দিন ${d}-এ সময় শেষ: দৃশ্যপটের লক্ষ্য পূরণ হয়নি।`) : L(`Your front collapsed on day ${d}.`, `দিন ${d}-এ আপনার ফ্রন্ট ভেঙে পড়েছে।`);
  $('endstats').innerHTML = [[L('Days', 'দিন'), N(d)], [L('Villages', 'গ্রাম'), fmt(held)], [L('Peak', 'সর্বোচ্চ'), fmt(stats.peak)], [L('Captured', 'দখল'), fmt(stats.captured)], [L('Lost', 'হারানো'), fmt(stats.lost)], [L('Cities built', 'নির্মিত শহর'), N(stats.built)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('best').textContent = bestLine;
  setTimeout(() => { if (over) $('end').hidden = false; }, 1100);
  updatePanel();
}

// ---------- Log & banner ----------
function log(text, owner = -1, big = false, bad = false) {
  logs.unshift({text, owner, day: ticks === undefined ? 1 : day(), big, bad});
  if (logs.length > 60) logs.pop();
  logDirty = true;
}

function renderLog() {
  if (!logDirty) return;
  logDirty = false;
  $('log').innerHTML = logs.length ? logs.map(l =>
    `<li class="${l.big ? 'big' : ''}${l.bad ? ' bad' : ''}"><time>${L('D' + l.day, 'দিন ' + l.day)}</time><i class="dot" style="background:${l.owner >= 0 ? colors[l.owner] : '#8fa99d'}"></i><span>${esc(l.text)}</span></li>`
  ).join('') : `<li class="empty">${L('No dispatches yet. Plant your banner to begin.', 'এখনো কোনো খবর নেই। শুরু করতে পতাকা গাড়ুন।')}</li>`;
  $('logcount').textContent = logs.length ? L(logs.length + ' events', logs.length + 'টি ঘটনা') : '';
}

function banner(text, color) {
  const b = $('banner');
  b.textContent = text;
  b.style.setProperty('--c', color);
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
}

function shake() {
  if (reduceMotion) return;
  $('attack').animate([{transform: 'translateX(0)'}, {transform: 'translateX(-4px)'}, {transform: 'translateX(4px)'}, {transform: 'translateX(0)'}], {duration: 220});
}

// ---------- Sound ----------
let actx;
const tunes = {
  capture: [[520, .06], [780, .08]], lost: [[220, .12], [165, .16]], build: [[440, .07], [660, .07], [880, .12]],
  win: [[523, .14], [659, .14], [784, .14], [1046, .3]], lose: [[311, .22], [233, .34]],
  start: [[392, .08], [588, .14]], click: [[880, .035]], deny: [[180, .09]], strike: [[140, .08], [90, .25]],
  launch: [[180, .05], [260, .06], [380, .08], [560, .14]], plane: [[330, .12], [300, .14], [270, .2]]
};
function sound(kind) {
  if (!store.sound) return;
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    for (const [freq, dur] of tunes[kind]) {
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(.09, t + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, t + dur);
      osc.connect(gain).connect(actx.destination);
      osc.start(t);
      osc.stop(t + dur + .02);
      t += dur * .8;
    }
  } catch {}
}

// ---------- Effects ----------
function ring(v, color, d = 650, delay = 0) {
  const [x, y] = center(v);
  effects.push({k: 'ring', x, y, color, t: performance.now() + delay, d});
}
function floatText(v, text, color) {
  const [x, y] = center(v);
  effects.push({k: 'text', x, y, text, color, t: performance.now(), d: 1200});
}

// ---------- Animated sprites: boats, planes, soldiers, tanks, missiles ----------
// Strike effects land after the animation; `later` drops them if a new game started meanwhile.
let gameId = 0;
function later(ms, fn) {
  const g = gameId;
  setTimeout(() => { if (g === gameId && started && !over) { fn(); updatePanel(); } }, ms);
}
const parts = [];          // smoke, sparks and wake particles
let shakeUntil = 0, shakeAmt = 0;
const pxNow = () => 1 / vt().s;   // world units per screen pixel
const spriteK = () => clamp(Math.sqrt(view.zoom), 1, 1.8);

// Major rivers as world-space polylines; boats drift along them.
let riverLines = [], boats = [];
function buildRiverLines() {
  riverLines = [];
  for (const r of GEO.rivers) {
    if (r.w < 2 || r.pts.length < 4) continue;
    const n = r.pts.length / 2, xs = new Float32Array(n), ys = new Float32Array(n), cum = new Float32Array(n);
    let inside = 0;
    for (let i = 0; i < n; i++) {
      xs[i] = gx(r.pts[2 * i] / 1000) * cellSize;
      ys[i] = gy(r.pts[2 * i + 1] / 1000) * cellSize;
      if (i) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
      const cx = Math.floor(xs[i] / cellSize), cy = Math.floor(ys[i] / cellSize);
      if (cx >= 0 && cy >= 0 && cx < W && cy < H && cellDist[cy * W + cx] >= 0) inside++;
    }
    if (cum[n - 1] > 20 && inside > n / 3) riverLines.push({xs, ys, cum, len: cum[n - 1]});
  }
}
function ownerAtWorld(x, y) {
  const cx = Math.floor(x / cellSize), cy = Math.floor(y / cellSize);
  if (cx < 0 || cy < 0 || cx >= W || cy >= H) return -2;
  const id = villageAt[cy * W + cx];
  return id < 0 ? -2 : villages[id].owner;
}
function along(b) {
  const line = riverLines[b.li], cum = line.cum;
  let i = b.i;
  while (i < cum.length - 2 && cum[i + 1] < b.s) i++;
  while (i > 0 && cum[i] > b.s) i--;
  b.i = i;
  const f = (b.s - cum[i]) / (cum[i + 1] - cum[i] || 1);
  b.x = line.xs[i] + (line.xs[i + 1] - line.xs[i]) * f;
  b.y = line.ys[i] + (line.ys[i + 1] - line.ys[i]) * f;
  b.a = Math.atan2(line.ys[i + 1] - line.ys[i], line.xs[i + 1] - line.xs[i]);
}
function spawnBoat(owner) {
  for (let t = 0; t < 40; t++) {
    const li = Math.floor(Math.random() * riverLines.length);
    const b = {li, s: Math.random() * riverLines[li].len, i: 0, dir: Math.random() < .5 ? 1 : -1, owner,
      v: (owner < 0 ? .003 : .006) * (.6 + Math.random() * .8), bob: Math.random() * 6};
    along(b);
    const o = ownerAtWorld(b.x, b.y);
    if (o === -2 || (owner >= 0 && o !== owner)) continue;
    return b;
  }
  return null;
}
let boatCheck = 0;
function updateBoats(now, dt) {
  if (!riverLines.length) return;
  if (now - boatCheck > 1000 && started && factions) {
    boatCheck = now;
    // Navy patrols: each faction's gunboats and frigates sail rivers inside its own land.
    boats = boats.filter(b => b.owner < 0 || ownerAtWorld(b.x, b.y) === b.owner);
    for (let o = 0; o < names.length; o++) {
      const u = o === 0 ? mil.units : factions[o].units || {};
      const want = owned[o] ? Math.min(6, (u.gunboat || 0) + (u.frigate || 0)) : 0;
      let n = boats.filter(b => b.owner === o).length;
      while (n > want) { boats.splice(boats.findIndex(b => b.owner === o), 1); n--; }
      for (; n < want; n++) { const b = spawnBoat(o); if (!b) break; boats.push(b); }
    }
  }
  for (const b of boats) {
    b.s += b.dir * b.v * dt;
    const len = riverLines[b.li].len;
    if (b.s < 0) { b.s = 0; b.dir = 1; } else if (b.s > len) { b.s = len; b.dir = -1; }
    along(b);
  }
}

function drawBoat(x, y, head, owner, L, now, bob = 0) {
  const w = L * .34;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(head + Math.sin(now / 500 + bob) * .05);
  // Wake: two foam lines and a soft trail behind the stern
  const pulse = (now / 600 + bob) % 1;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const t = (pulse + i * .5) % 1;
    ctx.strokeStyle = `rgba(235, 248, 255, ${.55 * (1 - t)})`;
    ctx.lineWidth = L * .06;
    ctx.beginPath();
    ctx.moveTo(-L * .45, -w * .45); ctx.lineTo(-L * (.6 + t * .9), -w * (.6 + t * 1.3));
    ctx.moveTo(-L * .45, w * .45); ctx.lineTo(-L * (.6 + t * .9), w * (.6 + t * 1.3));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(235, 248, 255, .22)';
  ctx.beginPath(); ctx.ellipse(-L * .75, 0, L * .35, w * .35, 0, 0, Math.PI * 2); ctx.fill();
  // Bow wave
  ctx.strokeStyle = 'rgba(235, 248, 255, .6)';
  ctx.lineWidth = L * .05;
  ctx.beginPath(); ctx.arc(L * .5, 0, w * .75, -1.1, 1.1); ctx.stroke();
  // Hull
  ctx.beginPath();
  ctx.moveTo(L * .68, 0);
  ctx.bezierCurveTo(L * .45, -w * .8, -L * .1, -w * .62, -L * .48, -w * .5);
  ctx.lineTo(-L * .52, 0);
  ctx.lineTo(-L * .48, w * .5);
  ctx.bezierCurveTo(-L * .1, w * .62, L * .45, w * .8, L * .68, 0);
  ctx.closePath();
  if (owner < 0) {
    ctx.fillStyle = '#8a5a35';
    ctx.fill();
    ctx.lineWidth = L * .07; ctx.strokeStyle = 'rgba(8, 22, 24, .85)'; ctx.stroke();
    ctx.fillStyle = '#e9d9b0';  // the woven roof of a country boat
    ctx.fillRect(-L * .25, -w * .32, L * .4, w * .64);
    ctx.restore();
    return;
  }
  const g = ctx.createLinearGradient(0, -w, 0, w);
  g.addColorStop(0, '#8d9aa2'); g.addColorStop(.5, '#6b7880'); g.addColorStop(1, '#4b565d');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = L * .06;
  ctx.strokeStyle = 'rgba(8, 22, 24, .9)';
  ctx.stroke();
  // Deck stripe in the owner's colour
  ctx.fillStyle = colors[owner];
  ctx.beginPath();
  ctx.moveTo(L * .5, 0); ctx.lineTo(-L * .42, -w * .18); ctx.lineTo(-L * .42, w * .18); ctx.closePath();
  ctx.globalAlpha = .55; ctx.fill(); ctx.globalAlpha = 1;
  // Bridge and funnel
  ctx.fillStyle = '#d9e1e4';
  ctx.strokeStyle = 'rgba(8, 22, 24, .8)';
  ctx.lineWidth = L * .04;
  ctx.fillRect(-L * .18, -w * .3, L * .26, w * .6); ctx.strokeRect(-L * .18, -w * .3, L * .26, w * .6);
  ctx.fillStyle = colors[owner];
  ctx.beginPath(); ctx.arc(-L * .28, 0, w * .2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Gun turrets fore and aft
  ctx.fillStyle = '#39444a';
  for (const [tx, dir] of [[L * .3, 1], [-L * .4, -1]]) {
    ctx.beginPath(); ctx.arc(tx, 0, w * .2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#26302f'; ctx.lineWidth = L * .05;
    ctx.beginPath(); ctx.moveTo(tx, 0); ctx.lineTo(tx + dir * L * .2, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(8, 22, 24, .8)'; ctx.lineWidth = L * .04;
  }
  // Ensign at the stern
  ctx.fillStyle = colors[owner];
  ctx.fillRect(-L * .56, -w * .55, L * .1, w * .3);
  ctx.restore();
}

// Top-down jet: swept wings, tail fins, cockpit and engine glow.
const JET_WING = [[.18, -.08], [-.12, -.62], [-.26, -.62], [-.16, -.1]];
const JET_TAIL = [[-.36, -.06], [-.56, -.28], [-.64, -.28], [-.56, -.05]];
function drawPlane(x, y, ang, color, L, shadow = true) {
  ctx.save();
  ctx.translate(x, y);
  if (shadow) {
    ctx.save();
    ctx.translate(L * .25, L * .45);
    ctx.rotate(ang);
    ctx.globalAlpha = .25;
    jetShape(L, '#000', null);
    ctx.restore();
  }
  ctx.rotate(ang);
  // Contrails from the wingtips
  ctx.strokeStyle = 'rgba(255, 255, 255, .28)';
  ctx.lineWidth = L * .05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-L * .25, -L * .6); ctx.lineTo(-L * 1.3, -L * .6);
  ctx.moveTo(-L * .25, L * .6); ctx.lineTo(-L * 1.3, L * .6);
  ctx.stroke();
  // Engine glow
  const gl = ctx.createRadialGradient(-L * .66, 0, 0, -L * .66, 0, L * .22);
  gl.addColorStop(0, 'rgba(255, 220, 140, .95)'); gl.addColorStop(1, 'rgba(255, 140, 60, 0)');
  ctx.fillStyle = gl;
  ctx.beginPath(); ctx.arc(-L * .66, 0, L * .22, 0, Math.PI * 2); ctx.fill();
  jetShape(L, color, 'rgba(8, 22, 24, .9)');
  ctx.restore();
}
function jetShape(L, color, stroke) {
  const half = (pts, sgn) => pts.forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](a * L, b * sgn * L));
  ctx.lineWidth = L * .06;
  ctx.lineJoin = 'round';
  // Grey wings with the owner's colour on the wingtips and tail fins, so planes stand out over any land
  for (const [pts, fill] of [[JET_WING, stroke ? '#d4dde1' : color], [JET_TAIL, color]]) for (const sgn of [1, -1]) {
    ctx.fillStyle = fill;
    ctx.beginPath(); half(pts, sgn); ctx.closePath(); ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  if (stroke) for (const sgn of [1, -1]) {
    ctx.fillStyle = color;
    ctx.beginPath(); half([[-.06, -.45], [-.12, -.62], [-.26, -.62], [-.23, -.45]], sgn); ctx.closePath(); ctx.fill();
  }
  // Fuselage
  ctx.beginPath();
  ctx.moveTo(L * .72, 0);
  ctx.quadraticCurveTo(L * .45, -L * .11, L * .1, -L * .1);
  ctx.lineTo(-L * .62, -L * .07);
  ctx.lineTo(-L * .62, L * .07);
  ctx.lineTo(L * .1, L * .1);
  ctx.quadraticCurveTo(L * .45, L * .11, L * .72, 0);
  ctx.closePath();
  ctx.fillStyle = stroke ? '#c9d2d6' : color;
  ctx.fill();
  if (!stroke) return;
  ctx.strokeStyle = stroke; ctx.stroke();
  // Cockpit glass
  ctx.fillStyle = 'rgba(120, 200, 255, .9)';
  ctx.beginPath(); ctx.ellipse(L * .36, 0, L * .13, L * .045, 0, 0, Math.PI * 2); ctx.fill();
  // Roundel in the owner's colour
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(-L * .2, 0, L * .05, 0, Math.PI * 2); ctx.fill();
}

function drawSoldier(x, y, color, sz, step) {
  ctx.save();
  ctx.translate(x, y);
  const l = Math.sin(step) * sz * .25;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(8, 22, 24, .9)';
  ctx.lineWidth = sz * .2;
  ctx.beginPath();
  ctx.moveTo(0, sz * .2); ctx.lineTo(-l, sz * .75);
  ctx.moveTo(0, sz * .2); ctx.lineTo(l, sz * .75);
  ctx.stroke();
  ctx.strokeStyle = '#3c4a3f';
  ctx.lineWidth = sz * .11;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(8, 22, 24, .9)';
  ctx.lineWidth = sz * .1;
  ctx.beginPath(); ctx.ellipse(0, 0, sz * .24, sz * .33, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8cfa8';
  ctx.beginPath(); ctx.arc(0, -sz * .5, sz * .17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#4b5b3c';  // helmet
  ctx.beginPath(); ctx.arc(0, -sz * .55, sz * .2, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#2b2b2b';
  ctx.lineWidth = sz * .09;
  ctx.beginPath(); ctx.moveTo(sz * .18, sz * .15); ctx.lineTo(sz * .42, -sz * .6); ctx.stroke();  // rifle
  ctx.restore();
}

function drawTank(x, y, ang, color, L) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = '#2d3330';
  ctx.fillRect(-L * .5, -L * .34, L, L * .68);  // tracks
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(8, 22, 24, .9)';
  ctx.lineWidth = L * .07;
  ctx.fillRect(-L * .42, -L * .24, L * .84, L * .48);
  ctx.strokeRect(-L * .42, -L * .24, L * .84, L * .48);
  ctx.beginPath(); ctx.arc(-L * .05, 0, L * .19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#2b2b2b';
  ctx.lineWidth = L * .09;
  ctx.beginPath(); ctx.moveTo(L * .1, 0); ctx.lineTo(L * .68, 0); ctx.stroke();
  ctx.restore();
}

// A small golden temple: roof, columns and base, ringed in its holder's colour.
function drawWonder(x, y, o, sz, pulse) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, sz * (1.05 + pulse * .12), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 229, 138, .18)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, sz * .9, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 22, 24, .9)';
  ctx.fill();
  ctx.lineWidth = sz * .14;
  ctx.strokeStyle = o >= 0 ? colors[o] : '#ffe58a';
  ctx.stroke();
  ctx.fillStyle = '#ffe58a';
  ctx.beginPath(); ctx.moveTo(-sz * .55, -sz * .2); ctx.lineTo(0, -sz * .58); ctx.lineTo(sz * .55, -sz * .2); ctx.closePath(); ctx.fill();
  for (const cx of [-.38, -.13, .13, .38]) ctx.fillRect(cx * sz - sz * .06, -sz * .14, sz * .12, sz * .46);
  ctx.fillRect(-sz * .55, sz * .34, sz * 1.1, sz * .12);
  ctx.restore();
}

function drawRocket(x, y, ang, color, L) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const f = .7 + Math.random() * .6;
  ctx.fillStyle = 'rgba(255, 140, 50, .9)';
  ctx.beginPath(); ctx.moveTo(-L * .42, -L * .12); ctx.lineTo(-L * (.45 + .75 * f), 0); ctx.lineTo(-L * .42, L * .12); ctx.fill();
  ctx.fillStyle = '#fff2a8';
  ctx.beginPath(); ctx.moveTo(-L * .42, -L * .06); ctx.lineTo(-L * (.45 + .4 * f), 0); ctx.lineTo(-L * .42, L * .06); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(-L * .42, -L * .1); ctx.lineTo(-L * .25, -L * .1); ctx.lineTo(-L * .48, -L * .3); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-L * .42, L * .1); ctx.lineTo(-L * .25, L * .1); ctx.lineTo(-L * .48, L * .3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8ecef';
  ctx.strokeStyle = 'rgba(8, 22, 24, .85)';
  ctx.lineWidth = L * .05;
  ctx.beginPath(); ctx.rect(-L * .42, -L * .1, L * .72, L * .2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(L * .3, -L * .1); ctx.lineTo(L * .56, 0); ctx.lineTo(L * .3, L * .1); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// Particles: `vx`/`vy` and radii are in screen pixels, so they look the same at any zoom.
function particle(p) { if (parts.length < 900) parts.push(p); }
function drawParts(now, dt, px) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i];
    const p = (now - q.t) / q.d;
    if (p >= 1) { parts.splice(i, 1); continue; }
    if (p < 0) continue;
    q.x += q.vx * dt * px;
    q.y += q.vy * dt * px;
    if (q.k === 'spark') { q.vx *= .97; q.vy = q.vy * .97 + .0004 * dt; }
    ctx.beginPath();
    if (q.k === 'spark') {
      ctx.arc(q.x, q.y, Math.max(.3, q.r * (1 - p)) * px, 0, Math.PI * 2);
      ctx.fillStyle = q.c;
      ctx.globalAlpha = 1 - p;
    } else {
      ctx.arc(q.x, q.y, (q.r + p * q.g) * px, 0, Math.PI * 2);
      ctx.fillStyle = `rgb(${q.c})`;
      ctx.globalAlpha = (1 - p) * q.a;
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function boom(x, y, r, color = '#ff8a3d', big = false, delay = 0) {
  effects.push({k: 'boom', x, y, r, color, big, t: performance.now() + delay, d: big ? 1300 : 750});
}

// Bombers cross the target in formation; returns ms until the bombs land.
function airOrigin(o, v) {
  let best = null, bd = Infinity;
  for (const [z, b] of zbuild.entries()) {
    const c = zinfo[z].center;
    if (b.airport !== o || !c) continue;
    const d = (c.x - v.x) ** 2 + (c.y - v.y) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best || nearestOf(o, v);
}
function flyover(from, v, color, fire) {
  const [tx, ty] = center(v);
  const [fx, fy] = from ? center(from) : [tx - 1, ty + 1];
  let ux = tx - fx, uy = ty - fy;
  const len = Math.hypot(ux, uy) || 1;
  ux /= len; uy /= len;
  if (!from || len < 1) { ux = .8; uy = -.6; }
  const d = 1800;
  effects.push({k: 'planes', tx, ty, ux, uy, dist: 320 * pxNow(), color, fire, t: performance.now(), d});
  return d / 2;
}

// Soldiers (and a tank, if the side has any) march from the nearest friendly village to the target.
function march(o, v) {
  const from = nearestOf(o, v);
  if (!from) return;
  const [x2, y2] = center(v);
  let [x1, y1] = center(from);
  const px = pxNow(), min = 60 * px;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  if (len < min) {
    const ux = len ? dx / len : 1, uy = len ? dy / len : 0;
    x1 = x2 - ux * min; y1 = y2 - uy * min;
  }
  const tanks = o === 0 ? mil.units.tank : factions[o].units?.tank || 0;
  effects.push({k: 'march', x1, y1, x2, y2, color: colors[o], tank: tanks > 0, n: 5, t: performance.now(), d: 1500});
}

// A gunboat carries the landing force to the beach.
function sail(from, to, o) {
  const [x2, y2] = center(to);
  const [x1, y1] = from ? center(from) : [x2 - 60 * pxNow(), y2 + 30 * pxNow()];
  effects.push({k: 'sail', x1, y1, x2, y2, owner: o, t: performance.now(), d: 1000});
  ring(to, colors[o], 650, 950);
}

// A ballistic missile on an arc. If intercepted, a counter-missile rises to meet it.
// Returns ms until impact (or interception).
function launchMissile(from, to, color, intercepted) {
  const [x2, y2] = center(to);
  const px = pxNow();
  const [x1, y1] = from ? center(from) : [x2 + 160 * px, y2 - 220 * px];
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const d = clamp(1300 + dist / px * 1.6, 1500, 2600);
  const h = Math.max(70 * px, dist * .5);
  const t = performance.now();
  const cut = intercepted ? .82 : 0;
  effects.push({k: 'missile', x1, y1, x2, y2, h, color, t, d, cut, big: true, r: missileRadius() * cellSize});
  effects.push({k: 'ring', x: x1, y: y1, color: '#ffd27a', t, d: 600});
  if (intercepted) {
    const [mx, my] = bez(x1, y1, x2, y2, h, cut);
    effects.push({k: 'missile', x1: x2 - 14 * px, y1: y2 + 10 * px, x2: mx, y2: my, h: 10 * px, color: '#8fd3ff', t: t + d * cut - 650, d: 650, small: true});
  }
  return intercepted ? d * cut : d;
}
function bez(x1, y1, x2, y2, h, q) {
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 - h;
  return [(1 - q) ** 2 * x1 + 2 * (1 - q) * q * cx + q * q * x2, (1 - q) ** 2 * y1 + 2 * (1 - q) * q * cy + q * q * y2,
    Math.atan2(2 * (1 - q) * (cy - y1) + 2 * q * (y2 - cy), 2 * (1 - q) * (cx - x1) + 2 * q * (x2 - cx))];
}

// Ambient units: fighter patrols over air bases, and a soldier at the head of every front you're in.
function drawUnits(now, px) {
  const k = spriteK();
  for (const [d, b] of zbuild.entries()) {
    const o = b.airport;
    if (o === undefined || !zinfo[d].center) continue;
    const u = o === 0 ? mil.units : factions[o].units;
    if (!u || !(u.fighter > 0 || u.bomber > 0)) continue;
    const [cx, cy] = center(zinfo[d].center);
    const a = now / 1500 + d * 1.7, R = 24 * px * k;
    drawPlane(cx + Math.cos(a) * R, cy + Math.sin(a) * R, a + Math.PI / 2, colors[o], 15 * px * k);
  }
  // Tanks parked beside army bases, slowly turning their turrets
  for (const [d, b] of zbuild.entries()) {
    const o = b.barracks;
    if (o === undefined || !zinfo[d].center) continue;
    const u = o === 0 ? mil.units : factions[o].units;
    if (!u || !(u.tank > 0)) continue;
    const [cx, cy] = center(zinfo[d].center);
    const n = Math.min(3, u.tank);
    for (let i = 0; i < n; i++) drawTank(cx + (i - (n - 1) / 2) * 13 * px * k, cy + 30 * px * k, -Math.PI / 2 + Math.sin(now / 1800 + i + d) * .25, colors[o], 10 * px * k);
  }
  ctx.textAlign = 'center';
  for (const a of attacks) {
    if ((a.attacker !== 0 && a.target !== 0) || !a.head) continue;
    const [tx, ty] = center(a.head);
    if (a.hx === undefined) { a.hx = tx; a.hy = ty; }
    a.hx += (tx - a.hx) * .1;
    a.hy += (ty - a.hy) * .1;
    const sz = 9 * px * k;
    drawSoldier(a.hx - sz * .4, a.hy - sz * .9, colors[a.attacker], sz, now / 110);
    drawSoldier(a.hx + sz * .5, a.hy - sz * .7, colors[a.attacker], sz * .9, now / 110 + 2);
    ctx.font = `700 ${9 * px}px "JetBrains Mono", "Hind Siliguri", monospace`;
    ctx.lineWidth = 3 * px;
    ctx.strokeStyle = 'rgba(8, 22, 24, .9)';
    ctx.fillStyle = colors[a.attacker];
    const label = fmtShort(a.troops);
    ctx.strokeText(label, a.hx, a.hy + sz * .55);
    ctx.fillText(label, a.hx, a.hy + sz * .55);
  }
  ctx.textAlign = 'start';
}

// Draw one animated effect of the new kinds. Returns true if it handled `e`.
function drawAnim(e, p, now, px) {
  const k = spriteK();
  if (e.k === 'planes') {
    ctx.globalAlpha = p < .08 ? p / .08 : p > .92 ? (1 - p) / .08 : 1;
    const ang = Math.atan2(e.uy, e.ux), off = (p * 2 - 1) * e.dist, L = 13 * px * k;
    for (let j = 0; j < 3; j++) {
      const back = j ? 15 * px * k : 0, side = j === 1 ? -14 * px * k : j === 2 ? 14 * px * k : 0;
      drawPlane(e.tx + e.ux * (off - back) - e.uy * side, e.ty + e.uy * (off - back) + e.ux * side, ang, e.color, L);
    }
    ctx.globalAlpha = 1;
    if (p > .44 && !e.dropped) {
      e.dropped = true;
      const R = STRIKE_RADIUS * cellSize;
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * .8;
        boom(e.tx + Math.cos(a) * r, e.ty + Math.sin(a) * r, R * .3, e.fire, false, 60 + i * 90);
      }
      effects.push({k: 'blast', x: e.tx, y: e.ty, r: R, color: e.fire, t: now + 100, d: 900});
    }
    return true;
  }
  if (e.k === 'march') {
    const head = Math.atan2(e.y2 - e.y1, e.x2 - e.x1);
    ctx.globalAlpha = p > .85 ? (1 - p) / .15 : 1;
    for (let j = e.n - 1; j >= 0; j--) {
      const q = clamp(p * 1.35 - j * .08, 0, 1);
      if (q <= 0) continue;
      const lat = j ? (j % 2 ? 1 : -1) * 5 * px * k : 0;
      const x = e.x1 + (e.x2 - e.x1) * q - Math.sin(head) * lat, y = e.y1 + (e.y2 - e.y1) * q + Math.cos(head) * lat;
      if (j === 0 && e.tank) drawTank(x, y, head, e.color, 12 * px * k);
      else drawSoldier(x, y, e.color, 8 * px * k, now / 80 + j * 1.7);
      if (q < 1 && Math.random() < .25) particle({k: 'smoke', x, y: y + 4 * px * k, vx: 0, vy: -.004, r: 1.5, g: 3, c: '190, 170, 130', a: .45, t: now, d: 500});
    }
    ctx.globalAlpha = 1;
    return true;
  }
  if (e.k === 'sail') {
    const q = 1 - (1 - p) ** 2;
    const x = e.x1 + (e.x2 - e.x1) * q, y = e.y1 + (e.y2 - e.y1) * q;
    if (p < .95) particle({k: 'smoke', x, y, vx: 0, vy: 0, r: 1.5, g: 4, c: '235, 245, 255', a: .6, t: now, d: 700});
    drawBoat(x, y, Math.atan2(e.y2 - e.y1, e.x2 - e.x1), e.owner, 15 * px * k, now);
    return true;
  }
  if (e.k === 'missile') {
    if (e.cut && p >= e.cut) {
      if (!e.burst) {
        e.burst = true;
        const [bx, by] = bez(e.x1, e.y1, e.x2, e.y2, e.h, e.cut);
        boom(bx, by, 18 * px, '#bfe6ff');
        sound('deny');
      }
      return true;
    }
    const q = e.small ? 1 - (1 - p) ** 2 : p;
    const [x, y, ang] = bez(e.x1, e.y1, e.x2, e.y2, e.h, q);
    const L = (e.small ? 10 : 16) * px * k;
    particle({k: 'smoke', x: x - Math.cos(ang) * L * .5, y: y - Math.sin(ang) * L * .5, vx: (Math.random() - .5) * .01, vy: -.006,
      r: e.small ? 1.2 : 2, g: e.small ? 4 : 8, c: '215, 215, 215', a: .55, t: now, d: e.small ? 600 : 1100});
    drawRocket(x, y, ang, e.color, L);
    if (!e.small && !e.cut) e.end = () => { boom(e.x2, e.y2, e.r, '#ff5a3d', true); };
    return true;
  }
  if (e.k === 'boom') {
    if (!e.spawned) {
      e.spawned = true;
      const n = e.big ? 28 : 7, sp = e.big ? .2 : .08;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = sp * (.3 + Math.random());
        particle({k: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .03, r: e.big ? 2.6 : 1.6, c: Math.random() < .5 ? '#ffd27a' : '#ff7a3d', t: now, d: 600 + Math.random() * 500});
      }
      for (let i = 0; i < (e.big ? 12 : 3); i++) {
        particle({k: 'smoke', x: e.x + (Math.random() - .5) * e.r, y: e.y + (Math.random() - .5) * e.r, vx: (Math.random() - .5) * .02, vy: -.012,
          r: e.big ? 6 : 3, g: e.big ? 22 : 8, c: '70, 66, 62', a: .55, t: now + 150, d: 1800 + Math.random() * 700});
      }
      if (e.big && !reduceMotion) { shakeUntil = now + 450; shakeAmt = 6; }
    }
    const r = e.r * (.25 + .75 * (1 - (1 - p) ** 3));
    const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, Math.max(r, .01));
    g.addColorStop(0, 'rgba(255, 250, 220, 1)');
    g.addColorStop(.35, e.color);
    g.addColorStop(1, 'rgba(255, 60, 20, 0)');
    ctx.globalAlpha = (1 - p) ** 1.5;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, Math.PI * 2); ctx.fill();
    if (e.big) {
      ctx.globalAlpha = (1 - p) * .8;
      ctx.strokeStyle = '#fff4d6';
      ctx.lineWidth = 2.5 * px;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.6 * Math.sqrt(p), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return true;
  }
  return false;
}

// ---------- View (zoom & pan) ----------
let cw = 1, ch = 1, dpr = 1;
const view = {zoom: 1, x: 0, y: 0, tz: 1, tx: 0, ty: 0};

function resize() {
  const r = canvas.getBoundingClientRect();
  cw = Math.max(1, r.width);
  ch = Math.max(1, r.height);
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  clampView(true);
}

const baseScale = () => Math.min(cw / WORLD_W, ch / WORLD_H) * .95;
function transformFor(zoom, x, y) {
  const s = baseScale() * zoom;
  return {s, ox: (cw - WORLD_W * s) / 2 + x, oy: (ch - WORLD_H * s) / 2 + y};
}
const vt = () => transformFor(view.zoom, view.x, view.y);

function limits(zoom) {
  const s = baseScale() * zoom;
  return {x: Math.max(0, (WORLD_W * s - cw) / 2) + 60, y: Math.max(0, (WORLD_H * s - ch) / 2) + 60};
}
function clampView(snap) {
  view.tz = clamp(view.tz, 1, maxZoom);
  const lim = limits(view.tz);
  view.tx = clamp(view.tx, -lim.x, lim.x);
  view.ty = clamp(view.ty, -lim.y, lim.y);
  if (snap || reduceMotion) { view.zoom = view.tz; view.x = view.tx; view.y = view.ty; }
}

function zoomAt(px, py, factor, snap = false) {
  const t = transformFor(view.tz, view.tx, view.ty);
  const wx = (px - t.ox) / t.s;
  const wy = (py - t.oy) / t.s;
  view.tz = clamp(view.tz * factor, 1, maxZoom);
  const s2 = baseScale() * view.tz;
  view.tx = px - wx * s2 - (cw - WORLD_W * s2) / 2;
  view.ty = py - wy * s2 - (ch - WORLD_H * s2) / 2;
  clampView(snap);
}
function resetView() { view.tz = 1; view.tx = view.ty = 0; clampView(); }
function zoomToVillage(v, z = 6) {
  const [wx, wy] = center(v);
  view.tz = clamp(Math.max(view.tz, z), 1, maxZoom);
  const s = baseScale() * view.tz;
  view.tx = -(wx - WORLD_W / 2) * s;
  view.ty = -(wy - WORLD_H / 2) * s;
  clampView();
}

function villageAtPoint(px, py) {
  const t = vt();
  const x = Math.floor((px - t.ox) / t.s / cellSize);
  const y = Math.floor((py - t.oy) / t.s / cellSize);
  if (x < 0 || x >= W || y < 0 || y >= H) return null;
  return villages[villageAt[y * W + x]] || null;
}

// ---------- Rendering ----------
function refreshLists() {
  dirty = false;
  playerBorders = new Set();
  borderDistricts = new Set();
  borderZones = new Set();
  playerHasPort = false;
  if (!started) return;
  for (const v of villages) {
    if (v.owner !== 0) continue;
    if (v.waterside) playerHasPort = true;
    // Only land you can actually reach counts: an enemy or neutral village touching yours.
    for (const n of v.neighbors) {
      if (n.owner === 0) continue;
      playerBorders.add(n.owner);
      if (!atPeace(0, n.owner)) { borderDistricts.add(n.district); borderZones.add(n.zone); }
    }
  }
}

const shapeCache = new WeakMap();
function shapeOf(v) {
  let s = shapeCache.get(v);
  if (!s) {
    s = new Path2D();
    for (const c of v.cells) s.rect(c % W * cellSize, Math.floor(c / W) * cellSize, cellSize, cellSize);
    shapeCache.set(v, s);
  }
  return s;
}

function unusedShield(x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * .9, y - r * .6);
  ctx.lineTo(x + r * .9, y + r * .1);
  ctx.quadraticCurveTo(x + r * .8, y + r * .8, x, y + r * 1.1);
  ctx.quadraticCurveTo(x - r * .8, y + r * .8, x - r * .9, y + r * .1);
  ctx.lineTo(x - r * .9, y - r * .6);
  ctx.closePath();
}

let lastFrame = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(64, now - (lastFrame || now));
  lastFrame = now;
  const k = reduceMotion ? 1 : .22;
  view.zoom += (view.tz - view.zoom) * k;
  view.x += (view.tx - view.x) * k;
  view.y += (view.ty - view.y) * k;
  if (Math.abs(view.tz - view.zoom) < .001) view.zoom = view.tz;

  if (dirty) refreshLists();
  flushPaint();
  const {s, ox, oy} = vt();
  const px = 1 / s;
  const pulse = reduceMotion ? .5 : .5 + .5 * Math.sin(now / 260);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  let jx = 0, jy = 0;
  if (now < shakeUntil) { const m = shakeAmt * (shakeUntil - now) / 450; jx = (Math.random() - .5) * m; jy = (Math.random() - .5) * m; }
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (ox + jx), dpr * (oy + jy));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (contextPath) {
    ctx.fillStyle = 'rgba(140, 170, 160, .09)';
    ctx.fill(contextPath);
    ctx.strokeStyle = 'rgba(170, 210, 195, .2)';
    ctx.lineWidth = px;
    ctx.stroke(contextPath);
  }
  ctx.strokeStyle = 'rgba(110, 225, 200, .08)';
  ctx.lineWidth = 14 * px;
  ctx.stroke(regionPath);
  ctx.strokeStyle = 'rgba(110, 225, 200, .16)';
  ctx.lineWidth = 5 * px;
  ctx.stroke(regionPath);
  ctx.save();
  ctx.translate(1.5, 3);
  ctx.fillStyle = 'rgba(2, 10, 9, .5)';
  ctx.fill(regionPath);
  ctx.restore();
  ctx.fillStyle = '#a4bb88';
  ctx.fill(regionPath);

  // Territory image (one pixel per grid cell), clipped to the real outline
  ctx.save();
  ctx.clip(regionPath);
  ctx.imageSmoothingEnabled = cellSize * s * dpr < 1.6;
  ctx.drawImage(terr, 0, 0, WORLD_W, WORLD_H);
  const rz = Math.min(2.4, Math.sqrt(view.zoom));
  for (const r of riverPaths) {
    ctx.strokeStyle = 'rgba(24, 78, 102, .92)';
    ctx.lineWidth = r.w * rz * px;
    ctx.stroke(r.p);
  }
  for (const r of riverPaths) {
    ctx.strokeStyle = 'rgba(110, 190, 220, .45)';
    ctx.lineWidth = r.w * .35 * rz * px;
    ctx.stroke(r.p);
  }
  updateBoats(now, dt);
  const bk = 12 * px * spriteK();
  for (const b of boats) drawBoat(b.x, b.y, b.a + (b.dir < 0 ? Math.PI : 0), b.owner, b.owner < 0 ? bk : bk * 1.4, now, b.bob);
  ctx.restore();

  ctx.strokeStyle = 'rgba(12, 30, 24, .42)';
  ctx.lineWidth = px;
  ctx.stroke(districtPath);
  // Division borders, kept on land
  if (divisionPath) {
    ctx.save();
    ctx.clip(districtPath);
    ctx.strokeStyle = 'rgba(235, 252, 244, .55)';
    ctx.lineWidth = 1.3 * px;
    ctx.stroke(divisionPath);
    ctx.restore();
  }
  // Coastline: only the outer half of the stroke, so inner district borders stay subtle
  ctx.save();
  ctx.clip(outsidePath, 'evenodd');
  ctx.strokeStyle = 'rgba(235, 252, 244, .8)';
  ctx.lineWidth = 2.6 * px;
  ctx.stroke(districtPath);
  ctx.restore();

  // Ferry routes
  if (ferries.length) {
    ctx.setLineDash([3 * px, 3 * px]);
    ctx.lineDashOffset = reduceMotion ? 0 : -now / 80 * px;
    for (const [a, b] of ferries) {
      const [x1, y1] = center(a), [x2, y2] = center(b);
      const contested = a.owner !== b.owner && (a.owner === 0 || b.owner === 0);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = contested ? 'rgba(255, 240, 170, .9)' : 'rgba(205, 235, 250, .7)';
      ctx.lineWidth = 1.4 * px;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const [a, b] of ferries) {
      for (const v of [a, b]) {
        const [x, y] = center(v);
        ctx.beginPath();
        ctx.arc(x, y, 2.2 * px, 0, Math.PI * 2);
        ctx.fillStyle = '#e8f6ff';
        ctx.fill();
      }
    }
  }

  // Aim preview: the strike area under the cursor
  if (aim && hovered) {
    const A = AIMS[aim], ok = A.can(hovered);
    const [hx, hy] = center(hovered);
    ctx.beginPath();
    ctx.arc(hx, hy, A.r ? A.r * cellSize : 10 * px, 0, Math.PI * 2);
    ctx.fillStyle = ok ? 'rgba(255, 180, 80, .16)' : 'rgba(255, 90, 80, .1)';
    ctx.fill();
    ctx.setLineDash([5 * px, 4 * px]);
    ctx.lineDashOffset = reduceMotion ? 0 : -now / 40 * px;
    ctx.strokeStyle = ok ? A.color : 'rgba(255, 110, 100, .8)';
    ctx.lineWidth = 2 * px;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Hover and selection
  if (hovered && hovered !== selected) {
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ctx.fill(shapeOf(hovered));
  }
  if (selected) {
    const [cx, cy] = center(selected);
    ctx.fillStyle = `rgba(255,255,255,${.35 + pulse * .3})`;
    ctx.fill(shapeOf(selected));
    ctx.beginPath();
    ctx.arc(cx, cy, (9 + pulse * 3) * px, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff0aa';
    ctx.lineWidth = 2 * px;
    ctx.stroke();
  }

  // Selected district outline
  if (selDistrict >= 0) {
    const di = dinfo[selDistrict];
    di.path ||= pathOf([mapDistricts[selDistrict]]);
    ctx.setLineDash([5 * px, 4 * px]);
    ctx.lineDashOffset = reduceMotion ? 0 : -now / 40 * px;
    ctx.strokeStyle = '#fff0aa';
    ctx.lineWidth = 2 * px;
    ctx.stroke(di.path);
    ctx.setLineDash([]);
  }
  if (selZone >= 0 && zinfo[selZone]?.u >= 0) {
    const zi = zinfo[selZone];
    zi.path ||= pathOf([GEO.upazilas[zi.u]]);
    ctx.save();
    ctx.clip(districtPath);
    ctx.fillStyle = 'rgba(255, 240, 170, .1)';
    ctx.fill(zi.path);
    ctx.strokeStyle = 'rgba(255, 240, 170, .85)';
    ctx.lineWidth = 1.3 * px;
    ctx.stroke(zi.path);
    ctx.restore();
  }

  // Buildings (constant screen size), drawn at each upazila's centre
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [z, b] of zbuild.entries()) {
    const keys = Object.keys(b);
    if (!keys.length || !zinfo[z].center) continue;
    const [cx, cy] = center(zinfo[z].center);
    keys.forEach((key, i) => {
      const r = 8.5 * px, bx = cx + (i - (keys.length - 1) / 2) * 19 * px, by = cy + 13 * px;
      ctx.beginPath();
      ctx.roundRect(bx - r, by - r, r * 2, r * 2, 4 * px);
      ctx.fillStyle = 'rgba(8, 22, 24, .9)';
      ctx.fill();
      ctx.lineWidth = 1.6 * px;
      ctx.strokeStyle = colors[b[key]];
      ctx.stroke();
      if (BICON[key]) {
        ctx.save();
        const sc = r * 1.5 / 512;
        ctx.translate(bx - r * .75, by - r * .75);
        ctx.scale(sc, sc);
        ctx.fillStyle = key === 'port' ? '#bfe0ff' : key === 'airport' ? '#ffd9a0' : key === 'silo' ? '#ffb0a6' : '#f4f0da';
        ctx.fill(giPath(BICON[key]));
        ctx.restore();
      } else {
        ctx.fillStyle = '#ffe58a';
        ctx.font = `700 ${10 * px}px system-ui, "Hind Siliguri", sans-serif`;
        ctx.fillText(BUILDINGS[key].glyph, bx, by + .5 * px);
      }
    });
  }
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
  for (const [k, built] of wonders.entries()) {
    if (!built || !dinfo[k].center) continue;
    const [cx, cy] = center(dinfo[k].center);
    drawWonder(cx, cy - 16 * px, controller(k), 13 * px * spriteK(), pulse);
  }

  // Labels
  for (const city of cities) {
    if (!city.major && view.zoom < 2.2) continue;
    ctx.font = `${city.major ? 600 : 500} ${(city.major ? 12 : 10.5) * px}px "Space Grotesk", "Hind Siliguri", system-ui, sans-serif`;
    const cx = city.x * cellSize;
    const cy = city.y * cellSize;
    const label = dn(city.name);
    const x = Math.min(cx + 5 * px, WORLD_W - ctx.measureText(label).width - 4 * px);
    const y = cy - 4 * px;
    ctx.fillStyle = '#f4f0da';
    ctx.fillRect(cx - 2 * px, cy - 2 * px, 4 * px, 4 * px);
    ctx.lineWidth = 4 * px;
    ctx.strokeStyle = 'rgba(8, 22, 24, .9)';
    ctx.strokeText(label, x, y);
    ctx.fillText(label, x, y);
  }

  // Storm warning
  const w = world.weather;
  if (w) {
    const x = (w.x + .5) * cellSize, y = (w.y + .5) * cellSize, r = w.r * cellSize;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = w.type === 'cyclone' ? `rgba(140, 190, 255, ${.08 + pulse * .06})` : `rgba(90, 170, 210, ${.1 + pulse * .06})`;
    ctx.fill();
    ctx.setLineDash([6 * px, 5 * px]);
    ctx.lineDashOffset = reduceMotion ? 0 : -now / 30 * px;
    ctx.strokeStyle = '#bfe0ff';
    ctx.lineWidth = 1.6 * px;
    ctx.stroke();
    ctx.setLineDash([]);
    if (w.type === 'cyclone') {
      const rot = reduceMotion ? 0 : now / 400;
      for (let arm = 0; arm < 3; arm++) {
        ctx.beginPath();
        for (let t = 0; t < 1; t += .05) {
          const a = rot + arm * 2.094 + t * 4, rr = r * .12 + t * r * .45;
          ctx[t ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.strokeStyle = 'rgba(225, 240, 255, .7)';
        ctx.lineWidth = 2 * px;
        ctx.stroke();
      }
    }
    const days = Math.max(0, (w.at - ticks) / TICKS_PER_DAY);
    ctx.font = `700 ${11 * px}px "JetBrains Mono", "Hind Siliguri", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3 * px;
    ctx.strokeStyle = 'rgba(8,22,24,.9)';
    ctx.fillStyle = '#e6f3ff';
    const label = L(`${stormName(w)} · ${days.toFixed(1)} days`, `${stormName(w)} · ${days.toFixed(1)} দিন`);
    ctx.strokeText(label, x, y - r - 6 * px);
    ctx.fillText(label, x, y - r - 6 * px);
    ctx.textAlign = 'start';
  }

  drawUnits(now, px);

  // Effects
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    const p = (now - e.t) / e.d;
    if (p >= 1) { e.end?.(); effects.splice(i, 1); continue; }
    if (p < 0) continue;
    if (drawAnim(e, p, now, px)) continue;
    if (e.k === 'shot') {
      const dx = e.x2 - e.x1, dy = e.y2 - e.y1;
      const mx = (e.x1 + e.x2) / 2 - dy * .3, my = (e.y1 + e.y2) / 2 + dx * .3;
      const q = 1 - (1 - p) ** 2;
      const at = t => [(1 - t) ** 2 * e.x1 + 2 * (1 - t) * t * mx + t * t * e.x2, (1 - t) ** 2 * e.y1 + 2 * (1 - t) * t * my + t * t * e.y2];
      ctx.beginPath();
      ctx.moveTo(e.x1, e.y1);
      for (let j = 1; j <= 16; j++) ctx.lineTo(...at(q * j / 16));
      ctx.strokeStyle = e.color;
      ctx.globalAlpha = 1 - p * .6;
      ctx.lineWidth = 2 * px;
      ctx.stroke();
      const [hx, hy] = at(q);
      ctx.beginPath();
      ctx.arc(hx, hy, 3 * px, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    } else if (e.k === 'ring') {
      ctx.beginPath();
      ctx.arc(e.x, e.y, (5 + p * 26) * px, 0, Math.PI * 2);
      ctx.strokeStyle = e.color;
      ctx.globalAlpha = (1 - p) * .9;
      ctx.lineWidth = (3 - p * 2) * px;
      ctx.stroke();
    } else if (e.k === 'blast') {
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * (.3 + p * .7), 0, Math.PI * 2);
      ctx.fillStyle = e.color;
      ctx.globalAlpha = (1 - p) * .35;
      ctx.fill();
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 2 * px;
      ctx.stroke();
    } else if (e.k === 'storm') {
      const rot = now / 150;
      ctx.globalAlpha = (1 - p) * .8;
      for (let arm = 0; arm < 4; arm++) {
        ctx.beginPath();
        for (let t = 0; t < 1; t += .04) {
          const a = rot + arm * 1.571 + t * 5, rr = e.r * (.1 + t * .9) * (.6 + p * .4);
          ctx[t ? 'lineTo' : 'moveTo'](e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr);
        }
        ctx.strokeStyle = e.flood ? '#6fb7d8' : '#d9ecff';
        ctx.lineWidth = 3 * px;
        ctx.stroke();
      }
    } else if (e.k === 'text') {
      ctx.globalAlpha = 1 - p;
      ctx.font = `700 ${13 * px}px "JetBrains Mono", "Hind Siliguri", monospace`;
      ctx.lineWidth = 3 * px;
      ctx.strokeStyle = 'rgba(8,22,24,.9)';
      ctx.fillStyle = e.color;
      ctx.strokeText(e.text, e.x + 6 * px, e.y - p * 22 * px);
      ctx.fillText(e.text, e.x + 6 * px, e.y - p * 22 * px);
    }
    ctx.globalAlpha = 1;
  }
  drawParts(now, dt, px);
  drawMinimap();
  $('zlevel').textContent = N(view.zoom < 10 ? view.zoom.toFixed(1) : Math.round(view.zoom)) + '×';
}

// ---------- Minimap ----------
const mini = $('minimap');
const mctx = mini.getContext('2d');
let miniFrame = 0;
function drawMinimap() {
  const show = view.zoom > 1.2;
  mini.classList.toggle('show', show);
  if (!show || (miniFrame++ % 4)) return;
  const mw = 150, mh = Math.round(mw * WORLD_H / WORLD_W);
  if (mini.width !== mw * dpr || mini.height !== mh * dpr) {
    mini.width = mw * dpr; mini.height = mh * dpr;
    mini.style.width = mw + 'px'; mini.style.height = mh + 'px';
  }
  const m = mw / WORLD_W;
  mctx.setTransform(dpr * m, 0, 0, dpr * m, 0, 0);
  mctx.clearRect(0, 0, WORLD_W, WORLD_H);
  mctx.save();
  mctx.clip(regionPath);
  mctx.imageSmoothingEnabled = true;
  mctx.drawImage(terr, 0, 0, WORLD_W, WORLD_H);
  mctx.restore();
  const {s, ox, oy} = vt();
  const x0 = -ox / s, y0 = -oy / s, x1 = (cw - ox) / s, y1 = (ch - oy) / s;
  mctx.lineWidth = 2 / m;
  mctx.strokeStyle = '#fff0aa';
  mctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  if (world.weather) {
    mctx.beginPath();
    mctx.arc((world.weather.x + .5) * cellSize, (world.weather.y + .5) * cellSize, world.weather.r * cellSize, 0, Math.PI * 2);
    mctx.strokeStyle = '#bfe0ff';
    mctx.stroke();
  }
}
function miniJump(e) {
  const r = mini.getBoundingClientRect();
  const wx = (e.clientX - r.left) / r.width * WORLD_W, wy = (e.clientY - r.top) / r.height * WORLD_H;
  const s = baseScale() * view.tz;
  view.tx = -(wx - WORLD_W / 2) * s;
  view.ty = -(wy - WORLD_H / 2) * s;
  clampView(e.type !== 'pointerdown');
}
mini.addEventListener('pointerdown', e => { mini.setPointerCapture(e.pointerId); miniJump(e); });
mini.addEventListener('pointermove', e => { if (e.buttons) miniJump(e); });

function drawSpark() {
  const w = spark.clientWidth, h = spark.clientHeight;
  if (!w) return;
  if (spark.width !== Math.round(w * dpr)) { spark.width = Math.round(w * dpr); spark.height = Math.round(h * dpr); }
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sctx.clearRect(0, 0, w, h);
  if (history.length < 2) {
    sctx.fillStyle = '#5d766b';
    sctx.font = '11px "Space Grotesk", "Hind Siliguri", system-ui';
    sctx.fillText(L('Territory over time', 'সময়ের সঙ্গে এলাকা'), 10, h / 2 + 4);
    return;
  }
  const max = Math.max(10, ...history.flat()) * 1.12;
  const xAt = i => 6 + i / (history.length - 1) * (w - 12);
  const yAt = v => h - 6 - v / max * (h - 12);
  const line = o => { sctx.beginPath(); history.forEach((row, i) => i ? sctx.lineTo(xAt(i), yAt(row[o])) : sctx.moveTo(xAt(i), yAt(row[o]))); };
  for (let o = names.length - 1; o >= 1; o--) {
    line(o);
    sctx.strokeStyle = colors[o];
    sctx.globalAlpha = .55;
    sctx.lineWidth = 1;
    sctx.stroke();
  }
  sctx.globalAlpha = 1;
  line(0);
  sctx.lineTo(xAt(history.length - 1), h);
  sctx.lineTo(xAt(0), h);
  const g = sctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(79,227,176,.35)');
  g.addColorStop(1, 'rgba(79,227,176,0)');
  sctx.fillStyle = g;
  sctx.fill();
  line(0);
  sctx.strokeStyle = colors[0];
  sctx.lineWidth = 2;
  sctx.stroke();
}

// ---------- Panel ----------
function describe(v) {
  const tags = [];
  const owner = v.owner < 0 ? L('Neutral', 'নিরপেক্ষ') : v.owner === 0 ? L('Your territory', 'আপনার এলাকা') : names[v.owner] + (factions[v.owner].ally ? L(' (ally)', ' (মিত্র)') : atPeace(0, v.owner) ? L(' (truce)', ' (যুদ্ধবিরতি)') : '');
  const k = v.district;
  tags.push([L(`${v.districtName}: ${Math.round(share(k, 0) * 100)}% yours`, `${v.districtName}: ${Math.round(share(k, 0) * 100)}% আপনার`), secured(k, 0) ? 'good' : '']);
  const z = v.zone, zp = Math.round(zshare(z, 0) * 100);
  tags.push([L(`${zinfo[z].name} upazila: ${zp}% yours`, `${zinfo[z].name} উপজেলা: ${zp}% আপনার`), zsecured(z, 0) ? 'good' : '']);
  for (const [key, o] of Object.entries(zbuild[z])) tags.push([BUILDINGS[key].name + (o === 0 ? '' : ' (' + names[o] + ')'), o === 0 ? 'gold' : 'warn']);
  if (v.shaken > ticks) tags.push([L('Bombed', 'বোমাহত'), 'warn']);
  if (v.ferry) tags.push([L('Ferry to ' + v.ferry.districtName, v.ferry.districtName + '-এ ফেরি'), 'water']);
  if (v.coastal) tags.push([L('Coastal', 'উপকূলীয়'), 'water']);
  else if (v.riverside) tags.push([L('Riverside', 'নদীতীরবর্তী'), 'water']);
  for (const r of dinfo[k].res) tags.push([RESOURCES[r].icon + ' ' + RESOURCES[r].name, 'gold']);
  tags.push([L(v.km2.toFixed(1) + ' km²', v.km2.toFixed(1) + ' বর্গকিমি'), '']);
  let hint = '', bad = false;
  if (!started) hint = L('Click to plant your banner here', 'এখানে পতাকা গাড়তে ক্লিক করুন');
  else if (v.owner === 0) {
    hint = zsecured(z, 0) ? L('Upazila secured: build in the Orders tab', 'উপজেলা দখলে: আদেশ ট্যাবে নির্মাণ করুন') : L(`Take the rest of ${zinfo[z].name} upazila to build there`, `নির্মাণ করতে ${zinfo[z].name} উপজেলার বাকিটা দখল করুন`);
  } else if (playerBorders.has(v.owner)) {
    hint = L(`Double-click (or D) to conquer ${zinfo[v.zone].name} upazila · C pushes toward here`, `${zinfo[v.zone].name} উপজেলা দখলে ডাবল-ক্লিক (বা D) · C চাপলে এদিকে এগোবে`);
  } else if (v.owner > 0 && atPeace(0, v.owner)) {
    hint = factions[v.owner].ally ? L(`${names[v.owner]} is your ally — leave the alliance in Ranks to attack`, `${names[v.owner]} আপনার মিত্র — আক্রমণ করতে র‍্যাংক ট্যাবে মিত্রতা ছাড়ুন`)
      : L(`Truce with ${names[v.owner]} — declare war in Ranks to attack`, `${names[v.owner]}-এর সঙ্গে যুদ্ধবিরতি — আক্রমণ করতে র‍্যাংক ট্যাবে যুদ্ধ ঘোষণা করুন`);
    bad = true;
  } else if (canLanding(v)) {
    hint = L('Naval landing possible (L)', 'নৌ-অবতরণ সম্ভব (L)');
  } else {
    hint = L('Not on your border', 'আপনার সীমান্তে নয়');
    bad = true;
  }
  if (aim) { const ok = AIMS[aim].can(v); hint = ok ? L('Click to strike here', 'এখানে হামলা করতে ক্লিক করুন') : AIMS[aim].bad(); bad = !ok; }
  if (canAirstrike(v)) hint += L(' · airstrike ready (A)', ' · বিমান হামলা প্রস্তুত (A)');
  if (canMissile(v)) hint += L(' · missile ready (R)', ' · ক্ষেপণাস্ত্র প্রস্তুত (R)');
  return {owner, color: v.owner < 0 ? '#aebf93' : colors[v.owner], tags, hint, bad};
}

function updatePanel() {
  if (dirty) refreshLists();
  const counts = standings();
  const c0 = counts[0];
  const player = factions[0];
  const total = villages.length;
  const pct = c0.villages / total * 100;
  stats.peak = Math.max(stats.peak, c0.villages);

  $('land').textContent = fmt(c0.villages);
  $('total').textContent = '/ ' + fmt(total);
  $('share').textContent = N(pct < 10 ? pct.toFixed(1) : Math.round(pct)) + '%';
  $('bar').style.width = pct + '%';
  const cap = troopCap(c0);
  $('troops').textContent = started ? fmtShort(player.troops) : '—';
  $('troopinfo').textContent = started ? `+${fmt(regen(c0) * DIFFS[difficulty].pboost * speed * 1000 / TICK_MS)}` + L('/s', '/সে') : '—';
  $('troopinfo').parentElement.title = started ? L(`Cap ${fmt(cap)} troops · +${fmt(regen(c0) * speed * 1000 / TICK_MS)} per second`, `সীমা ${fmt(cap)} সৈন্য · প্রতি সেকেন্ডে +${fmt(regen(c0) * speed * 1000 / TICK_MS)}`) : '';
  $('troopbar').style.width = (started ? Math.min(100, player.troops / cap * 100) : 0) + '%';
  $('gold').textContent = started ? fmtShort(player.gold) : '—';
  $('goldinfo').textContent = started ? `+${N((income(c0) * speed * 1000 / TICK_MS).toFixed(1))}` + L('/s', '/সে') : '—';
  $('cities').textContent = N(c0.cities);
  $('forts').textContent = N(c0.districts + '/' + dinfo.length);

  $('day').textContent = L('Day ' + day(), 'দিন ' + day());
  $('season').textContent = started ? season().icon + ' ' + L(season().en, season().bn) : '';
  $('season').title = started ? L(season().fx[0], season().fx[1]) + (world.fest > ticks ? L(' · Festival: +25% growth', ' · উৎসব: +২৫% বৃদ্ধি') : '') + (world.boom > ticks ? L(' · Jute boom: +50% gold', ' · পাটের সুদিন: +৫০% সোনা') : '') : '';
  $('season').hidden = !started;
  $('goal').textContent = freePlay ? L('Free play', 'মুক্ত খেলা') : scen()?.goal ? scen().goal() + (scen().deadline ? L(` · by day ${scen().deadline}`, ` · দিন ${N(scen().deadline)}`) : '') : L(conquerAll ? 'Goal 100%' : 'Goal 75%', conquerAll ? 'লক্ষ্য 100%' : 'লক্ষ্য 75%');
  $('goalmark').style.left = conquerAll ? '100%' : '75%';
  $('diffpill').textContent = DIFFS[difficulty].label;
  const state = $('state');
  const [label, cls] = over ? (c0.villages ? [L('Victory', 'বিজয়'), 'won'] : [L('Defeated', 'পরাজিত'), 'lost'])
    : !started ? [L('Deploying', 'প্রস্তুতি'), ''] : paused ? [L('Paused', 'বিরতি'), 'paused'] : [L('Live', 'চলছে'), 'live'];
  state.textContent = label;
  state.className = 'pill state ' + cls;
  const keep = over && canKeep;
  for (const id of ['pause', 'pause2']) {
    $(id).textContent = keep ? L('▶ Keep playing', '▶ খেলা চালান') : paused ? L('▶ Resume', '▶ চালু') : L('❚❚ Pause', '❚❚ বিরতি');
    $(id).title = keep ? L('Take every last village (Space)', 'বাকি সব গ্রাম দখল করুন (Space)') : L('Pause (Space)', 'বিরতি (Space)');
    $(id).disabled = !started || (over && !keep);
    $(id).classList.toggle('paused', !!paused || keep);
  }

  const max = Math.max(1, ...counts.map(c => c.villages));
  $('ranks').innerHTML = counts.map((count, owner) => ({...count, owner}))
    .sort((a, b) => b.villages - a.villages || a.owner - b.owner)
    .map(({owner, villages: held}) => `<div class="rank${owner === 0 ? ' player' : ''}${owner && eliminated.has(owner) ? ' out' : ''}">
      <span class="dot" style="background:${colors[owner]}"></span><span>${names[owner]}</span>
      <span class="bar"><i style="width:${held / max * 100}%;background:${colors[owner]}"></i></span><b>${fmt(held)}</b>
      <small class="forcesline">${owner && owned[owner] ? personaTag(owner) : ''}${forceLine(owner)}${dipButton(owner)}</small></div>`).join('');

  $('auto').closest('.autotoggle').hidden = difficulty === 'hard';   // Easy: on by default · Normal: optional · Hard: not available
  $('auto').checked = autoConquer;
  $('autoinfo').textContent = !autoConquer ? L('Off — you choose every target', 'বন্ধ — প্রতিটি লক্ষ্য আপনি বাছবেন')
    : L(`On — ${attacks.filter(a => a.attacker === 0 && a.auto).length} automatic fronts (max ${MAX_FRONTS} in all) · keeps ¼ of your troops home`, `চালু — ${attacks.filter(a => a.attacker === 0 && a.auto).length}টি স্বয়ংক্রিয় ফ্রন্ট · ¼ সৈন্য ঘরে থাকে`);
  const p = Number($('power').value);
  $('percent').textContent = N(p) + '%';
  document.querySelectorAll('.presets button').forEach(b => b.classList.toggle('on', Number(b.dataset.p) === p));
  const committed = committedTroops();

  const canA = canAttack(selected);
  $('attack').disabled = !canA;
  $('attacklabel').textContent = canA ? L('Attack ' + ownerName(selected.owner), 'আক্রমণ: ' + ownerName(selected.owner)) : L('Attack', 'আক্রমণ');
  $('attackinfo').textContent = canA ? L(`Send ${fmt(committed)} troops · ~${captureCost(selected)} per village`, `${fmt(committed)} সৈন্য যাবে · গ্রামপ্রতি ~${captureCost(selected)}`) : L('Select land next to you', 'পাশের এলাকা বেছে নিন');
  if (aim && !AIMS[aim].ready()) setAim(null);
  const reload = n => L(`Reloading ${n}`, `প্রস্তুত হচ্ছে ${n}`);
  const pickNow = L('Now click a target', 'এখন লক্ষ্যে ক্লিক করুন');
  $('landing').disabled = !landingReady();
  $('airstrike').disabled = !airReady();
  $('missile').disabled = !missileReady();
  $('landinfo').textContent = aim === 'landing' ? pickNow : !mil.units.gunboat ? L('Needs a gunboat', 'গানবোট দরকার') : mil.navalCd > 0 ? reload(mil.navalCd) : !playerHasPort ? L('Needs a waterside village', 'নদী/উপকূলের গ্রাম দরকার') : L(`Ready · ${mil.units.gunboat} gunboats`, `প্রস্তুত · ${mil.units.gunboat}টি গানবোট`);
  $('missileinfo').textContent = aim === 'missile' ? pickNow : !mil.units.missile ? L('Train a missile', 'ক্ষেপণাস্ত্র তৈরি করুন') : mil.missileCd > 0 ? reload(mil.missileCd) : L(`Ready · ${mil.units.missile} missiles`, `প্রস্তুত · ${mil.units.missile}টি ক্ষেপণাস্ত্র`);
  $('airinfo').textContent = aim === 'air' ? pickNow : !mil.units.bomber ? L('Needs a bomber', 'বোমারু বিমান দরকার') : mil.airCd > 0 ? reload(mil.airCd) : L(`Ready · ${mil.units.bomber} bombers`, `প্রস্তুত · ${mil.units.bomber}টি বোমারু`);

  $('commit').textContent = started ? L(`${fmt(committed)} of ${fmt(player.troops)} troops per attack`, `প্রতি আক্রমণে ${fmt(player.troops)}-এর মধ্যে ${fmt(committed)} সৈন্য`) : L('Commit a share of your army to each attack.', 'প্রতি আক্রমণে বাহিনীর একটি অংশ পাঠান।');
  const mineAtt = attacks.filter(a => a.attacker === 0);
  updateConquer();
  const incoming = attacks.filter(a => a.target === 0);
  // Automatic fronts fold into one summary row; manual ones keep their own rows (indices stay aligned for recall).
  const autoAtt = mineAtt.filter(a => a.auto);
  $('fronts').innerHTML = (autoAtt.length ? `<div class="front auto"><i class="dot" style="background:${colors[0]}"></i>
      <span>⟳ ${L(`Auto-conquer · ${autoAtt.length} fronts`, `স্বয়ংক্রিয় দখল · ${autoAtt.length}টি ফ্রন্ট`)}</span><b>${fmt(autoAtt.reduce((t, a) => t + a.troops, 0))}</b><small>+${fmt(autoAtt.reduce((t, a) => t + a.taken, 0))}</small><span></span></div>` : '')
    + mineAtt.map((a, i) => a.auto ? '' : `<div class="front"><i class="dot" style="background:${a.district != null ? '#fff0aa' : a.target < 0 ? '#aebf93' : colors[a.target]}"></i>
      <span>→ ${esc(a.zone != null ? zinfo[a.zone].name : a.district != null ? dinfo[a.district].name : ownerName(a.target))}</span><b>${fmt(a.troops)}</b><small>+${fmt(a.taken)}</small><button data-recall="${i}" title="${L('Recall troops', 'সৈন্য ফেরান')}">✕</button></div>`).join('')
    + incoming.slice(0, 4).map(a => `<div class="front bad"><i class="dot" style="background:${colors[a.attacker]}"></i>
      <span>← ${names[a.attacker]}</span><b>${fmt(a.troops)}</b><small>−${fmt(a.taken)}</small></div>`).join('')
    + (incoming.length > 4 ? `<div class="front bad more">${L(`+${incoming.length - 4} more enemy fronts`, `আরও ${N(incoming.length - 4)}টি শত্রু ফ্রন্ট`)}</div>` : '');

  const card = $('vcard');
  if (!selected) {
    $('vname').textContent = L('No village selected', 'কোনো গ্রাম বাছা হয়নি');
    $('vtags').innerHTML = '';
    $('vmeta').textContent = started ? L('Click land next to your border to attack it.', 'আক্রমণ করতে সীমান্তের পাশের এলাকায় ক্লিক করুন।') : L('Click any village on the map to start.', 'শুরু করতে মানচিত্রে যেকোনো গ্রামে ক্লিক করুন।');
    $('vchip').style.background = '';
    card.style.removeProperty('--vc');
  } else {
    const d = describe(selected);
    $('vname').textContent = selected.name;
    $('vchip').style.background = d.color;
    card.style.setProperty('--vc', d.color);
    $('vtags').innerHTML = `<span class="tag">${esc(d.owner)}</span>` + d.tags.map(([t, c]) => `<span class="tag ${c}">${esc(t)}</span>`).join('');
    $('vmeta').textContent = d.hint;
  }
  updateDistrict();
  renderDistricts();
  updateForces();
  updateBadges();
  renderLog();
  drawSpark();
  if (hovered) showTip(hovered, tipPos.x, tipPos.y);
}

const FORCE_ICONS = Object.fromEntries(['tank', 'gunboat', 'frigate', 'fighter', 'bomber', 'missile', 'launcher'].map(k => [k, giSvg(k, 'gi mini')]));
function forceLine(o) {
  const u = o === 0 ? mil.units : factions[o].units;
  if (!u) return '';
  const parts = Object.entries(FORCE_ICONS).filter(([k]) => u[k] > 0).map(([k, ic]) => `<span title="${UNITS[k].name}">${ic}${N(u[k])}</span>`);
  const bases = ['barracks', 'airport', 'port', 'silo'].filter(k => hasBuilding(o, k)).map(k => bIcon(k)).join('');
  const w = wonders.reduce((a, b, k) => a + (b && controller(k) === o ? 1 : 0), 0);
  return (w ? `<span class="wmark" title="${L('Wonders', 'বিস্ময়')}">🏛${N(w)}</span>` : '') + (bases ? `<span class="bases" title="${L('Bases', 'ঘাঁটি')}">${bases}</span>` : '') + parts.join('');
}

// ---------- Armed forces panel ----------
let branchTab = 'army';
function buildForces() {
  $('tabs').innerHTML = BRANCHES.map(([b, label]) => `<button data-b="${b}" role="tab">${label}<i id="tq-${b}"></i></button>`).join('');
  $('units').innerHTML = Object.entries(UNITS).map(([key, u]) => `
    <div class="unit" data-branch="${u.branch}">
      ${giSvg(key)}
      <div class="u-body"><b>${u.name} <span class="count" id="uc-${key}"></span></b><p>${u.desc}</p>
        <small>${L(u.cost + ' gold', u.cost + ' সোনা')}</small><small class="req" id="ur-${key}"></small></div>
      <button class="train" data-u="${key}">${L('Train', 'প্রশিক্ষণ')}</button>
    </div>`).join('');
  document.querySelectorAll('#tabs button').forEach(b => { b.onclick = () => { branchTab = b.dataset.b; updateForces(); }; });
  document.querySelectorAll('.train').forEach(b => { b.onclick = () => train(b.dataset.u); });
}

function updateForces() {
  const gold = factions[0].gold;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.b === branchTab));
  document.querySelectorAll('.unit').forEach(el => { el.hidden = el.dataset.branch !== branchTab; });
  for (const [key, u] of Object.entries(UNITS)) {
    $('uc-' + key).textContent = key === 'infantry' ? '' : (key === 'missile' ? L(mil.units[key] + ' ready', mil.units[key] + 'টি প্রস্তুত') : '×' + N(mil.units[key]));
    const btn = document.querySelector(`.train[data-u="${key}"]`);
    const why = trainBlock(key);
    btn.disabled = !!why;
    btn.textContent = !why || why === 'start' || why === 'gold' ? L('Train', 'প্রশিক্ষণ')
      : why === 'base' ? L('Need\n' + BUILDINGS[NEEDS[key]].name, BUILDINGS[NEEDS[key]].name + '\nদরকার') : blockText(why, key);
    btn.classList.toggle('locked', why === 'base');
    const req = $('ur-' + key);
    if (NEEDS[key]) {
      const bases = countBuilding(0, NEEDS[key]);
      const a = mil.units[key] + queued(key), cap = unitCap(key), t = trainTime(key);
      req.textContent = BUILDINGS[NEEDS[key]].name + ' ×' + N(bases) + L(` · ${a}/${cap} units · ${t} ticks`, ` · ${a}/${cap} ইউনিট · ${t} টিক`);
      req.classList.toggle('bad', !bases);
    } else req.textContent = L(`No base needed · ${UNITS[key].time} ticks`, `ঘাঁটি লাগে না · ${UNITS[key].time} টিক`);
  }
  for (const [b] of BRANCHES) $('tq-' + b).textContent = mil.queue[b].length ? N(mil.queue[b].length) : '';
  const q = mil.queue[branchTab];
  if (!q.length) $('queue').innerHTML = `<span class="idle">${L('No units in training.', 'প্রশিক্ষণে কোনো ইউনিট নেই।')}</span>`;
  else {
    const head = q[0], u = UNITS[head.key];
    $('queue').innerHTML = `<div class="q-row"><span>${L('Training', 'প্রশিক্ষণ:')} <b>${u.name}</b></span><span>${L(head.left + ' ticks', head.left + ' টিক')}</span></div>
      <div class="q-bar"><i style="width:${(1 - head.left / (head.total || u.time)) * 100}%"></i></div>
      ${q.length > 1 ? `<div class="q-next">${L('Next:', 'পরবর্তী:')} ${Object.entries(q.slice(1).reduce((m, x) => (m[x.key] = (m[x.key] || 0) + 1, m), {})).map(([k, n]) => UNITS[k].name + ' ×' + N(n)).join(', ')} <small>(${N(q.length)}/${N(QUEUE_MAX)})</small></div>` : ''}`;
  }
  const parts = [];
  if (mil.units.tank) parts.push(L(`−${Math.round(tankDiscount() * 100)}% land cost`, `স্থল খরচ −${Math.round(tankDiscount() * 100)}%`));
  if (mil.units.fighter) parts.push(L(`${Math.round(repelChance() * 100)}% intercept`, `${Math.round(repelChance() * 100)}% প্রতিহত`));
  if (mil.units.launcher) parts.push(L(`${Math.round(interceptChance() * 100)}% missile defense`, `${Math.round(interceptChance() * 100)}% ক্ষেপণাস্ত্র প্রতিরক্ষা`));
  if (mil.units.frigate) parts.push(L(`+${Math.min(5, mil.units.frigate) * 8} coast def`, `উপকূল প্রতিরক্ষা +${Math.min(5, mil.units.frigate) * 8}`));
  $('forcesum').textContent = parts.join(' · ');
}

// ---------- District card & list ----------
function updateConquer() {
  const btn = $('conquerd');
  const z = selected ? selected.zone : selZone;
  if (z < 0 || !zinfo[z] || !started) { btn.disabled = true; $('conqlabel').textContent = L('Conquer upazila', 'উপজেলা দখল'); $('conqinfo').textContent = L('Select an upazila next to you', 'পাশের একটি উপজেলা বেছে নিন'); return; }
  const ok = canConquerZ(z), name = zinfo[z].name;
  btn.disabled = !ok;
  $('conqlabel').textContent = zsecured(z, 0) ? L(name + ' is yours', name + ' আপনার') : L('Conquer ' + name, 'দখল: ' + name);
  if (zsecured(z, 0)) { $('conqinfo').textContent = L('Secured — build in the card below', 'দখলে — নিচের কার্ডে নির্মাণ করুন'); return; }
  const need = areaEstimate('z', z);
  const send = Math.min(committedTroops(), Math.max(25, Math.ceil(need * 1.1)));
  $('conqinfo').textContent = ok ? L(`Upazila · ~${fmt(need)} troops · sends ${fmt(send)}`, `উপজেলা · ~${fmt(need)} সৈন্য · যাবে ${fmt(send)}`) + (send >= need ? ' ✓' : '') : L('Not touching your land', 'আপনার এলাকার পাশে নয়');
}

function renderBuildButtons() {
  $('builds').innerHTML = Object.entries(BUILDINGS).map(([key, B]) => `
    <button class="bld" data-build="${key}"><span class="g">${bIcon(key, 'gi bicon')}</span><b>${B.name}</b><small id="bs-${key}">${L(B.cost + ' gold', B.cost + ' সোনা')}</small></button>`).join('');
}
function buildDistrictUI() {
  renderBuildButtons();
  $('builds').addEventListener('click', e => { const b = e.target.closest('[data-build]'); if (b) build(b.dataset.build); });
  $('dlist').addEventListener('pointerdown', e => {
    const q = e.target.closest('[data-conq]');
    if (q) { e.stopPropagation(); doConquer(Number(q.dataset.conq)); return; }
    const row = e.target.closest('[data-k]');
    if (!row) return;
    const k = Number(row.dataset.k);
    selDistrict = k;
    selZone = dinfo[k].center ? dinfo[k].center.zone : -1;
    if (dinfo[k].center) { selected = dinfo[k].center; zoomToVillage(selected, clamp(Math.sqrt(dinfo.length * 4), 2, 8)); }
    setSideTab('build');
    updatePanel();
  });
}

function updateDistrict() {
  if (selected) selDistrict = selected.district;
  const card = $('dcard');
  if (selDistrict < 0 || !dinfo[selDistrict]) { card.hidden = true; $('buildempty').hidden = false; return; }
  card.hidden = false;
  $('buildempty').hidden = true;
  const k = selDistrict, di = dinfo[k];
  const pct = share(k, 0) * 100;
  $('dname').textContent = L(di.name + ' district', di.name + ' জেলা');
  const pctS = pct < 10 ? pct.toFixed(1) : Math.round(pct);
  $('dshare').textContent = secured(k, 0) ? L('Secured ✓', 'দখলে ✓') : L(`${pctS}% yours`, `${pctS}% আপনার`);
  $('dshare').className = secured(k, 0) ? 'ok' : '';
  $('dbar').style.width = pct + '%';
  let lead = -1, best = -1;
  for (let o = 0; o < names.length; o++) { const n = distOwn[k * names.length + o]; if (n > best) { best = n; lead = o; } }
  const ctl = controller(k);
  const bonus = R => [R.gold ? L('+' + R.gold + ' gold', '+' + R.gold + ' সোনা') : '', R.growth ? L('+' + Math.round(R.growth * 100) + '% growth', '+' + Math.round(R.growth * 100) + '% বৃদ্ধি') : ''].filter(Boolean).join(', ');
  $('dres').innerHTML = di.res.length ? di.res.map(r => `<span class="res" title="${RESOURCES[r].name}">${RESOURCES[r].icon} ${RESOURCES[r].name} <b>${bonus(RESOURCES[r])}</b></span>`).join('')
    + `<span class="ctl">${ctl >= 0 ? L('Bonus goes to ' + (ctl === 0 ? 'you' : names[ctl]), 'বোনাস পাচ্ছে: ' + names[ctl]) : L('Hold over half to earn it', 'পেতে অর্ধেকের বেশি দখল করুন')}</span>`
    : `<span class="ctl">${L('No special resource', 'বিশেষ সম্পদ নেই')}</span>`;
  $('dmeta').textContent = L(`${DIVS[di.div]} division · ${fmt(di.total)} villages · ${fmt(di.km2)} km²`, `${divName(di.div)} বিভাগ · ${fmt(di.total)}টি গ্রাম · ${fmt(di.km2)} বর্গকিমি`)
    + (best > 0 ? L(` · led by ${names[lead]}`, ` · এগিয়ে ${names[lead]}`) : '') + (di.waterside ? L(' · waterside', ' · নদী/উপকূল') : '');
  // Whole district: conquer it in one order, and its wonder
  const dok = canConquer(k);
  $('conqdist').hidden = secured(k, 0);
  $('conqdist').disabled = !dok;
  if (!secured(k, 0)) {
    const need = districtEstimate(k);
    $('conqdist').textContent = dok ? L(`⚔ Conquer all of ${di.name} · ~${fmt(need)} troops (Shift+D)`, `⚔ পুরো ${di.name} দখল · ~${fmt(need)} সৈন্য (Shift+D)`) : L(`⚔ ${di.name} isn’t next to your land yet`, `⚔ ${di.name} এখনো আপনার এলাকার পাশে নয়`);
  }
  const w = wonderOf(k);
  $('wcard').hidden = !w;
  if (w) {
    const why = canWonder(k), wo = wonders[k] ? controller(k) : -1;
    $('wname').textContent = wonderName(k);
    $('wbonus').textContent = wonderBonus(k);
    $('wstate').textContent = wonders[k] ? (wo === 0 ? L('Yours ✓', 'আপনার ✓') : wo > 0 ? L('Held by ' + names[wo], names[wo] + '-এর দখলে') : L('Unclaimed', 'কারো দখলে নেই'))
      : why === 'hold' ? L(`Hold all of ${di.name} to build`, `নির্মাণ করতে পুরো ${di.name} দখল করুন`) : '';
    $('wstate').style.color = wo >= 0 ? colors[wo] : '';
    $('wbuild').hidden = !!wonders[k];
    $('wbuild').disabled = !!why;
    $('wbuild').textContent = why === 'gold' ? L(`Needs ${WONDER_COST} gold`, `${WONDER_COST} সোনা দরকার`) : L(`Build · ${WONDER_COST} gold`, `নির্মাণ · ${WONDER_COST} সোনা`);
  }

  // Upazila: buildings live here
  if (selected) selZone = selected.zone;
  if (selZone < 0 || zinfo[selZone]?.district !== k) selZone = di.center ? di.center.zone : -1;
  const z = selZone, zi = zinfo[z];
  if (!zi) return;
  const zp = zshare(z, 0) * 100, zpS = zp < 10 ? zp.toFixed(1) : Math.round(zp);
  $('zname').textContent = L(zi.name + ' upazila', zi.name + ' উপজেলা');
  $('zshare').textContent = zsecured(z, 0) ? L('Secured ✓', 'দখলে ✓') : L(`${zpS}% of ${fmt(zi.total)} villages`, `${fmt(zi.total)}টি গ্রামের ${zpS}%`);
  $('zshare').className = zsecured(z, 0) ? 'ok' : '';
  $('zbar').style.width = zp + '%';
  $('zcount').textContent = L(`${di.zones.length} upazilas in ${di.name} · click the map to pick one`, `${di.name}-এ ${di.zones.length}টি উপজেলা · মানচিত্রে ক্লিক করে বাছুন`);
  for (const key of Object.keys(BUILDINGS)) {
    const btn = document.querySelector(`[data-build="${key}"]`);
    const owner = zbuild[z][key];
    const why = canBuild(z, key);
    btn.disabled = !!why;
    btn.classList.toggle('built', owner === 0);
    $('bs-' + key).textContent = owner === 0 ? L('Built ✓', 'নির্মিত ✓') : owner > 0 ? L(names[owner] + '’s', names[owner] + '-এর') : why && why !== 'run' && why !== 'hold' ? buildText(why, z, key) : L(bcost(key) + ' gold', bcost(key) + ' সোনা');
  }
  const seller = zoneSeller(z);
  $('zbuy').hidden = seller < 0;
  if (seller >= 0) {
    const why = sellBlock(z, seller), price = zonePrice(z, seller);
    $('zbuy').disabled = !!why;
    $('zbuy').textContent = why === 'never' ? L(`${names[seller]} is a warlord: they never sell land`, `${names[seller]} যুদ্ধবাজ: জমি বিক্রি করে না`)
      : why === 'big' ? L(`${names[seller]} won’t sell this much of their land`, `${names[seller]} এত বড় অংশ বিক্রি করবে না`)
      : why === 'cd' ? L(`${names[seller]} just sold land; ask again later`, `${names[seller]} সম্প্রতি জমি বেচেছে; পরে চেষ্টা করুন`)
      : L(`💰 Buy ${names[seller]}’s part of ${zi.name} · ${fmt(price)} gold`, `💰 ${zi.name}-এ ${names[seller]}-এর অংশ কিনুন · ${fmt(price)} সোনা`);
  }
  $('dhint').textContent = zsecured(z, 0) ? L('Per district: 3 army bases, 3 naval bases, 1 air base.', 'প্রতি জেলায়: ৩টি সেনানিবাস, ৩টি নৌঘাঁটি, ১টি বিমানঘাঁটি।')
    : L(`Hold all ${fmt(zi.total)} villages in ${zi.name} to unlock buildings.`, `স্থাপনা খুলতে ${zi.name}-এর ${fmt(zi.total)}টি গ্রামের সবই দখল করুন।`);
}

let dPage = 0;
// As many district rows as fit in the panel (no scrolling).
function dPerPage() {
  const list = $('dlist'), panel = list.closest('.panel');
  const room = panel.clientHeight - (list.offsetTop - panel.offsetTop) - 52;
  return Math.max(5, Math.floor(room / 27));
}
$('dpager').addEventListener('click', e => { const b = e.target.closest('[data-pg]'); if (b) { dPage += Number(b.dataset.pg); renderDistricts(); } });
function renderDistricts() {
  if (sideTab !== 'districts') return;
  const rows = dinfo.map((di, k) => ({di, k, s: share(k, 0)})).sort((a, b) => b.s - a.s || a.di.name.localeCompare(b.di.name));
  const done = rows.filter(r => secured(r.k, 0)).length;
  $('dcount').textContent = L(`${done} of ${dinfo.length} secured`, `${dinfo.length}টির মধ্যে ${done}টি দখলে`);
  const per = dPerPage();
  const pages = Math.max(1, Math.ceil(rows.length / per));
  dPage = clamp(dPage, 0, pages - 1);
  $('dpager').innerHTML = pages > 1 ? `<button data-pg="-1" ${dPage ? '' : 'disabled'}>◀</button><span>${L(`Page ${dPage + 1} of ${pages}`, `পাতা ${N(dPage + 1)} / ${N(pages)}`)}</span><button data-pg="1" ${dPage < pages - 1 ? '' : 'disabled'}>▶</button>` : '';
  $('dlist').innerHTML = rows.slice(dPage * per, dPage * per + per).map(({di, k, s}) => {
    let lead = -1, best = 0;
    for (let o = 0; o < names.length; o++) { const n = distOwn[k * names.length + o]; if (n > best) { best = n; lead = o; } }
    const icons = di.zones.flatMap(z => Object.entries(zbuild[z])).map(([key, o]) => `<span style="color:${colors[o]}">${bIcon(key)}</span>`).join('');
    return `<div class="drow${k === selDistrict ? ' on' : ''}${secured(k, 0) ? ' sec' : ''}" data-k="${k}">
      <i class="dot" style="background:${lead >= 0 ? colors[lead] : '#aebf93'}"></i>
      <span class="dn">${esc(di.name)} <span class="dr">${di.res.map(r => RESOURCES[r].icon).join('')}${wonders[k] ? `<b class="wmark" title="${esc(wonderName(k))}" style="color:${controller(k) >= 0 ? colors[controller(k)] : '#ffe58a'}">🏛</b>` : ''}</span></span><span class="di">${icons}</span>
      <span class="dbar"><i style="width:${s * 100}%"></i></span><b>${secured(k, 0) ? '✓' : N(Math.round(s * 100)) + '%'}</b>
      ${canConquer(k) ? `<button class="dq" data-conq="${k}" title="${esc(L('Conquer ' + di.name, 'দখল: ' + di.name))}">⚔</button>` : '<span></span>'}</div>`;
  }).join('');
}

// ---------- Research panel ----------
function renderResearch() {
  if (!factions) return;
  const f = factions[0];
  $('labsum').textContent = L(`${Object.keys(f.tech).length}/${Object.keys(TECHS).length} done`, `${N(Object.keys(f.tech).length)}/${N(Object.keys(TECHS).length)} সম্পন্ন`);
  $('techs').innerHTML = Object.entries(TECHS).map(([k, T]) => {
    const why = researchBlock(k);
    const now = f.lab?.k === k;
    const pct = now ? Math.round((1 - f.lab.left / f.lab.total) * 100) : 0;
    // Two lines: name + short state, then the effect (prerequisite first when locked)
    const state = why === 'done' ? '✓'
      : now ? L(`${pct}% · ${Math.ceil(f.lab.left / TICKS_PER_DAY)}d`, `${N(pct)}% · ${N(Math.ceil(f.lab.left / TICKS_PER_DAY))} দিন`)
      : why === 'need' ? '🔒'
      : L(`${T.cost}g · ${T.days}d`, `${N(T.cost)} · ${N(T.days)} দিন`);
    const cls = why === 'done' ? ' done' : now ? ' now' : why === 'need' ? ' locked' : '';
    const eff = (why === 'need' ? L('Needs ' + TECHS[T.need].en + ' · ', 'দরকার: ' + TECHS[T.need].bn + ' · ') : '') + L(T.eff[0], T.eff[1]);
    return `<div class="tech${cls}${why ? '' : ' ready'}" data-tech="${why ? '' : k}" title="${esc(techName(k) + ': ' + eff + (why === 'done' || now ? '' : ' · ' + L(`${T.cost} gold, ${T.days} days`, `${N(T.cost)} সোনা, ${N(T.days)} দিন`)))}">
      <div class="t-top"><b>${techName(k)}</b><small>${state}</small></div><p>${eff}</p>
      ${now ? `<span class="tbar"><i style="width:${pct}%"></i></span>` : ''}
    </div>`;
  }).join('');
  document.querySelectorAll('[data-tech]').forEach(b => { b.onclick = () => b.dataset.tech ? startResearch(b.dataset.tech) : sound('deny'); });
}

// ---------- Side tabs ----------
let sideTab = store.sideTab || 'orders';
function setSideTab(t) {
  sideTab = t;
  store.sideTab = t;
  save();
  document.querySelectorAll('#sidetabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  document.querySelectorAll('[data-tab]').forEach(p => { p.hidden = p.dataset.tab !== t; });
  if (t === 'log' && logs) { seenLogs = logs.length; $('badge-log').textContent = ''; }
  if (history) drawSpark();
  if (dinfo.length && factions) renderDistricts();
  if (t === 'lab') renderResearch();
}
let seenLogs = 0;
let labSig = '';
function updateBadges() {
  const lf = factions?.[0];
  if (lf) {
    const busy = !!lf.lab;
    $('badge-lab').textContent = busy ? '' : Object.keys(TECHS).some(k => !researchBlock(k)) ? '!' : '';
    if (sideTab === 'lab') {
      const sig = [lf.lab?.k, lf.lab ? Math.round((1 - lf.lab.left / lf.lab.total) * 100) : '', Object.keys(lf.tech).join(), Object.keys(TECHS).map(k => researchBlock(k)).join(), lang].join('|');
      if (sig !== labSig) { labSig = sig; renderResearch(); }
    }
  }
  const q = Object.values(mil.queue).reduce((a, x) => a + x.length, 0);
  $('badge-forces').textContent = q ? N(q) : '';
  const incoming = attacks.some(a => a.target === 0);
  $('badge-orders').textContent = incoming ? '!' : '';
  $('badge-orders').classList.toggle('alert', incoming);
  if (sideTab === 'log') seenLogs = logs.length;
  const fresh = Math.max(0, logs.length - seenLogs);
  $('badge-log').textContent = fresh ? N(fresh > 9 ? '9+' : fresh) : '';
}
document.querySelectorAll('#sidetabs button').forEach(b => { b.onclick = () => setSideTab(b.dataset.t); });

// ---------- Tooltip ----------
const tip = $('tip');
const tipPos = {x: 0, y: 0};
function showTip(v, x, y) {
  tipPos.x = x; tipPos.y = y;
  const d = describe(v);
  tip.innerHTML = `<b>${esc(v.name)}</b><div class="row"><span class="chip" style="background:${d.color}"></span>${esc(d.owner)}</div>
    <div class="row">${d.tags.map(t => esc(t[0])).join(' · ')}</div><div class="hint${d.bad ? ' bad' : ''}">${esc(d.hint)}</div>`;
  tip.hidden = false;
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  const left = x + 16 + tw > cw ? x - tw - 12 : x + 16;
  const top = y + 16 + th > ch ? y - th - 12 : y + 16;
  tip.style.transform = `translate(${Math.max(4, left)}px, ${Math.max(4, top)}px)`;
}
function hideTip() { tip.hidden = true; }

// ---------- Input ----------
const pointers = new Map();
let drag = null, pinch = null;
const overlayOpen = () => !$('intro').hidden || !$('end').hidden || !$('rules').hidden || !$('achov').hidden;

function clickAt(x, y) {
  if (overlayOpen()) return;
  const v = villageAtPoint(x, y);
  if (aim) {
    const A = AIMS[aim];
    if (v && A.can(v)) { selected = v; setAim(null); A.fire(v); }
    else { $('status').textContent = A.bad(); sound('deny'); }
    return;
  }
  if (!v) { selected = null; selDistrict = selZone = -1; updatePanel(); return; }
  const now = performance.now();
  if (lastClick.v && lastClick.v.zone === v.zone && now - lastClick.t < 400 && canConquerZ(v.zone)) {
    lastClick.v = null;
    selected = v;
    selDistrict = v.district;
    doConquer(v.zone, 'z');
    return;
  }
  lastClick = {v, t: now};
  selected = v;
  if (sideTab !== 'orders' && sideTab !== 'build') setSideTab('orders');
  if (!started) { if (scen()) { closeIntro(); startScenario(); return; } start(v); }
  else sound('click');
  updatePanel();
}

canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, {x: e.offsetX, y: e.offsetY});
  if (pointers.size === 1) drag = {x: e.offsetX, y: e.offsetY, vx: view.tx, vy: view.ty, moved: false};
  else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.tz};
    drag = null;
    hideTip();
  }
});
canvas.addEventListener('pointermove', e => {
  const pt = {x: e.offsetX, y: e.offsetY};
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, pt);
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.zoom * dist / pinch.d / view.tz, true);
    return;
  }
  if (drag && pointers.size === 1) {
    const dx = pt.x - drag.x, dy = pt.y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 5) {
      drag.moved = true;
      canvas.classList.add('grabbing');
      hideTip();
      hovered = null;
    }
    if (drag.moved) {
      view.tx = drag.vx + dx;
      view.ty = drag.vy + dy;
      clampView(true);
      return;
    }
  }
  if (e.pointerType === 'touch') return;
  const v = villageAtPoint(pt.x, pt.y);
  hovered = v;
  if (v) showTip(v, pt.x, pt.y); else hideTip();
});
function endPointer(e, cancelled) {
  const wasDrag = drag;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 0) {
    canvas.classList.remove('grabbing');
    if (!cancelled && wasDrag && !wasDrag.moved) clickAt(e.offsetX, e.offsetY);
    drag = null;
  } else drag = null;
}
canvas.addEventListener('pointerup', e => endPointer(e, false));
canvas.addEventListener('pointercancel', e => endPointer(e, true));
canvas.addEventListener('pointerleave', () => { hovered = null; hideTip(); });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0018)));
}, {passive: false});

$('zin').onclick = () => zoomAt(cw / 2, ch / 2, 1.6);
$('zout').onclick = () => zoomAt(cw / 2, ch / 2, 1 / 1.6);
$('zfit').onclick = resetView;

$('attack').onclick = () => doAttack();
$('conquerd').onclick = conquerHere;
$('conqdist').onclick = conquerDistrictHere;
$('wbuild').onclick = () => buildWonder();
$('landing').onclick = () => useStrike('landing');
$('airstrike').onclick = () => useStrike('air');
$('missile').onclick = () => useStrike('missile');
$('ranks').addEventListener('pointerdown', e => {
  const t = e.target.closest('[data-truce]'), w = e.target.closest('[data-war]');
  const al = e.target.closest('[data-ally]'), aid = e.target.closest('[data-aid]'), lv = e.target.closest('[data-leave]');
  if (t && !t.disabled) offerTruce(Number(t.dataset.truce));
  if (w) breakTruce(Number(w.dataset.war));
  if (al && !al.disabled) offerAlliance(Number(al.dataset.ally));
  if (aid && !aid.disabled) requestAid(Number(aid.dataset.aid));
  if (lv) leaveAlliance(Number(lv.dataset.leave));
  const tr = e.target.closest('[data-tribute]'), cl = e.target.closest('[data-call]');
  if (tr && !tr.disabled) payTribute(Number(tr.dataset.tribute));
  if (cl) callAllies(Number(cl.dataset.call));
});
$('zbuy').onclick = () => buyZone();
$('fronts').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-recall]');
  if (b) recall(Number(b.dataset.recall));
});
$('power').oninput = updatePanel;
$('auto').onchange = () => {
  autoConquer = difficulty !== 'hard' && $('auto').checked;
  $('status').textContent = autoConquer ? L('Auto-conquer on: spare troops will take neighbouring upazilas.', 'স্বয়ংক্রিয় দখল চালু: বাড়তি সৈন্য আশপাশের উপজেলা দখল করবে।') : L('Auto-conquer off.', 'স্বয়ংক্রিয় দখল বন্ধ।');
  updatePanel();
};
document.querySelectorAll('.presets button').forEach(b => { b.onclick = () => setPower(b.dataset.p); });
$('pause').onclick = () => togglePause();
$('pause2').onclick = () => togglePause();
$('speed').onclick = cycleSpeed;
$('reset').onclick = reset;
$('again').onclick = reset;
$('view').onclick = () => { $('end').hidden = true; };
$('conquer').onclick = continueConquest;
$('freeplay').onclick = keepBuilding;

function openIntro(asHelp) {
  $('intro').hidden = false;
  $('intro').dataset.help = asHelp ? '1' : '';
  $('diffwrap').hidden = asHelp;
  $('mapwrap').hidden = asHelp;
  $('scenwrap').hidden = asHelp;
  renderScens();
  renderAch();
  $('go').textContent = goText(asHelp);
  updateContinue();
  document.querySelectorAll('#diff button').forEach(b => b.classList.toggle('on', b.dataset.d === difficulty));
}
const goText = asHelp => asHelp ? L('Resume campaign', 'অভিযানে ফিরুন') : scen() ? L(`Start scenario: ${scen().en} →`, `দৃশ্যপট শুরু: ${scen().bn} →`) : L('New campaign: choose your start →', 'নতুন অভিযান: শুরুর জায়গা বাছুন →');
function renderScens() {
  const done = store.scenDone || {};
  $('scens').innerHTML = `<button data-s="" class="${scenId ? '' : 'on'}"><b>${L('Open campaign', 'মুক্ত অভিযান')}</b><small>${L('Pick any map and start', 'যেকোনো মানচিত্র ও শুরু')}</small></button>`
    + Object.entries(SCENARIOS).map(([id, S]) => `<button data-s="${id}" class="${scenId === id ? 'on' : ''}"><b>${done[id] ? '✓ ' : ''}${L(S.en, S.bn)}</b><small>${L(S.desc[0], S.desc[1])}</small></button>`).join('');
  $('mapwrap').classList.toggle('dim', !!scenId);
  document.querySelectorAll('#scens button').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.s;
      store.scen = id;
      save();
      const S = SCENARIOS[id];
      if (S && S.map !== currentMap.id) { $('sceninfo').textContent = L('Generating…', 'তৈরি হচ্ছে…'); setTimeout(() => { loadMap(S.map); save(); reset(); $('sceninfo').textContent = ''; }, 20); }
      else reset();
    };
  });
}
function closeIntro() {
  const help = $('intro').dataset.help;
  $('intro').hidden = true;
  if (help && started && !over) paused = helpWasPaused;
  updatePanel();
}
$('go').onclick = () => { const fresh = !$('intro').dataset.help && !started; closeIntro(); if (fresh && scen()) startScenario(); };
$('continue').onclick = () => { $('continue').disabled = true; setTimeout(() => { resumeGame(); $('continue').disabled = false; }, 20); };
setInterval(saveGame, 15000);
addEventListener('pagehide', saveGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
$('help').onclick = () => { $('rules').hidden ? openRules() : closeRules(); };

function renderMaps() {
  $('maps').innerHTML = MAPS.map(m => `<button data-m="${m.id}"><b>${m.div < 0 ? mapTitle(m) : divName(m.div)}</b><small>${L(fmt(m.target) + ' villages', fmt(m.target) + 'টি গ্রাম')}</small></button>`).join('');
  document.querySelectorAll('#maps button').forEach(b => {
    b.classList.toggle('on', b.dataset.m === currentMap?.id);
    b.onclick = () => {
      store.scen = '';
      $('mapinfo').textContent = L('Generating…', 'তৈরি হচ্ছে…');
      setTimeout(() => { loadMap(b.dataset.m); save(); reset(); }, 20);
    };
  });
}

// Swap every visible string to the current language.
for (const u of Object.values(UNITS)) u.en = [u.name, u.desc];
for (const B of Object.values(BUILDINGS)) B.en = [B.name, B.desc];
for (const R of Object.values(RESOURCES)) R.en = R.name;
for (const D of Object.values(DIFFS)) D.en = D.label;
for (const b of BRANCHES) b[2] = b[1];
function applyLang() {
  const bn = lang === 'bn';
  document.documentElement.lang = lang;
  names.splice(0, names.length, ...NAMES[lang]);
  for (const [k, u] of Object.entries(UNITS)) [u.name, u.desc] = bn ? BN.units[k] : u.en;
  for (const [k, B] of Object.entries(BUILDINGS)) [B.name, B.desc] = bn ? BN.buildings[k] : B.en;
  for (const [k, R] of Object.entries(RESOURCES)) R.name = bn ? BN.resources[k] : R.en;
  for (const [k, D] of Object.entries(DIFFS)) D.label = bn ? BN.diffs[k] : D.en;
  for (const b of BRANCHES) b[1] = bn ? BN.branches[b[0]] : b[2];
  document.querySelectorAll('[data-bn]').forEach(el => {
    if (el.dataset.en === undefined) el.dataset.en = el.innerHTML;
    el.innerHTML = bn ? el.dataset.bn : el.dataset.en;
  });
  document.querySelectorAll('[data-bn-title]').forEach(el => {
    if (el.dataset.enTitle === undefined) el.dataset.enTitle = el.title;
    el.title = bn ? el.dataset.bnTitle : el.dataset.enTitle;
    if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.title.replace(/ \(.*\)$/, ''));
  });
  $('lang').textContent = bn ? 'English' : 'বাংলা';
  $('lang').title = bn ? 'Switch to English' : 'বাংলায় দেখুন';
}
function setLang(next) {
  lang = next;
  store.lang = lang;
  save();
  applyLang();
  buildForces();
  renderBuildButtons();
  renderMaps();
  if (currentMap) mapTexts();
  $('speed').textContent = N(speed || 1) + '×';
  if (!$('intro').hidden) { $('go').textContent = goText($('intro').dataset.help); updateContinue(); renderScens(); renderAch(); }
  if (!$('rules').hidden) openRules();
  if (!$('achov').hidden) renderAch();
  if (!started) $('status').textContent = L('Choose a starting village on the map.', 'মানচিত্রে একটি শুরুর গ্রাম বেছে নিন।');
  else $('status').textContent = '';
  logDirty = dirty = true;
  updatePanel();
}
$('lang').onclick = () => setLang(lang === 'bn' ? 'en' : 'bn');
document.querySelectorAll('#diff button').forEach(b => {
  b.onclick = () => {
    store.diff = difficulty = b.dataset.d;
    save();
    openIntro(false);
    updatePanel();
  };
});

function syncSound() {
  $('sound').classList.toggle('off', !store.sound);
  $('sound').setAttribute('aria-pressed', String(store.sound));
}
$('sound').onclick = () => { store.sound = !store.sound; save(); syncSound(); sound('click'); };

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = e.target.tagName;
  const key = e.key.toLowerCase();
  if (key === 'escape') {
    if (aim) { setAim(null); $('status').textContent = ''; updatePanel(); return; }
    if (!$('rules').hidden) closeRules();
    else if (!$('achov').hidden) $('achov').hidden = true;
    else if (!$('intro').hidden && (started || $('intro').dataset.help)) closeIntro();
    else if (!$('end').hidden) $('end').hidden = true;
    else { selected = null; selDistrict = selZone = -1; updatePanel(); }
    return;
  }
  if (overlayOpen() && key !== 'h') return;
  if (key === ' ' && tag !== 'BUTTON') { e.preventDefault(); togglePause(); }
  else if (key === 'c') doAttack();
  else if (key === 'd') { if (e.shiftKey) conquerDistrictHere(); else conquerHere(); }
  else if (key === 'l') useStrike('landing');
  else if (key === 'a') useStrike('air');
  else if (key === 'r') useStrike('missile');
  else if (key === 's') cycleSpeed();
  else if (key === 'm') $('sound').click();
  else if (key === 'h' || key === '?') $('help').click();
  else if (key === '+' || key === '=') zoomAt(cw / 2, ch / 2, 1.6);
  else if (key === '-' || key === '_') zoomAt(cw / 2, ch / 2, 1 / 1.6);
  else if (key === '0') resetView();
  else if (key === 'z' && selected) zoomToVillage(selected);
  else if (['1', '2', '3', '4'].includes(key) && tag !== 'INPUT') setPower([25, 50, 75, 90][key - 1]);
});

new ResizeObserver(() => { resize(); drawSpark(); }).observe(canvas);

lang = store.lang || (/^bn\b/i.test(navigator.language || '') ? 'bn' : 'en');
applyLang();
renderMaps();
buildForces();
buildDistrictUI();
setSideTab(sideTab);
loadMap(store.map);
resize();
syncSound();
reset();
setInterval(step, TICK_MS);
requestAnimationFrame(frame);
