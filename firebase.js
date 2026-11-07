// Подключение к проекту Firebase. Эти значения не секретные:
// они видны в коде любого сайта, а данные защищают правила доступа.
// Analytics не подключаем: для него нужен баннер cookies (RGPD).
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

// Другие файлы берут эти функции отсюда, чтобы версия Firebase не расходилась
export {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";

// YouTube не показывает клипы на адресе 127.0.0.1, а вход сохраняется отдельно для каждого адреса.
// Live Server открывает 127.0.0.1, поэтому при разработке переходим на localhost.
if (location.hostname === "127.0.0.1") {
  location.replace(location.href.replace("127.0.0.1", "localhost"));
}

const firebaseConfig = {
  apiKey: "AIzaSyCjIm9bsbPeIjYI8Nkul6RBf4w-vQUGTIU",
  authDomain: "escomusic-58f3a.firebaseapp.com",
  projectId: "escomusic-58f3a",
  storageBucket: "escomusic-58f3a.firebasestorage.app",
  messagingSenderId: "26183394360",
  appId: "1:26183394360:web:687601de16b4643abdf2cd",
};

const app = initializeApp(firebaseConfig);

// initializeAuth вместо getAuth: вход у нас только по паролю, а getAuth грузит ещё
// код для входа через всплывающие окна, и на телефонах база из-за него стартует позже
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
});
export const db = getFirestore(app);
