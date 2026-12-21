/* ==========================================================================
   tobuyfashion.com — site JS (vanilla, no framework, no jQuery)
   1. Mobile navigation
   2. CMS page content: fetch content/<page>.json (Decap CMS data) and
      fill every [data-cms="key"] element; hero image binds home.json
   3. Products: fetch products.json, render 36 cards (6 categories x 6),
      category filter tabs + per-category banner slot
   4. Contact: prefill from ?subject=, FormSubmit AJAX + fallback
   Data shapes:
     content/<page>.json  -> { "key": "text", ... }          (flat, CMS-edited)
     products.json        -> { "products": [{name,description,image}, ...] }
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- 1. mobile navigation ---------- */
  var navToggle = document.querySelector(".nav-toggle");
  var mainNav = document.getElementById("main-nav");
  if (navToggle && mainNav) {
    navToggle.addEventListener("click", function () {
      var open = mainNav.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    mainNav.addEventListener("click", function (e) {
      if (e.target.closest("a") && mainNav.classList.contains("open")) {
        mainNav.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---------- 2. CMS page content loader ---------- */
  var pageName = document.body.getAttribute("data-page");
  if (pageName) {
    fetch("content/" + pageName + ".json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        /* text blocks: every element carrying data-cms gets its copy
           from the JSON file of the same key (edited in Decap CMS) */
        document.querySelectorAll("[data-cms]").forEach(function (el) {
          var key = el.getAttribute("data-cms");
          var value = data[key];
          if (typeof value === "string" && value) el.textContent = value;
        });
        /* image slots: an element with data-cms-image="hero_image" etc.
           swaps its placeholder for the uploaded image, which fills
           the whole container (no frame, no padding) */
        document.querySelectorAll("[data-cms-image]").forEach(function (el) {
          var src = data[el.getAttribute("data-cms-image")];
          if (src) {
            var alt = data[el.getAttribute("data-cms-image") + "_alt"] || "Product image";
            el.innerHTML = '<img src="' + esc(src) + '" alt="' + esc(alt) + '">';
          }
        });
      })
      .catch(function () { /* offline / file:// — leave placeholders empty */ });
  }

  /* ---------- 3. products: load, render, filter ---------- */
  var grid = document.getElementById("product-grid");
  var bannerSlot = document.getElementById("category-banner");
  var tabsWrap = document.getElementById("filter-tabs");
  var statusEl = document.getElementById("grid-status");

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* Card = image (or warm-gray placeholder) + one centered category name.
     "description" stays in the CMS data (editable) but is not displayed,
     keeping the fixed card structure. */
  function cardHTML(p) {
    var media = p.image
      ? '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" loading="lazy">'
      : '<div class="img-placeholder" role="img" aria-label="' + esc(p.name) + '"></div>';
    return '' +
      '<article class="product-card" data-category="' + esc(p.name) + '">' +
        media +
        '<p class="product-name">' + esc(p.name) + "</p>" +
      "</article>";
  }

  function renderBanner() {
    if (!bannerSlot) return;
    bannerSlot.innerHTML = '<div class="category-banner-placeholder" role="img" aria-label="Category banner image placeholder"></div>';
  }

  function renderGrid(products, category) {
    var list = products.filter(function (p) {
      return !category || category === "all" || p.name === category;
    });
    grid.innerHTML = list.map(cardHTML).join("");
    renderBanner();
    if (statusEl) {
      statusEl.textContent = list.length
        ? "Showing " + list.length + " item" + (list.length > 1 ? "s" : "") +
          (category && category !== "all" ? " in " + category : "") + "."
        : "No products in this category yet.";
    }
  }

  function setActiveTab(category) {
    if (!tabsWrap) return;
    tabsWrap.querySelectorAll(".filter-tab").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-category") === category ? "true" : "false");
    });
  }

  if (grid) {
    var initial = "all";
    try {
      var q = new URLSearchParams(window.location.search).get("category");
      if (q) initial = q;
    } catch (err) { /* no URLSearchParams support — keep default */ }

    if (statusEl) statusEl.textContent = "Loading products…";

    fetch("products.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        var products = Array.isArray(data) ? data : (data.products || []);
        if (!products.length) throw new Error("empty");
        if (tabsWrap) {
          tabsWrap.addEventListener("click", function (e) {
            var btn = e.target.closest(".filter-tab");
            if (!btn) return;
            var category = btn.getAttribute("data-category");
            setActiveTab(category);
            renderGrid(products, category);
            var url = category === "all" ? "products.html" : "products.html?category=" + encodeURIComponent(category);
            if (history.replaceState) history.replaceState(null, "", url);
          });
        }
        setActiveTab(initial);
        renderGrid(products, initial);
      })
      .catch(function () {
        if (statusEl) {
          statusEl.textContent = "Product data could not be loaded. This page must be served over HTTP (it will not load from a local file:// path).";
        }
      });
  }

  /* ---------- 4. contact form ---------- */
  var form = document.getElementById("inquiry-form");
  if (!form) return;

  try {
    var params = new URLSearchParams(window.location.search);
    var subject = params.get("subject");
    if (subject) {
      var msg = form.querySelector("#f-message");
      if (msg && !msg.value) msg.value = "Hello, I would like a quotation for: " + subject + ".";
    }
  } catch (err) { /* ignore */ }

  var statusBox = document.getElementById("form-status");

  function setStatus(cls, text) {
    if (!statusBox) return;
    statusBox.className = "form-status " + cls;
    statusBox.textContent = text;
  }

  form.addEventListener("submit", function (e) {
    /* Honeypot filled => silent accept */
    var hp = form.querySelector('input[name="_gotcha"]');
    if (hp && hp.value) { e.preventDefault(); return; }

    if (!form.checkValidity()) return; /* native validation */

    e.preventDefault();
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }

    fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" }
    })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        form.reset();
        setStatus("ok", "Thank you — your inquiry has been sent. We will reply by email or WhatsApp. (First-time senders: please check your inbox to confirm the FormSubmit activation email.)");
      })
      .catch(function () {
        setStatus("err", "Something went wrong sending your inquiry. Please email us directly at inquiry@tobuyfashion.com.");
      })
      .finally(function () {
        if (btn) { btn.disabled = false; btn.textContent = "Send Inquiry"; }
      });
  });
})();
