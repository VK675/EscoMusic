// Панель после входа: песня класса для старосты и ссылка на модерацию для админа.
// Сайт только показывает кнопки, настоящая защита находится в firestore.rules.
import { auth, signOut } from "./firebase.js";
import { byId, parseVideoId, plural, setupDialog } from "./shared.js";
import { loadClassSong, loadRole, loadSongsByStatus, submitSong } from "./songs.js";

const dialog = byId("panel");
const who = byId("panel-who");
const delegateSection = byId("delegate-section");
const delegateState = byId("delegate-state");
const songForm = byId("song-form");
const songStatus = byId("song-status");
const adminSection = byId("admin-section");
const pendingCount = byId("pending-count");

let role = null;

export function closePanel() {
  dialog.close();
}

async function renderDelegate() {
  delegateSection.hidden = !role.delegate;
  if (!role.delegate) return;

  const song = await loadClassSong(role.delegate.classId);
  const canSubmit = !song || song.status === "rejected";
  songForm.hidden = !canSubmit;

  if (!song) delegateState.textContent = "A tua turma ainda não escolheu a música deste mês.";
  if (song?.status === "pending") delegateState.textContent = `«${song.title}» está à espera de aprovação.`;
  if (song?.status === "approved") delegateState.textContent = `«${song.title}» já está na lista deste mês.`;
  if (song?.status === "rejected") {
    delegateState.textContent = `«${song.title}» foi rejeitada. Escolhe outra música. Motivo: ${song.reason}`;
  }
}

async function renderAdmin() {
  adminSection.hidden = !role.isAdmin;
  if (!role.isAdmin) return;

  const count = (await loadSongsByStatus("pending")).length;
  pendingCount.textContent = count === 0
    ? "Não há músicas à espera."
    : `${count} ${plural(count, "música", "músicas")} à espera.`;
}

async function renderPanel() {
  try {
    role = await loadRole(auth.currentUser.uid);
    if (role.delegate) who.textContent = `Turma: ${role.delegate.class}`;
    else if (role.isAdmin) who.textContent = "Administrador";
    else who.textContent = "Esta conta ainda não tem turma. Fala com o administrador.";
    await Promise.all([renderDelegate(), renderAdmin()]);
  } catch (problem) {
    console.warn("panel failed:", problem.code);
    who.textContent = "Não foi possível carregar o painel.";
  }
}

export function openPanel() {
  songStatus.textContent = "";
  who.textContent = "A carregar...";
  delegateSection.hidden = true;
  adminSection.hidden = true;
  dialog.showModal();
  return renderPanel();
}

songForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const fields = songForm.elements;
  const videoId = parseVideoId(fields.link.value);
  if (!videoId) {
    songStatus.textContent = "Esta ligação do YouTube não é válida.";
    return;
  }

  const title = fields.title.value.trim();
  const artist = fields.artist.value.trim();
  if (!title || !artist) {
    songStatus.textContent = "Preenche o título e o artista.";
    return;
  }

  const button = songForm.querySelector("button[type=submit]");
  button.disabled = true;
  songStatus.textContent = "";

  try {
    await submitSong(role.delegate, videoId, title, artist);
  } catch (problem) {
    console.warn("submit failed:", problem.code);
    songStatus.textContent = "Não foi possível enviar. Tenta novamente.";
    button.disabled = false;
    return;
  }

  // Песня уже в базе: ошибка при обновлении панели не значит, что отправка не удалась
  button.disabled = false;
  songForm.reset();
  await renderPanel();
});

setupDialog(dialog, byId("close-panel"));
byId("sign-out").addEventListener("click", () => signOut(auth));
