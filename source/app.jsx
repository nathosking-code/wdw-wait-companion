const { useState, useEffect, useMemo, useRef, useCallback } = React;

/* ---------- Config ---------- */
const STORAGE_KEY = 'wdw_mde_companion_v6';
const EMAIL_KEY = 'wdw_alert_email';
const WORKER_URL = 'https://wdw-companion-api.n-e-hosking.workers.dev';
const REFRESH_MS = 60000;

const PARKS = {
  MK: {
    id: 'MK', entityId: '75ea578a-adc8-4116-a54d-dccb60765ef9',
    name: 'Magic Kingdom', shortName: 'Magic Kingdom', icon: '🏰',
    tagline: 'The Most Magical Place on Earth',
    accent: 'from-[#07254E] via-[#0B3D91] to-[#1D4ED8]',
    badgeBg: 'bg-blue-50 text-blue-800 border-blue-200',
    lands: ['Main Street, U.S.A.', 'Adventureland', 'Frontierland', 'Liberty Square', 'Fantasyland', 'Tomorrowland'],
  },
  EPCOT: {
    id: 'EPCOT', entityId: '47f90d2c-e191-4239-a466-5892ef59a88b',
    name: 'EPCOT', shortName: 'EPCOT', icon: '🌐',
    tagline: 'Celebration of Discovery & World Showcase',
    accent: 'from-[#07254E] via-[#1E3A8A] to-[#4338CA]',
    badgeBg: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    lands: ['World Celebration', 'World Discovery', 'World Nature', 'World Showcase'],
  },
  HS: {
    id: 'HS', entityId: '288747d1-8b4f-4a64-867e-ea7c9b27bad8',
    name: "Disney's Hollywood Studios", shortName: 'Hollywood Studios', icon: '🎬',
    tagline: 'Where Movies Come to Life',
    accent: 'from-[#07254E] via-[#1E293B] to-[#991B1B]',
    badgeBg: 'bg-rose-50 text-rose-800 border-rose-200',
    lands: ['Hollywood & Sunset Blvd', 'Echo Lake', 'Star Wars: Galaxy’s Edge', 'Toy Story Land'],
  },
  AK: {
    id: 'AK', entityId: '1c84a229-8862-4648-9c71-378ddd2c7693',
    name: "Disney's Animal Kingdom", shortName: 'Animal Kingdom', icon: '🌳',
    tagline: 'Behold the Magic of Nature',
    accent: 'from-[#07254E] via-[#064E3B] to-[#15803D]',
    badgeBg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    lands: ['Discovery Island', 'Pandora – World of Avatar', 'Africa', 'Asia', 'DinoLand U.S.A.'],
  },
};
const PARK_LIST = Object.values(PARKS);
const emptyByPark = () => ({ MK: [], EPCOT: [], HS: [], AK: [] });

// Rides hidden from EPCOT (galleries, exhibits, festival items, etc.)
const EPCOT_EXCLUSIONS = [
  'gallery', 'exhibit', 'heritage', 'stave church', 'bijutsu-kan', 'house of the whisper',
  'american heritage', 'mexico folk art', 'feathered serpent', 'bruce’s shark', 'bruces shark',
  'manatee', 'project tomorrow', 'advanced training lab', 'imageworks', 'kidcot', 'festival',
  'concert', 'garden', 'trail', 'palais du cinema', 'reflections of china', 'canada far and wide',
  'awesome planet', 'disney & pixar short film',
];

