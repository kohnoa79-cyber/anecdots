
import anecdoteGroups from "./assets/jokes.js"

    const GROUP_META = {
      all: { label: "🎲 Усі", short: "🎲 УСІ" },
      classic: { label: "😂 Класика", short: "😂 КЛАСИКА" },
      dark: { label: "🖤 Чорний гумор", short: "🖤 ЧОРНИЙ ГУМОР" },
      dialogues: { label: "💬 Діалоги", short: "💬 ДІАЛОГИ" },
      family: { label: "🏠 Сім'я й сусіди", short: "🏠 СІМ'Я Й СУСІДИ" },
      crime: { label: "⚖️ Менти й суди", short: "⚖️ МЕНТИ Й СУДИ" },
      work: { label: "🪖 Робота й життя", short: "🪖 РОБОТА Й ЖИТТЯ" }
    };

    const BUILTIN_JOKES = [];
    let counter = 1;
    Object.entries(anecdoteGroups).forEach(([cat, list]) => {
      list.forEach(text => {
        BUILTIN_JOKES.push({
          id: counter++,
          text: text.trim(),
          cat,
          source: "offline"
        });
      });
    });

    const ONOMATOPOEIAS = ["ХА-ХА!", "БУМ!", "ЛОЛ!", "БАЦ!", "ТОП!", "ОПА!"];

    const memoryFallback = {};
    const safeStorage = {
      get(key, defaultVal) {
        try {
          const raw = localStorage.getItem(key);
          return raw !== null ? JSON.parse(raw) : defaultVal;
        } catch (e) {
          return key in memoryFallback ? memoryFallback[key] : defaultVal;
        }
      },
      set(key, val) {
        memoryFallback[key] = val;
        try {
          localStorage.setItem(key, JSON.stringify(val));
        } catch (e) {}
      }
    };

    let state = {
      category: "all",
      noRepeatCycle: true,
      currentJoke: null,
      favorites: safeStorage.get("comic_jokes_favs", []),
      customJokes: safeStorage.get("comic_jokes_custom", []),
      lastIndex: -1,
      queues: {}
    };

    const jokeDisplay = document.getElementById("jokeDisplay");
    const sourcePill = document.getElementById("sourcePill");
    const catPill = document.getElementById("catPill");
    const onomatopoeiaBadge = document.getElementById("onomatopoeiaBadge");
    const generateBtn = document.getElementById("generateBtn");
    const cycleToggleBtn = document.getElementById("cycleToggleBtn");
    const copyBtn = document.getElementById("copyBtn");
    const favBtn = document.getElementById("favBtn");
    const favCount = document.getElementById("favCount");
    const customCount = document.getElementById("customCount");
    const dbStatsTag = document.getElementById("dbStatsTag");
    const toastEl = document.getElementById("toast");

    function showToast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add("show");
      clearTimeout(showToast._timer);
      showToast._timer = setTimeout(() => toastEl.classList.remove("show"), 2200);
    }

    function updateBadges() {
      favCount.textContent = state.favorites.length;
      customCount.textContent = state.customJokes.length;
      const total = BUILTIN_JOKES.length + state.customJokes.length;
      dbStatsTag.textContent = `${total} АНЕКДОТІВ • 6 ПІДГРУП`;
    }

    function getPoolForCategory(cat) {
      const customTagged = state.customJokes.map((j, idx) => ({
        ...j,
        id: `свій-${idx + 1}`,
        source: "custom"
      }));
      let pool = [...customTagged, ...BUILTIN_JOKES];
      if (cat !== "all") {
        pool = pool.filter(j => j.cat === cat);
      }
      return pool;
    }

    function shuffleArray(arr) {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    function resetQueueForCategory(cat) {
      const pool = getPoolForCategory(cat);
      let shuffled = shuffleArray(pool);
      if (shuffled.length > 1 && state.currentJoke && shuffled[shuffled.length - 1].text === state.currentJoke.text) {
        [shuffled[0], shuffled[shuffled.length - 1]] = [shuffled[shuffled.length - 1], shuffled[0]];
      }
      state.queues[cat] = shuffled;
    }

    function renderJoke(jokeObj) {
      state.currentJoke = jokeObj;
      jokeDisplay.classList.remove("pop-anim");
      void jokeDisplay.offsetWidth;
      jokeDisplay.textContent = jokeObj.text;
      jokeDisplay.classList.add("pop-anim");

      const totalCount = BUILTIN_JOKES.length + state.customJokes.length;
      sourcePill.className = "source-pill";
      if (jokeObj.source === "custom") {
        sourcePill.textContent = "⭐ ТВІЙ";
        sourcePill.classList.add("custom");
      } else {
        sourcePill.textContent = `⚡ БАЗА • #${jokeObj.id}/${totalCount}`;
      }

      catPill.className = "source-pill";
      if (jokeObj.cat === "dark") {
        catPill.classList.add("dark-tag");
      } else {
        catPill.style.background = "#FFF";
      }
      catPill.textContent = (GROUP_META[jokeObj.cat] && GROUP_META[jokeObj.cat].short) || GROUP_META.all.short;

      const randomWord = ONOMATOPOEIAS[Math.floor(Math.random() * ONOMATOPOEIAS.length)];
      const randomDeg = (Math.random() * 12 - 6).toFixed(1);
      onomatopoeiaBadge.textContent = randomWord;
      onomatopoeiaBadge.style.transform = `rotate(${randomDeg}deg)`;

      const isLiked = state.favorites.some(f => f.text === jokeObj.text);
      favBtn.classList.toggle("liked", isLiked);
      favBtn.textContent = isLiked ? "❤️ В обраному" : "🤍 В обране";
    }

    function getNextJoke(notifyCycleReset = false) {
      const cat = state.category;
      const pool = getPoolForCategory(cat);
      if (pool.length === 0) return { text: "Поки порожньо.", cat, source: "offline", id: 0 };

      if (!state.noRepeatCycle) {
        if (pool.length === 1) return pool[0];
        let idx;
        do {
          idx = Math.floor(Math.random() * pool.length);
        } while (idx === state.lastIndex && pool.length > 1);
        state.lastIndex = idx;
        return pool[idx];
      }

      if (!state.queues[cat] || state.queues[cat].length === 0) {
        const hadPreviousCycle = Array.isArray(state.queues[cat]);
        resetQueueForCategory(cat);
        if (hadPreviousCycle && notifyCycleReset && pool.length > 1) {
          showToast("Коло пройдено — перемішали заново!");
        }
      }

      return state.queues[cat].pop();
    }

    generateBtn.addEventListener("click", () => {
      renderJoke(getNextJoke(true));
    });

    cycleToggleBtn.addEventListener("click", () => {
      state.noRepeatCycle = !state.noRepeatCycle;
      cycleToggleBtn.classList.toggle("active", state.noRepeatCycle);
      cycleToggleBtn.textContent = state.noRepeatCycle ? "🔁 Без повторів: УВІМК" : "🎲 Випадково: ВИМК";
      if (state.noRepeatCycle) {
        resetQueueForCategory(state.category);
      }
      showToast(state.noRepeatCycle ? "Режим без повторів увімкнено" : "Повністю випадковий вибір");
    });

    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");

        const target = btn.dataset.tab;
        document.getElementById("tab-generator").classList.toggle("hidden", target !== "generator");
        document.getElementById("tab-favorites").classList.toggle("hidden", target !== "favorites");
        document.getElementById("tab-custom").classList.toggle("hidden", target !== "custom");

        if (target === "favorites") renderFavoritesList();
        if (target === "custom") renderCustomList();
      });
    });

    document.querySelectorAll(".cat-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        document.querySelectorAll(".cat-chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        state.category = chip.dataset.cat;
        if (state.noRepeatCycle) {
          resetQueueForCategory(state.category);
        }
        renderJoke(getNextJoke(false));
      });
    });

    copyBtn.addEventListener("click", async () => {
      const text = jokeDisplay.textContent.trim();
      try {
        await navigator.clipboard.writeText(text);
        showToast("Скопійовано! 📋");
      } catch (e) {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast("Скопійовано! 📋");
      }
    });

    favBtn.addEventListener("click", () => {
      if (!state.currentJoke) return;
      const idx = state.favorites.findIndex(f => f.text === state.currentJoke.text);
      if (idx >= 0) {
        state.favorites.splice(idx, 1);
        showToast("Прибрано з обраного");
      } else {
        state.favorites.unshift({ ...state.currentJoke });
        showToast("Додано в обране! ❤️");
      }
      safeStorage.set("comic_jokes_favs", state.favorites);
      updateBadges();
      renderJoke(state.currentJoke);
    });

    function renderFavoritesList() {
      const container = document.getElementById("favoritesList");
      if (state.favorites.length === 0) {
        container.innerHTML = `<div class="empty-state">Поки порожньо. Тисни «🤍 В обране» під вдалими анекдотами.</div>`;
        return;
      }
      container.innerHTML = "";
      state.favorites.forEach((item, index) => {
        const div = document.createElement("div");
        div.className = "list-item";
        div.innerHTML = `
          <div class="list-item-text"></div>
          <div class="list-item-footer">
            <span class="source-pill">${(GROUP_META[item.cat] && GROUP_META[item.cat].label) || "😂 АНЕКДОТ"}</span>
            <div style="display:flex; gap:6px;">
              <button class="mini-btn copy-fav">📋</button>
              <button class="mini-btn danger del-fav">🗑️</button>
            </div>
          </div>
        `;
        div.querySelector(".list-item-text").textContent = item.text;
        div.querySelector(".copy-fav").addEventListener("click", () => {
          navigator.clipboard?.writeText(item.text);
          showToast("Скопійовано! 📋");
        });
        div.querySelector(".del-fav").addEventListener("click", () => {
          state.favorites.splice(index, 1);
          safeStorage.set("comic_jokes_favs", state.favorites);
          updateBadges();
          renderFavoritesList();
        });
        container.appendChild(div);
      });
    }

    document.getElementById("saveCustomBtn").addEventListener("click", () => {
      const input = document.getElementById("customJokeInput");
      const cat = document.getElementById("customCatSelect").value;
      const text = input.value.trim();

      if (!text) {
        showToast("Напиши текст анекдоту!");
        input.focus();
        return;
      }

      const newJoke = { text, cat, source: "custom" };
      state.customJokes.unshift(newJoke);
      safeStorage.set("comic_jokes_custom", state.customJokes);
      delete state.queues[cat];
      delete state.queues["all"];
      input.value = "";
      updateBadges();
      renderCustomList();
      showToast("Додано! 🎉");
    });

    function renderCustomList() {
      const container = document.getElementById("customList");
      if (state.customJokes.length === 0) {
        container.innerHTML = `<div class="empty-state">Своїх анекдотів поки немає.</div>`;
        return;
      }
      container.innerHTML = "";
      state.customJokes.forEach((item, index) => {
        const div = document.createElement("div");
        div.className = "list-item";
        div.innerHTML = `
          <div class="list-item-text"></div>
          <div class="list-item-footer">
            <span class="source-pill custom">${(GROUP_META[item.cat] && GROUP_META[item.cat].label) || "⭐ СВІЙ"}</span>
            <div style="display:flex; gap:6px;">
              <button class="mini-btn show-now">👁️ Показати</button>
              <button class="mini-btn danger del-custom">🗑️</button>
            </div>
          </div>
        `;
        div.querySelector(".list-item-text").textContent = item.text;
        div.querySelector(".show-now").addEventListener("click", () => {
          document.querySelector('.tab-btn[data-tab="generator"]').click();
          renderJoke({ ...item, id: `свій-${index + 1}`, source: "custom" });
        });
        div.querySelector(".del-custom").addEventListener("click", () => {
          state.customJokes.splice(index, 1);
          safeStorage.set("comic_jokes_custom", state.customJokes);
          state.queues = {};
          updateBadges();
          renderCustomList();
        });
        container.appendChild(div);
      });
    }

    updateBadges();
    renderJoke(getNextJoke(false));
