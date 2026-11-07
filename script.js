import {
  MONTH_NAMES,
  byId,
  createElement,
  currentMonth,
  monthIndex,
  plural,
  setCover,
  videoUrl,
} from "./shared.js";
import { loadSongsByStatus, onSongsChanged } from "./songs.js";

// Свой цвет для каждого месяца: январь, февраль и так далее
const MONTH_COLORS = [
  ["#2b5bff", "#00b7d4"], ["#ff2d87", "#7a1fd1"], ["#17b86a", "#00a3a3"], ["#ffb01f", "#ff4d6d"],
  ["#2fbf4f", "#d4c21a"], ["#ff8a1a", "#ff2d6f"], ["#00a8e8", "#2bd4a0"], ["#ff5a36", "#ffb01f"],
  ["#00b7a8", "#2b5bff"], ["#ff6a1a", "#c2124f"], ["#6d28ff", "#ff2d87"], ["#1f6fff", "#a01fd1"],
];

let MONTHS = {};   // песни по месяцам: заполняется из Firestore
let monthKey = currentMonth();
let songIndex = 0;
let isPlaying = false;
let hasStarted = false;
let isPaused = false;
let hasError = false;      // клип не удалось запустить
let nowSectionVisible = false;
let player = null;         // плеер YouTube, появляется при первом запуске песни
let apiRequested = false;

const month = () => MONTHS[monthKey] ?? createMonth(monthKey);
const song = () => month().songs[songIndex];

function createMonth(key) {
  const index = monthIndex(key);
  const [c1, c2] = MONTH_COLORS[index];
  return { name: MONTH_NAMES[index], c1, c2, songs: [] };
}

function groupByMonth(songs) {
  const months = {};
  songs.forEach((item) => {
    months[item.month] ??= createMonth(item.month);
    months[item.month].songs.push(item);
  });
  return months;
}

// Открываем текущий месяц, а если в нём ещё нет песен, то последний месяц с песнями
function defaultMonthKey() {
  if (MONTHS[currentMonth()]) return currentMonth();
  return Object.keys(MONTHS).sort().at(-1) ?? currentMonth();
}

function renderArc() {
  const arc = byId("arc");
  arc.replaceChildren();
  const songs = month().songs;
  const spread = Math.min(84, 26 + songs.length * 9); // половина дуги в градусах

  songs.forEach((item, index) => {
    const step = songs.length > 1 ? index / (songs.length - 1) : 0.5;
    const angle = -spread + step * spread * 2;
    const radians = (angle * Math.PI) / 180;

    const button = createElement("button", "arc-item cover");
    button.setAttribute("aria-label", `Tocar ${item.title}`);
    setCover(button, item);
    button.style.setProperty("--x", Math.sin(radians).toFixed(3));
    button.style.setProperty("--y", (-Math.cos(radians)).toFixed(3));
    button.style.setProperty("--a", `${(angle / 3).toFixed(1)}deg`);
    button.style.animationDelay = `${index * 50}ms`;
    button.style.setProperty("--scale", Math.min(1, 8.4 / songs.length).toFixed(2));
    button.addEventListener("click", () => {
      playSong(index);
      byId("agora").scrollIntoView();
    });
    arc.append(button);
  });
}

function renderTracks() {
  const list = byId("tracks");
  list.replaceChildren();

  month().songs.forEach((item, index) => {
    const row = createElement("li");
    const button = createElement("button", "track");
    button.addEventListener("click", () => playSong(index));

    const cover = createElement("span", "cover");
    setCover(cover, item);

    const text = createElement("span");
    text.append(
      createElement("span", "track-title", item.title),
      createElement("span", "track-artist", item.artist),
    );

    const state = createElement("span", "track-state");
    state.setAttribute("aria-hidden", "true");
    state.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15L20 12z"/></svg>';
    state.append(createElement("i", "eq"), createElement("i", "eq"), createElement("i", "eq"));

    button.append(
      createElement("span", "track-num", String(index + 1).padStart(2, "0")),
      cover,
      text,
      createElement("span", "track-class", item.class),
      state,
    );
    row.append(button);
    list.append(row);
  });
}

function renderMonths() {
  const box = byId("months");
  box.replaceChildren();

  const others = Object.entries(MONTHS)
    .filter(([key]) => key !== monthKey)
    .sort(([a], [b]) => b.localeCompare(a));
  if (others.length === 0) {
    box.append(createElement("p", "months-empty", "Os meses anteriores vão aparecer aqui."));
  }

  others.forEach(([key, item]) => {
    const button = createElement("button", "month");
    button.style.background = `linear-gradient(140deg, ${item.c1}, ${item.c2})`;
    const count = item.songs.length;
    button.append(
      createElement("strong", "", item.name),
      createElement("span", "", `${count} ${plural(count, "música", "músicas")}`),
    );
    button.addEventListener("click", () => {
      showMonth(key);
      byId("topo").scrollIntoView();
    });
    box.append(button);
  });
}

function getStatusText() {
  if (hasError) return "Indisponível";
  if (isPlaying) return "A tocar agora";
  if (!hasStarted) return "A seguir";
  return isPaused ? "Em pausa" : "A carregar";
}

function renderNow() {
  const item = song();
  const isEmpty = !item;
  byId("agora").hidden = isEmpty;
  byId("lista").hidden = isEmpty;
  updateBar();
  if (isEmpty) return;

  byId("now-title").textContent = item.title;
  byId("now-artist").textContent = item.artist;
  byId("now-class").textContent = item.class;
  byId("now-label").textContent = getStatusText();
  setCover(byId("clip"), item);
  byId("bar-title").textContent = item.title;
  byId("bar-artist").textContent = `${item.artist} · ${item.class}`;
  setCover(byId("bar-cover"), item);

  document.body.classList.toggle("playing", isPlaying);
  document.querySelectorAll(".track").forEach((row, index) => {
    row.classList.toggle("active", hasStarted && index === songIndex);
  });
  document.querySelectorAll('[data-action="toggle"]').forEach((button) => {
    button.setAttribute("aria-label", isPlaying ? "Pausa" : "Tocar");
  });
}

