/* ============================================================
   Purple Wave Records · Lógica principal
   Almacenamiento: IndexedDB (por navegador)
   Publicación: export manual de data.json → commit en GitHub
   Admin: contraseña "Dary7"
   ============================================================ */

const ADMIN_PASSWORD = "Dary7";
const DB_NAME = "purpleWaveDB";
const DB_VERSION = 1;
const STORES = ["artists", "songs", "playlists"];

let data = { artists: [], songs: [], playlists: [] };
let isAdmin = false;
let dbPromise = null;

// ============ UTILIDADES ============
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function uid() {
  return "id_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
}

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ============ INDEXEDDB · CAPA DE ACCESO ============
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      STORES.forEach((name) => {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: "id" });
        }
      });
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
    req.onblocked = () =>
      console.warn("IndexedDB bloqueada: cierra otras pestañas de la web.");
  });
  return dbPromise;
}

function dbGetAll(storeName) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

function dbPut(storeName, obj) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).put(obj);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

function dbDelete(storeName, id) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

function dbClear(storeName) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

// ============ CARGA / SEMILLA ============
async function loadAllFromDB() {
  const [artists, songs, playlists] = await Promise.all([
    dbGetAll("artists"),
    dbGetAll("songs"),
    dbGetAll("playlists"),
  ]);
  data = {
    artists: artists.sort((a, b) => (a.name || "").localeCompare(b.name || "")),
    songs,
    playlists,
  };
}

async function seedFromJSON() {
  try {
    const res = await fetch("data.json", { cache: "no-store" });
    if (!res.ok) throw new Error("data.json no encontrado (" + res.status + ")");
    const json = await res.json();
    for (const a of json.artists || []) await dbPut("artists", a);
    for (const s of json.songs || []) await dbPut("songs", s);
    for (const p of json.playlists || []) await dbPut("playlists", p);
    return true;
  } catch (e) {
    console.warn("No se pudo sembrar desde data.json:", e);
    return false;
  }
}

async function init() {
  await loadAllFromDB();
  const total = data.artists.length + data.songs.length + data.playlists.length;
  if (total === 0) {
    const ok = await seedFromJSON();
    if (!ok) {
      // Semilla mínima de emergencia
      await dbPut("artists", {
        id: uid(),
        name: "Neon Dreams",
        bio: "Synthwave desde Madrid.",
        image: "",
      });
    }
    await loadAllFromDB();
  }
  renderAll();
}

// ============ RENDER PÚBLICO ============
function renderAll() {
  renderArtists();
  renderSongs();
  renderPlaylists();
  renderVideos();
  renderAdminLists();
  renderArtistSelect();
  renderPlaylistCheckboxes();
}

function renderArtists() {
  const grid = $("#artistsGrid");
  const empty = $("#artistsEmpty");
  if (!data.artists.length) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  grid.innerHTML = data.artists
    .map((a) => {
      const img = a.image
        ? `<img class="card-img" src="${escapeHtml(a.image)}" alt="${escapeHtml(a.name)}" onerror="this.style.display='none'">`
        : `<div class="card-img">🎤</div>`;
      return `
        <div class="card">
          ${img}
          <h3>${escapeHtml(a.name)}</h3>
          <p>${escapeHtml(a.bio || "")}</p>
        </div>
      `;
    })
    .join("");
}

