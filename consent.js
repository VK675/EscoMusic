// Согласие на YouTube (RGPD и закон о cookies). Пока посетитель не нажал Aceitar,
// сайт не обращается к YouTube: нет ни плеера, ни обложек, и Google не видит его IP.
const STORAGE_KEY = "escomusic-consent";
const MAX_AGE = 182 * 24 * 60 * 60 * 1000; // через полгода спрашиваем снова

let choice = readChoice();   // true, false или null, если ещё не выбирал
let banner = null;
let pendingAction = null;    // что сделать после Aceitar, например запустить песню
const grantedListeners = [];

// localStorage бывает недоступен, например в приватном окне: тогда выбор живёт до закрытия вкладки
function readChoice() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || Date.now() - saved.date > MAX_AGE) return null;
    return saved.youtube === true;
  } catch {
    return null;
  }
}

function saveChoice(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ youtube: value, date: Date.now() }));
  } catch (problem) {
    console.warn("consent not saved:", problem.name);
  }
}

export function hasConsent() {
  return choice === true;
}

export function onConsentGranted(callback) {
  grantedListeners.push(callback);
}

function decide(value) {
  const wasGranted = hasConsent();
  choice = value;
  saveChoice(value);
  banner.hidden = true;

  // Отзыв согласия: только перезагрузка убирает уже загруженный плеер и обложки
  if (wasGranted && !value) {
    location.reload();
    return;
  }

  const action = pendingAction;
  pendingAction = null;
  if (value && !wasGranted) grantedListeners.forEach((callback) => callback());
  if (value) action?.();
}

function currentChoiceText() {
  if (choice === null) return "";
  return `Escolha atual: ${choice ? "aceite" : "recusado"}.`;
}

function createBanner() {
  banner = document.createElement("section");
  banner.className = "consent glass";
  banner.setAttribute("aria-label", "Preferências de cookies");
  banner.innerHTML = `
    <p>
      Os vídeos e as capas vêm do YouTube. Se aceitares, a Google recebe o teu endereço IP
      e o leitor pode guardar dados no teu dispositivo. Se recusares, vês a lista,
      mas as músicas não tocam aqui. <span class="consent-state"></span>
      <a href="privacy.html#cookies">Saber mais</a>
    </p>
    <div class="consent-actions">
      <button type="button" class="consent-button" data-choice="no">Recusar</button>
      <button type="button" class="consent-button" data-choice="yes">Aceitar</button>
    </div>`;
  banner.addEventListener("click", (event) => {
    const button = event.target.closest("[data-choice]");
    if (button) decide(button.dataset.choice === "yes");
  });
  document.body.append(banner);
}

function showBanner() {
  if (!banner) createBanner();
  banner.querySelector(".consent-state").textContent = currentChoiceText();
  banner.hidden = false;
}

// При первом визите баннер появляется сам
export function showConsentIfNeeded() {
  if (choice === null) showBanner();
}

// Посетитель нажал на песню без согласия: спрашиваем и запускаем её сразу после Aceitar
export function askConsent(action) {
  pendingAction = action;
  showBanner();
  banner.querySelector("[data-choice=yes]").focus();
}

// Выбор могли изменить на странице Privacy в другой вкладке или перед кнопкой «Назад»,
// а плеер здесь уже загружен: перезагрузка приводит страницу в соответствие с выбором
function syncChoice() {
  if (readChoice() !== choice) location.reload();
}

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) syncChoice();
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted) syncChoice();
});

// Кнопка в подвале и на странице Privacy: выбор можно изменить в любой момент
document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-consent-open]")) return;
  pendingAction = null;
  showBanner();
  banner.querySelector("[data-choice=yes]").focus();
});