// [match, park, land, typicalPeak, tier]
const ATTRACTION_META = [
  ['seven dwarfs', 'MK', 'Fantasyland', 85, 'E-Ticket'],
  ['tron', 'MK', 'Tomorrowland', 95, 'E-Ticket'],
  ['space mountain', 'MK', 'Tomorrowland', 65, 'E-Ticket'],
  ['tiana', 'MK', 'Frontierland', 75, 'E-Ticket'],
  ['big thunder', 'MK', 'Frontierland', 55, 'Headliner'],
  ['haunted mansion', 'MK', 'Liberty Square', 55, 'Headliner'],
  ['peter pan', 'MK', 'Fantasyland', 70, 'Headliner'],
  ['pirates of the caribbean', 'MK', 'Adventureland', 45, 'Classic'],
  ['jungle cruise', 'MK', 'Adventureland', 65, 'Headliner'],
  ['buzz lightyear', 'MK', 'Tomorrowland', 40, 'Classic'],
  ['winnie the pooh', 'MK', 'Fantasyland', 40, 'Family'],
  ['small world', 'MK', 'Fantasyland', 35, 'Classic'],
  ['guardians of the galaxy', 'EPCOT', 'World Discovery', 95, 'E-Ticket'],
  ['remy', 'EPCOT', 'World Showcase', 80, 'E-Ticket'],
  ['frozen ever after', 'EPCOT', 'World Showcase', 75, 'E-Ticket'],
  ['test track', 'EPCOT', 'World Discovery', 75, 'E-Ticket'],
  ['soarin', 'EPCOT', 'World Nature', 55, 'Headliner'],
  ['spaceship earth', 'EPCOT', 'World Celebration', 35, 'Classic'],
  ['rise of the resistance', 'HS', 'Star Wars: Galaxy’s Edge', 105, 'E-Ticket'],
  ['slinky dog', 'HS', 'Toy Story Land', 85, 'E-Ticket'],
  ['tower of terror', 'HS', 'Hollywood & Sunset Blvd', 75, 'E-Ticket'],
  ['rock', 'HS', 'Hollywood & Sunset Blvd', 70, 'E-Ticket'],
  ['flight of passage', 'AK', 'Pandora – World of Avatar', 105, 'E-Ticket'],
  ['river journey', 'AK', 'Pandora – World of Avatar', 65, 'Headliner'],
  ['expedition everest', 'AK', 'Asia', 55, 'E-Ticket'],
  ['kilimanjaro safaris', 'AK', 'Africa', 60, 'Headliner'],
];

/* ---------- Helpers ---------- */
const isExcludedEpcotItem = (name, parkId) =>
  parkId === 'EPCOT' && EPCOT_EXCLUSIONS.some(term => (name || '').toLowerCase().includes(term));

function enrichAttraction(raw, parkId, index) {
  const park = PARKS[parkId];
  const lower = (raw.name || '').toLowerCase();
  const meta = ATTRACTION_META.find(([match, p]) => p === parkId && lower.includes(match));
  return {
    id: raw.id || `${parkId}-${index}`,
    name: raw.name,
    parkId,
    parkName: park.shortName,
    parkIcon: park.icon,
    land: meta ? meta[2] : park.lands[index % park.lands.length],
    typicalPeak: meta ? meta[3] : 45,
    tier: meta ? meta[4] : 'Attraction',
    status: raw.status || 'OPERATING',
    waitTime: typeof raw.waitTime === 'number' ? raw.waitTime : null,
    lightningLane: raw.lightningLane || null,
    lastUpdated: raw.lastUpdated || new Date().toISOString(),
  };
}

function loadSavedState() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null; } catch { return null; }
}
function saveState(payload) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(payload)); } catch {}
}