function renderSongs() {
  const list = $("#songsList");
  const empty = $("#songsEmpty");
  if (!data.songs.length) {
    list.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  list.innerHTML = data.songs
    .map((s, i) => {
      const artist = data.artists.find((a) => a.id === s.artistId);
      return `
        <div class="song-item" data-song-id="${s.id}">
          <span class="song-num">${String(i + 1).padStart(2, "0")}</span>
          <div class="song-info">
            <strong>${escapeHtml(s.title)}</strong>
            <small>${escapeHtml(artist ? artist.name : "Artista desconocido")}</small>
          </div>
          <button class="song-play" aria-label="Reproducir">▶</button>
        </div>
      `;
    })
    .join("");

  $$(".song-item").forEach((el) => {
    el.addEventListener("click", () => playSong(el.dataset.songId));
  });
}

function renderPlaylists() {
  const grid = $("#playlistsGrid");
  const empty = $("#playlistsEmpty");
  if (!data.playlists.length) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  grid.innerHTML = data.playlists
    .map((p) => {
      const canciones = (p.songIds || [])
        .map((id) => data.songs.find((s) => s.id === id))
        .filter(Boolean);
      const lista = canciones.length
        ? `<ul style="margin-top:0.6rem; padding-left:1.1rem; font-size:0.85rem; color:var(--muted); line-height:1.6;">${canciones
            .map((s) => `<li>${escapeHtml(s.title)}</li>`)
            .join("")}</ul>`
        : `<p style="margin-top:0.6rem;">(vacía)</p>`;
      return `
        <div class="card">
          <div class="card-img">🎧</div>
          <h3>${escapeHtml(p.name)}</h3>
          <p>${canciones.length} canción${canciones.length === 1 ? "" : "es"}</p>
          ${lista}
        </div>
      `;
    })
    .join("");
}

function renderVideos() {
  const grid = $("#videosGrid");
  const empty = $("#videosEmpty");
  const vids = data.songs.filter((s) => s.youtubeId);
  if (!vids.length) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  grid.innerHTML = vids
    .map((s) => {
      const artist = data.artists.find((a) => a.id === s.artistId);
      return `
        <div class="video-card">
          <div class="video-wrapper">
            <iframe src="https://www.youtube.com/embed/${encodeURIComponent(s.youtubeId)}"
                    title="${escapeHtml(s.title)}" loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowfullscreen></iframe>
          </div>
          <h3>${escapeHtml(s.title)}</h3>
          <small>${escapeHtml(artist ? artist.name : "")}</small>
        </div>
      `;
    })
    .join("");
}

// ============ REPRODUCTOR ============
function playSong(songId) {
  const song = data.songs.find((s) => s.id === songId);
  if (!song) return;
  if (!song.audioUrl) {
    alert("Esta canción no tiene URL de audio configurada.");
    return;
  }
  const audio = $("#globalAudio");
  const artist = data.artists.find((a) => a.id === song.artistId);
  audio.src = song.audioUrl;
  audio.play().catch((err) => {
    console.error("Error al reproducir:", err);
    alert(
      "No se pudo reproducir el audio.\n\n" +
        "Posibles causas:\n" +
        "- La URL de Telegram ha caducado o no es directa.\n" +
        "- El servidor de origen bloquea CORS.\n\n" +
        "Consulta el README para más detalles."
    );
  });
  $("#nowPlaying").textContent = "🎶 " + song.title;
  $("#nowPlayingArtist").textContent = artist ? artist.name : "";
}

// ============ NAVEGACIÓN ============
$$(".nav-btn[data-section]").forEach((btn) => {
  btn.addEventListener("click", () => {
    $$(".nav-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    $$(".content-section").forEach((s) => s.classList.remove("active"));
    $("#section-" + btn.dataset.section).classList.add("active");
  });
});

// ============ PANEL ADMIN ============
function openAdmin() {
  $("#adminPanel").classList.remove("hidden");
  if (isAdmin) {
    $("#adminLogin").classList.add("hidden");
    $("#adminDashboard").classList.remove("hidden");
    renderAll();
  } else {
    $("#adminLogin").classList.remove("hidden");
    $("#adminDashboard").classList.add("hidden");
    setTimeout(() => $("#adminPass").focus(), 50);
  }
}

function closeAdmin() {
  $("#adminPanel").classList.add("hidden");
  $("#adminPass").value = "";
  $("#loginError").textContent = "";
}

$("#adminToggle").addEventListener("click", openAdmin);
$("#closeAdmin").addEventListener("click", closeAdmin);

function tryLogin() {
  const pass = $("#adminPass").value;
  if (pass === ADMIN_PASSWORD) {
    isAdmin = true;
    $("#loginError").textContent = "";
    $("#adminPass").value = "";
    $("#adminLogin").classList.add("hidden");
    $("#adminDashboard").classList.remove("hidden");
    renderAll();
  } else {
    $("#loginError").textContent = "Contraseña incorrecta.";
    $("#adminPass").value = "";
    $("#adminPass").focus();
  }
}

$("#loginBtn").addEventListener("click", tryLogin);
$("#adminPass").addEventListener("keydown", (e) => {
  if (e.key === "Enter") tryLogin();
});

$("#logoutBtn").addEventListener("click", () => {
  isAdmin = false;
  closeAdmin();
  setTimeout(openAdmin, 100);
});

// Tabs admin
$$(".admin-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    $$(".admin-tab").forEach((t) => t.classList.remove("active"));
    $$(".admin-form").forEach((f) => f.classList.remove("active"));
    tab.classList.add("active");
    $("#admin-" + tab.dataset.admin).classList.add("active");
  });
});

