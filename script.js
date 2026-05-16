const MARKET_API = "https://api-v2.pendle.finance/core/v2/markets/all";
const CORE_API = "https://api-v2.pendle.finance/core/v2";
const PAGE_SIZE = 100;
const MILLION = 1_000_000;
const DAY_MS = 86_400_000;

const POINT_PRIORITY = [
  "Saturn",
  "Strata",
  "Ethena",
  "Ether.fi",
  "EigenLayer",
  "Babylon",
  "Symbiotic",
  "Bedrock",
  "Resolv",
  "Mellow",
  "APYX",
  "Kelp",
  "Renzo",
  "Veda",
  "Ethereal",
  "Neutrl"
];

const CHAINS = new Map([
  [1, { name: "Ethereum", shortName: "ETH" }],
  [42161, { name: "Arbitrum", shortName: "ARB" }],
  [8453, { name: "Base", shortName: "Base" }],
  [10, { name: "Optimism", shortName: "OP" }],
  [56, { name: "BNB Chain", shortName: "BSC" }],
  [146, { name: "Sonic", shortName: "Sonic" }],
  [5000, { name: "Mantle", shortName: "Mantle" }],
  [9745, { name: "Plasma", shortName: "Plasma" }],
  [999, { name: "Hyper EVM", shortName: "HYPE" }]
]);

const FALLBACK_MARKETS = [
  {
    id: "1:0x50dce085af29caba28f7308bea57c4043757b491",
    chainId: 1,
    chainName: "Ethereum",
    chainShortName: "ETH",
    address: "0x50dce085af29caba28f7308bea57c4043757b491",
    symbol: "apxUSD",
    expiry: "2026-06-18T00:00:00Z",
    expiryTimestamp: 1781740800,
    protocol: "APYX",
    categoryIds: ["stables", "points", "rwa"],
    tvl: 34414369,
    liquidity: 34414369,
    underlyingApy: 0,
    impliedApy: 0.1486,
    ytPriceUsd: 0.0417,
    feeRate: 0.0027,
    accentColor: "#111111",
    points: [{ id: "apyx", name: "APYX", multiplier: 32, type: "multiplier" }]
  },
  {
    id: "1:0x4f7f8a5a4d4d9b59a68ed2d1336ce08c1fcda3c0",
    chainId: 1,
    chainName: "Ethereum",
    chainShortName: "ETH",
    address: "0x4f7f8a5a4d4d9b59a68ed2d1336ce08c1fcda3c0",
    symbol: "rRoyAPYUSD-05NOV2026",
    expiry: "2026-11-05T00:00:00Z",
    expiryTimestamp: 1793836800,
    protocol: "APYX",
    categoryIds: ["points"],
    tvl: 145751,
    liquidity: 140580,
    underlyingApy: 0.0049,
    impliedApy: 0.2039,
    ytPriceUsd: 0.0841,
    feeRate: 0.001,
    accentColor: "#111111",
    points: [{ id: "apyx", name: "APYX", multiplier: 1, type: "multiplier" }]
  }
];

const state = {
  rawMarkets: [],
  markets: [],
  pointTypes: [],
  selectedPoint: "",
  selectedMarketId: "",
  selectedMarketIds: new Set(),
  seasonRules: {},
  extraSources: [],
  assetMaps: new Map(),
  underlyingOverrides: {},
  loading: true,
  warning: ""
};

const el = {
  typeSummary: document.getElementById("typeSummary"),
  searchInput: document.getElementById("searchInput"),
  pointType: document.getElementById("pointType"),
  globalAmount: document.getElementById("globalAmount"),
  slippage: document.getElementById("slippage"),
  underlyingPrice: document.getElementById("underlyingPrice"),
  ytFee: document.getElementById("ytFee"),
  marketList: document.getElementById("marketList"),
  refreshMarket: document.getElementById("refreshMarket"),
  backHome: document.getElementById("backHome"),
  shareButton: document.getElementById("shareButton"),
  assumptionTitle: document.getElementById("assumptionTitle"),
  currentPoint: document.getElementById("currentPoint"),
  involvedPoints: document.getElementById("involvedPoints"),
  currentSeasons: document.getElementById("currentSeasons"),
  extraSources: document.getElementById("extraSources"),
  snapshotList: document.getElementById("snapshotList"),
  marketHeading: document.getElementById("marketHeading"),
  marketRows: document.getElementById("marketRows"),
  openRules: document.getElementById("openRules"),
  closeRules: document.getElementById("closeRules"),
  ruleModal: document.getElementById("ruleModal"),
  seasonEditor: document.getElementById("seasonEditor"),
  sourceEditor: document.getElementById("sourceEditor"),
  addReferral: document.getElementById("addReferral"),
  addBooster: document.getElementById("addBooster")
};

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function parseUnit(value, threshold) {
  const match = String(value || "")
    .trim()
    .replace(/[$_\s]/g, "")
    .toLowerCase()
    .match(/^(-?\d+(?:\.\d+)?)([kmbt])?$/);
  if (!match) return 0;
  const base = Number(match[1]);
  if (!Number.isFinite(base)) return 0;
  const units = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };
  return match[2] ? base * units[match[2]] : Math.abs(base) >= threshold ? base : base * threshold;
}

