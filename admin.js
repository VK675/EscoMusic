// Панель модерации: все песни, фильтры, действия и список классов за месяц.
// Страницу может открыть кто угодно, но данные отдаются только админу (firestore.rules).
import { auth, onAuthStateChanged, signOut } from "./firebase.js";
import {
  MONTH_NAMES,
  byId,
  createElement,
  currentMonth,
  monthIndex,
  setCover,
  videoUrl,
} from "./shared.js";
import {
  approveSong,
  deleteSong,
  loadDelegates,
  loadRole,
  rejectSong,
  watchAllSongs,
} from "./songs.js";

const STATUS_LABELS = {
  pending: "À espera",
  approved: "Aprovada",
  rejected: "Rejeitada",
  none: "Sem música",
};
const FILTERS = [
  ["all", "Todas"],
  ["pending", "À espera"],
  ["approved", "Aprovadas"],
  ["rejected", "Rejeitadas"],
];

const dateFormat = new Intl.DateTimeFormat("pt-PT", { dateStyle: "short", timeStyle: "short" });

const gate = byId("gate");
const actionStatus = byId("action-status");
const dashboard = byId("dashboard");
const rejectDialog = byId("reject-dialog");
const rejectForm = byId("reject-form");
const rejectStatus = byId("reject-status");

let songs = [];
let delegates = [];
let statusFilter = "all";
let monthFilter = "all";
let searchText = "";
let stopWatching = null;
let songToReject = null;

function monthLabel(key) {
  return `${MONTH_NAMES[monthIndex(key)]} ${key.slice(0, 4)}`;
}

function matchesSearch(song) {
  const text = `${song.title} ${song.artist} ${song.class}`.toLowerCase();
  return text.includes(searchText);
}

// Песни с учётом месяца и поиска, но без фильтра по статусу: для него считаем цифры
function scopedSongs() {
  return songs.filter((song) => {
    return (monthFilter === "all" || song.month === monthFilter) && matchesSearch(song);
  });
}

// Сначала то, что ждёт решения, потом самые новые
function sortForModeration(a, b) {
  const waiting = Number(b.status === "pending") - Number(a.status === "pending");
  return waiting || b.createdAt - a.createdAt;
}

function renderStats() {
  const scoped = scopedSongs();
  const box = byId("stats");
  box.replaceChildren();

  FILTERS.forEach(([key, label]) => {
    const count = key === "all" ? scoped.length : scoped.filter((song) => song.status === key).length;
    const button = createElement("button", `stat stat-${key}`);
    button.classList.toggle("active", key === statusFilter);
    button.setAttribute("aria-pressed", String(key === statusFilter));
    button.append(createElement("strong", "", String(count)), createElement("span", "", label));
    button.addEventListener("click", () => {
      statusFilter = key;
      render();
    });
    box.append(button);
  });
}

function renderMonthOptions() {
  const select = byId("month");
  const months = [...new Set([currentMonth(), ...songs.map((song) => song.month)])].sort().reverse();
  if (!months.includes(monthFilter)) monthFilter = "all"; // последнюю песню месяца могли удалить
  const options = [new Option("Todos os meses", "all")];
  months.forEach((key) => options.push(new Option(monthLabel(key), key)));
  select.replaceChildren(...options);
  select.value = monthFilter;
}

// Firestore показывает изменение сразу и откатывает его при отказе, при этом список
// перерисовывается. Поэтому ошибку пишем в постоянное место, а не в строку песни.
async function runAction(action, statusElement = actionStatus) {
  statusElement.textContent = "";
  try {
    await action();
  } catch (problem) {
    console.warn("moderation failed:", problem.code);
    statusElement.textContent = "Não foi possível guardar. Tenta novamente.";
  }
}

function openRejectDialog(song) {
  songToReject = song;
  rejectForm.reset();
  rejectStatus.textContent = "";
  byId("reject-song").textContent = `«${song.title}» · ${song.class}`;
  rejectDialog.showModal();
}