// ============ CRUD ARTISTAS ============
async function addArtist() {
  const name = $("#artistName").value.trim();
  if (!name) {
    alert("Introduce un nombre para el artista.");
    return;
  }
  const artist = {
    id: uid(),
    name,
    image: $("#artistImage").value.trim(),
    bio: $("#artistBio").value.trim(),
  };
  await dbPut("artists", artist);
  data.artists.push(artist);
  data.artists.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  $("#artistName").value = "";
  $("#artistImage").value = "";
  $("#artistBio").value = "";
  renderAll();
}

async function deleteArtist(id) {
  if (!confirm("¿Eliminar este artista? Las canciones asociadas quedarán sin artista.")) return;
  await dbDelete("artists", id);
  data.artists = data.artists.filter((a) => a.id !== id);
  // Desasociar de canciones
  for (const s of data.songs) {
    if (s.artistId === id) {
      s.artistId = "";
      await dbPut("songs", s);
    }
  }
  renderAll();
}

$("#addArtistBtn").addEventListener("click", addArtist);

// ============ CRUD CANCIONES ============
function renderArtistSelect() {
  const sel = $("#songArtist");
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML =
    '<option value="">— Sin artista —</option>' +
    data.artists
      .map((a) => `<option value="${a.id}">${escapeHtml(a.name)}</option>`)
      .join("");
  if (current) sel.value = current;
}

async function addSong() {
  const title = $("#songTitle").value.trim();
  if (!title) {
    alert("Introduce un título para la canción.");
    return;
  }
  const song = {
    id: uid(),
    title,
    artistId: $("#songArtist").value,
    audioUrl: $("#songAudioUrl").value.trim(),
    youtubeId: $("#songYoutubeId").value.trim(),
  };
  await dbPut("songs", song);
  data.songs.push(song);
  $("#songTitle").value = "";
  $("#songAudioUrl").value = "";
  $("#songYoutubeId").value = "";
  renderAll();
}

async function deleteSong(id) {
  if (!confirm("¿Eliminar esta canción?")) return;
  await dbDelete("songs", id);
  data.songs = data.songs.filter((s) => s.id !== id);
  // Quitar de playlists
  for (const p of data.playlists) {
    if (p.songIds && p.songIds.includes(id)) {
      p.songIds = p.songIds.filter((sid) => sid !== id);
      await dbPut("playlists", p);
    }
  }
  renderAll();
}

$("#addSongBtn").addEventListener("click", addSong);

// ============ CRUD PLAYLISTS ============
function renderPlaylistCheckboxes() {
  const container = $("#playlistSongCheckboxes");
  if (!container) return;
  if (!data.songs.length) {
    container.innerHTML =
      '<p style="color:var(--muted);font-size:0.85rem;padding:0.4rem;">No hay canciones todavía.</p>';
    return;
  }
  container.innerHTML = data.songs
    .map((s) => {
      const artist = data.artists.find((a) => a.id === s.artistId);
      return `<label><input type="checkbox" value="${s.id}"> ${escapeHtml(s.title)} <small style="color:var(--muted);">— ${escapeHtml(artist ? artist.name : "")}</small></label>`;
    })
    .join("");
}