function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m ${sec}s` : `${m}m ${sec}s`;
}

function formatMinutes(mins) {
  if (mins == null || isNaN(mins)) return '0m';
  const r = Math.round(Math.abs(mins));
  if (r < 60) return `${r}m`;
  const h = Math.floor(r / 60), m = r % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function waitColorClass(wait) {
  if (wait == null) return 'bg-slate-100 text-slate-600 border-slate-200';
  if (wait <= 20) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (wait <= 45) return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-rose-50 text-rose-700 border-rose-200';
}

const isValidEmail = email => Boolean(email && email.includes('@'));
const normaliseEmail = email => email.trim().toLowerCase();

function buildWatchedPayload(watchedRides) {
  return Object.entries(watchedRides)
    .map(([id, w]) => ({ id, name: w.name || null, minWait: w.minWait, maxWait: w.maxWait }))
    .filter(w => w.name);
}

async function postToWorker(path, body) {
  const res = await fetch(`${WORKER_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { msg = (await res.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  return res;
}

/* ---------- Icons ---------- */
const ICONS = {
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.38 21a1.84 1.84 0 0 0 3.24 0"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  sparkles: '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>',
  refresh: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  timer: '<line x1="10" y1="2" x2="14" y2="2"/><line x1="12" y1="14" x2="15" y2="11"/><circle cx="12" cy="14" r="8"/>',
  barChart: '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
};

const Icon = ({ name, className = 'w-4 h-4' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"
       stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
       className={className} dangerouslySetInnerHTML={{ __html: ICONS[name] || ICONS.bell }} />
);

/* ---------- Components ---------- */
function Header({ isLiveSource, isLoading, lastFetched, activeTab, setActiveTab, watchedCount, onRefresh,
                  searchQuery, setSearchQuery, searchAllParks, setSearchAllParks,
                  selectedPark, setSelectedPark, searchInputRef }) {
  const status = isLiveSource && lastFetched
    ? `Live • updated ${lastFetched.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : isLoading ? 'Connecting to live data…' : 'Live data unavailable';

  return (
    <header className="sticky top-0 z-40 bg-gradient-to-r from-[#07254E] via-[#0B3D91] to-[#07254E] text-white shadow-md border-b border-blue-900/60">
      <div className="max-w-6xl mx-auto px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-500 text-[#07254E] flex items-center justify-center shadow font-bold text-lg shrink-0">🏰</div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate">My Disney Experience</h1>
              <p className="text-[10px] sm:text-xs text-blue-200 truncate">{status}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={() => setActiveTab('alerts')}
              className={`relative p-2 rounded-full transition active:scale-95 ${activeTab === 'alerts' ? 'bg-amber-400 text-[#07254E]' : 'bg-white/10 text-white'}`}>
              <Icon name="bell" />
              {watchedCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1 rounded-full bg-amber-400 text-[#07254E] text-[8px] font-black">{watchedCount}</span>
              )}
            </button>
            <button onClick={onRefresh} disabled={isLoading}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition active:scale-95">
              <Icon name="refresh" className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="mt-2.5 relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-200 pointer-events-none"><Icon name="search" /></span>
          <input ref={searchInputRef} type="text" value={searchQuery}
            onChange={e => { setSearchQuery(e.target.value); if (activeTab !== 'tipboard') setActiveTab('tipboard'); }}
            placeholder="Search any ride (e.g. Space Mountain, Guardians)..."
            className="w-full pl-9 pr-20 py-2.5 rounded-xl bg-white/15 focus:bg-white text-white focus:text-slate-900 placeholder:text-blue-200 focus:placeholder:text-slate-400 text-sm font-medium border border-white/25 focus:outline-none transition shadow-inner" />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="p-1 rounded-full bg-slate-200 text-slate-700">
                <Icon name="x" className="w-3 h-3" />
              </button>
            )}
            <button onClick={() => setSearchAllParks(p => !p)}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${searchAllParks ? 'bg-amber-400 text-[#07254E] border-amber-300' : 'bg-blue-900 text-blue-100'}`}>
              {searchAllParks ? 'All Parks' : selectedPark}
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {PARK_LIST.map(park => {
            const isSelected = selectedPark === park.id && !searchQuery;
            return (
              <button key={park.id} onClick={() => setSelectedPark(park.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1 border active:scale-95 ${isSelected ? 'bg-white text-[#07254E] border-white shadow' : 'bg-white/10 text-white border-white/20'}`}>
                <span>{park.icon}</span><span>{park.shortName}</span>
              </button>
            );
          })}
          <button onClick={() => setSelectedPark(null)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition flex items-center gap-1 border active:scale-95 ${selectedPark === null ? 'bg-amber-400 text-[#07254E] border-amber-300 font-bold shadow' : 'bg-blue-950 text-blue-200 border-blue-400/30'}`}>
            <Icon name="star" className="w-3.5 h-3.5" />
            <span>Watched ({watchedCount})</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function ActiveQueueBar({ activeQueue, elapsedSeconds, onComplete, onCancel }) {
  return (
    <div className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-[#07254E] border-b border-amber-500/40 shadow-md">
      <div className="max-w-6xl mx-auto px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#07254E] text-amber-300 flex items-center justify-center shadow shrink-0">
            <Icon name="timer" className="w-4 h-4 animate-pulse" />
          </div>
          <div className="min-w-0">
            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-[#07254E] text-white">In Standby Queue</span>
            <p className="font-extrabold text-xs sm:text-sm truncate mt-0.5">{activeQueue.rideName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="font-mono font-black text-sm sm:text-base">{formatDuration(elapsedSeconds)}</div>
          <button onClick={onComplete}
            className="px-3 py-2 rounded-xl bg-[#07254E] text-white font-bold text-xs shadow active:scale-95 flex items-center gap-1">
            <Icon name="check" className="w-3.5 h-3.5 text-emerald-400" /><span>Complete</span>
          </button>
          <button onClick={onCancel} className="p-1.5 text-[#07254E]"><Icon name="x" className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}

function Toast({ message, onClose }) {
  return (
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md pointer-events-none">
      <div className="px-4 py-3 rounded-2xl shadow-2xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold bg-[#07254E] text-amber-300 border-amber-400 pointer-events-auto">
        <div className="flex items-center gap-2">
          <Icon name="sparkles" className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{message.text}</span>
        </div>
        <button onClick={onClose} className="shrink-0"><Icon name="x" className="w-4 h-4" /></button>
      </div>
    </div>
  );
}

function RideCard({ ride, watch, isQueuedHere, queueBusy, onWatch, onUnwatch, onJoinQueue, onLeaveQueue }) {
  const isOperating = ride.status === 'OPERATING';
  return (
    <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-200 flex flex-col justify-between gap-3.5">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
            <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${PARKS[ride.parkId]?.badgeBg || ''}`}>
              {ride.parkIcon} {ride.parkName}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 truncate">• {ride.land}</span>
          </div>
          <h3 className="text-base font-extrabold text-slate-900 leading-snug">{ride.name}</h3>
        </div>
        <div className={`rounded-2xl px-3 py-2 text-center border shrink-0 ${isOperating ? waitColorClass(ride.waitTime) : 'bg-slate-100 text-slate-500'}`}>
          <div className="text-xl font-black leading-none">{isOperating ? ride.waitTime ?? '—' : 'Closed'}</div>
          <div className="text-[9px] font-bold uppercase mt-0.5">{isOperating ? 'wait' : 'Down'}</div>
        </div>
      </div>

      {watch && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl px-3 py-2 flex items-center justify-between text-xs">
          <span className="font-bold text-[#07254E]">Alert Window: {watch.minWait}–{watch.maxWait}m</span>
          <button onClick={onUnwatch} className="text-rose-600 font-bold p-1">Remove</button>
        </div>
      )}

      <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
        <button onClick={onWatch}
          className="flex-1 py-2.5 px-3 rounded-xl bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95">
          <Icon name="bell" className="w-4 h-4 text-[#0B3D91]" />
          <span>{watch ? 'Edit Alert' : 'Watch Wait'}</span>
        </button>
        {isQueuedHere ? (
          <button onClick={onLeaveQueue}
            className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95">
            <Icon name="check" className="w-4 h-4" /><span>Active Timer</span>
          </button>
        ) : (
          <button onClick={onJoinQueue} disabled={queueBusy}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#07254E] hover:bg-[#0B3D91] disabled:opacity-40 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow active:scale-95">
            <Icon name="timer" className="w-4 h-4 text-amber-300" /><span>Join Queue</span>
          </button>
        )}
      </div>
    </div>
  );
}

function TipBoard({ currentPark, searchQuery, rides, totalAttractions, isLoading, onlyOperating, setOnlyOperating,
                    watchedRides, activeQueue, onWatch, onUnwatch, onJoinQueue, onLeaveQueue }) {
  const emptyText = totalAttractions === 0
    ? (isLoading ? 'Loading live wait times…' : 'No live wait times available right now. Tap the refresh arrow at the top to try again.')
    : 'No attractions match.';

  return (
    <>
      {currentPark && !searchQuery && (
        <div className={`rounded-3xl bg-gradient-to-r ${currentPark.accent} text-white p-4 sm:p-5 shadow-md`}>
          <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-semibold mb-1.5 inline-block">{currentPark.icon} Tip Board</span>
          <h2 className="text-xl sm:text-2xl font-black truncate">{currentPark.name}</h2>
          <p className="text-blue-100 text-xs truncate mt-0.5">{currentPark.tagline}</p>
        </div>
      )}

      <div className="bg-white rounded-2xl p-3 shadow-sm border border-slate-200 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700 truncate">
          {searchQuery ? `Matching "${searchQuery}"` : `${rides.length} attractions`}
        </span>
        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer shrink-0">
          <input type="checkbox" checked={onlyOperating} onChange={e => setOnlyOperating(e.target.checked)}
            className="rounded text-[#0B3D91] w-4 h-4" />
          <span>Operating Only</span>
        </label>
      </div>

      {rides.length === 0 && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 text-center text-sm text-slate-600">{emptyText}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {rides.map(ride => (
          <RideCard key={ride.id} ride={ride} watch={watchedRides[ride.id]}
            isQueuedHere={activeQueue?.rideId === ride.id} queueBusy={Boolean(activeQueue)}
            onWatch={() => onWatch(ride)} onUnwatch={() => onUnwatch(ride.id)}
            onJoinQueue={() => onJoinQueue(ride)} onLeaveQueue={onLeaveQueue} />
        ))}
      </div>
    </>
  );
}

function StatTile({ label, children, className = 'text-slate-900' }) {
  return (
    <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-sm">
      <div className="text-[11px] font-bold text-slate-500">{label}</div>
      <div className={`text-2xl sm:text-3xl font-black mt-1 ${className}`}>{children}</div>
    </div>
  );
}

function Stats({ stats, completedRides, onDelete }) {
  const ahead = stats.savedVsPosted >= 0;
  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 gap-3">
        <StatTile label="Attractions Ridden" className="text-[#07254E]">{stats.totalRides}</StatTile>
        <StatTile label="Total Time Waited">{formatMinutes(stats.totalActualMins)}</StatTile>
        <StatTile label="Avg Wait / Ride">{formatMinutes(stats.avgWait)}</StatTile>
        <StatTile label="Longest Wait">{formatMinutes(stats.longestWait)}</StatTile>
      </div>

      <div className={`rounded-3xl p-4 shadow-sm text-white ${ahead ? 'bg-gradient-to-br from-[#07254E] to-[#0B3D91]' : 'bg-gradient-to-br from-rose-800 to-rose-600'}`}>
        <div className="text-[11px] font-bold text-amber-300">{ahead ? 'Time Saved vs Posted Waits' : 'Waited Longer than Posted'}</div>
        <div className="text-3xl font-black mt-1">{formatMinutes(Math.abs(stats.savedVsPosted))}</div>
      </div>

      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-sm">
        <h3 className="font-black text-sm sm:text-base text-[#07254E] mb-3">By Park</h3>
        <div className="space-y-2">
          {PARK_LIST.map(park => {
            const st = stats.byPark[park.id];
            return (
              <div key={park.id} className="flex items-center justify-between text-xs p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="font-extrabold text-slate-800">{park.icon} {park.shortName}</span>
                <span className="text-slate-600 text-right">
                  {st.count} {st.count === 1 ? 'ride' : 'rides'} • {formatMinutes(st.actualMins)} waited
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-sm">
        <h3 className="font-black text-sm sm:text-base text-[#07254E] mb-3">Completed Rides Log</h3>
        {completedRides.length === 0 ? (
          <p className="text-xs text-slate-500">No rides logged yet. Tap Join Queue on a ride, then Complete when you reach the front.</p>
        ) : (
          <div className="space-y-2">
            {completedRides.map(item => (
              <div key={item.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs gap-2">
                <div className="min-w-0">
                  <span className="font-extrabold text-slate-900 truncate block">{PARKS[item.parkId]?.icon} {item.rideName}</span>
                  <div className="text-slate-500 text-[11px]">
                    Posted {item.postedWait}m → Actual {item.actualWaitMins}m
                    {item.completedAt && ` • ${new Date(item.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                  </div>
                </div>
                <button onClick={() => onDelete(item.id)} className="text-rose-600 font-bold p-1 shrink-0">Delete</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Alerts({ alertEmail, setAlertEmail, watchedRides, allAttractions, onUnwatch, showToast }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const watchedEntries = Object.entries(watchedRides);

  const saveEmail = async () => {
    if (!isValidEmail(alertEmail)) {
      setStatus('error');
      showToast('Please enter a valid email');
      return;
    }
    setBusy(true);
    setStatus('');
    try {
      await postToWorker('/api/subscribe', {
        action: 'sync', email: normaliseEmail(alertEmail), watched: buildWatchedPayload(watchedRides),
      });
      setStatus('saved');
      showToast('Email saved – alerts are active', 'success');
    } catch (e) {
      setStatus('error');
      showToast('Could not save: ' + e.message);
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    if (!isValidEmail(alertEmail)) return showToast('Enter and save an email first');
    try {
      await postToWorker('/api/test-email', { email: normaliseEmail(alertEmail) });
      showToast('Test email sent – check your inbox', 'success');
    } catch (e) {
      showToast('Test failed: ' + e.message);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3">
        <h2 className="text-base sm:text-lg font-black text-[#07254E]">Email Alerts</h2>
        <p className="text-xs text-slate-600">
          Enter your email below. You will get an email when a watched ride's wait time falls inside your alert window.
          The email is remembered on this device only.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input type="email" value={alertEmail} onChange={e => setAlertEmail(e.target.value)} placeholder="you@example.com"
            className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <button onClick={saveEmail} disabled={busy}
            className="px-4 py-2.5 rounded-xl bg-[#07254E] text-white font-bold text-xs active:scale-95 disabled:opacity-50">
            {busy ? 'Saving…' : 'Save Email'}
          </button>
        </div>
        {status === 'saved' && <p className="text-xs text-emerald-700 font-bold">✓ Email saved on this device. Alerts will be sent here.</p>}
        {status === 'error' && <p className="text-xs text-rose-600 font-bold">Something went wrong – please try again.</p>}
        <button onClick={sendTest}
          className="w-full py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs active:scale-95">
          Send Test Email
        </button>
      </div>

      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3">
        <h2 className="text-base sm:text-lg font-black text-[#07254E]">Watched Attractions ({watchedEntries.length})</h2>
        {watchedEntries.length === 0 ? (
          <p className="text-xs text-slate-500">No watched attractions yet. Tap “Watch Wait” on any ride in the Tip Board.</p>
        ) : (
          <div className="space-y-2">
            {watchedEntries.map(([rideId, watch]) => {
              const name = watch.name || allAttractions.find(r => r.id === rideId)?.name;
              if (!name) return null;
              return (
                <div key={rideId} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs gap-2">
                  <div className="min-w-0">
                    <span className="font-extrabold text-slate-900 truncate block">{name}</span>
                    <div className="text-slate-600 text-[11px]">Alert when wait is {watch.minWait}–{watch.maxWait} mins</div>
                  </div>
                  <button onClick={() => onUnwatch(rideId)} className="text-rose-600 font-bold p-1 shrink-0">Remove</button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function BottomNav({ activeTab, setActiveTab, watchedCount }) {
  const tabs = [
    { id: 'tipboard', label: 'Tip Board', icon: 'sparkles' },
    { id: 'stats', label: 'Stats', icon: 'barChart' },
    { id: 'alerts', label: 'Alerts', icon: 'bell', badge: watchedCount },
  ];
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(7,37,78,0.08)] pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-3xl mx-auto px-2 py-2 grid grid-cols-3 gap-1">
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={`py-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] font-extrabold transition active:scale-95 ${activeTab === tab.id ? 'text-[#07254E] bg-blue-50' : 'text-slate-500'}`}>
            <div className="relative">
              <Icon name={tab.icon} className="w-5 h-5" />
              {tab.badge > 0 && (
                <span className="absolute -top-1 -right-2 px-1.5 rounded-full bg-amber-400 text-[#07254E] text-[8px] font-black">{tab.badge}</span>
              )}
            </div>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

/* ---------- App ---------- */
function App() {
  const saved = useMemo(loadSavedState, []);
  const searchInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('tipboard');
  const [selectedPark, setSelectedPark] = useState(saved?.selectedPark !== undefined ? saved.selectedPark : 'MK');
  const [onlyOperating, setOnlyOperating] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchAllParks, setSearchAllParks] = useState(true);

  const [attractionsByPark, setAttractionsByPark] = useState(emptyByPark);
  const [isLoading, setIsLoading] = useState(true);
  const [isLiveSource, setIsLiveSource] = useState(false);
  const [lastFetched, setLastFetched] = useState(null);
  const [apiNotice, setApiNotice] = useState('');

  const [watchedRides, setWatchedRides] = useState(saved?.watchedRides || {});
  const [activeQueue, setActiveQueue] = useState(saved?.activeQueue || null);
  const [completedRides, setCompletedRides] = useState(saved?.completedRides || []);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [toastMessage, setToastMessage] = useState(null);

  const [alertEmail, setAlertEmail] = useState(() => {
    try { return localStorage.getItem(EMAIL_KEY) || ''; } catch { return ''; }
  });

  const showToast = useCallback((text, type = 'info') => {
    const id = Date.now();
    setToastMessage({ text, type, id });
    setTimeout(() => setToastMessage(prev => (prev && prev.id === id ? null : prev)), 4000);
  }, []);

  /* Persistence */
  /* Android "Install app" prompt */
  const [installEvt, setInstallEvt] = useState(null);
  useEffect(() => {
    const onPrompt = e => { e.preventDefault(); setInstallEvt(e); };
    const onInstalled = () => setInstallEvt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  const installApp = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    try { await installEvt.userChoice; } catch {}
    setInstallEvt(null);
  };

  useEffect(() => {
    saveState({ selectedPark, watchedRides, activeQueue, completedRides });
  }, [selectedPark, watchedRides, activeQueue, completedRides]);

  useEffect(() => {
    try { localStorage.setItem(EMAIL_KEY, alertEmail); } catch {}
  }, [alertEmail]);

  /* Keep the Worker's copy of the watch list in sync (debounced) */
  useEffect(() => {
    if (!isValidEmail(alertEmail)) return;
    const t = setTimeout(() => {
      postToWorker('/api/subscribe', {
        action: 'sync', email: normaliseEmail(alertEmail), watched: buildWatchedPayload(watchedRides),
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(t);
  }, [watchedRides, alertEmail]);

  /* Queue timer */
  useEffect(() => {
    if (!activeQueue) return;
    setNowTick(Date.now());
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeQueue]);

  const queueElapsedSeconds = activeQueue?.joinedAtTimestamp
    ? Math.max(0, Math.floor((nowTick - activeQueue.joinedAtTimestamp) / 1000))
    : 0;

  /* Live wait times */
  const fetchLiveWaitTimes = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const results = await Promise.allSettled(PARK_LIST.map(async park => {
        const res = await fetch(`https://api.themeparks.wiki/v1/entity/${park.entityId}/live`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return { parkId: park.id, liveData: data.liveData || [] };
      }));

      if (!results.some(r => r.status === 'fulfilled')) throw new Error('Unreachable');

      const next = emptyByPark();
      results.forEach(result => {
        if (result.status !== 'fulfilled') return;
        const { parkId, liveData } = result.value;
        next[parkId] = liveData
          .filter(item => item.entityType === 'ATTRACTION' && !isExcludedEpcotItem(item.name, parkId))
          .map((item, idx) => {
            const standby = item.queue?.STANDBY?.waitTime;
            return enrichAttraction({
              id: item.id,
              name: item.name,
              status: item.status,
              waitTime: typeof standby === 'number' ? standby : null,
              lightningLane: item.queue?.RETURN_TIME ? 'LL Multi Pass' : null,
              lastUpdated: item.lastUpdated,
            }, parkId, idx);
          });
      });

      const failed = PARK_LIST.filter((_, i) => results[i].status !== 'fulfilled').map(p => p.shortName);
      setAttractionsByPark(next);
      setIsLiveSource(true);
      setApiNotice(failed.length ? `No live data for: ${failed.join(', ')}.` : '');
      setLastFetched(new Date());
    } catch {
      setIsLiveSource(false);
      setAttractionsByPark(emptyByPark());
      setApiNotice('Live wait times are unavailable right now, so nothing is shown. Tap Retry.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveWaitTimes(true);
    const refresh = () => { if (document.visibilityState === 'visible') fetchLiveWaitTimes(true); };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [fetchLiveWaitTimes]);

  /* Derived data */
  const allAttractions = useMemo(() => Object.values(attractionsByPark).flat(), [attractionsByPark]);
  const watchedCount = Object.keys(watchedRides).length;
  const trimmedSearch = searchQuery.trim().toLowerCase();

  const displayedRides = useMemo(() => {
    let base;
    if (trimmedSearch && searchAllParks) base = allAttractions;
    else if (!selectedPark) base = allAttractions.filter(r => watchedRides[r.id]);
    else base = attractionsByPark[selectedPark] || [];

    return base.filter(ride => {
      if (trimmedSearch) {
        const haystack = [ride.name, ride.land, ride.parkName].map(s => s.toLowerCase());
        if (!haystack.some(s => s.includes(trimmedSearch))) return false;
      }
      return !(onlyOperating && ride.status !== 'OPERATING');
    });
  }, [trimmedSearch, searchAllParks, selectedPark, onlyOperating, attractionsByPark, allAttractions, watchedRides]);

  const tripStats = useMemo(() => {
    const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
    const sum = (items, fn) => items.reduce((a, r) => a + fn(r), 0);
    const totalRides = completedRides.length;
    const totalActualMins = sum(completedRides, r => num(r.actualWaitMins));
    const totalPostedMins = sum(completedRides, r => num(r.postedWait));

    const byPark = {};
    PARK_LIST.forEach(({ id }) => {
      const items = completedRides.filter(r => r.parkId === id);
      byPark[id] = {
        count: items.length,
        actualMins: sum(items, r => num(r.actualWaitMins)),
      };
    });

    return {
      totalRides,
      totalActualMins,
      avgWait: totalRides ? Math.round(totalActualMins / totalRides) : 0,
      savedVsPosted: totalPostedMins - totalActualMins,
      longestWait: completedRides.reduce((m, r) => Math.max(m, num(r.actualWaitMins)), 0),
      byPark,
    };
  }, [completedRides]);

  /* Actions */
  const watchRide = ride => {
    if (!isValidEmail(alertEmail)) {
      showToast('Add your alert email first');
      setActiveTab('alerts');
      return;
    }
    const minW = prompt('Email me when the wait is AT LEAST (minutes):', '15');
    if (minW === null) return;
    const maxW = prompt('...and AT MOST (minutes):', '35');
    if (maxW === null) return;
    const min = Number(minW), max = Number(maxW);
    if (minW.trim() === '' || maxW.trim() === '' || !isFinite(min) || !isFinite(max) || min < 0 || max < min) {
      showToast('Enter a valid min and max (max must be at least min)');
      return;
    }
    setWatchedRides(prev => ({ ...prev, [ride.id]: { minWait: min, maxWait: max, name: ride.name } }));
    showToast(`Now watching ${ride.name}`, 'success');
  };

  const unwatchRide = rideId => setWatchedRides(prev => {
    const { [rideId]: _removed, ...rest } = prev;
    return rest;
  });

  const joinQueue = ride => {
    setActiveQueue({
      rideId: ride.id,
      rideName: ride.name,
      parkId: ride.parkId,
      land: ride.land,
      postedWaitAtJoin: ride.waitTime ?? 30,
      joinedAtTimestamp: Date.now(),
    });
    showToast(`Joined Standby Queue for ${ride.name}!`, 'success');
  };

  const completeQueue = () => {
    const actualMins = Math.max(1, Math.round(queueElapsedSeconds / 60));
    setCompletedRides(prev => [{
      id: `comp-${Date.now()}`,
      rideName: activeQueue.rideName,
      parkId: activeQueue.parkId,
      land: activeQueue.land,
      postedWait: activeQueue.postedWaitAtJoin,
      actualWaitMins: actualMins,
      typicalPeak: 50,
      completedAt: new Date().toISOString(),
      dayLabel: 'Day 1',
    }, ...prev]);
    showToast(`🎉 Completed ${activeQueue.rideName} in ${actualMins}m!`, 'success');
    setActiveQueue(null);
  };

  return (
    <div className="min-h-screen bg-[#F3F6FA] text-slate-900 font-sans pb-32">
      <Header
        isLiveSource={isLiveSource} isLoading={isLoading} lastFetched={lastFetched}
        activeTab={activeTab} setActiveTab={setActiveTab} watchedCount={watchedCount}
        onRefresh={() => fetchLiveWaitTimes(false)}
        searchQuery={searchQuery} setSearchQuery={setSearchQuery}
        searchAllParks={searchAllParks} setSearchAllParks={setSearchAllParks}
        selectedPark={selectedPark} setSelectedPark={setSelectedPark} searchInputRef={searchInputRef} />

      {activeQueue && (
        <ActiveQueueBar activeQueue={activeQueue} elapsedSeconds={queueElapsedSeconds}
          onComplete={completeQueue} onCancel={() => setActiveQueue(null)} />
      )}

      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage(null)} />}

      <main className="max-w-6xl mx-auto px-3.5 pt-4 space-y-4">
        {installEvt && (
          <button onClick={installApp}
            className="w-full py-2.5 rounded-2xl bg-amber-400 text-[#07254E] font-extrabold text-sm shadow active:scale-95">
            Install app on this phone
          </button>
        )}

        {apiNotice && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2.5 rounded-2xl text-xs flex items-center justify-between gap-2">
            <span>{apiNotice}</span>
            <button onClick={() => fetchLiveWaitTimes(false)} className="font-bold underline shrink-0">Retry</button>
          </div>
        )}

        {activeTab === 'tipboard' && (
          <TipBoard
            currentPark={selectedPark ? PARKS[selectedPark] : null} searchQuery={searchQuery}
            rides={displayedRides} totalAttractions={allAttractions.length} isLoading={isLoading}
            onlyOperating={onlyOperating} setOnlyOperating={setOnlyOperating}
            watchedRides={watchedRides} activeQueue={activeQueue}
            onWatch={watchRide} onUnwatch={unwatchRide}
            onJoinQueue={joinQueue} onLeaveQueue={() => setActiveQueue(null)} />
        )}

        {activeTab === 'stats' && (
          <Stats stats={tripStats} completedRides={completedRides}
            onDelete={id => setCompletedRides(prev => prev.filter(r => r.id !== id))} />
        )}

        {activeTab === 'alerts' && (
          <Alerts alertEmail={alertEmail} setAlertEmail={setAlertEmail} watchedRides={watchedRides}
            allAttractions={allAttractions} onUnwatch={unwatchRide} showToast={showToast} />
        )}
      </main>

      <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} watchedCount={watchedCount} />
    </div>
  );
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
