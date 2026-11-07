// Вход старост: окно входа и проверка пароля в Firebase
import { auth, onAuthStateChanged, signInWithEmailAndPassword } from "./firebase.js";
import { closePanel, openPanel } from "./panel.js";
import { byId, setupDialog } from "./shared.js";

const dialog = byId("login");
const form = byId("login-form");
const status = byId("login-status");
const submitButton = form.querySelector(".login-submit");
const navButton = byId("open-login");

function errorMessage(error) {
  if (error.code === "auth/too-many-requests") {
    return "Demasiadas tentativas. Tenta novamente mais tarde.";
  }
  if (error.code === "auth/network-request-failed") {
    return "Sem ligação à internet.";
  }
  return "Email ou palavra-passe incorretos.";
}

// Firebase сам сообщает, вошёл пользователь или вышел, в том числе после перезагрузки
onAuthStateChanged(auth, (user) => {
  navButton.textContent = user ? "Painel" : "Entrar";
  if (!user) closePanel();
});

navButton.addEventListener("click", () => {
  if (auth.currentUser) {
    openPanel();
    return;
  }
  status.textContent = "";
  dialog.showModal();
});

setupDialog(dialog, byId("close-login"));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  status.textContent = "";
  submitButton.disabled = true;

  try {
    await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value);
    form.reset();
    dialog.close();
    openPanel();
  } catch (error) {
    form.password.value = "";
    status.textContent = errorMessage(error);
    console.warn("login failed:", error.code);
  } finally {
    submitButton.disabled = false;
  }
});