async function addPlaylist() {
  const name = $("#playlistName").value.trim();
  if (!name) {
    alert("Introduce un nombre para la playlist.");
    return;
  }
  const songIds = Array.from(
    $$("#playlistSongCheckboxes input:checked")
  ).map((c) => c.value);
  const playlist = { id: uid(), name, songIds };
  await dbPut("playlists", playlist);
  data.playlists.push(playlist);
  $("#playlistName").value = "";
  $$("#playlistSongCheckboxes input").forEach((c) => (c.checked = false));
  renderAll();
}

async function deletePlaylist(id) {
  if (!confirm("¿Eliminar esta playlist?")) return;
  await dbDelete("playlists", id);
  data.playlists = data.playlists.filter((p) => p.id !== id);
  renderAll();
}

$("#addPlaylistBtn").addEventListener("click", addPlaylist);

// ============ LISTAS DEL ADMIN ============
function renderAdminLists() {
  // Artistas
  const aList = $("#adminArtistList");
  if (aList) {
    aList.innerHTML = data.artists
      .map(
        (a) => `
        <li>
          <span>🎤 ${escapeHtml(a.name)}</span>
          <button data-del-artist="${a.id}">Eliminar</button>
        </li>`
      )
      .join("");
    aList.querySelectorAll("[data-del-artist]").forEach((btn) => {
      btn.addEventListener("click", () => deleteArtist(btn.dataset.delArtist));
    });
  }

  // Canciones
  const sList = $("#adminSongList");
  if (sList) {
    sList.innerHTML = data.songs
      .map((s) => {
        const artist = data.artists.find((a) => a.id === s.artistId);
        return `
          <li>
            <span>🎵 ${escapeHtml(s.title)} — ${escapeHtml(artist ? artist.name : "sin artista")}</span>
            <button data-del-song="${s.id}">Eliminar</button>
          </li>`;
      })
      .join("");
    sList.querySelectorAll("[data-del-song]").forEach((btn) => {
      btn.addEventListener("click", () => deleteSong(btn.dataset.delSong));
    });
  }

  // Playlists
  const pList = $("#adminPlaylistList");
  if (pList) {
    pList.innerHTML = data.playlists
      .map(
        (p) => `
        <li>
          <span>🎧 ${escapeHtml(p.name)} (${(p.songIds || []).length} canciones)</span>
          <button data-del-playlist="${p.id}">Eliminar</button>
        </li>`
      )
      .join("");
    pList.querySelectorAll("[data-del-playlist]").forEach((btn) => {
      btn.addEventListener("click", () => deletePlaylist(btn.dataset.delPlaylist));
    });
  }
}

// ============ EXPORTAR / RESET ============
async function exportJSON() {
  await loadAllFromDB(); // datos frescos desde IndexedDB
  const json = {
    artists: data.artists,
    songs: data.songs,
    playlists: data.playlists,
  };
  const blob = new Blob([JSON.stringify(json, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "data.json";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  alert(
    "✅ data.json descargado.\n\n" +
      "Ahora reemplaza el archivo data.json de tu repositorio de GitHub " +
      "y haz commit. Los cambios serán visibles para todos tras el despliegue."
  );
}

async function resetFromServer() {
  if (
    !confirm(
      "Esto borrará los cambios locales (IndexedDB) y recargará desde data.json del servidor. ¿Continuar?"
    )
  )
    return;
  for (const store of STORES) await dbClear(store);
  await seedFromJSON();
  await loadAllFromDB();
  renderAll();
  alert("✅ Datos recargados desde data.json.");
}

$("#exportBtn").addEventListener("click", exportJSON);
$("#resetBtn").addEventListener("click", resetFromServer);

// ============ ARRANQUE ============
init().catch((e) => {
  console.error("Error al inicializar:", e);
  alert("Error al cargar los datos. Revisa la consola del navegador.");
});