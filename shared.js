// Общие мелочи для страниц: здесь нет работы с базой
import { hasConsent } from "./consent.js";

export const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export const byId = (id) => document.getElementById(id);

export function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function plural(count, one, many) {
  return count === 1 ? one : many;
}

// Месяц по UTC, как в правилах базы, например 2026-11
export function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

// Номер месяца для массивов: январь это 0, декабрь это 11
export function monthIndex(key) {
  return Number(key.slice(5, 7)) - 1;
}

// Картинка с i.ytimg.com показывает IP посетителя Google, поэтому без согласия рисуем цвет месяца
export function setCover(element, song) {
  element.style.backgroundImage = hasConsent()
    ? `url("https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg")`
    : "linear-gradient(140deg, var(--c1), var(--c2))";
}

export function videoUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

// Достаёт код клипа из ссылки YouTube любого обычного вида
export function parseVideoId(text) {
  let url;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id = null;
  if (host === "youtu.be") id = url.pathname.slice(1);
  if (host === "youtube.com") {
    id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
  }
  return VIDEO_ID.test(id ?? "") ? id : null;
}

// Окно закрывается крестиком и кликом по фону вокруг него.
// Клик по отступам внутри окна браузер тоже считает кликом по dialog, поэтому сверяем координаты.
export function setupDialog(dialog, closeButton) {
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    const box = dialog.getBoundingClientRect();
    const isInside = event.clientX >= box.left && event.clientX <= box.right
      && event.clientY >= box.top && event.clientY <= box.bottom;
    if (event.target === dialog && !isInside) dialog.close();
  });
}
