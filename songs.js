// Всё, что читает и записывает песни в Firestore
import { db } from "./firebase.js";
import { currentMonth } from "./shared.js";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const songsRef = collection(db, "songs");

// Сообщает другим вкладкам этого сайта, что список песен изменился
const songsChannel = new BroadcastChannel("escomusic");

// Дату из формата Firestore сразу переводим в обычный Date
function readSongs(snapshot) {
  const songs = snapshot.docs.map((item) => {
    const data = item.data();
    return { ...data, id: item.id, createdAt: data.createdAt.toDate() };
  });
  return songs.sort((a, b) => a.createdAt - b.createdAt);
}

export async function loadSongsByStatus(status) {
  return readSongs(await getDocs(query(songsRef, where("status", "==", status))));
}

// Кто вошёл: админ ли он и какой класс за ним закреплён
export async function loadRole(uid) {
  const [admin, delegate] = await Promise.all([
    getDoc(doc(db, "admins", uid)),
    getDoc(doc(db, "delegates", uid)),
  ]);
  return { isAdmin: admin.exists(), delegate: delegate.exists() ? delegate.data() : null };
}

function classSongRef(classId) {
  return doc(db, "songs", `${currentMonth()}_${classId}`);
}

export async function loadClassSong(classId) {
  const snapshot = await getDoc(classSongRef(classId));
  return snapshot.exists() ? snapshot.data() : null;
}

export function submitSong(delegate, videoId, title, artist) {
  return setDoc(classSongRef(delegate.classId), {
    videoId,
    title,
    artist,
    class: delegate.class,
    classId: delegate.classId,
    month: currentMonth(),
    status: "pending",
    reason: "",
    createdAt: serverTimestamp(),
  });
}

export async function approveSong(id) {
  await updateDoc(doc(db, "songs", id), { status: "approved", reason: "" });
  songsChannel.postMessage("changed");
}

export async function rejectSong(id, reason) {
  await updateDoc(doc(db, "songs", id), { status: "rejected", reason });
  songsChannel.postMessage("changed");
}

export async function deleteSong(id) {
  await deleteDoc(doc(db, "songs", id));
  songsChannel.postMessage("changed");
}

export function onSongsChanged(callback) {
  songsChannel.addEventListener("message", callback);
}

// Панель модерации: база сама присылает изменения, пока страница открыта
export function watchAllSongs(onChange, onError) {
  return onSnapshot(songsRef, (snapshot) => onChange(readSongs(snapshot)), onError);
}

export async function loadDelegates() {
  const snapshot = await getDocs(collection(db, "delegates"));
  return snapshot.docs.map((item) => item.data());
}