function money(value, digits = 2) {
  if (!Number.isFinite(value)) return "-";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${abs.toLocaleString("en-US", { maximumFractionDigits: digits })}`;
  return `${sign}$${abs.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

function signedMoney(value) {
  return value >= 0 ? money(value) : `+${money(Math.abs(value))}`;
}

function compact(value, digits = 2) {
  if (!Number.isFinite(value)) return "-";
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  return value.toLocaleString("en-US", { maximumFractionDigits: digits });
}

function pct(value, digits = 2) {
  return Number.isFinite(value) ? `${(value * 100).toFixed(digits)}%` : "-";
}

function trimNumber(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits).replace(/\.?0+$/, "") : "";
}

function dateText(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toISOString().slice(0, 10);
}

function dateCode(value) {
  if (!value) return "UNKNOWN";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "UNKNOWN";
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return `${String(date.getUTCDate()).padStart(2, "0")}${months[date.getUTCMonth()]}${date.getUTCFullYear()}`;
}

function dayIndex(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00Z` : text);
  return Number.isNaN(date.getTime()) ? null : Math.floor(date.getTime() / DAY_MS);
}

function todayIndex() {
  return Math.floor(Date.now() / DAY_MS);
}

function marketExpiryDay(market) {
  return market.expiryTimestamp > 0
    ? Math.ceil((market.expiryTimestamp * 1000) / DAY_MS)
    : dayIndex(market.expiry) || todayIndex();
}

function daysInSeason(market, season) {
  const today = todayIndex();
  const expiry = marketExpiryDay(market);
  const start = dayIndex(season.startDate);
  const end = dayIndex(season.endDate);
  return Math.max(0, Math.min(expiry, end ?? expiry) - Math.max(today, start ?? today));
}

function normalizePointName(value) {
  const raw = String(value || "").trim();
  const key = raw.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!raw) return "Points";
  if (["apyx pips", "apyx pip", "apx", "apyx"].includes(key)) return "APYX";
  if (["ether fi", "etherfi"].includes(key)) return "Ether.fi";
  if (["eigen", "eigen layer", "eigenlayer"].includes(key)) return "EigenLayer";
  if (["ethena sats", "sats", "ethena"].includes(key)) return "Ethena";
  if (key.startsWith("saturn")) return "Saturn";
  if (key.startsWith("strata")) return "Strata";
  return raw;
}

function extractAddress(value) {
  const match = String(value || "").trim().match(/0x[a-fA-F0-9]{40}/);
  return match ? match[0].toLowerCase() : "";
}

function assetKey(value, chainId) {
  const match = String(value || "").trim().toLowerCase().match(/(?:(\d+)-)?(0x[a-f0-9]{40})/);
  if (!match) return "";
  const chain = match[1] || (chainId ? String(chainId) : "");
  return chain ? `${chain}-${match[2]}` : match[2];
}

function safeObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function safeArray(value) {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : [];
}

function parseJson(value) {
  try {
    const parsed = JSON.parse(value);
    return safeObject(parsed);
  } catch {
    return null;
  }
}

function splitCsvLine(line) {
  const cells = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      index += 1;
      continue;
    }
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === "," && !quoted) {
      cells.push(cell);
      cell = "";
      continue;
    }
    cell += char;
  }
  cells.push(cell);
  return cells;
}

function parseCsv(text) {
  const [head = "", ...rows] = String(text || "").trim().split(/\r?\n/);
  const headers = splitCsvLine(head);
  return rows
    .map((row) => {
      const cells = splitCsvLine(row);
      return headers.reduce((result, header, index) => {
        result[header] = cells[index] || "";
        return result;
      }, {});
    })
    .filter((row) => row.id);
}

function groupPoints(market) {
  const grouped = new Map();
  safeArray(market.points).forEach((point) => {
    if (String(point.pendleAsset || "").toLowerCase() === "lp") return;
    const name = normalizePointName(point.key);
    const multiplier = Math.max(0, Number(point.value) || 1);
    const existing = grouped.get(name);
    if (existing) {
      existing.multiplier += multiplier;
      return;
    }
    grouped.set(name, {
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "points",
      name,
      multiplier,
      type: String(point.type || "multiplier"),
      externalDashboardURL: String(point.externalDashboardURL || "")
    });
  });
  return [...grouped.values()];
}

function chainInfo(chainId) {
  const id = Number(chainId);
  return Number.isFinite(id) && id > 0
    ? { chainId: id, ...(CHAINS.get(id) || { name: `Chain ${id}`, shortName: String(id) }) }
    : { chainId: 1, ...CHAINS.get(1) };
}

function getAsset(map, value, chainId) {
  return map?.get(assetKey(value, chainId)) || null;
}

function findPrimaryAsset(market, assetMap, chainId) {
  const candidates = [
    market.yt,
    market.ytAddress,
    market.sy,
    market.syAddress,
    market.underlyingAsset,
    market.accountingAsset,
    ...(Array.isArray(market.inputTokens) ? market.inputTokens : []),
    ...(Array.isArray(market.outputTokens) ? market.outputTokens : [])
  ];
  for (const candidate of candidates) {
    const asset = getAsset(assetMap, candidate, chainId);
    if (asset?.icon || asset?.priceUsd) return asset;
  }
  return null;
}

function normalizeMarket(market, assetMap = new Map()) {
  const chain = chainInfo(market.chainId);
  const address = extractAddress(market.address || market.id);
  if (!address) return null;

  const expiryDate = String(market.expiry || market.expiryDate || market.endTime || "").trim();
  const expiry = expiryDate ? new Date(expiryDate) : null;
  const expiryTimestamp = expiry && !Number.isNaN(expiry.getTime()) ? expiry.getTime() / 1000 : 0;
  const daysToExpiry = expiryTimestamp > 0 ? Math.max(0, Math.ceil((expiryTimestamp * 1000 - Date.now()) / DAY_MS)) : 0;

  const details = safeObject(market.details);
  const extended = safeObject(market.extendedInfo || details.extendedInfo);
  const movement = safeObject(extended.movement10Percent);
  const marketInfo = safeObject(market.marketInfo);
  const protocols = safeArray(marketInfo.utilizedProtocols);
  const protocolName = String(market.protocol || protocols[0]?.name || protocols[0]?.id || "").trim();
  const protocolIcon = String(protocols.find((item) => item?.imageUrl)?.imageUrl || "");
  const pointIcons = new Map();

  protocols.forEach((item) => {
    const name = normalizePointName(item.name || item.id || "");
    if (name && item.imageUrl) pointIcons.set(name, String(item.imageUrl));
  });

  const points = groupPoints(market).map((point) => ({
    ...point,
    icon: pointIcons.get(point.name) || point.icon || ""
  }));

  const primaryAsset = findPrimaryAsset(market, assetMap, chain.chainId);
  const accountingAssetAddress = extractAddress(market.accountingAsset);
  const accountingAsset = getAsset(assetMap, market.accountingAsset, chain.chainId);
  const syAsset = getAsset(assetMap, market.sy || market.syAddress, chain.chainId);

  return {
    id: `${chain.chainId}:${address}`,
    chainId: chain.chainId,
    chainName: chain.name,
    chainShortName: chain.shortName,
    address,
    symbol: String(market.name || market.symbol || address.slice(0, 10)),
    icon: primaryAsset?.icon || String(market.proIcon || market.icon || marketInfo.imageUrl || protocolIcon || ""),
    expiry: expiryTimestamp > 0 ? new Date(expiryTimestamp * 1000).toISOString() : "",
    expiryTimestamp,
    daysToExpiry,
    isExpired: expiryTimestamp > 0 ? expiryTimestamp * 1000 <= Date.now() : false,
    protocol: protocolName,
    categoryIds: Array.isArray(market.categoryIds) ? market.categoryIds.map(String) : [],
    tvl: Number(details.totalTvl ?? details.liquidity ?? 0) || 0,
    liquidity: Number(details.liquidity ?? details.totalTvl ?? 0) || 0,
    tradingVolume: Number(details.tradingVolume ?? 0) || 0,
    underlyingApy: Number(details.underlyingApy ?? 0) || 0,
    impliedApy: Number(details.impliedApy ?? 0) || 0,
    ytRoi: Number(details.ytRoi ?? 0) || 0,
    ytPriceUsd: primaryAsset?.priceUsd || Number(details.ytPriceUsd ?? details.ytPrice ?? 0) || 0,
    accountingAssetPriceUsd: accountingAsset?.priceUsd || Number(details.accountingAssetPriceUsd ?? 0) || 0,
    syPriceUsd: syAsset?.priceUsd || Number(details.syPriceUsd ?? 0) || 0,
    ytMovement10PctUsd: Number(movement.ytMovementUpUsd ?? 0) || 0,
    feeRate: Number(details.feeRate ?? 0.001) || 0.001,
    pyUnit: String(details.pyUnit || ""),
    accentColor: String(market.accentColor || ""),
    accountingAssetAddress,
    ptAddress: extractAddress(market.pt || market.ptAddress),
    ytAddress: extractAddress(market.yt || market.ytAddress),
    syAddress: extractAddress(market.sy || market.syAddress),
    points
  };
}

function normalizeLoadedMarkets() {
  state.markets = state.rawMarkets
    .map((market) => normalizeMarket(market, state.assetMaps.get(Number(market.chainId)) || new Map()))
    .filter(Boolean);
}

async function fetchMarketPage(skip) {
  const url = new URL(MARKET_API);
  url.searchParams.set("limit", String(PAGE_SIZE));
  url.searchParams.set("skip", String(skip));
  const response = await fetch(url.toString());
  if (!response.ok) throw new Error(`Pendle market API ${response.status}`);
  const data = safeObject(await response.json());
  return { total: Number(data.total || 0), results: safeArray(data.results) };
}

async function fetchAllMarkets() {
  const first = await fetchMarketPage(0);
  const pages = [];
  for (let skip = PAGE_SIZE; skip < first.total; skip += PAGE_SIZE) pages.push(skip);
  const rest = await Promise.all(pages.map(fetchMarketPage));
  return [...first.results, ...rest.flatMap((page) => page.results)];
}

async function fetchAssetMap(chainId) {
  if (state.assetMaps.has(chainId)) return state.assetMaps.get(chainId);
  const map = new Map();
  try {
    const response = await fetch(`${CORE_API}/${chainId}/assets/all`);
    if (!response.ok) return map;
    const data = await response.json();
    parseCsv(String(data.results || "")).forEach((asset) => {
      const price = parseJson(asset.price || "{}");
      const record = {
        id: assetKey(asset.id, chainId),
        icon: asset.proIcon || asset.simpleIcon || "",
        symbol: asset.proSymbol || asset.simpleSymbol || asset.symbol || "",
        priceUsd: Number(price?.usd ?? 0) || 0
      };
      const idKey = assetKey(asset.id, chainId);
      const addressKey = assetKey(asset.address, chainId);
      if (idKey && !map.has(idKey)) map.set(idKey, record);
      if (addressKey && !map.has(addressKey)) map.set(addressKey, record);
      if (asset.baseType === "SY") {
        const dependsKey = assetKey(price?.dependsOn, chainId);
        if (dependsKey && !map.has(dependsKey)) map.set(dependsKey, record);
      }
    });
  } catch {
    // Asset enrichment is optional; the calculator falls back to implied APY.
  }
  state.assetMaps.set(chainId, map);
  return map;
}

async function enrichSelectedPoint() {
  const point = state.selectedPoint;
  if (!point) return;
  const chainIds = [
    ...new Set(
      state.markets
        .filter((market) => activeMarket(market) && market.points.some((item) => item.name === point))
        .map((market) => market.chainId)
    )
  ];
  await Promise.all(chainIds.map(fetchAssetMap));
  normalizeLoadedMarkets();
}

function pointValuePerMillion(season) {
  const fdv = parseUnit(season.fdvMillions, MILLION);
  const allocation = number(season.allocationPct);
  const totalPoints = parseUnit(season.totalPointsBillions, 1e9);
  const haircut = number(season.haircutPct);
  if (fdv <= 0 || allocation <= 0 || totalPoints <= 0) return 0;
  return (allocation / 100) * fdv * (1 - haircut / 100) * MILLION / totalPoints;
}

function defaultSeason(overrides = {}) {
  return {
    id: overrides.id || "base",
    label: overrides.label || "S1",
    startDate: overrides.startDate || "",
    endDate: overrides.endDate || "",
    fdvMillions: "100",
    allocationPct: "1",
    totalPointsBillions: "200",
    haircutPct: "0",
    ...overrides
  };
}

function defaultSeasons(pointName) {
  if (pointName === "APYX") {
    return [
      defaultSeason({ id: "apyx-s1", label: "S1", startDate: "2026-02-27", endDate: "2026-05-22", allocationPct: "5" }),
      defaultSeason({ id: "apyx-s2", label: "S2", startDate: "2026-05-22", allocationPct: "4" })
    ];
  }
  return [defaultSeason()];
}

function normalizedSeasons(pointName) {
  const seasons = state.seasonRules[pointName]?.length ? state.seasonRules[pointName] : defaultSeasons(pointName);
  return seasons.map((season, index) => ({
    ...season,
    label: !season.label || season.label.toLowerCase() === "base" ? `S${index + 1}` : season.label
  }));
}

function ensureSeasons(pointNames) {
  let changed = false;
  pointNames.forEach((name) => {
    if (!state.seasonRules[name]) {
      state.seasonRules[name] = defaultSeasons(name);
      changed = true;
    }
  });
  return changed;
}

function activeMarket(market) {
  return !market.isExpired && market.daysToExpiry > 0 && market.points.length > 0;
}

function marketName(market) {
  return `YT-${market.symbol}-${dateCode(market.expiry)}`;
}

function daysLabel(market) {
  return `${market.daysToExpiry} days to expiry`;
}

function estimateYtPrice(market) {
  if (market.ytPriceUsd && market.ytPriceUsd > 0) return market.ytPriceUsd;
  const years = Math.max(0, market.daysToExpiry) / 365;
  const implied = Math.max(0, market.impliedApy || 0);
  if (years > 0 && implied > 0) {
    const base = market.accountingAssetPriceUsd || market.syPriceUsd || 1;
    return clamp(base * (1 - 1 / (1 + implied) ** years), 0.0001, base * 0.95);
  }
  return 0.05;
}

function estimateSlippage(investment, market) {
  if (investment <= 0) return 0;
  const movement = Math.max(0, market.ytMovement10PctUsd || 0);
  if (movement > 0) return Math.min((investment / movement) * 0.1, 0.1);
  const depth = Math.max(0, market.tvl || market.liquidity || 0);
  if (depth <= 0) return 0.05;
  const ratio = investment / depth;
  if (ratio < 0.001) return 0.0005;
  if (ratio < 0.005) return 0.002;
  if (ratio < 0.01) return 0.005;
  if (ratio < 0.05) return 0.02;
  return Math.min(0.2 * Math.sqrt(ratio), 0.1);
}

function underlyingApy(market) {
  if (Object.prototype.hasOwnProperty.call(state.underlyingOverrides, market.id)) {
    return Math.max(0, number(state.underlyingOverrides[market.id]) / 100);
  }
  return Math.max(0, market.underlyingApy || 0);
}

function underlyingInputValue(market) {
  return Object.prototype.hasOwnProperty.call(state.underlyingOverrides, market.id)
    ? state.underlyingOverrides[market.id]
    : trimNumber((market.underlyingApy || 0) * 100, 2);
}

function filteredMarkets() {
  const point = state.selectedPoint;
  return state.markets
    .filter((market) => activeMarket(market) && (!point || point === "all" || market.points.some((item) => item.name === point)))
    .sort((a, b) => b.points.length - a.points.length || b.tvl - a.tvl || a.daysToExpiry - b.daysToExpiry);
}

function marketCandidates() {
  if (!state.selectedPoint || state.selectedPoint === "all") return [];
  const investment = number(el.globalAmount.value);
  const underlyingPrice = number(el.underlyingPrice.value);
  const manualSlippage = el.slippage.value.trim() !== "";
  const manualSlippageRate = Math.max(0, number(el.slippage.value) / 100);
  const feeRate = clamp(number(el.ytFee.value) / 100, 0, 1);

  return filteredMarkets()
    .filter((market) => market.points.some((point) => point.name === state.selectedPoint))
    .slice(0, 30)
    .map((market) => {
      const days = Math.max(0, market.daysToExpiry || 0);
      const ytPrice = estimateYtPrice(market);
      const slippageRate = manualSlippage ? manualSlippageRate : estimateSlippage(investment, market);
      const executionLoad = Math.max(0, 1 + (market.feeRate || 0.001) + slippageRate);
      const budgetYt = ytPrice > 0 ? investment / (ytPrice * executionLoad) : 0;
      const marketUnderlyingApy = underlyingApy(market);
      const holdingYieldRate = (days / 365) * marketUnderlyingApy;
      const yieldCreditBudget = budgetYt * underlyingPrice * holdingYieldRate;
      const pointBreakdowns = market.points.map((point) => {
        const pointsPerYt = point.multiplier * days;
        const effectivePerYt = pointsPerYt * (1 - feeRate);
        const rawPointsBudget = budgetYt * pointsPerYt;
        const effectivePointsBudget = budgetYt * effectivePerYt;
        const grossCostPerMillion = effectivePerYt > 0 ? ytPrice * executionLoad * MILLION / effectivePerYt : 0;
        const yieldCreditPerMillion = effectivePerYt > 0 ? underlyingPrice * holdingYieldRate * MILLION / effectivePerYt : 0;
        return {
          ...point,
          pointsPerYt,
          rawPointsBudget,
          effectivePointsBudget,
          grossCostPerMillion,
          yieldCreditPerMillion,
          netCostPerMillion: Math.max(0, grossCostPerMillion - yieldCreditPerMillion)
        };
      });
      const targetBreakdown = pointBreakdowns.find((point) => point.name === state.selectedPoint) || pointBreakdowns[0];
      return {
        market,
        days,
        ytPrice,
        budgetYt,
        slippageRate,
        feeRate: market.feeRate || 0.001,
        executionLoad,
        underlyingApy: marketUnderlyingApy,
        yieldCreditBudget,
        pointBreakdowns,
        targetBreakdown,
        netCost: targetBreakdown?.netCostPerMillion || 0
      };
    })
    .sort((a, b) => a.netCost - b.netCost || b.market.tvl - a.market.tvl);
}

function calculatedRows() {
  const candidates = marketCandidates();
  const candidateIds = new Set(candidates.map((item) => item.market.id));
  state.selectedMarketIds = new Set([...state.selectedMarketIds].filter((id) => candidateIds.has(id)));

  const feeRate = clamp(number(el.ytFee.value) / 100, 0, 1);
  const underlyingPrice = number(el.underlyingPrice.value);
  return candidates
    .filter((item) => state.selectedMarketIds.has(item.market.id))
    .map((item) => {
      const pointBreakdowns = item.pointBreakdowns.map((point) => {
        const seasons = normalizedSeasons(point.name);
        const seasonBreakdowns = seasons
          .map((season) => {
            const days = daysInSeason(item.market, season);
            const pointsPerYt = point.multiplier * days;
            const rawPointsBudget = item.budgetYt * pointsPerYt;
            const basePointsBudget = rawPointsBudget * (1 - feeRate);
            const valuePerMillion = pointValuePerMillion(season);
            const bonusBreakdowns = state.extraSources
              .filter((source) => source.pointName === point.name && source.seasonId === season.id)
              .map((source) => {
                const points = basePointsBudget * Math.max(0, number(source.bonusPct) / 100);
                return {
                  id: source.id,
                  label: source.label || "Extra source",
                  pct: number(source.bonusPct),
                  points,
                  expectedValueUsd: points / MILLION * valuePerMillion
                };
              })
              .filter((source) => source.points > 0);
            const bonusPointsBudget = bonusBreakdowns.reduce((sum, source) => sum + source.points, 0);
            const bonusPct = bonusBreakdowns.reduce((sum, source) => sum + source.pct, 0);
            const effectivePointsBudget = basePointsBudget + bonusPointsBudget;
            const expectedValueUsd = effectivePointsBudget / MILLION * valuePerMillion;
            return {
              seasonId: season.id,
              label: season.label,
              startDate: season.startDate,
              endDate: season.endDate,
              days,
              bonusPct,
              pointsPerYt,
              rawPointsBudget,
              basePointsBudget,
              bonusPointsBudget,
              bonusBreakdowns,
              effectivePointsBudget,
              valuePerMillion,
              expectedValueUsd
            };
          })
          .filter((season) => season.days > 0 || season.effectivePointsBudget > 0 || season.expectedValueUsd > 0);

        const rawPointsBudget = seasonBreakdowns.reduce((sum, season) => sum + season.rawPointsBudget, 0);
        const effectivePointsBudget = seasonBreakdowns.reduce((sum, season) => sum + season.effectivePointsBudget, 0);
        const expectedValueUsd = seasonBreakdowns.reduce((sum, season) => sum + season.expectedValueUsd, 0);
        const valuePerMillion = effectivePointsBudget > 0
          ? expectedValueUsd / effectivePointsBudget * MILLION
          : pointValuePerMillion(seasons[0] || defaultSeason());
        const effectivePerYt = item.budgetYt > 0 ? effectivePointsBudget / item.budgetYt : 0;
        const rawPerYt = item.budgetYt > 0 ? rawPointsBudget / item.budgetYt : 0;
        const grossCostPerMillion = effectivePerYt > 0 ? item.ytPrice * item.executionLoad * MILLION / effectivePerYt : 0;
        const yieldRate = item.underlyingApy * (item.days / 365);
        const yieldCreditPerMillion = effectivePerYt > 0 ? underlyingPrice * yieldRate * MILLION / effectivePerYt : 0;
        const netCostPerMillion = Math.max(0, grossCostPerMillion - yieldCreditPerMillion);
        const netCostBudgetUsd = effectivePointsBudget / MILLION * netCostPerMillion;
        return {
          ...point,
          pointsPerYt: rawPerYt,
          rawPointsBudget,
          effectivePointsBudget,
          valuePerMillion,
          costPerMillion: netCostPerMillion,
          grossCostPerMillion,
          yieldCreditPerMillion,
          netCostPerMillion,
          expectedValueUsd,
          netCostBudgetUsd,
          expectedProfitUsd: expectedValueUsd - netCostBudgetUsd,
          seasonBreakdowns
        };
      });

      const pointsValueUsd = pointBreakdowns.reduce((sum, point) => sum + point.expectedValueUsd, 0);
      const extraPointValueUsd = pointBreakdowns.reduce((sum, point) => {
        return sum + point.seasonBreakdowns.reduce((seasonSum, season) => {
          return seasonSum + season.bonusBreakdowns.reduce((bonusSum, bonus) => bonusSum + bonus.expectedValueUsd, 0);
        }, 0);
      }, 0);
      const investmentBudgetUsd = Math.max(0, number(el.globalAmount.value));
      const yieldAdjustedCostUsd = investmentBudgetUsd - item.yieldCreditBudget;
      return {
        ...item,
        pointBreakdowns,
        targetBreakdown: pointBreakdowns.find((point) => point.name === state.selectedPoint) || pointBreakdowns[0],
        investmentBudgetUsd,
        pointsValueUsd,
        extraPointValueUsd,
        yieldAdjustedCostUsd,
        totalNetCostBudgetUsd: Math.max(0, yieldAdjustedCostUsd),
        yieldSurplusBudgetUsd: Math.max(0, -yieldAdjustedCostUsd),
        totalExpectedProfitUsd: pointsValueUsd - yieldAdjustedCostUsd
      };
    });
}

function involvedPointNames(rows) {
  return [...new Set(rows.flatMap((row) => row.pointBreakdowns.map((point) => point.name)))].sort();
}

function pointStats() {
  const counts = new Map();
  state.markets.filter(activeMarket).forEach((market) => {
    market.points.forEach((point) => counts.set(point.name, (counts.get(point.name) || 0) + 1));
  });
  const priority = new Map(POINT_PRIORITY.map((name, index) => [name, index]));
  state.pointTypes = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => (priority.get(a.name) ?? 999) - (priority.get(b.name) ?? 999) || a.name.localeCompare(b.name));
}

function renderPointOptions() {
  const query = el.searchInput.value.trim().toLowerCase();
  const options = state.pointTypes.filter((item) => !query || item.name.toLowerCase().includes(query));
  el.pointType.innerHTML = options.length
    ? options.map((item) => `<option value="${escapeHtml(item.name)}">${escapeHtml(item.name)} - ${item.count}</option>`).join("")
    : `<option value="">No matching points</option>`;
  if (state.selectedPoint && options.some((item) => item.name === state.selectedPoint)) {
    el.pointType.value = state.selectedPoint;
  }
}

function renderMarketList(rows) {
  const rowIds = new Set(rows.map((row) => row.market.id));
  const markets = filteredMarkets().slice(0, 120);
  el.marketList.innerHTML = markets.map((market) => {
    const included = state.selectedMarketIds.has(market.id) || rowIds.has(market.id);
    const active = market.id === state.selectedMarketId;
    const token = market.icon
      ? `<img src="${escapeHtml(market.icon)}" alt="" loading="lazy">`
      : "";
    return `
      <button class="market-tab${active ? " selected" : ""}" type="button" data-market-id="${escapeHtml(market.id)}">
        <span class="token" data-letter="${escapeHtml((market.symbol || "?").slice(0, 1).toUpperCase())}">${token}</span>
        <span>
          <h3>${escapeHtml(marketName(market))}</h3>
          <span class="tag-row">
            <span class="tag">${escapeHtml(market.chainShortName)}</span>
            <span class="tag">${dateText(market.expiry)}</span>
            <span class="tag">${market.daysToExpiry} days</span>
          </span>
          <span class="point-tag">${market.points.slice(0, 2).map((point) => `${escapeHtml(point.name)} ${point.multiplier}x`).join(" - ") || "No points"}</span>
        </span>
        <span class="selected-badge">${included ? "Selected" : "Add"}</span>
      </button>
    `;
  }).join("");
}

function renderSnapshot(pointNames) {
  el.snapshotList.innerHTML = pointNames.length ? pointNames.map((pointName) => {
    const seasons = normalizedSeasons(pointName);
    const sources = state.extraSources.filter((source) => source.pointName === pointName);
    return `
      <div class="snapshot-row">
        <div class="snapshot-name">
          <strong>${escapeHtml(pointName)}</strong>
          <span>${seasons.length} seasons - ${sources.length} sources</span>
        </div>
        ${seasons.map((season) => {
          const sourceCount = sources.filter((source) => source.seasonId === season.id).length;
          return `
            <div class="snapshot-chip">
              <strong>${sourceCount ? "Source" : "Source 0"} ${escapeHtml(season.label)}</strong>
              <span>${dateText(season.startDate)} -> ${dateText(season.endDate)}</span>
              <span>${money(pointValuePerMillion(season))}/1M</span>
              <span>FDV ${escapeHtml(season.fdvMillions || "100")}M</span>
              <span>Share ${escapeHtml(season.allocationPct || "1")}%</span>
              <span>Total ${escapeHtml(season.totalPointsBillions || "200")}B</span>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }).join("") : `<div class="status-line">Select a point type to view valuation assumptions.</div>`;
}

function renderMarketRows(rows) {
  if (state.loading) {
    el.marketRows.innerHTML = `<div class="status-line">Loading Pendle markets...</div>`;
    return;
  }
  if (!rows.length) {
    el.marketRows.innerHTML = `<div class="status-line">${state.warning || "No active markets match the current point type."}</div>`;
    return;
  }

  el.marketRows.innerHTML = rows.map((row) => {
    const market = row.market;
    const token = market.icon ? `<img src="${escapeHtml(market.icon)}" alt="" loading="lazy">` : "";
    const costLabel = row.yieldAdjustedCostUsd >= 0 ? "Shared net cost" : "Underlying surplus";
    return `
      <button class="market-row${market.id === state.selectedMarketId ? " selected" : ""}" type="button" data-row-id="${escapeHtml(market.id)}">
        <span class="market-cell">
          <span class="market-main">
            <span class="token" data-letter="${escapeHtml((market.symbol || "?").slice(0, 1).toUpperCase())}">${token}</span>
            <span>
              <h3>${escapeHtml(marketName(market))}</h3>
              <span class="subtitle">${escapeHtml(market.chainShortName)} - ${escapeHtml(market.protocol || "Pendle")}</span>
              <span class="tag-row">${market.points.map((point) => `<span class="tag">${escapeHtml(point.name)}: ${point.multiplier}x</span>`).join("")}</span>
            </span>
          </span>
          <span class="small-grid">
            <span class="metric-box"><span>Market input</span><strong>${money(row.investmentBudgetUsd, 0)}</strong></span>
            <span class="metric-box"><span>Total point value</span><strong>${money(row.pointsValueUsd, 0)}</strong></span>
            <span class="metric-box"><span>${costLabel}</span><strong>${signedMoney(row.yieldAdjustedCostUsd)}</strong></span>
            <span class="metric-box"><span>Market result</span><strong class="${row.totalExpectedProfitUsd >= 0 ? "gain" : "loss"}">${row.totalExpectedProfitUsd >= 0 ? "+" : ""}${money(row.totalExpectedProfitUsd)}</strong></span>
          </span>
        </span>
        <span class="data-cell">
          <span class="data-grid">
            <span class="data-item"><span>YT Price</span><strong>${money(row.ytPrice, 4)}</strong><em>${pct(market.impliedApy, 2)} implied</em></span>
            <span class="data-item"><span>Expiry</span><strong>${daysLabel(market)}</strong><em>${dateText(market.expiry)}</em></span>
            <span class="data-item"><span>TVL</span><strong>${money(market.tvl, 0)}</strong><em>Liquidity ${money(market.liquidity, 0)}</em></span>
            <span class="data-item"><span>Slippage / Fee</span><strong>${pct(row.slippageRate, 2)}</strong><em>YT fee ${pct(row.feeRate, 2)}</em></span>
          </span>
          <span class="yield-row">
            <span class="data-item"><span>Underlying yield estimate</span><strong>${row.yieldCreditBudget > 0 ? money(row.yieldCreditBudget) : "-"}</strong><em>${row.yieldCreditBudget > 0 ? "Applied before market result" : "No yield estimate"}</em></span>
            <label class="field" data-stop-row>
              <span>Underlying APY %</span>
              <input type="number" value="${escapeHtml(underlyingInputValue(market))}" data-apy-id="${escapeHtml(market.id)}">
            </label>
          </span>
        </span>
        <span class="points-cell">
          ${row.pointBreakdowns.flatMap((point, pointIndex) => {
            const seasons = point.seasonBreakdowns.length
              ? point.seasonBreakdowns
              : [{ seasonId: `${point.id}-empty`, label: "No covered season", days: 0, bonusPct: 0, basePointsBudget: 0, bonusBreakdowns: [], effectivePointsBudget: 0, valuePerMillion: point.valuePerMillion, expectedValueUsd: 0 }];
            return seasons.map((season, seasonIndex) => `
              <span class="point-line point-tone-${pointIndex % 4} season-tone-${seasonIndex % 2}">
                <span class="point-name">
                  <span class="tag">${escapeHtml(point.name)}</span>
                  <span class="tag">${escapeHtml(season.label)}</span>
                  <span class="age">${season.days ? `${season.days} days` : "No coverage"}</span>
                </span>
                <span class="point-metric"><span>YT Amount</span><strong>${compact(row.budgetYt, 2)}</strong></span>
                <span class="point-metric"><span>Multiplier</span><strong>${point.multiplier}x</strong><small>${season.bonusPct > 0 ? `Bonus +${trimNumber(season.bonusPct, 2)}%` : "No extra bonus"}</small></span>
                <span class="point-metric"><span>Value / 1M</span><strong>${money(season.valuePerMillion)}</strong></span>
                <span class="point-metric"><span>Point cost / 1M</span><strong>${money(point.costPerMillion)}</strong></span>
                <span class="point-metric"><span>Effective points</span><strong>${compact(season.effectivePointsBudget, 0)}</strong><small>Base ${compact(season.basePointsBudget, 0)}</small></span>
                <span class="point-metric"><span>Point value</span><strong>${money(season.expectedValueUsd)}</strong></span>
              </span>
            `);
          }).join("")}
        </span>
      </button>
    `;
  }).join("");
}

function renderRuleEditor(pointNames) {
  const names = pointNames.length ? pointNames : state.selectedPoint ? [state.selectedPoint] : [];
  el.seasonEditor.innerHTML = names.length ? names.map((pointName) => {
    const seasons = normalizedSeasons(pointName);
    return `
      <section class="editor-card">
        <header>
          <strong>${escapeHtml(pointName)}</strong>
          <button type="button" data-add-season="${escapeHtml(pointName)}">Add Season</button>
        </header>
        ${seasons.map((season) => `
          <div class="editor-grid">
            <label><span>Season</span><input value="${escapeHtml(season.label)}" data-season-field="${escapeHtml(pointName)}|${escapeHtml(season.id)}|label"></label>
            <label><span>Start</span><input type="date" value="${escapeHtml(season.startDate)}" data-season-field="${escapeHtml(pointName)}|${escapeHtml(season.id)}|startDate"></label>
            <label><span>End</span><input type="date" value="${escapeHtml(season.endDate)}" data-season-field="${escapeHtml(pointName)}|${escapeHtml(season.id)}|endDate"></label>
            <label><span>FDV (M)</span><input value="${escapeHtml(season.fdvMillions)}" data-season-field="${escapeHtml(pointName)}|${escapeHtml(season.id)}|fdvMillions"></label>
            <label><span>Share %</span><input value="${escapeHtml(season.allocationPct)}" data-season-field="${escapeHtml(pointName)}|${escapeHtml(season.id)}|allocationPct"></label>
            <label><span>Total (B)</span><input value="${escapeHtml(season.totalPointsBillions)}" data-season-field="${escapeHtml(pointName)}|${escapeHtml(season.id)}|totalPointsBillions"></label>
            <label><span>Haircut %</span><input value="${escapeHtml(season.haircutPct)}" data-season-field="${escapeHtml(pointName)}|${escapeHtml(season.id)}|haircutPct"></label>
            <span class="rule-value"><span>Value / 1M</span><strong>${money(pointValuePerMillion(season))}</strong></span>
            <button type="button" data-delete-season="${escapeHtml(pointName)}|${escapeHtml(season.id)}">Delete</button>
          </div>
        `).join("")}
      </section>
    `;
  }).join("") : `<div class="status-line">No selected point rules.</div>`;

  el.sourceEditor.innerHTML = state.extraSources.length ? state.extraSources.map((source) => {
    const seasons = normalizedSeasons(source.pointName);
    return `
      <section class="editor-card">
        <div class="source-grid">
          <label><span>Source</span><input value="${escapeHtml(source.label)}" data-source-field="${escapeHtml(source.id)}|label"></label>
          <label><span>Season</span><select data-source-field="${escapeHtml(source.id)}|seasonId">
            ${seasons.map((season) => `<option value="${escapeHtml(season.id)}"${season.id === source.seasonId ? " selected" : ""}>${escapeHtml(season.label)}</option>`).join("")}
          </select></label>
          <label><span>Bonus %</span><input type="number" value="${escapeHtml(source.bonusPct)}" data-source-field="${escapeHtml(source.id)}|bonusPct"></label>
          <button type="button" data-delete-source="${escapeHtml(source.id)}">Delete</button>
        </div>
      </section>
    `;
  }).join("") : `<div class="status-line">No extra sources.</div>`;
}

function render() {
  pointStats();
  renderPointOptions();
  const rows = calculatedRows();
  const involved = involvedPointNames(rows);
  ensureSeasons(involved);

  const selectedCount = filteredMarkets().length;
  const activeCount = state.markets.filter(activeMarket).length;
  el.typeSummary.textContent = state.loading
    ? "Loading point types..."
    : state.selectedPoint
      ? `${state.selectedPoint} markets ${selectedCount} - Active YT ${activeCount}`
      : `Select point type - Active YT ${activeCount}`;
  el.assumptionTitle.textContent = `${state.selectedPoint || "Point"} Valuation Assumptions`;
  el.currentPoint.textContent = involved[0] || state.selectedPoint || "-";
  el.involvedPoints.textContent = String(involved.length);
  el.currentSeasons.textContent = String((involved[0] && normalizedSeasons(involved[0]).length) || 0);
  el.extraSources.textContent = String(state.extraSources.length);
  el.marketHeading.textContent = `Markets containing ${state.selectedPoint || "selected points"} (${selectedCount}) - Showing ${rows.length}`;
  el.shareButton.disabled = !rows.length;

  renderSnapshot(involved);
  renderMarketList(rows);
  renderMarketRows(rows);
  renderRuleEditor(involved);
}

function setPoint(pointName, clearSources = true) {
  state.selectedPoint = pointName;
  if (clearSources) state.extraSources = [];
  ensureSeasons(pointName ? [pointName] : []);
  const ids = filteredMarkets().map((market) => market.id);
  state.selectedMarketIds = new Set(ids.slice(0, 30));
  state.selectedMarketId = ids[0] || "";
  render();
  enrichSelectedPoint().then(render).catch(render);
}

async function loadMarkets() {
  state.loading = true;
  state.warning = "";
  el.refreshMarket.disabled = true;
  render();
  try {
    state.rawMarkets = await fetchAllMarkets();
    normalizeLoadedMarkets();
  } catch (error) {
    console.error("Failed to load Pendle markets:", error);
    state.rawMarkets = [];
    state.markets = FALLBACK_MARKETS;
    state.warning = "Pendle market data is temporarily unavailable. Showing local fallback examples.";
  } finally {
    state.loading = false;
    el.refreshMarket.disabled = false;
  }
  pointStats();

  const params = new URLSearchParams(window.location.search);
  const requested = (params.get("point") || "").trim().slice(0, 48);
  const preferred = requested && state.pointTypes.some((point) => point.name === requested)
    ? requested
    : state.pointTypes.some((point) => point.name === "APYX")
      ? "APYX"
      : state.pointTypes[0]?.name || "";
  const investment = (params.get("investment") || "").trim();
  if (investment && Number.isFinite(Number(investment))) el.globalAmount.value = investment;
  setPoint(preferred, false);
}

function addSeason(pointName) {
  const seasons = normalizedSeasons(pointName);
  const id = `season-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  state.seasonRules[pointName] = [...seasons, defaultSeason({ id, label: `S${seasons.length + 1}` })];
  render();
}

function deleteSeason(pointName, seasonId) {
  const seasons = normalizedSeasons(pointName).filter((season) => season.id !== seasonId);
  state.seasonRules[pointName] = seasons.length ? seasons : [defaultSeason()];
  state.extraSources = state.extraSources.filter((source) => source.pointName !== pointName || source.seasonId !== seasonId);
  render();
}

function updateSeason(pointName, seasonId, field, value) {
  const seasons = normalizedSeasons(pointName);
  state.seasonRules[pointName] = seasons.map((season) => season.id === seasonId ? { ...season, [field]: value } : season);
  render();
}

function addSource(template) {
  const rows = calculatedRows();
  const names = involvedPointNames(rows);
  const pointName = names[0] || state.selectedPoint;
  if (!pointName) return;
  const season = normalizedSeasons(pointName)[0] || defaultSeason();
  state.extraSources.push({
    id: `extra-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    label: template.label,
    pointName,
    seasonId: season.id,
    bonusPct: template.bonusPct
  });
  render();
}

function updateSource(id, field, value) {
  state.extraSources = state.extraSources.map((source) => source.id === id ? { ...source, [field]: value } : source);
  render();
}

function deleteSource(id) {
  state.extraSources = state.extraSources.filter((source) => source.id !== id);
  render();
}

function shareBest() {
  const rows = [...calculatedRows()].sort((a, b) => b.totalExpectedProfitUsd - a.totalExpectedProfitUsd);
  const best = rows[0];
  if (!best) return;
  const point = best.targetBreakdown || best.pointBreakdowns[0];
  const investment = Math.max(0, number(el.globalAmount.value));
  const profitPct = investment > 0 ? best.totalExpectedProfitUsd / investment * 100 : 0;
  const text = [
    `My ${state.selectedPoint || point?.name || "Points"} Pendle YT point setup`,
    `${best.totalExpectedProfitUsd >= 0 ? "+" : ""}${money(best.totalExpectedProfitUsd)} result (${profitPct >= 0 ? "+" : ""}${profitPct.toFixed(2)}%) on ${money(investment, 0)} per market`,
    `Best route: ${marketName(best.market)} on ${best.market.chainShortName}`
  ].join("\n");
  const url = new URL("https://twitter.com/intent/tweet");
  url.searchParams.set("text", text);
  window.open(url.toString(), "_blank", "noopener,noreferrer");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

el.searchInput.addEventListener("input", renderPointOptions);
el.pointType.addEventListener("change", (event) => setPoint(event.target.value));
el.refreshMarket.addEventListener("click", loadMarkets);
el.backHome.addEventListener("click", () => {
  window.location.href = "/";
});
el.shareButton.addEventListener("click", shareBest);
el.openRules.addEventListener("click", () => {
  el.ruleModal.hidden = false;
});
el.closeRules.addEventListener("click", () => {
  el.ruleModal.hidden = true;
});
el.ruleModal.addEventListener("click", (event) => {
  if (event.target === el.ruleModal) el.ruleModal.hidden = true;
});
el.addReferral.addEventListener("click", () => addSource({ label: "Referral", bonusPct: "10" }));
el.addBooster.addEventListener("click", () => addSource({ label: "Booster", bonusPct: "10" }));

[el.globalAmount, el.slippage, el.underlyingPrice, el.ytFee].forEach((input) => {
  input.addEventListener("input", render);
});

el.marketList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-market-id]");
  if (!button) return;
  const id = button.dataset.marketId;
  if (state.selectedMarketIds.has(id)) {
    state.selectedMarketIds.delete(id);
  } else {
    state.selectedMarketIds.add(id);
  }
  state.selectedMarketId = id;
  render();
});

el.marketRows.addEventListener("click", (event) => {
  if (event.target.closest("[data-stop-row]")) return;
  const row = event.target.closest("[data-row-id]");
  if (!row) return;
  state.selectedMarketId = row.dataset.rowId;
  render();
});

el.marketRows.addEventListener("input", (event) => {
  const input = event.target.closest("[data-apy-id]");
  if (!input) return;
  state.underlyingOverrides[input.dataset.apyId] = input.value;
  render();
});

el.seasonEditor.addEventListener("input", (event) => {
  const input = event.target.closest("[data-season-field]");
  if (!input) return;
  const [pointName, seasonId, field] = input.dataset.seasonField.split("|");
  updateSeason(pointName, seasonId, field, input.value);
});

el.seasonEditor.addEventListener("click", (event) => {
  const add = event.target.closest("[data-add-season]");
  if (add) addSeason(add.dataset.addSeason);
  const remove = event.target.closest("[data-delete-season]");
  if (remove) {
    const [pointName, seasonId] = remove.dataset.deleteSeason.split("|");
    deleteSeason(pointName, seasonId);
  }
});

el.sourceEditor.addEventListener("input", (event) => {
  const input = event.target.closest("[data-source-field]");
  if (!input) return;
  const [id, field] = input.dataset.sourceField.split("|");
  updateSource(id, field, input.value);
});

el.sourceEditor.addEventListener("change", (event) => {
  const input = event.target.closest("[data-source-field]");
  if (!input) return;
  const [id, field] = input.dataset.sourceField.split("|");
  updateSource(id, field, input.value);
});

el.sourceEditor.addEventListener("click", (event) => {
  const remove = event.target.closest("[data-delete-source]");
  if (remove) deleteSource(remove.dataset.deleteSource);
});

loadMarkets();
