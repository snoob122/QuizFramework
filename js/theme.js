/**
 * Extensible Theme Manager for QuizFramework
 * Follows Modern Web Guidance best practices:
 * - Supports 3-state preference model: System ("light dark"), Light ("light"), Dark ("dark")
 * - Smart 2-state header toggle reverts to System when matching OS preference
 * - Never retroactively deletes explicit overrides when OS preference changes
 * - Syncs across browser tabs via StorageEvent
 * - Extensible Theme Variants registry via [data-theme-variant] & QuizTheme API
 */

(function () {
  const STORAGE_KEY = "color-scheme";
  const VARIANT_STORAGE_KEY = "color-scheme-variant";

  const variants = new Map([
    ["default", { id: "default", label: "Atelier Default", modes: ["light", "dark"] }],
    ["sepia", { id: "sepia", label: "Archival Sepia", modes: ["light"] }],
    ["midnight", { id: "midnight", label: "Midnight Ink", modes: ["dark"] }]
  ]);

  const listeners = new Set();

  function getSystemPreference() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function getStoredScheme() {
    try {
      const val = localStorage.getItem(STORAGE_KEY);
      return val === "light" || val === "dark" ? val : null;
    } catch (e) {
      return null;
    }
  }

  function getStoredVariant() {
    try {
      return localStorage.getItem(VARIANT_STORAGE_KEY) || "default";
    } catch (e) {
      return "default";
    }
  }

  function applyVariant(variantId, persist = true) {
    const root = document.documentElement;
    const id = variantId && variantId !== "default" ? String(variantId) : "default";

    if (id === "default") {
      root.removeAttribute("data-theme-variant");
    } else {
      root.setAttribute("data-theme-variant", id);
    }

    if (persist) {
      try {
        if (id === "default") {
          localStorage.removeItem(VARIANT_STORAGE_KEY);
        } else {
          localStorage.setItem(VARIANT_STORAGE_KEY, id);
        }
      } catch (e) {}
    }

    notifyChange();
  }

  function applyScheme(scheme, persist = true) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const root = document.documentElement;
    const normalized = scheme === "light" || scheme === "dark" ? scheme : null;
    const resolvedScheme = normalized || getSystemPreference();

    if (meta) {
      meta.content = normalized || "light dark";
    }
    root.setAttribute("data-theme", resolvedScheme);

    if (persist) {
      try {
        if (normalized) {
          localStorage.setItem(STORAGE_KEY, normalized);
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      } catch (e) {
        console.warn("Could not save theme preference to localStorage", e);
      }
    }

    updateThemeControls(normalized, resolvedScheme);
    notifyChange(normalized, resolvedScheme);
  }

  function notifyChange(explicitScheme = getStoredScheme(), resolvedScheme = null) {
    const detail = {
      preference: explicitScheme || "system",
      resolved: resolvedScheme || explicitScheme || getSystemPreference(),
      variant: getStoredVariant()
    };

    listeners.forEach((fn) => {
      try {
        fn(detail);
      } catch (e) {
        console.warn("Theme listener error:", e);
      }
    });

    if (typeof CustomEvent === "function") {
      document.dispatchEvent(new CustomEvent("quizthemechange", { detail }));
    }
  }

  function updateThemeControls(explicitScheme, resolvedScheme) {
    const isVi = document.documentElement.lang === "vi";
    const btn = document.getElementById("themeToggleBtn");
    const settingsBtn = document.getElementById("settingsThemeBtn");

    if (btn) {
      if (resolvedScheme === "dark") {
        btn.innerHTML = `
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
          </svg>
        `;
        btn.setAttribute(
          "title",
          isVi ? "Chế độ Tối (Nhấp để chuyển sang Sáng)" : "Dark Mode (Switch to Light)"
        );
        btn.setAttribute(
          "aria-label",
          isVi ? "Đang dùng chế độ Tối. Chuyển sang chế độ Sáng." : "Current theme: Dark. Switch to Light mode."
        );
      } else {
        btn.innerHTML = `
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4.5"></circle>
            <line x1="12" y1="2" x2="12" y2="4"></line>
            <line x1="12" y1="20" x2="12" y2="22"></line>
            <line x1="4.93" y1="4.93" x2="6.34" y2="6.34"></line>
            <line x1="17.66" y1="17.66" x2="19.07" y2="19.07"></line>
            <line x1="2" y1="12" x2="4" y2="12"></line>
            <line x1="20" y1="12" x2="22" y2="12"></line>
            <line x1="4.93" y1="19.07" x2="6.34" y2="17.66"></line>
            <line x1="17.66" y1="6.34" x2="19.07" y2="4.93"></line>
          </svg>
        `;
        btn.setAttribute(
          "title",
          isVi ? "Chế độ Sáng (Nhấp để chuyển sang Tối)" : "Light Mode (Switch to Dark)"
        );
        btn.setAttribute(
          "aria-label",
          isVi ? "Đang dùng chế độ Sáng. Chuyển sang chế độ Tối." : "Current theme: Light. Switch to Dark mode."
        );
      }
    }

    // Backward-compatible legacy button if present
    if (settingsBtn) {
      settingsBtn.innerHTML =
        resolvedScheme === "dark"
          ? `<span>${isVi ? "Chế độ Tối (Đổi)" : "Dark Mode (Switch)"}</span>`
          : `<span>${isVi ? "Chế độ Sáng (Đổi)" : "Light Mode (Switch)"}</span>`;
    }

    // Update 3-state segmented control in Settings modal
    const activePref = explicitScheme || "system";
    document.querySelectorAll("[data-theme-option]").forEach((optBtn) => {
      const val = optBtn.getAttribute("data-theme-option");
      const isActive = val === activePref;
      optBtn.classList.toggle("active", isActive);
      optBtn.setAttribute("aria-pressed", String(isActive));
    });

    const systemHint = document.getElementById("themeSystemHint");
    if (systemHint) {
      const sysPref = getSystemPreference();
      if (activePref === "system") {
        systemHint.textContent = isVi
          ? `Theo hệ thống · Hiện tại: ${sysPref === "dark" ? "Tối" : "Sáng"}`
          : `Following system · Currently ${sysPref === "dark" ? "Dark" : "Light"}`;
      } else {
        systemHint.textContent = isVi
          ? `Đã ghim thủ công · Hệ thống: ${sysPref === "dark" ? "Tối" : "Sáng"}`
          : `Pinned manually · System is ${sysPref === "dark" ? "Dark" : "Light"}`;
      }
    }
  }

  /**
   * Smart 2-state toggle per Modern Web Guidance:
   * - Target = opposite of currently rendered scheme
   * - If target matches system preference, remove stored value (revert to system)
   * - Otherwise store target explicitly
   */
  function toggleTheme() {
    const currentEffective = getStoredScheme() || getSystemPreference();
    const targetScheme = currentEffective === "dark" ? "light" : "dark";
    const systemPref = getSystemPreference();

    const btn = document.getElementById("themeToggleBtn");
    if (btn) {
      btn.classList.remove("is-toggling");
      void btn.offsetWidth;
      btn.classList.add("is-toggling");
    }

    if (targetScheme === systemPref) {
      applyScheme(null, true);
    } else {
      applyScheme(targetScheme, true);
    }
  }

  function setMode(mode) {
    if (mode === "system" || mode === null) {
      applyScheme(null, true);
    } else if (mode === "light" || mode === "dark") {
      applyScheme(mode, true);
    }
  }

  function registerVariant(id, config = {}) {
    if (!id || typeof id !== "string") return;
    variants.set(id, {
      id,
      label: config.label || id,
      modes: Array.isArray(config.modes) ? config.modes : ["light", "dark"]
    });
  }

  window.toggleTheme = toggleTheme;

  document.addEventListener("DOMContentLoaded", () => {
    const initialScheme = getStoredScheme();
    const initialVariant = getStoredVariant();
    if (initialVariant && initialVariant !== "default") {
      applyVariant(initialVariant, false);
    }
    applyScheme(initialScheme, false);

    const toggleBtn = document.getElementById("themeToggleBtn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", toggleTheme);
    }

    document.querySelectorAll("[data-theme-option]").forEach((optBtn) => {
      optBtn.addEventListener("click", () => {
        const mode = optBtn.getAttribute("data-theme-option");
        setMode(mode);
      });
    });

    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY) {
        applyScheme(e.newValue, false);
      } else if (e.key === VARIANT_STORAGE_KEY) {
        applyVariant(e.newValue || "default", false);
      }
    });

    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        // Keep explicit user override untouched; only update resolved theme when in system mode
        if (!getStoredScheme()) {
          applyScheme(null, false);
        } else {
          updateThemeControls(getStoredScheme(), getStoredScheme());
        }
      });
    }
  });

  window.QuizTheme = {
    toggle: toggleTheme,
    setMode,
    apply: applyScheme,
    get: () => getStoredScheme() || getSystemPreference(),
    getPreference: () => getStoredScheme() || "system",
    registerVariant,
    setVariant: (id) => applyVariant(id, true),
    getVariant: getStoredVariant,
    listVariants: () => Array.from(variants.values()),
    onChange: (fn) => {
      if (typeof fn === "function") listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
})();
