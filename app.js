    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
    import { getFirestore, doc, getDoc, setDoc, deleteDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

    const categories = ["肉类", "海鲜", "蔬菜", "主食", "点心"];
    const params = new URLSearchParams(location.search);
    const DEFAULT_ADMIN_SECRET = "icarus.cooker";
    const LEGACY_ADMIN_SECRET = "chef-admin";
    const DEFAULT_BIRTHDAY_MESSAGE = "今天这份点菜软件，也是一张小小菜单：把想做给你的饭、想陪你过的日子，都慢慢收进来。生日快乐，熙熙。";
    const MAX_IMAGE_BYTES = 105 * 1024;
    const FIRESTORE_WARN_PAYLOAD_BYTES = 980 * 1024;
    const FIRESTORE_IMAGE_COLLECTION = "menu_room_images";
    const FIRESTORE_IMAGE_REF_PREFIX = "firestore-image:";
    const CELEBRATION_MODE = "celebration";
    const NORMAL_MODE = "normal";
    const LEGACY_DISH_IMAGE_REFS = {
      "可乐鸡翅": "firestore-image:dish:id-1780905353505-407740481",
      "清炒空心菜": "firestore-image:dish:id-1780905353505-161674143",
      "小炒黄牛肉": "firestore-image:dish:id-1780905353505-239689646",
      "椒盐虾": "firestore-image:dish:id-1780905353505-820904466",
      "椒麻口水鸡": "firestore-image:dish:id-1780905353505-109487170",
      "糖醋排骨": "firestore-image:dish:id-1780905353505-449529616",
      "回锅肉": "firestore-image:dish:id-1780905353505-670161934",
      "番茄炒蛋": "firestore-image:dish:id-1780905353505-903693824",
      "炖排骨": "firestore-image:dish:id-1780905353505-623153308",
      "香干炒肉": "firestore-image:dish:id-1780905353505-429338941",
      "秘制火鸡面": "firestore-image:dish:id-1780905353505-939440489"
    };
    const adminModeRequested = params.get("admin") === "1";
    const celebrationPageRequested = params.get("celebrate") === "1";
    const adminKeyFromUrl = params.get("key") || "";
    let isAdmin = false;
    let isCelebrationPage = false;

    function makeId() { return `id-${Date.now()}-${Math.floor(Math.random() * 1e9)}`; }
    function buildDishImage(name) {
      const safe = String(name || "").replace(/[<>&'\"]/g, "");
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8efe1"/><stop offset="100%" stop-color="#e8d7bf"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="72" fill="#7c623d" font-family="serif">${safe}</text></svg>`;
      return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
    }

    function protectImage(img, label) {
      if (!img) return;
      img.onerror = () => {
        img.onerror = null;
        img.src = buildDishImage(label || "料理");
      };
    }

    function escapeHtml(value) {
      return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    const seed = [
      { id: "seed-coke-wings", name: "可乐鸡翅", cat: "肉类", note: "", img: "" },
      { id: "seed-water-spinach", name: "清炒空心菜", cat: "蔬菜", note: "", img: "" },
      { id: "seed-stir-fried-beef", name: "小炒黄牛肉", cat: "肉类", note: "", img: "" },
      { id: "seed-salt-pepper-shrimp", name: "椒盐虾", cat: "海鲜", note: "", img: "" },
      { id: "seed-mouthwatering-chicken", name: "椒麻口水鸡", cat: "肉类", note: "", img: "" },
      { id: "seed-sweet-sour-ribs", name: "糖醋排骨", cat: "肉类", note: "", img: "" },
      { id: "seed-twice-cooked-pork", name: "回锅肉", cat: "肉类", note: "", img: "" },
      { id: "seed-tomato-egg", name: "番茄炒蛋", cat: "蔬菜", note: "", img: "" },
      { id: "seed-stewed-ribs", name: "炖排骨", cat: "肉类", note: "", img: "" },
      { id: "seed-dried-tofu-pork", name: "香干炒肉", cat: "肉类", note: "", img: "" },
      { id: "seed-turkey-noodles", name: "秘制火鸡面", cat: "主食", note: "", img: "" }
    ];

    const roleTag = document.getElementById("roleTag");
    const syncTag = document.getElementById("syncTag");
    const cloudPanel = document.getElementById("cloudPanel");
    const adminPanel = document.getElementById("adminPanel");
    const albumEditorPanel = document.getElementById("albumEditorPanel");
    const memberCard = document.getElementById("memberCard");
    const searchCard = document.getElementById("searchCard");
    const dishCard = document.getElementById("dishCard");
    const memberInput = document.getElementById("memberName");
    const memberStatus = document.getElementById("memberStatus");
    const connectStatus = document.getElementById("connectStatus");
    const bottomBar = document.getElementById("bottomBar");
    const pickedPanel = document.getElementById("pickedPanel");
    const categoryRail = document.getElementById("categoryRail");
    const celebrationPanel = document.getElementById("celebrationPanel");
    const albumPanel = document.getElementById("albumPanel");
    const albumGrid = document.getElementById("albumGrid");
    const birthdayInline = document.getElementById("birthdayInline");
    const summaryCard = document.getElementById("summaryCard");
    const pickedCount = document.getElementById("pickedCount");
    const draftStatus = document.getElementById("draftStatus");

    function canEditAlbum() {
      return isAdmin || isCelebrationPage;
    }

    function applyRoleUI() {
      document.body.classList.toggle("is-admin", isAdmin);
      document.body.classList.toggle("is-celebration-page", isCelebrationPage);
      if (isAdmin) {
        roleTag.textContent = "管理员模式";
        adminPanel.classList.remove("hide");
        albumEditorPanel.classList.remove("hide");
        cloudPanel.classList.remove("hide");
        summaryCard.classList.remove("hide");
        document.getElementById("shareAdminBtn").classList.remove("hide");
        document.getElementById("shareCelebrationBtn").classList.remove("hide");
        document.getElementById("pdfBtn").classList.remove("hide");
        memberCard.classList.add("hide");
        searchCard.classList.add("hide");
        dishCard.classList.add("hide");
        bottomBar.classList.add("hide");
        categoryRail.classList.add("hide");
        celebrationPanel.classList.add("hide");
        albumPanel.classList.add("hide");
      } else {
        roleTag.textContent = isCelebrationPage ? "生日专属页" : "成员模式";
        adminPanel.classList.add("hide");
        cloudPanel.classList.add("hide");
        summaryCard.classList.add("hide");
        document.getElementById("shareAdminBtn").classList.add("hide");
        document.getElementById("shareCelebrationBtn").classList.add("hide");
        document.getElementById("pdfBtn").classList.add("hide");
        albumEditorPanel.classList.toggle("hide", !canEditAlbum());
        memberCard.classList.remove("hide");
        searchCard.classList.remove("hide");
        dishCard.classList.remove("hide");
        bottomBar.classList.remove("hide");
        categoryRail.classList.remove("hide");
        if (isCelebrationMode()) {
          celebrationPanel.classList.remove("hide");
          albumPanel.classList.remove("hide");
        } else {
          celebrationPanel.classList.add("hide");
          albumPanel.classList.add("hide");
        }
      }
    }

    function getStore(key, fallback = "") {
      try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
    }
    function setStore(key, value) {
      try { localStorage.setItem(key, value); } catch {}
    }

    function byteLength(value) {
      return new TextEncoder().encode(String(value || "")).length;
    }

    function formatBytes(bytes) {
      if (bytes < 1024) return `${bytes}B`;
      return `${Math.round(bytes / 1024)}KB`;
    }

    function dataUrlBytes(dataUrl) {
      const match = String(dataUrl || "").match(/^data:[^,]+,([\s\S]*)$/);
      if (!match) return byteLength(dataUrl);
      const base64 = match[1];
      const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
      return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
    }

    function statePayloadBytes(state) {
      return byteLength(JSON.stringify({ state }));
    }

    function pushFailureText() {
      return lastPushError || "请检查网络、实时连接状态，或换一张更小的图片后重试";
    }

    function isDataUrl(value) {
      return String(value || "").startsWith("data:");
    }

    function firestoreImageDocId(kind, id) {
      return `${kind}-${encodeURIComponent(String(id || ""))}`;
    }

    function firestoreImageRefValue(kind, id) {
      return `${FIRESTORE_IMAGE_REF_PREFIX}${kind}:${encodeURIComponent(String(id || ""))}`;
    }

    function parseFirestoreImageRef(value) {
      const raw = String(value || "");
      if (!raw.startsWith(FIRESTORE_IMAGE_REF_PREFIX)) return null;
      const body = raw.slice(FIRESTORE_IMAGE_REF_PREFIX.length);
      const sep = body.indexOf(":");
      if (sep <= 0) return null;
      try {
        return {
          kind: body.slice(0, sep),
          id: decodeURIComponent(body.slice(sep + 1))
        };
      } catch {
        return null;
      }
    }

    function isFirestoreImageRef(value) {
      return !!parseFirestoreImageRef(value);
    }

    function firebaseWithTimeout(promise, label, ms = 12000) {
      let timer = 0;
      promise.catch(() => {});
      return Promise.race([
        promise.finally(() => window.clearTimeout(timer)),
        new Promise((_, reject) => {
          timer = window.setTimeout(() => reject(new Error(label)), ms);
        })
      ]);
    }

    function firestoreImageDoc(kind, id) {
      if (!db) return null;
      return doc(db, FIRESTORE_IMAGE_COLLECTION, firestoreImageDocId(kind, id));
    }

    async function saveFirestoreImage(kind, id, dataUrl) {
      if (!isDataUrl(dataUrl)) return dataUrl || "";
      const imgDoc = firestoreImageDoc(kind, id);
      if (!imgDoc) {
        throw new Error("Firebase 未连接，图片无法保存到云端，换设备会看不到");
      }
      const refValue = firestoreImageRefValue(kind, id);
      await firebaseWithTimeout(setDoc(imgDoc, {
        dataUrl,
        kind,
        ownerId: String(id || ""),
        updatedAt: serverTimestamp()
      }, { merge: true }), "Firestore 图片保存超时");
      firestoreImageCache.set(refValue, dataUrl);
      firestoreImageFailed.delete(refValue);
      return refValue;
    }

    async function deleteFirestoreImage(kind, id) {
      const imgDoc = firestoreImageDoc(kind, id);
      const refValue = firestoreImageRefValue(kind, id);
      firestoreImageCache.delete(refValue);
      firestoreImageLoading.delete(refValue);
      firestoreImageFailed.delete(refValue);
      if (!imgDoc) return;
      try {
        await firebaseWithTimeout(deleteDoc(imgDoc), "Firestore 图片删除超时", 3200);
      } catch (e) {
        console.warn("delete Firestore image skipped", e);
      }
    }

    async function loadFirestoreImage(refValue) {
      if (firestoreImageCache.has(refValue) || firestoreImageLoading.has(refValue) || firestoreImageFailed.has(refValue)) return;
      const parsed = parseFirestoreImageRef(refValue);
      const imgDoc = parsed ? firestoreImageDoc(parsed.kind, parsed.id) : null;
      if (!imgDoc) return;
      firestoreImageLoading.add(refValue);
      try {
        const snap = await firebaseWithTimeout(getDoc(imgDoc), "Firestore 图片读取超时", 8000);
        const dataUrl = snap.exists() && snap.data() ? snap.data().dataUrl : "";
        if (isDataUrl(dataUrl)) {
          firestoreImageCache.set(refValue, dataUrl);
        } else {
          firestoreImageFailed.add(refValue);
        }
      } catch (e) {
        firestoreImageFailed.add(refValue);
        console.warn("Firestore image load failed", e);
      } finally {
        firestoreImageLoading.delete(refValue);
        render();
      }
    }

    function imageSrc(value, label) {
      if (isFirestoreImageRef(value)) {
        if (firestoreImageCache.has(value)) return firestoreImageCache.get(value);
        loadFirestoreImage(value);
        return buildDishImage(label || "料理");
      }
      return value || buildDishImage(label || "料理");
    }

    async function uploadDishImage(dishId, dataUrl) {
      if (!dataUrl) return "";
      if (!isDataUrl(dataUrl)) return dataUrl;
      return saveFirestoreImage("dish", dishId, dataUrl);
    }

    async function uploadAlbumImage(albumId, dataUrl) {
      if (!dataUrl) return "";
      if (!isDataUrl(dataUrl)) return dataUrl;
      return saveFirestoreImage("album", albumId, dataUrl);
    }

    function imageSaveStatusText(value, successText) {
      if (isFirestoreImageRef(value)) return "图片已保存到 Firestore 图片文档";
      return isDataUrl(value) ? "图片仍是旧压缩数据，等待迁移到云端图片文档" : successText;
    }

    async function deleteDishImage(dishId) {
      await deleteFirestoreImage("dish", dishId);
    }

    async function deleteAlbumImage(albumId) {
      await deleteFirestoreImage("album", albumId);
    }

    function inlineImageStats() {
      return {
        dishes: (roomState.dishes || []).filter((d) => isDataUrl(d.img)),
        album: (roomState.album || []).filter((item) => isDataUrl(item.img))
      };
    }

    async function migrateInlineImages({ save = true } = {}) {
      if (!db) return;
      const inline = inlineImageStats();
      const total = inline.dishes.length + inline.album.length;
      if (!total) return;
      connectStatus.textContent = `正在迁移 ${total} 张旧图片到云端图片文档...`;
      try {
        for (const dish of inline.dishes) {
          dish.img = await uploadDishImage(dish.id, dish.img);
        }
        for (const item of inline.album) {
          item.img = await uploadAlbumImage(item.id, item.img);
        }
      } catch (e) {
        connectStatus.textContent = `旧图片迁移失败：${e && e.message ? e.message : "云端图片保存失败"}`;
        lastPushError = e && e.message ? e.message : "云端图片保存失败";
        return false;
      }
      const remainingInline = inlineImageStats();
      const remaining = remainingInline.dishes.length + remainingInline.album.length;
      if (remaining) {
        connectStatus.textContent = "仍有旧图片保留在主文档，后续会继续尝试迁移";
        return true;
      }
      if (!save) return true;
      const ok = await pushState();
      connectStatus.textContent = ok
        ? "旧图片已迁移到云端图片文档"
        : `旧图片迁移失败：${pushFailureText()}`;
      return ok;
    }

    let member = getStore("member-name") || "";
    memberInput.value = member;
    memberStatus.textContent = member ? `当前昵称：${member}` : "先写姓名，再开始点菜。";

    let roomRef = null;
    let db = null;
    let lastPushError = "";
    let inlineMigrationInProgress = false;
    const firestoreImageCache = new Map();
    const firestoreImageLoading = new Set();
    const firestoreImageFailed = new Set();
    let roomState = {
      dishes: seed,
      orders: {},
      album: [],
      settings: { allowSubmit: true, adminSecret: DEFAULT_ADMIN_SECRET, mode: NORMAL_MODE, birthdayMessage: DEFAULT_BIRTHDAY_MESSAGE }
    };

    let draftMember = "";
    let draftOrder = { picks: {}, notes: {}, submittedAt: null };
    let draftDirty = false;

    function cloneOrder(order) {
      return {
        picks: { ...((order && order.picks) || {}) },
        notes: { ...((order && order.notes) || {}) },
        submittedAt: (order && order.submittedAt) || null
      };
    }

    function draftStoreKey(name) {
      return `order-draft-${String(name || "").trim()}`;
    }

    function readStoredDraft(name) {
      try {
        const raw = localStorage.getItem(draftStoreKey(name));
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data || typeof data !== "object") return null;
        return { dirty: !!data.dirty, order: cloneOrder(data.order || {}) };
      } catch {
        return null;
      }
    }

    function writeStoredDraft() {
      if (!draftMember) return;
      try {
        localStorage.setItem(draftStoreKey(draftMember), JSON.stringify({ dirty: draftDirty, order: draftOrder }));
      } catch {}
    }

    function syncDraftFromCloud({ force = false } = {}) {
      if (!member) {
        draftMember = "";
        draftOrder = { picks: {}, notes: {}, submittedAt: null };
        draftDirty = false;
        return;
      }
      if (draftMember !== member || force) {
        const stored = readStoredDraft(member);
        draftMember = member;
        if (stored && stored.dirty) {
          draftOrder = cloneOrder(stored.order);
          draftDirty = true;
        } else {
          draftOrder = cloneOrder(roomState.orders[member]);
          draftDirty = false;
        }
        return;
      }
      if (!draftDirty) draftOrder = cloneOrder(roomState.orders[member]);
    }

    function currentMemberOrder() {
      syncDraftFromCloud();
      return draftOrder;
    }

    function selectedDraftDishes() {
      const order = currentMemberOrder();
      return Object.entries(order.picks || {}).filter(([, v]) => v).map(([id]) => {
        const d = roomState.dishes.find((x) => x.id === id);
        return d ? { ...d, tempNote: order.notes[id] || "" } : null;
      }).filter(Boolean);
    }

    function updateOrderBar() {
      const selected = member ? selectedDraftDishes() : [];
      if (pickedCount) pickedCount.textContent = `${selected.length} 道菜`;
      if (draftStatus) {
        if (!member) draftStatus.textContent = "先写姓名";
        else if (draftDirty) draftStatus.textContent = "本机草稿，尚未提交";
        else if (draftOrder.submittedAt) draftStatus.textContent = "已提交，可继续修改";
        else draftStatus.textContent = "草稿未提交";
      }
    }

    function safeState(raw) {
      if (!raw || typeof raw !== "object") {
        return {
          dishes: seed,
          orders: {},
          album: [],
          settings: { allowSubmit: true, adminSecret: DEFAULT_ADMIN_SECRET, mode: NORMAL_MODE, birthdayMessage: DEFAULT_BIRTHDAY_MESSAGE }
        };
      }
      const nextState = {
        dishes: Array.isArray(raw.dishes) ? raw.dishes : seed,
        orders: raw.orders && typeof raw.orders === "object" ? raw.orders : {},
        album: Array.isArray(raw.album) ? raw.album : [],
        settings: raw.settings && typeof raw.settings === "object"
          ? {
              allowSubmit: raw.settings.allowSubmit !== false,
              adminSecret: raw.settings.adminSecret || DEFAULT_ADMIN_SECRET,
              mode: raw.settings.mode === CELEBRATION_MODE ? CELEBRATION_MODE : NORMAL_MODE,
              birthdayMessage: raw.settings.birthdayMessage || DEFAULT_BIRTHDAY_MESSAGE
            }
          : { allowSubmit: true, adminSecret: DEFAULT_ADMIN_SECRET, mode: NORMAL_MODE, birthdayMessage: DEFAULT_BIRTHDAY_MESSAGE }
      };
      applyLegacyDishImageRefs(nextState);
      return nextState;
    }

    function applyLegacyDishImageRefs(state) {
      (state.dishes || []).forEach((dish) => {
        if (dish && !dish.img && LEGACY_DISH_IMAGE_REFS[dish.name]) {
          dish.img = LEGACY_DISH_IMAGE_REFS[dish.name];
        }
      });
    }

    function preserveImageRefsFromCloud(cloudState) {
      const cloudDishes = Array.isArray(cloudState && cloudState.dishes) ? cloudState.dishes : [];
      const cloudAlbum = Array.isArray(cloudState && cloudState.album) ? cloudState.album : [];
      const dishById = new Map();
      const dishByName = new Map();
      cloudDishes.forEach((dish) => {
        if (!dish || !dish.img) return;
        if (dish.id) dishById.set(dish.id, dish.img);
        if (dish.name && !dishByName.has(dish.name)) dishByName.set(dish.name, dish.img);
      });
      (roomState.dishes || []).forEach((dish) => {
        if (!dish || dish.img) return;
        const preserved = dishById.get(dish.id) || dishByName.get(dish.name);
        if (preserved) dish.img = preserved;
      });

      const albumById = new Map();
      cloudAlbum.forEach((item) => {
        if (item && item.id && item.img) albumById.set(item.id, item.img);
      });
      (roomState.album || []).forEach((item) => {
        if (!item || item.img) return;
        const preserved = albumById.get(item.id);
        if (preserved) item.img = preserved;
      });
    }

    function getCloudAdminSecret() {
      return (roomState.settings && roomState.settings.adminSecret) || DEFAULT_ADMIN_SECRET;
    }

    function isValidAdminSecret(secret) {
      return secret === getCloudAdminSecret() || secret === DEFAULT_ADMIN_SECRET || secret === LEGACY_ADMIN_SECRET;
    }

    function isCelebrationMode() {
      return isCelebrationPage;
    }

    function birthdayMessage() {
      return (roomState.settings && roomState.settings.birthdayMessage) || DEFAULT_BIRTHDAY_MESSAGE;
    }

    function isXixiName(name) {
      return String(name || "").trim() === "熙熙";
    }

    function todayKey() {
      const d = new Date();
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    }

    function sortedAlbum() {
      return [...(roomState.album || [])].sort((a, b) => {
        const da = a.date || "";
        const db = b.date || "";
        if (da !== db) return db.localeCompare(da);
        return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
      });
    }

    let birthdayPlayedThisVisit = false;
    let birthdayFinaleTimer = 0;

    function playBirthdayFinale(msg) {
      document.getElementById("birthdayOverlayText").textContent = msg;
      const mask = document.getElementById("birthdayMask");
      window.clearTimeout(birthdayFinaleTimer);
      mask.style.animation = "none";
      void mask.offsetHeight;
      mask.style.animation = "";
      mask.classList.remove("hide");
      birthdayFinaleTimer = window.setTimeout(() => mask.classList.add("hide"), 5400);
    }

    function resetGiftBox(giftBoxShell) {
      if (!giftBoxShell) return;
      giftBoxShell.style.setProperty("--pull", "0px");
      giftBoxShell.style.setProperty("--ribbon-alpha", "1");
      giftBoxShell.style.setProperty("--final-pull", "260px");
    }

    function startBirthdayGiftMoment(onDone) {
      const giftMask = document.getElementById("birthdayGiftMask");
      const giftBoxShell = document.getElementById("giftBoxShell");
      if (!giftMask || !giftBoxShell) {
        onDone();
        return;
      }

      const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let ready = false;
      let completed = false;
      let dragging = false;
      let startX = 0;
      let currentPull = 0;
      let maxPull = 260;
      let threshold = 170;
      let readyTimer = 0;
      let openTimer = 0;

      function refreshPullLimits() {
        const width = giftBoxShell.getBoundingClientRect().width || 286;
        maxPull = Math.round(width * 0.82);
        threshold = Math.round(width * 0.58);
        giftBoxShell.style.setProperty("--final-pull", `${maxPull}px`);
      }

      function setPull(value) {
        refreshPullLimits();
        currentPull = Math.max(0, Math.min(maxPull, value));
        const progress = currentPull / maxPull;
        giftBoxShell.style.setProperty("--pull", `${currentPull}px`);
        giftBoxShell.style.setProperty("--ribbon-alpha", `${Math.max(0.14, 1 - progress * 0.86).toFixed(2)}`);
      }

      function cleanup() {
        window.clearTimeout(readyTimer);
        window.clearTimeout(openTimer);
        giftBoxShell.removeEventListener("pointerdown", onPointerDown);
        giftBoxShell.removeEventListener("pointermove", onPointerMove);
        giftBoxShell.removeEventListener("pointerup", onPointerEnd);
        giftBoxShell.removeEventListener("pointercancel", onPointerEnd);
        giftMask.removeEventListener("keydown", onKeyDown);
        document.body.classList.remove("birthday-gift-active");
      }

      function finish() {
        cleanup();
        giftMask.classList.add("hide");
        giftMask.classList.remove("is-ready", "is-dragging", "is-resetting", "is-opening");
        giftMask.setAttribute("aria-hidden", "true");
        resetGiftBox(giftBoxShell);
        onDone();
      }

      function completeGiftOpen() {
        if (completed) return;
        completed = true;
        ready = false;
        dragging = false;
        refreshPullLimits();
        giftMask.classList.remove("is-ready", "is-dragging", "is-resetting");
        giftMask.classList.add("is-opening");
        giftBoxShell.style.setProperty("--pull", `${maxPull}px`);
        giftBoxShell.style.setProperty("--ribbon-alpha", "0");
        openTimer = window.setTimeout(finish, prefersReduced ? 620 : 1250);
      }

      function resetDrag() {
        giftMask.classList.remove("is-dragging");
        giftMask.classList.add("is-resetting");
        setPull(0);
        window.setTimeout(() => giftMask.classList.remove("is-resetting"), 380);
      }

      function onPointerDown(e) {
        if (!ready || completed) return;
        if (!e.target.closest(".gift-box, .gift-ribbon-horizontal, .gift-pull")) return;
        e.preventDefault();
        dragging = true;
        giftMask.classList.add("is-dragging");
        startX = e.clientX - currentPull;
        if (giftBoxShell.setPointerCapture) giftBoxShell.setPointerCapture(e.pointerId);
      }

      function onPointerMove(e) {
        if (!dragging || completed) return;
        e.preventDefault();
        setPull(e.clientX - startX);
        if (currentPull >= threshold) completeGiftOpen();
      }

      function onPointerEnd(e) {
        if (!dragging || completed) return;
        dragging = false;
        if (giftBoxShell.releasePointerCapture) {
          try { giftBoxShell.releasePointerCapture(e.pointerId); } catch {}
        }
        if (currentPull >= threshold) {
          completeGiftOpen();
        } else {
          resetDrag();
        }
      }

      function onKeyDown(e) {
        if (!ready || completed) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          completeGiftOpen();
        }
      }

      giftMask.classList.add("hide");
      giftMask.classList.remove("is-ready", "is-dragging", "is-resetting", "is-opening");
      resetGiftBox(giftBoxShell);
      void giftMask.offsetHeight;
      giftMask.classList.remove("hide");
      giftMask.setAttribute("aria-hidden", "false");
      document.body.classList.add("birthday-gift-active");
      giftBoxShell.style.animation = "none";
      void giftBoxShell.offsetHeight;
      giftBoxShell.style.animation = "";

      giftBoxShell.addEventListener("pointerdown", onPointerDown);
      giftBoxShell.addEventListener("pointermove", onPointerMove);
      giftBoxShell.addEventListener("pointerup", onPointerEnd);
      giftBoxShell.addEventListener("pointercancel", onPointerEnd);
      giftMask.addEventListener("keydown", onKeyDown);

      readyTimer = window.setTimeout(() => {
        if (completed) return;
        ready = true;
        refreshPullLimits();
        giftMask.classList.add("is-ready");
        giftMask.focus({ preventScroll: true });
      }, prefersReduced ? 320 : 1850);
    }

    function showBirthdayMoment() {
      if (!isCelebrationMode()) return;
      const msg = birthdayMessage();
      birthdayInline.textContent = msg;
      birthdayInline.classList.remove("hide");
      if (birthdayPlayedThisVisit) return;
      birthdayPlayedThisVisit = true;
      startBirthdayGiftMoment(() => playBirthdayFinale(msg));
    }

    function syncAdminAccess() {
      isAdmin = adminModeRequested && isValidAdminSecret(adminKeyFromUrl);
      isCelebrationPage = !isAdmin && celebrationPageRequested && isValidAdminSecret(adminKeyFromUrl);
      applyRoleUI();
    }

    function syncSettingsControls() {
      const mode = roomState.settings && roomState.settings.mode === CELEBRATION_MODE ? CELEBRATION_MODE : NORMAL_MODE;
      document.querySelectorAll("input[name=appMode]").forEach((input) => {
        input.checked = input.value === mode;
      });
      document.getElementById("birthdayMessageInput").value = birthdayMessage();
      document.getElementById("allowSubmitToggle").checked = roomState.settings.allowSubmit !== false;
      document.getElementById("adminSecretInput").value = getCloudAdminSecret();
    }

    const defaultCfg = {
      apiKey: "AIzaSyAgd4dHKM0Kh3B7RyzBmP77swBOXNnQdGo",
      authDomain: "order-459ca.firebaseapp.com",
      projectId: "order-459ca",
      appId: "1:36543886310:web:f8cbc1038e4c774ee79c27"
    };
    const cfg = {
      apiKey: params.get("apiKey") || getStore("fb-apiKey") || defaultCfg.apiKey,
      authDomain: params.get("authDomain") || getStore("fb-authDomain") || defaultCfg.authDomain,
      projectId: params.get("projectId") || getStore("fb-projectId") || defaultCfg.projectId,
      appId: params.get("appId") || getStore("fb-appId") || defaultCfg.appId
    };

    document.getElementById("fbApiKey").value = cfg.apiKey;
    document.getElementById("fbAuthDomain").value = cfg.authDomain;
    document.getElementById("fbProjectId").value = cfg.projectId;
    document.getElementById("fbAppId").value = cfg.appId;

    function currentFirebaseParams() {
      return {
        apiKey: document.getElementById("fbApiKey").value.trim() || cfg.apiKey,
        authDomain: document.getElementById("fbAuthDomain").value.trim() || cfg.authDomain,
        projectId: document.getElementById("fbProjectId").value.trim() || cfg.projectId,
        appId: document.getElementById("fbAppId").value.trim() || cfg.appId
      };
    }

    function ensureMember(showAlert = true) {
      if (!member) {
        if (showAlert) {
          memberInput.focus();
          alert("请先填写姓名再进行点菜");
        }
        return false;
      }
      if (/^__.*__$/.test(member)) {
        if (showAlert) {
          memberInput.focus();
          alert("昵称不能以前后双下划线包裹，请换一个名字");
        }
        return false;
      }
      if (!roomState.orders[member]) roomState.orders[member] = { picks: {}, notes: {}, submittedAt: null };
      return true;
    }

    async function connectFirebase() {
      if (roomRef) {
        connectStatus.textContent = "已连接 Firebase 实时同步";
        return;
      }
      const apiKey = document.getElementById("fbApiKey").value.trim();
      const authDomain = document.getElementById("fbAuthDomain").value.trim();
      const projectId = document.getElementById("fbProjectId").value.trim();
      const appId = document.getElementById("fbAppId").value.trim();
      if (!apiKey || !authDomain || !projectId || !appId) return alert("请填写完整 Firebase 参数");

      setStore("fb-apiKey", apiKey);
      setStore("fb-authDomain", authDomain);
      setStore("fb-projectId", projectId);
      setStore("fb-appId", appId);

      try {
        connectStatus.textContent = "连接中...";
        const app = initializeApp({ apiKey, authDomain, projectId, appId }, `app-${projectId}`);
        db = getFirestore(app);
        roomRef = doc(db, "menu_rooms", "main");

        const snap = await firebaseWithTimeout(getDoc(roomRef), "云端读取超时");
        if (!snap.exists()) {
          await firebaseWithTimeout(setDoc(roomRef, { state: roomState, updatedAt: serverTimestamp() }), "云端初始化超时");
        } else {
          roomState = safeState(snap.data().state);
        }
        syncAdminAccess();
        await migrateInlineImages();

        onSnapshot(roomRef, (s) => {
          if (!s.exists()) return;
          roomState = safeState(s.data().state);
          syncAdminAccess();
          syncSettingsControls();
          render();
        });

        syncTag.textContent = "实时中";
        connectStatus.textContent = "已连接 Firebase 实时同步，图片会保存到 Firestore 图片文档";
        syncSettingsControls();
        render();
      } catch (err) {
        lastPushError = err && err.message ? err.message : "实时连接失败";
        roomRef = null;
        db = null;
        syncTag.textContent = "本地模式";
        connectStatus.textContent = `实时连接失败：${lastPushError}。已先显示本地菜单，请稍后刷新重试。`;
        syncAdminAccess();
        syncSettingsControls();
        render();
      }
    }

    async function pushState() {
      lastPushError = "";
      if (!roomRef) return false;
      try {
        const latest = await firebaseWithTimeout(getDoc(roomRef), "云端图片保护读取超时", 8000);
        if (latest.exists()) preserveImageRefsFromCloud(safeState(latest.data().state));
      } catch (e) {
        console.warn("skip image reference preservation", e);
      }
      const inline = inlineImageStats();
      if (!inlineMigrationInProgress && db && (inline.dishes.length || inline.album.length)) {
        inlineMigrationInProgress = true;
        const migrated = await migrateInlineImages({ save: false });
        inlineMigrationInProgress = false;
        if (migrated === false) {
          console.warn("inline image migration failed; continuing with current state");
        }
      }
      const payloadBytes = statePayloadBytes(roomState);
      if (payloadBytes > FIRESTORE_WARN_PAYLOAD_BYTES) {
        console.warn(`保存内容约 ${formatBytes(payloadBytes)}，已接近 Firestore 单文档上限，仍将尝试写入`);
      }
      try {
        await setDoc(roomRef, { state: roomState, updatedAt: serverTimestamp() }, { merge: true });
        return true;
      } catch (e) {
        console.error(e);
        lastPushError = e && e.message ? e.message : "写入云端失败";
        return false;
      }
    }

    function wireCategoryRail() {
      categoryRail.innerHTML = "";
      categories.forEach((cat) => {
        const btn = document.createElement("button");
        btn.className = "category-btn";
        btn.textContent = cat;
        btn.onclick = () => {
          categoryRail.querySelectorAll(".category-btn").forEach((x) => x.classList.toggle("is-active", x === btn));
          const sec = document.getElementById(`section-${cat}`);
          if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
        };
        categoryRail.appendChild(btn);
      });
      categoryRail.onpointermove = (e) => {
        if (!(e.buttons & 1)) return;
        const element = document.elementFromPoint(e.clientX, e.clientY);
        if (element && element.classList.contains("category-btn")) element.click();
      };
    }

    function renderPickedPanel() {
      if (!ensureMember(false)) {
        pickedPanel.innerHTML = "<div class='muted'>请先填写姓名。</div>";
        updateOrderBar();
        return;
      }
      const selected = selectedDraftDishes();
      updateOrderBar();
      if (!selected.length) {
        pickedPanel.innerHTML = "<div class='muted'>你还没点菜。先挑几道想吃的，底部会自动汇总。</div>";
        return;
      }
      pickedPanel.innerHTML = `<div class="picked-list">${selected.map((x) => `
        <div class="picked-item">
          <strong>${escapeHtml(x.name)}</strong>
          <span class="muted">${x.tempNote ? `本次备注：${escapeHtml(x.tempNote)}` : escapeHtml(x.note || "没有备注")}</span>
        </div>
      `).join("")}</div>`;
    }

    async function togglePick(dishId, checked) {
      if (!ensureMember()) return;
      currentMemberOrder();
      draftOrder.picks[dishId] = checked;
      draftOrder.submittedAt = null;
      draftDirty = true;
      writeStoredDraft();
      renderPickedPanel();
    }

    async function saveTempNote(dishId, value) {
      if (!ensureMember()) return;
      currentMemberOrder();
      draftOrder.notes[dishId] = value;
      draftOrder.submittedAt = null;
      draftDirty = true;
      writeStoredDraft();
      renderPickedPanel();
    }

    function renderAdminDishList() {
      const box = document.getElementById("adminDishList");
      if (!isAdmin) return;
      box.innerHTML = "";
      roomState.dishes.forEach((d) => {
        const el = document.createElement("div");
        el.className = "dish";
        const imgSrc = imageSrc(d.img, d.name);
        el.innerHTML = `
          <img src="${imgSrc}" alt="${d.name}">
          <strong>${d.name}</strong>
          <div class="muted">${d.cat}${d.note ? ` | ${d.note}` : ""}</div>
          <div class="admin-dish-actions">
            <button class="alt" data-edit="${d.id}">编辑</button>
            <button class="warn" data-del="${d.id}">删除</button>
          </div>
        `;
        el.querySelector("[data-edit]").onclick = async () => {
          openEditModal(d.id);
        };
        protectImage(el.querySelector("img"), d.name);
        el.querySelector("[data-del]").onclick = async () => {
          if (!confirm(`确认删除 ${d.name} ?`)) return;
          roomState.dishes = roomState.dishes.filter((x) => x.id !== d.id);
          Object.values(roomState.orders).forEach((o) => {
            if (o.picks) delete o.picks[d.id];
            if (o.notes) delete o.notes[d.id];
          });
          await deleteDishImage(d.id);
          await pushState();
          render();
        };
        box.appendChild(el);
      });
    }

    function renderAlbum() {
      const items = sortedAlbum();
      albumGrid.innerHTML = "";
      if (!items.length) {
        albumGrid.innerHTML = "<div class='muted'>这里还在等第一顿被认真记下来的饭。</div>";
        return;
      }
      items.forEach((item) => {
        const btn = document.createElement("button");
        btn.className = "album-tile";
        const img = imageSrc(item.img, item.title || "料理");
        btn.innerHTML = `<img src="${img}" alt="${item.title || "料理相册"}"><span class="album-caption"><strong>${item.title || "一顿饭"}</strong><span>${item.date || "没有日期"}</span></span>`;
        protectImage(btn.querySelector("img"), item.title || "料理");
        btn.onclick = () => openAlbumDetail(item.id);
        albumGrid.appendChild(btn);
      });
    }

    function renderAdminAlbumList() {
      const box = document.getElementById("adminAlbumList");
      if (!box || !canEditAlbum()) return;
      const items = sortedAlbum();
      box.innerHTML = "";
      if (!items.length) {
        box.innerHTML = "<div class='muted'>还没有相册记录。</div>";
        return;
      }
      items.forEach((item) => {
        const el = document.createElement("div");
        el.className = "album-admin-item";
        const img = imageSrc(item.img, item.title || "料理");
        el.innerHTML = `
          <img src="${img}" alt="${item.title || "料理记录"}">
          <div class="album-admin-body">
            <strong>${item.title || "一顿饭"}</strong>
            <div class="muted">${item.date || "没有日期"}</div>
            <div class="muted">${item.text || ""}</div>
            <div class="album-admin-actions">
              <button class="alt" data-album-edit="${item.id}">编辑</button>
              <button class="warn" data-album-del="${item.id}">删除</button>
            </div>
          </div>
        `;
        protectImage(el.querySelector("img"), item.title || "料理");
        el.querySelector("[data-album-edit]").onclick = () => openAlbumEditor(item.id);
        el.querySelector("[data-album-del]").onclick = async () => {
          if (!confirm(`确认删除 ${item.title || "这条记录"} ?`)) return;
          roomState.album = (roomState.album || []).filter((x) => x.id !== item.id);
          await deleteAlbumImage(item.id);
          const ok = await pushState();
          if (!ok) return alert(`删除失败：${pushFailureText()}`);
          render();
        };
        box.appendChild(el);
      });
    }

    function openAlbumDetail(albumId) {
      const item = (roomState.album || []).find((x) => x.id === albumId);
      if (!item) return;
      document.getElementById("albumDetailTitle").textContent = item.title || "一顿饭";
      document.getElementById("albumDetailImg").src = imageSrc(item.img, item.title || "料理");
      protectImage(document.getElementById("albumDetailImg"), item.title || "料理");
      document.getElementById("albumDetailDate").textContent = item.date || "";
      document.getElementById("albumDetailText").textContent = item.text || "";
      document.getElementById("albumDetailMask").classList.remove("hide");
    }

    let editAlbumId = "";
    let editAlbumImgData = "";
    function openAlbumEditor(albumId) {
      const item = (roomState.album || []).find((x) => x.id === albumId);
      if (!item) return;
      editAlbumId = albumId;
      editAlbumImgData = item.img || "";
      document.getElementById("albumTitle").value = item.title || "";
      document.getElementById("albumDate").value = item.date || "";
      document.getElementById("albumText").value = item.text || "";
      document.getElementById("albumImg").value = "";
      document.getElementById("albumImg").dataset.loading = "";
      document.getElementById("albumImgStatus").textContent = item.img ? "保留当前图片；如需替换请选择新图片" : "";
      document.getElementById("saveAlbumBtn").textContent = "保存相册记录";
      document.getElementById("cancelAlbumEditBtn").classList.remove("hide");
    }

    function resetAlbumEditor() {
      editAlbumId = "";
      editAlbumImgData = "";
      ["albumTitle", "albumDate", "albumText"].forEach((id) => { document.getElementById(id).value = ""; });
      document.getElementById("albumDate").value = todayKey();
      const input = document.getElementById("albumImg");
      input.value = "";
      input.dataset.base64 = "";
      input.dataset.loading = "";
      document.getElementById("albumImgStatus").textContent = "";
      document.getElementById("saveAlbumBtn").disabled = false;
      document.getElementById("saveAlbumBtn").textContent = "添加相册记录";
      document.getElementById("cancelAlbumEditBtn").classList.add("hide");
    }

    let editDishId = "";
    let editDishImgData = "";
    function openEditModal(dishId) {
      const d = roomState.dishes.find((x) => x.id === dishId);
      if (!d) return;
      editDishId = dishId;
      editDishImgData = d.img || "";
      document.getElementById("editDishName").value = d.name;
      document.getElementById("editDishCat").value = d.cat;
      document.getElementById("editDishNote").value = d.note || "";
      document.getElementById("editDishPreview").src = imageSrc(d.img, d.name);
      protectImage(document.getElementById("editDishPreview"), d.name);
      const imgInput = document.getElementById("editDishImg");
      imgInput.value = "";
      imgInput.dataset.loading = "";
      document.getElementById("editDishImgStatus").textContent = "";
      document.getElementById("editModalMask").classList.remove("hide");
    }

    function render() {
      applyRoleUI();
      if (!isCelebrationMode()) {
        birthdayInline.classList.add("hide");
        birthdayInline.textContent = "";
      }
      const box = document.getElementById("dishList");
      const kw = document.getElementById("search").value.trim();
      const dishes = roomState.dishes || [];
      const current = currentMemberOrder();
      const mine = current.picks || {};
      const myNotes = current.notes || {};
      box.innerHTML = "";

      categories.forEach((cat) => {
        const list = dishes.filter((d) => d.cat === cat && d.name.includes(kw));
        if (!list.length) return;
        const sec = document.createElement("div");
        sec.className = "category-section";
        sec.id = `section-${cat}`;
        sec.innerHTML = `<h3 class="category-heading">${escapeHtml(cat)}</h3>`;
        list.forEach((d) => {
          const el = document.createElement("div");
          const imgSrc = imageSrc(d.img, d.name);
          const checked = !!mine[d.id];
          el.className = `dish${checked ? " is-selected" : ""}`;
          el.innerHTML = `
            <img src="${imgSrc}" alt="${escapeHtml(d.name)}">
            <div class="dish-main">
              <div class="dish-title-line">
                <strong>${escapeHtml(d.name)}</strong>
                <label class="pick-label"><input type="checkbox" ${checked ? "checked" : ""} ${member ? "" : "disabled"}/> ${checked ? "已加入" : "加入菜单"}</label>
              </div>
              <div class="muted dish-note">${d.note ? escapeHtml(d.note) : "这道菜还没有备注"}</div>
              <input class="note-input" placeholder="${member ? "本次备注（可选）" : "先写姓名再备注"}" value="${escapeHtml(myNotes[d.id] || "")}" ${member ? "" : "disabled"} />
            </div>
          `;
          protectImage(el.querySelector("img"), d.name);
          el.querySelector("input[type=checkbox]").onchange = (e) => {
            el.classList.toggle("is-selected", e.target.checked);
            el.querySelector(".pick-label").lastChild.textContent = e.target.checked ? " 已加入" : " 加入菜单";
            togglePick(d.id, e.target.checked);
          };
          el.querySelector(".note-input").oninput = (e) => saveTempNote(d.id, e.target.value.trim());
          sec.appendChild(el);
        });
        box.appendChild(sec);
      });
      renderSummary();
      renderAdminDishList();
      renderAlbum();
      renderAdminAlbumList();
      renderPickedPanel();
      if (!isAdmin) showBirthdayMoment();
    }

    function renderSummary() {
      const box = document.getElementById("summary");
      if (!isAdmin) { box.textContent = "仅管理员可看明细与统计。"; return; }
      const dishes = roomState.dishes || [];
      const count = {};
      const noteMap = {};
      let html = "<div>";
      Object.entries(roomState.orders || {}).forEach(([name, data]) => {
        const picks = Object.entries(data.picks || {}).filter(([, v]) => v);
        const items = picks.map(([id]) => {
          const dish = dishes.find((d) => d.id === id);
          if (!dish) return null;
          const tempNote = (data.notes && data.notes[id]) || "";
          if (tempNote) {
            if (!noteMap[id]) noteMap[id] = [];
            noteMap[id].push(`${escapeHtml(name)}：${escapeHtml(tempNote)}`);
          }
          return `${escapeHtml(dish.name)}${tempNote ? `（${escapeHtml(tempNote)}）` : ""}`;
        }).filter(Boolean);
        const status = data.submittedAt ? "<span class='pill'>已提交</span>" : "<span class='pill'>未提交</span>";
        html += `<div class="summary-person"><strong>${escapeHtml(name)}</strong> ${status}<div class="muted">${items.join("、") || "未点菜"}</div></div>`;
        picks.forEach(([id]) => { count[id] = (count[id] || 0) + 1; });
      });
      html += "<div class='summary-total'><strong>总计</strong><div class='muted'>";
      Object.entries(count).forEach(([id, n]) => {
        const d = dishes.find((x) => x.id === id);
        if (d) html += `${escapeHtml(d.name)} x ${n}${noteMap[id] && noteMap[id].length ? `<br/>备注：${noteMap[id].join("；")}` : ""}<br/>`;
      });
      html += Object.keys(count).length ? "</div></div>" : "还没有已选菜品</div></div>";
      html += "</div>";
      box.innerHTML = html;
    }

    function buildSummaryHtml() {
      function shortenNote(text) {
        const raw = String(text || "").trim();
        if (!raw) return "";
        if (/\s/.test(raw)) {
          const words = raw.split(/\s+/);
          return words.length > 20 ? `${words.slice(0, 20).join(" ")} 略` : raw;
        }
        return raw.length > 20 ? `${raw.slice(0, 20)}略` : raw;
      }
      const dishes = roomState.dishes || [];
      const count = {};
      const noteMap = {};
      Object.entries(roomState.orders || {}).forEach(([name, data]) => {
        Object.entries(data.picks || {}).forEach(([id, v]) => {
          if (!v) return;
          count[id] = (count[id] || 0) + 1;
          const t = (data.notes && data.notes[id]) || "";
          if (t) {
            if (!noteMap[id]) noteMap[id] = [];
            noteMap[id].push(`${name}:${shortenNote(t)}`);
          }
        });
      });
      let rows = "";
      Object.entries(count).forEach(([id, n]) => {
        const d = dishes.find((x) => x.id === id);
        if (!d) return;
        rows += `<tr><td>${d.name}</td><td>${d.cat}</td><td>${n}</td><td>${shortenNote(d.note || "")}</td><td>${(noteMap[id] || []).join("；")}</td></tr>`;
      });
      return `<!doctype html><html><head><meta charset="UTF-8"><title>点菜单汇总</title><style>body{font-family:serif;background:#f7f2e8;color:#2b2118;padding:24px}h1{color:#8b6a3e;margin-bottom:12px}table{width:100%;border-collapse:collapse;background:#fffdf8}th,td{border:1px solid #dcc8ab;padding:10px;text-align:left}th{background:#f0e1ca}tr:nth-child(even){background:#fcf7ef}</style></head><body><h1>聚会点菜单汇总</h1><table><tr><th>菜名</th><th>分类</th><th>数量</th><th>菜品备注</th><th>用户备注</th></tr>${rows}</table></body></html>`;
    }

    function fileToDataURL(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    document.getElementById("connectBtn").onclick = connectFirebase;
    document.getElementById("saveMember").onclick = async () => {
      member = memberInput.value.trim();
      if (!member) {
        memberInput.focus();
        alert("姓名为必填项");
        return;
      }
      memberInput.value = member;
      setStore("member-name", member);
      ensureMember(false);
      syncDraftFromCloud({ force: true });
      memberStatus.textContent = `当前昵称：${member}`;
      render();
      showBirthdayMoment();
    };
    document.getElementById("submitOrderBtn").onclick = async () => {
      if (!ensureMember()) return;
      const selected = selectedDraftDishes();
      if (!selected.length) return alert("你还没有选择菜品");
      if (!roomRef) return alert("实时同步还没就绪，点菜单草稿已经留在本机；连接云端后再提交。");
      const draftToSubmit = cloneOrder(currentMemberOrder());
      const latest = await getDoc(roomRef);
      if (latest.exists()) roomState = safeState(latest.data().state);
      ensureMember(false);
      if (roomState.settings.allowSubmit === false) {
        alert("管理员已暂时关闭提交，请稍后再试");
        render();
        return;
      }
      roomState.orders[member] = {
        picks: draftToSubmit.picks,
        notes: draftToSubmit.notes,
        submittedAt: new Date().toISOString()
      };
      const btn = document.getElementById("submitOrderBtn");
      const oldText = btn.textContent;
      btn.textContent = "提交中...";
      const ok = await pushState();
      btn.textContent = oldText;
      if (ok) {
        draftOrder = cloneOrder(roomState.orders[member]);
        draftDirty = false;
        writeStoredDraft();
        alert("点菜单已提交");
        render();
      } else {
        alert(`提交失败：${pushFailureText()}`);
      }
    };
    document.getElementById("pickedBtn").onclick = () => {
      pickedPanel.classList.toggle("hide");
      renderPickedPanel();
    };
    document.getElementById("albumJumpBtn").onclick = () => {
      albumPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    document.getElementById("closeAlbumDetailBtn").onclick = () => {
      document.getElementById("albumDetailMask").classList.add("hide");
    };
    document.getElementById("cancelAlbumEditBtn").onclick = resetAlbumEditor;
    document.getElementById("search").addEventListener("input", render);
    document.getElementById("dishImg").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const input = document.getElementById("dishImg");
      const status = document.getElementById("dishImgStatus");
      const btn = document.getElementById("addDish");
      const token = makeId();
      input.dataset.token = token;
      input.dataset.base64 = "";
      input.dataset.loading = "1";
      status.textContent = "图片压缩中...";
      btn.disabled = true;
      try {
        const dataUrl = await compressImageToDataURL(f);
        if (input.dataset.token !== token) return;
        input.dataset.base64 = dataUrl;
        status.textContent = `图片已压缩，约 ${formatBytes(dataUrlBytes(dataUrl))}`;
      } catch (err) {
        if (input.dataset.token !== token) return;
        input.value = "";
        status.textContent = err && err.message ? err.message : "图片处理失败，请换一张图片";
        alert(status.textContent);
      } finally {
        if (input.dataset.token === token) {
          input.dataset.loading = "";
          btn.disabled = false;
        }
      }
    });
    document.getElementById("albumImg").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const input = document.getElementById("albumImg");
      const status = document.getElementById("albumImgStatus");
      const btn = document.getElementById("saveAlbumBtn");
      const token = makeId();
      input.dataset.token = token;
      input.dataset.base64 = "";
      input.dataset.loading = "1";
      status.textContent = "图片压缩中...";
      btn.disabled = true;
      try {
        const dataUrl = await compressImageToDataURL(f);
        if (input.dataset.token !== token) return;
        input.dataset.base64 = dataUrl;
        editAlbumImgData = dataUrl;
        status.textContent = `图片已压缩，约 ${formatBytes(dataUrlBytes(dataUrl))}`;
      } catch (err) {
        if (input.dataset.token !== token) return;
        input.value = "";
        status.textContent = err && err.message ? err.message : "图片处理失败，请换一张图片";
        alert(status.textContent);
      } finally {
        if (input.dataset.token === token) {
          input.dataset.loading = "";
          btn.disabled = false;
        }
      }
    });
    document.getElementById("saveAlbumBtn").onclick = async () => {
      if (!canEditAlbum()) return alert("当前页面不能编辑相册，请使用管理员链接或生日专属链接");
      const title = document.getElementById("albumTitle").value.trim();
      const date = document.getElementById("albumDate").value;
      const text = document.getElementById("albumText").value.trim();
      const imgInput = document.getElementById("albumImg");
      if (imgInput.dataset.loading === "1") return alert("图片仍在压缩，请稍后再保存");
      if (!title) return alert("请输入相册标题");
      if (!date) return alert("请选择日期");
      const oldItem = (roomState.album || []).find((x) => x.id === editAlbumId);
      const albumId = editAlbumId || makeId();
      let img = editAlbumImgData || (oldItem && oldItem.img) || "";
      if (!img) return alert("请选择一张照片");
      const btn = document.getElementById("saveAlbumBtn");
      const status = document.getElementById("albumImgStatus");
      if (isDataUrl(img)) {
        try {
          btn.disabled = true;
          status.textContent = "图片上传中...";
          img = await uploadAlbumImage(albumId, img);
          status.textContent = imageSaveStatusText(img, "图片已上传到相册文件夹");
        } catch (err) {
          btn.disabled = false;
          const msg = err && err.message ? err.message : "图片上传失败";
          return alert(`保存失败：${msg}`);
        }
      }
      const nextItem = { id: albumId, title, date, text, img, createdAt: (oldItem && oldItem.createdAt) || new Date().toISOString() };
      const oldAlbum = [...(roomState.album || [])];
      if (oldItem) {
        roomState.album = oldAlbum.map((x) => x.id === albumId ? nextItem : x);
      } else {
        roomState.album = [nextItem, ...oldAlbum];
      }
      const ok = await pushState();
      if (!ok) {
        roomState.album = oldAlbum;
        if (!oldItem) await deleteAlbumImage(albumId);
        btn.disabled = false;
        return alert(`保存失败：${pushFailureText()}`);
      }
      btn.disabled = false;
      resetAlbumEditor();
      render();
      alert("相册记录已保存");
    };
    document.getElementById("addDish").onclick = async () => {
      const name = document.getElementById("dishName").value.trim();
      const cat = document.getElementById("dishCat").value;
      const note = document.getElementById("dishNote").value.trim();
      const imgInput = document.getElementById("dishImg");
      if (imgInput.dataset.loading === "1") return alert("图片仍在压缩，请稍后再添加");
      let img = imgInput.dataset.base64 || "";
      if (!name) return alert("请输入菜名");
      const dishId = makeId();
      const status = document.getElementById("dishImgStatus");
      const btn = document.getElementById("addDish");
      if (img) {
        try {
          btn.disabled = true;
          status.textContent = "图片上传中...";
          img = await uploadDishImage(dishId, img);
          status.textContent = imageSaveStatusText(img, "图片已上传到云端文件夹");
        } catch (err) {
          btn.disabled = false;
          const msg = err && err.message ? err.message : "图片上传失败";
          return alert(`添加失败：${msg}`);
        }
      }
      const dish = { id: dishId, name, cat, note, img };
      roomState.dishes.unshift(dish);
      const ok = await pushState();
      if (!ok) {
        roomState.dishes = roomState.dishes.filter((x) => x.id !== dish.id);
        await deleteDishImage(dish.id);
        btn.disabled = false;
        return alert(`添加失败：${pushFailureText()}`);
      }
      ["dishName", "dishNote"].forEach((id) => { document.getElementById(id).value = ""; });
      imgInput.value = "";
      imgInput.dataset.base64 = "";
      document.getElementById("dishImgStatus").textContent = "";
      btn.disabled = false;
      render();
    };
    document.getElementById("shareBtn").onclick = async () => {
      const base = `${location.origin}${location.pathname}`;
      const q = new URLSearchParams(currentFirebaseParams());
      await navigator.clipboard.writeText(`${base}?${q.toString()}`);
      alert("成员链接已复制");
    };
    document.getElementById("adminEntryBtn").onclick = () => {
      const entered = prompt("请输入管理员口令");
      if (!entered) return;
      const secret = entered.trim();
      if (!isValidAdminSecret(secret)) {
        alert("口令错误");
        return;
      }
      const base = `${location.origin}${location.pathname}`;
      const q = new URLSearchParams({ admin: "1", key: secret, ...currentFirebaseParams() });
      location.href = `${base}?${q.toString()}`;
    };
    document.getElementById("shareAdminBtn").onclick = async () => {
      const base = `${location.origin}${location.pathname}`;
      const q = new URLSearchParams({ admin: "1", key: getCloudAdminSecret(), ...currentFirebaseParams() });
      await navigator.clipboard.writeText(`${base}?${q.toString()}`);
      alert("管理员链接已复制");
    };
    document.getElementById("shareCelebrationBtn").onclick = async () => {
      const base = `${location.origin}${location.pathname}`;
      const q = new URLSearchParams({ celebrate: "1", key: getCloudAdminSecret(), ...currentFirebaseParams() });
      await navigator.clipboard.writeText(`${base}?${q.toString()}`);
      alert("生日专属链接已复制");
    };
    document.getElementById("pdfBtn").onclick = () => {
      if (!isAdmin) return alert("仅管理员可导出");
      const win = window.open("", "_blank");
      win.document.write(buildSummaryHtml());
      win.document.close();
      win.focus();
      win.print();
    };
    document.getElementById("resetOrdersBtn").onclick = async () => {
      if (!confirm("确认重置全部用户点菜清单吗？此操作不可撤销。")) return;
      roomState.orders = {};
      await pushState();
      render();
      alert("已重置点菜清单");
    };
    document.getElementById("cancelEditBtn").onclick = () => {
      document.getElementById("editModalMask").classList.add("hide");
    };
    document.getElementById("editDishImg").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const input = document.getElementById("editDishImg");
      const status = document.getElementById("editDishImgStatus");
      const btn = document.getElementById("saveEditBtn");
      const token = makeId();
      input.dataset.token = token;
      input.dataset.loading = "1";
      status.textContent = "图片压缩中...";
      btn.disabled = true;
      try {
        const dataUrl = await compressImageToDataURL(f);
        if (input.dataset.token !== token) return;
        editDishImgData = dataUrl;
        document.getElementById("editDishPreview").src = editDishImgData;
        status.textContent = `图片已压缩，约 ${formatBytes(dataUrlBytes(dataUrl))}`;
      } catch (err) {
        if (input.dataset.token !== token) return;
        input.value = "";
        status.textContent = err && err.message ? err.message : "图片处理失败，请换一张图片";
        alert(status.textContent);
      } finally {
        if (input.dataset.token === token) {
          input.dataset.loading = "";
          btn.disabled = false;
        }
      }
    });
    document.getElementById("saveEditBtn").onclick = async () => {
      const d = roomState.dishes.find((x) => x.id === editDishId);
      if (!d) return;
      if (document.getElementById("editDishImg").dataset.loading === "1") return alert("图片仍在压缩，请稍后再保存");
      const name = document.getElementById("editDishName").value.trim();
      const cat = document.getElementById("editDishCat").value;
      const note = document.getElementById("editDishNote").value.trim();
      if (!name) return alert("菜名不能为空");
      const oldDish = { name: d.name, cat: d.cat, note: d.note || "", img: d.img || "" };
      let nextImg = editDishImgData || d.img || "";
      const status = document.getElementById("editDishImgStatus");
      const btn = document.getElementById("saveEditBtn");
      if (isDataUrl(nextImg)) {
        try {
          btn.disabled = true;
          status.textContent = "图片上传中...";
          nextImg = await uploadDishImage(d.id, nextImg);
          status.textContent = imageSaveStatusText(nextImg, "图片已上传到云端文件夹");
        } catch (err) {
          btn.disabled = false;
          const msg = err && err.message ? err.message : "图片上传失败";
          return alert(`保存失败：${msg}`);
        }
      }
      d.name = name;
      d.cat = categories.includes(cat) ? cat : d.cat;
      d.note = note;
      d.img = nextImg;
      const ok = await pushState();
      if (!ok) {
        d.name = oldDish.name;
        d.cat = oldDish.cat;
        d.note = oldDish.note;
        d.img = oldDish.img;
        btn.disabled = false;
        alert(`保存失败：${pushFailureText()}`);
        return;
      }
      btn.disabled = false;
      document.getElementById("editModalMask").classList.add("hide");
      render();
      alert("编辑完成，已退出编辑页面");
    };

    document.getElementById("saveAdminSecretBtn").onclick = () => {
      const v = document.getElementById("adminSecretInput").value.trim();
      if (!v) return alert("管理员口令不能为空");
      roomState.settings.adminSecret = v;
      pushState().then((ok) => {
        if (!ok) return alert(`管理员口令保存失败：${pushFailureText()}`);
        alert("管理员口令已保存到云端");
      });
    };
    document.getElementById("saveCelebrationBtn").onclick = async () => {
      const selectedMode = document.querySelector("input[name=appMode]:checked").value;
      const message = document.getElementById("birthdayMessageInput").value.trim() || DEFAULT_BIRTHDAY_MESSAGE;
      roomState.settings.mode = selectedMode === CELEBRATION_MODE ? CELEBRATION_MODE : NORMAL_MODE;
      roomState.settings.birthdayMessage = message;
      const ok = await pushState();
      if (!ok) return alert(`生日设置保存失败：${pushFailureText()}`);
      syncSettingsControls();
      render();
      alert("生日设置已保存");
    };
    document.getElementById("allowSubmitToggle").onchange = async (e) => {
      roomState.settings.allowSubmit = !!e.target.checked;
      const ok = await pushState();
      if (!ok) alert(`保存提交开关失败：${pushFailureText()}`);
    };

    wireCategoryRail();
    applyRoleUI();
    syncSettingsControls();
    document.getElementById("albumDate").value = todayKey();
    if (cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId) {
      syncTag.textContent = "连接中";
      if (!adminModeRequested && !celebrationPageRequested) render();
      connectFirebase();
    } else {
      syncTag.textContent = "本地模式";
      render();
    }

    async function compressImageToDataURL(file, maxSide = 900, quality = 0.76, maxImageBytes = MAX_IMAGE_BYTES) {
      const raw = await fileToDataURL(file);
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas");
          const ctx = c.getContext("2d");
          let side = maxSide;
          let q = quality;
          let best = "";

          for (let i = 0; i < 8; i += 1) {
            const ratio = Math.min(1, side / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * ratio));
            const h = Math.max(1, Math.round(img.height * ratio));
            c.width = w;
            c.height = h;
            ctx.drawImage(img, 0, 0, w, h);
            best = c.toDataURL("image/jpeg", q);
            if (dataUrlBytes(best) <= maxImageBytes) {
              resolve(best);
              return;
            }
            side = Math.max(360, Math.round(side * 0.78));
            q = Math.max(0.48, q - 0.08);
          }

          reject(new Error(`图片压缩后仍有 ${formatBytes(dataUrlBytes(best))}，请换一张更小的图片`));
        };
        img.onerror = () => {
          if (dataUrlBytes(raw) <= maxImageBytes) {
            resolve(raw);
          } else {
            reject(new Error("图片格式无法压缩，请换一张更小的图片"));
          }
        };
        img.src = raw;
      });
    }
