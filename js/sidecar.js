const enableNotifyButton = document.getElementById("enableNotifyButton");
const testNotifyButton = document.getElementById("testNotifyButton");
const soundToggle = document.getElementById("soundToggle");
const notifyStatus = document.getElementById("notifyStatus");
const monitorMeta = document.getElementById("monitorMeta");
const marketGrid = document.getElementById("marketGrid");
const alertLog = document.getElementById("alertLog");

const POLL_VISIBLE_MS = 20000;
const POLL_HIDDEN_MS = 60000;
const ALERT_COOLDOWN_MS = 3 * 60 * 1000;
const STORAGE_KEY = "mystarin-sidecar-alert";

const MARKETS = [
  {
    id: "kospi-fut",
    title: "코스피200 선물",
    subtitle: "유가증권시장 사이드카 공식 기준",
    sidecarPct: 5,
    warningPct: 4,
    watchPct: 3,
    naverCode: "FUT",
  },
  {
    id: "kospi200",
    title: "코스피200 현물",
    subtitle: "선물 보조 참고",
    sidecarPct: 5,
    warningPct: 4,
    watchPct: 3,
    naverCode: "KPI200",
    yahooSymbol: "^KS200",
  },
  {
    id: "kosdaq",
    title: "코스닥 현물",
    subtitle: "코스닥150 공식 조건의 참고치",
    sidecarPct: 6,
    warningPct: 5,
    watchPct: 4,
    note: "공식 발동은 코스닥150 선물 ±6%와 코스닥150 현물 ±3%가 1분간 같은 방향으로 지속될 때입니다.",
    naverCode: "KOSDAQ",
    yahooSymbol: "^KQ11",
  },
];

const lastAlertAt = {};
let notifyEnabled = false;
let audioContext = null;
let pollTimer = null;
let quotes = {};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    notifyEnabled = Boolean(saved.notifyEnabled) && Notification.permission === "granted";
    if (soundToggle) {
      soundToggle.checked = Boolean(saved.soundEnabled);
    }
  } catch (error) {
    notifyEnabled = false;
  }
}

function saveSettings() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      notifyEnabled,
      soundEnabled: Boolean(soundToggle && soundToggle.checked),
    })
  );
}

function formatNumber(value, digits = 2) {
  if (!Number.isFinite(value)) {
    return "-";
  }
  return value.toLocaleString("ko-KR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatSignedPct(value) {
  if (!Number.isFinite(value)) {
    return "-";
  }
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

function extractJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("JSON 응답이 없습니다.");
  }
  return JSON.parse(text.slice(start, end + 1));
}

async function fetchText(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.text();
}

async function fetchJsonWithFallback(url) {
  const attempts = [url, `https://r.jina.ai/${url}`, `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`];
  const errors = [];

  for (const candidate of attempts) {
    try {
      const text = await fetchText(candidate);
      return extractJson(text);
    } catch (error) {
      errors.push(`${candidate}: ${error.message}`);
    }
  }

  throw new Error(errors.join(" / "));
}