function renderSong(song) {
  const item = createElement("li", "admin-song");

  const cover = createElement("a", "cover admin-cover");
  cover.href = videoUrl(song.videoId);
  cover.target = "_blank";
  cover.rel = "noopener";
  cover.setAttribute("aria-label", `Ver ${song.title} no YouTube`);
  setCover(cover, song);

  const text = createElement("div", "admin-text");
  text.append(
    createElement("strong", "", song.title),
    createElement("span", "", `${song.artist} · ${song.class}`),
    createElement("small", "", `${monthLabel(song.month)} · enviada ${dateFormat.format(song.createdAt)}`),
  );

  const chip = createElement("span", `chip chip-${song.status}`, STATUS_LABELS[song.status]);
  const actions = createElement("div", "admin-actions");

  function addButton(label, className, onClick) {
    const button = createElement("button", className, label);
    button.addEventListener("click", onClick);
    actions.append(button);
  }

  if (song.status !== "approved") {
    addButton("Aprovar", "action-approve", () => runAction(() => approveSong(song.id)));
  }
  if (song.status !== "rejected") {
    addButton("Rejeitar", "action-plain", () => openRejectDialog(song));
  }
  addButton("Apagar", "action-delete", () => {
    if (confirm(`Apagar «${song.title}»? Esta ação não pode ser desfeita.`)) {
      runAction(() => deleteSong(song.id));
    }
  });

  item.append(cover, text, chip);
  if (song.reason) item.append(createElement("p", "admin-reason", `Motivo: ${song.reason}`));
  item.append(actions);
  return item;
}

function renderSongs() {
  const visible = scopedSongs()
    .filter((song) => statusFilter === "all" || song.status === statusFilter)
    .sort(sortForModeration);
  byId("songs").replaceChildren(...visible.map(renderSong));
  byId("songs-empty").hidden = visible.length > 0;
}

// Какие классы есть: у кого есть аккаунт старосты или хотя бы одна песня
function allClasses() {
  const classes = new Map();
  delegates.forEach((item) => classes.set(item.classId, item.class));
  songs.forEach((song) => classes.set(song.classId, song.class));
  return [...classes].sort(([, a], [, b]) => a.localeCompare(b, "pt"));
}

function renderClasses() {
  const month = monthFilter === "all" ? currentMonth() : monthFilter;
  const classes = allClasses();
  let chosen = 0;

  const rows = classes.map(([classId, name]) => {
    const song = songs.find((item) => item.classId === classId && item.month === month);
    if (song && song.status !== "rejected") chosen += 1;

    const status = song?.status ?? "none";
    const row = createElement("li");
    row.append(
      createElement("span", "", name),
      createElement("span", `chip chip-${status}`, STATUS_LABELS[status]),
    );
    return row;
  });

  byId("classes").replaceChildren(...rows);
  byId("classes-title").textContent = `Turmas · ${monthLabel(month)}`;
  byId("classes-progress").textContent = `${chosen} de ${classes.length} com música`;
}

function render() {
  renderMonthOptions();
  renderStats();
  renderSongs();
  renderClasses();
}

function showGate(text) {
  byId("songs").replaceChildren(); // после выхода данных на странице не остаётся
  byId("classes").replaceChildren();
  dashboard.hidden = true;
  gate.hidden = false;
  gate.textContent = text;
}

onAuthStateChanged(auth, async (user) => {
  stopWatching?.();
  stopWatching = null;
  byId("sign-out").hidden = !user;

  if (!user) {
    showGate("Entra primeiro no site como administrador.");
    return;
  }

  try {
    const role = await loadRole(user.uid);
    if (auth.currentUser?.uid !== user.uid) return; // пока ждали, вошёл другой аккаунт
    if (!role.isAdmin) {
      showGate("Esta conta não tem acesso à moderação.");
      return;
    }
    delegates = await loadDelegates();
  } catch (problem) {
    console.warn("admin failed:", problem.code);
    showGate("Não foi possível carregar a moderação.");
    return;
  }

  stopWatching = watchAllSongs((list) => {
    songs = list;
    gate.hidden = true;
    dashboard.hidden = false;
    render();
  }, (problem) => {
    console.warn("songs failed:", problem.code);
    showGate("Não foi possível carregar as músicas.");
  });
});

byId("sign-out").addEventListener("click", () => signOut(auth));

byId("search").addEventListener("input", (event) => {
  searchText = event.target.value.trim().toLowerCase();
  render();
});

byId("month").addEventListener("change", (event) => {
  monthFilter = event.target.value;
  render();
});

byId("reject-cancel").addEventListener("click", () => rejectDialog.close());

rejectForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const reason = rejectForm.elements.reason.value.trim();
  if (!reason) {
    rejectStatus.textContent = "Escreve o motivo para a turma perceber.";
    return;
  }

  const button = rejectForm.querySelector("button[type=submit]");
  button.disabled = true;
  await runAction(async () => {
    await rejectSong(songToReject.id, reason);
    rejectDialog.close();
  }, rejectStatus);
  button.disabled = false;
});