function updateBar() {
  byId("bar").classList.toggle("show", hasStarted && !nowSectionVisible);
}

function setProgress(value) {
  byId("progress-fill").style.transform = `scaleX(${value})`;
}

// Загружаем код YouTube только после первого клика: до этого плеер не ставит cookies
function loadPlayer() {
  if (apiRequested) return;
  apiRequested = true;
  const script = document.createElement("script");
  script.src = "https://www.youtube.com/iframe_api";
  // YouTube могут блокировать школьная сеть или защита браузера
  script.addEventListener("error", () => {
    apiRequested = false; // при следующем клике попробуем снова
    handlePlayerError();
  });
  document.head.append(script);
}

// YouTube сам вызывает эту функцию, когда его код загрузился
window.onYouTubeIframeAPIReady = () => {
  new YT.Player("yt-player", {
    host: "https://www.youtube-nocookie.com",
    videoId: song().videoId,
    playerVars: { autoplay: 1, playsinline: 1, rel: 0, origin: location.origin },
    events: {
      // Пока плеер загружался, могли выбрать другую песню или другой месяц
      onReady: (event) => {
        player = event.target;
        if (hasStarted) player.loadVideoById(song().videoId);
        else player.cueVideoById(song().videoId);
      },
      onStateChange: handlePlayerState,
      onError: handlePlayerError,
    },
  });
};

// Плеер сообщает, что случилось. Так наши кнопки совпадают с кнопками YouTube
function handlePlayerState(event) {
  if (event.data === YT.PlayerState.ENDED) {
    changeSong(1);
    return;
  }
  if (event.data === YT.PlayerState.PLAYING) {
    isPlaying = true;
    isPaused = false;
    hasStarted = true; // песню могли запустить кликом прямо по плееру YouTube
    byId("clip").classList.add("started");
  }
  if (event.data === YT.PlayerState.PAUSED) {
    isPlaying = false;
    isPaused = true;
  }
  renderNow();
}

function handlePlayerError() {
  isPlaying = false;
  hasError = true;
  renderNow();
  const link = byId("clip-error");
  link.href = videoUrl(song().videoId);
  link.hidden = false;
}

function resetPlayback(index, started) {
  songIndex = index;
  isPaused = false;
  isPlaying = false; // станет true, только когда плеер сообщит, что песня реально играет
  hasError = false;
  hasStarted = started;
  byId("clip-error").hidden = true;
  byId("clip").classList.toggle("started", started);
  setProgress(0);
}

function playSong(index) {
  resetPlayback(index, true);
  renderNow();

  if (player) player.loadVideoById(song().videoId);
  else loadPlayer();
}

function togglePlay() {
  if (!hasStarted) {
    playSong(songIndex);
    return;
  }
  if (!player) return;
  if (isPlaying) player.pauseVideo();
  else player.playVideo();
}

function changeSong(step) {
  const total = month().songs.length;
  playSong((songIndex + step + total) % total);
}

function showMonth(key) {
  monthKey = key;
  resetPlayback(0, false);
  if (player) {
    if (song()) player.cueVideoById(song().videoId);
    else player.stopVideo();
  }

  const root = document.documentElement;
  root.style.setProperty("--c1", month().c1);
  root.style.setProperty("--c2", month().c2);

  renderMonthContent();
}

function renderMonthContent() {
  const count = month().songs.length;
  byId("month-name").textContent = month().name;
  byId("month-sub").textContent = count
    ? `${count} ${plural(count, "música escolhida", "músicas escolhidas")} pelas turmas da ESCO`
    : "Ainda não há músicas neste mês.";

  renderArc();
  renderTracks();
  renderMonths();
  renderNow();
}

async function refreshSongs() {
  MONTHS = groupByMonth(await loadSongsByStatus("approved"));
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "toggle") togglePlay();
  if (action === "next") changeSong(1);
  if (action === "prev") changeSong(-1);
});

// Ссылка сама прокручивает страницу вверх, а месяц меняем, только если открыт другой:
// иначе клик по ней останавливал бы музыку
byId("nav-mes").addEventListener("click", () => {
  const key = defaultMonthKey();
  if (key !== monthKey) showMonth(key);
});

// Панель модерации открыта в другой вкладке: обновляем список, не прерывая музыку
onSongsChanged(async () => {
  const currentId = song()?.id;
  await refreshSongs();
  const index = month().songs.findIndex((item) => item.id === currentId);
  if (index >= 0) {
    songIndex = index; // новая песня могла сдвинуть список
    renderMonthContent();
  } else {
    // Текущую песню убрали с сайта: останавливаем её и открываем список заново
    showMonth(MONTHS[monthKey] ? monthKey : defaultMonthKey());
  }
});

new IntersectionObserver(([entry]) => {
  nowSectionVisible = entry.isIntersecting;
  updateBar();
}, { threshold: 0.35 }).observe(byId("agora"));

// Раз в полсекунды спрашиваем у плеера, сколько песни уже прошло
setInterval(() => {
  if (!player || !isPlaying) return;
  const duration = player.getDuration();
  if (duration) setProgress(player.getCurrentTime() / duration);
}, 500);

try {
  await refreshSongs();
  showMonth(defaultMonthKey());
} catch (problem) {
  console.warn("songs failed:", problem.code);
  showMonth(monthKey);
  byId("month-sub").textContent = "Não foi possível carregar as músicas.";
}