function parseNaverPrice(rawValue) {
  if (typeof rawValue === "number") {
    return rawValue > 10000 ? rawValue / 100 : rawValue;
  }
  if (typeof rawValue === "string") {
    const parsed = Number(rawValue.replace(/,/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseNaverPolling(payload) {
  const rows = payload?.result?.areas?.[0]?.datas || [];
  const mapped = {};

  rows.forEach((row) => {
    mapped[row.cd] = {
      price: parseNaverPrice(row.nv),
      changePct: Number(row.cr),
      changeValue: parseNaverPrice(row.cv),
      status: row.ms || "",
      source: "네이버 실시간",
    };
  });

  return mapped;
}

function parseNaverBasic(payload, code) {
  if (!payload || payload.code === "StockConflict") {
    return null;
  }

  return {
    price: parseNaverPrice(payload.closePrice),
    changePct: Number(payload.fluctuationsRatio),
    changeValue: parseNaverPrice(payload.compareToPreviousClosePrice),
    status: payload.marketStatus || "",
    delayMinutes: Number(payload.delayTime) || 0,
    source: payload.delayTime ? `네이버 ${payload.delayTime}분 지연` : "네이버",
    code,
  };
}

function parseYahooChart(payload) {
  const meta = payload?.chart?.result?.[0]?.meta;
  if (!meta) {
    return null;
  }

  const price = Number(meta.regularMarketPrice);
  const previous = Number(meta.chartPreviousClose || meta.previousClose);
  const changePct =
    Number.isFinite(price) && Number.isFinite(previous) && previous !== 0 ? ((price - previous) / previous) * 100 : null;

  return {
    price,
    changePct,
    changeValue: Number.isFinite(price) && Number.isFinite(previous) ? price - previous : null,
    status: meta.marketState || "",
    source: "Yahoo Finance",
  };
}

function mergeQuote(current, next) {
  if (next && Number.isFinite(next.changePct)) {
    return next;
  }
  return current;
}

function getSeoulParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    weekday: parts.weekday,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function isSidecarWindow(date = new Date()) {
  const { weekday, minutes } = getSeoulParts(date);
  const isWeekday = !["Sat", "Sun"].includes(weekday);
  return isWeekday && minutes >= 9 * 60 + 5 && minutes <= 14 * 60 + 50;
}

function getAlertLevel(changePct, market) {
  if (!Number.isFinite(changePct)) {
    return "unknown";
  }

  const magnitude = Math.abs(changePct);
  if (magnitude >= market.sidecarPct) {
    return "sidecar";
  }
  if (magnitude >= market.warningPct) {
    return "warning";
  }
  if (magnitude >= market.watchPct) {
    return "watch";
  }
  return "calm";
}

function getSideLabel(changePct) {
  if (!Number.isFinite(changePct) || changePct === 0) {
    return "방향 없음";
  }
  return changePct < 0 ? "매도 사이드카" : "매수 사이드카";
}

function levelLabel(level) {
  if (level === "sidecar") {
    return "기준 도달";
  }
  if (level === "warning") {
    return "임박";
  }
  if (level === "watch") {
    return "주시";
  }
  if (level === "unknown") {
    return "확인 불가";
  }
  return "안정";
}

function progressPercent(changePct, sidecarPct) {
  if (!Number.isFinite(changePct) || !sidecarPct) {
    return 0;
  }
  return Math.min(100, (Math.abs(changePct) / sidecarPct) * 100);
}

function unlockAudio() {
  if (!window.AudioContext && !window.webkitAudioContext) {
    return;
  }
  const Context = window.AudioContext || window.webkitAudioContext;
  audioContext = audioContext || new Context();
  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
}

function playAlertSound() {
  if (!soundToggle || !soundToggle.checked) {
    return;
  }
  unlockAudio();
  if (!audioContext) {
    return;
  }

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.value = 880;
  gain.gain.value = 0.04;
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + 0.28);
}

function canNotify() {
  return notifyEnabled && "Notification" in window && Notification.permission === "granted";
}

function pushLog(message) {
  if (!alertLog) {
    return;
  }
  const emptyItem = alertLog.querySelector(".result-empty");
  if (emptyItem) {
    emptyItem.remove();
  }
  const item = document.createElement("li");
  const time = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date());
  item.textContent = `${time} ${message}`;
  alertLog.prepend(item);
  while (alertLog.children.length > 8) {
    alertLog.removeChild(alertLog.lastChild);
  }
}

function sendNotification(title, body, tag) {
  if (!canNotify()) {
    return;
  }
  try {
    new Notification(title, { body, tag });
  } catch (error) {
    pushLog("브라우저 알림을 표시하지 못했습니다.");
  }
}

function maybeAlert(market, quote) {
  if (!isSidecarWindow()) {
    return;
  }

  const level = getAlertLevel(quote.changePct, market);
  if (!["watch", "warning", "sidecar"].includes(level)) {
    return;
  }

  const now = Date.now();
  const last = lastAlertAt[`${market.id}-${level}`] || 0;
  if (now - last < ALERT_COOLDOWN_MS) {
    return;
  }
  lastAlertAt[`${market.id}-${level}`] = now;

  const side = getSideLabel(quote.changePct);
  const title = `${market.title} ${levelLabel(level)}`;
  const body = `${side} 방향 ${formatSignedPct(quote.changePct)} (기준 ${market.sidecarPct}%)`;
  sendNotification(title, body);
  playAlertSound();
  pushLog(`${title} · ${body}`);
}

function updateNotifyStatus() {
  if (!notifyStatus) {
    return;
  }
  if (!("Notification" in window)) {
    notifyStatus.textContent = "이 브라우저는 알림을 지원하지 않습니다.";
    return;
  }
  if (Notification.permission === "denied") {
    notifyStatus.textContent = "브라우저에서 알림이 차단되어 있습니다. 사이트 설정에서 허용해 주세요.";
    return;
  }
  if (notifyEnabled && Notification.permission === "granted") {
    notifyStatus.textContent = "이 탭을 열어 두면 임박·발동 기준에서 브라우저 알림을 보냅니다.";
    return;
  }
  notifyStatus.textContent = "알림이 꺼져 있습니다. 장중 자리를 비울 때는 증권사 앱 푸시를 켜 두세요.";
}

function renderMarkets() {
  if (!marketGrid) {
    return;
  }

  marketGrid.innerHTML = MARKETS.map((market) => {
    const quote = quotes[market.id];
    const level = quote ? getAlertLevel(quote.changePct, market) : "unknown";
    const side = quote ? getSideLabel(quote.changePct) : "대기";
    const width = quote ? progressPercent(quote.changePct, market.sidecarPct) : 0;
    const statusText = quote?.status ? `시세상태 ${quote.status}` : "시세 없음";

    return `
      <article class="sidecar-market-card is-${level}">
        <p class="dashboard-card-label">${market.subtitle}</p>
        <h3>${market.title}</h3>
        <p class="sidecar-price">${quote ? formatNumber(quote.price) : "-"}</p>
        <p class="sidecar-change">${quote ? formatSignedPct(quote.changePct) : "-"}</p>
        <p class="sidecar-side">${side} · ${levelLabel(level)}</p>
        <div class="sidecar-bar" aria-hidden="true">
          <span style="width: ${width}%"></span>
        </div>
        <p class="sidecar-card-meta">${statusText}${quote?.source ? ` · ${quote.source}` : ""}</p>
        <p class="sidecar-card-meta">사이드카 기준 ±${market.sidecarPct}%</p>
        ${market.note ? `<p class="sidecar-card-note">${market.note}</p>` : ""}
      </article>
    `;
  }).join("");
}

async function loadNaverPolling() {
  const payload = await fetchJsonWithFallback(
    "https://polling.finance.naver.com/api/realtime?query=SERVICE_INDEX:FUT,KPI200,KOSDAQ"
  );
  return parseNaverPolling(payload);
}

async function loadNaverBasic(code) {
  const payload = await fetchJsonWithFallback(`https://m.stock.naver.com/api/index/${code}/basic`);
  return parseNaverBasic(payload, code);
}

async function loadYahoo(symbol) {
  const payload = await fetchJsonWithFallback(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=2d`
  );
  return parseYahooChart(payload);
}

async function loadQuotes() {
  const nextQuotes = {};
  let sourceNote = [];

  try {
    const polling = await loadNaverPolling();
    MARKETS.forEach((market) => {
      nextQuotes[market.id] = mergeQuote(nextQuotes[market.id], polling[market.naverCode]);
    });
    if (Object.keys(polling).length) {
      sourceNote.push("네이버");
    }
  } catch (error) {
    sourceNote.push("네이버 실시간 실패");
  }

  await Promise.all(
    MARKETS.map(async (market) => {
      if (nextQuotes[market.id] && Number.isFinite(nextQuotes[market.id].changePct)) {
        return;
      }
      try {
        nextQuotes[market.id] = mergeQuote(nextQuotes[market.id], await loadNaverBasic(market.naverCode));
      } catch (error) {
        // Keep going to Yahoo fallback.
      }
      if ((!nextQuotes[market.id] || !Number.isFinite(nextQuotes[market.id].changePct)) && market.yahooSymbol) {
        try {
          nextQuotes[market.id] = mergeQuote(nextQuotes[market.id], await loadYahoo(market.yahooSymbol));
        } catch (error) {
          // Leave empty and show unknown state.
        }
      }
    })
  );

  quotes = nextQuotes;
  renderMarkets();

  const filled = MARKETS.filter((market) => quotes[market.id] && Number.isFinite(quotes[market.id].changePct)).length;
  const windowText = isSidecarWindow() ? "사이드카 발동 가능 시간입니다." : "지금은 사이드카 발동 시간이 아닙니다.";
  if (monitorMeta) {
    monitorMeta.textContent = filled
      ? `${windowText} 시세 ${filled}/${MARKETS.length}개 수신 · ${sourceNote.join(", ") || "출처 확인 중"}`
      : `${windowText} 시세를 불러오지 못했습니다. 증권사 앱 알림을 사용해 주세요.`;
  }

  MARKETS.forEach((market) => {
    if (quotes[market.id]) {
      maybeAlert(market, quotes[market.id]);
    }
  });
}

function schedulePoll() {
  window.clearTimeout(pollTimer);
  const delay = document.hidden ? POLL_HIDDEN_MS : POLL_VISIBLE_MS;
  pollTimer = window.setTimeout(async () => {
    await loadQuotes();
    schedulePoll();
  }, delay);
}

async function enableNotifications() {
  if (!("Notification" in window)) {
    updateNotifyStatus();
    return;
  }
  unlockAudio();
  const permission = await Notification.requestPermission();
  notifyEnabled = permission === "granted";
  saveSettings();
  updateNotifyStatus();
  if (notifyEnabled) {
    sendNotification("사이드카 알림이 켜졌습니다", "이 탭을 연 채로 두면 임박 구간에서 알려 드립니다.", "sidecar-enabled");
    pushLog("브라우저 알림을 켰습니다.");
  }
}

function sendTestAlert() {
  unlockAudio();
  sendNotification("시험 · 매도 사이드카", "실제 발동이 아닙니다. 알림이 보이면 설정이 정상입니다.", "sidecar-test");
  playAlertSound();
  pushLog("시험 알림을 보냈습니다.");
}

enableNotifyButton?.addEventListener("click", enableNotifications);
testNotifyButton?.addEventListener("click", sendTestAlert);
soundToggle?.addEventListener("change", () => {
  if (soundToggle.checked) {
    unlockAudio();
  }
  saveSettings();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    loadQuotes();
  }
  schedulePoll();
});

loadSettings();
updateNotifyStatus();
renderMarkets();
loadQuotes().finally(schedulePoll);
