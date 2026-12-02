/* ==========================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : โหลดสินค้า + กรองตาม mood
   - order.html   : เติมฟอร์มจาก URL parameter + ส่งออเดอร์
   - admin.html   : แสดงรายการสั่งซื้อจาก Google Sheet (CSV)
   ========================================================== */

(function () {
  "use strict";

  /* ---------- Config ---------- */
  var PRODUCTS_URL = "products.json";

  var ORDER_ENDPOINT =
    "https://script.google.com/macros/s/AKfycby7CjJKuwbzeT3LZQYezBNFuwKi96A3mxtW2Q_nvOWAV0IjVPWHLiCweauqmLnUgg4g/exec";

  var ORDERS_CSV_URL =
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRtlgp_N5bFBNsWrr6GdbI9QPNq5vcryBpnXO_alg1zYL8ccNtL5Mi3UYS8UDqkyTOJ0TkoXu8Ygn-J/pub?gid=0&single=true&output=csv";

  var MOODS = [
    { key: "all", label: "ทั้งหมด" },
    { key: "fresh", label: "Fresh" },
    { key: "sweet", label: "Sweet" },
    { key: "confident", label: "Confident" },
    { key: "romance", label: "Romance" }
  ];

  var TYPE_LABELS = { spray: "น้ำหอมฉีดตัว", rollon: "โรลออน" };

  /* ---------- Helpers ---------- */
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatPrice(price) {
    var n = Number(price);
    return isNaN(n) ? String(price) : n.toLocaleString("th-TH");
  }

  function isValidMood(mood) {
    return MOODS.some(function (m) {
      return m.key === mood;
    });
  }

  /* ==========================================================
     1) product.html
     ========================================================== */
  function initProductPage() {
    var filterBar = document.getElementById("filter-bar");
    var productList = document.getElementById("product-list");
    if (!filterBar || !productList) return;

    var products = [];
    var currentMood = "all";

    var paramMood = (new URLSearchParams(window.location.search).get("mood") || "")
      .toLowerCase();
    if (isValidMood(paramMood)) currentMood = paramMood;

    function renderFilters() {
      filterBar.innerHTML = MOODS.map(function (m) {
        var dot =
          m.key === "all"
            ? ""
            : '<span class="mood-dot" data-mood="' + m.key + '"></span>';
        var active = m.key === currentMood ? " is-active" : "";
        return (
          '<button type="button" class="filter-btn' + active + '" data-mood="' + m.key + '">' +
          dot + escapeHtml(m.label) +
          "</button>"
        );
      }).join("");
    }

    function buildOrderUrl(p) {
      var itemName = p.name + (p.size ? " " + p.size : "");
      return (
        "order.html?item=" + encodeURIComponent(itemName) +
        "&price=" + encodeURIComponent(p.price)
      );
    }

    function renderProducts() {
      var list = products.filter(function (p) {
        return currentMood === "all" || p.mood === currentMood;
      });

      if (!list.length) {
        productList.innerHTML =
          '<p class="text-center">ไม่พบสินค้าในหมวดนี้</p>';
        return;
      }

      productList.innerHTML = list.map(function (p) {
        var meta = p.size ? p.size : TYPE_LABELS[p.type] || "";
        return (
          '<article class="card" data-mood="' + escapeHtml(p.mood) + '">' +
            '<div class="card__image">' +
              '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '" loading="lazy">' +
            "</div>" +
            '<div class="card__body">' +
              '<span class="mood-label"><span class="mood-dot"></span>' + escapeHtml(p.mood) + "</span>" +
              '<h3 class="card__title">' + escapeHtml(p.name) + "</h3>" +
              '<p class="card__meta">' + escapeHtml(meta) + "</p>" +
              '<div class="card__price">' + formatPrice(p.price) + "<small>บาท</small></div>" +
              '<a class="btn btn--small btn--block" href="' + buildOrderUrl(p) + '">สั่งซื้อ</a>' +
            "</div>" +
          "</article>"
        );
      }).join("");
    }

    function setMood(mood) {
      currentMood = mood;
      renderFilters();
      renderProducts();
    }

    filterBar.addEventListener("click", function (e) {
      var btn = e.target.closest(".filter-btn");
      if (!btn) return;
      setMood(btn.getAttribute("data-mood"));
    });

    renderFilters();

    fetch(PRODUCTS_URL)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        products = data;
        renderProducts();
      })
      .catch(function (err) {
        console.error(err);
        productList.innerHTML =
          '<p class="text-center">ไม่สามารถโหลดข้อมูลสินค้าได้ กรุณาลองใหม่อีกครั้ง</p>';
      });
  }

  /* ==========================================================
     2) order.html
     ========================================================== */
  function initOrderPage() {
    var form = document.getElementById("orderForm");
    if (!form) return;

    var itemsEl = document.getElementById("items");
    var totalEl = document.getElementById("total");

    /* เติมข้อมูลจาก URL parameter (ต้องเติมทั้ง items และ total) */
    var params = new URLSearchParams(window.location.search);
    var item = params.get("item");
    var price = params.get("price");
    if (itemsEl && item !== null) itemsEl.value = item;
    if (totalEl && price !== null) totalEl.value = price;

    function val(id) {
      var el = document.getElementById(id);
      return el ? el.value.trim() : "";
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;

      var payload = {
        customerName: val("customerName"),
        contact: val("contact"),
        items: val("items"),
        total: val("total"),
        note: val("note")
      };

      var submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;

      fetch(ORDER_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(payload)
      })
      .then(() => { window.location.href = 'thankyou.html'; })
      .catch(error => {
        console.error(error);
        if (submitBtn) submitBtn.disabled = false;
        alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
      });
    });
  }

  /* ==========================================================
     3) admin.html
     ========================================================== */

  /* parse CSV เอง: รองรับ "..." , "" (escape quote), comma และขึ้นบรรทัดใหม่ในช่อง */
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;

    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); /* ตัด BOM */

    for (var i = 0; i < text.length; i++) {
      var ch = text[i];

      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }

    if (field !== "" || row.length) {
      row.push(field);
      rows.push(row);
    }

    return rows.filter(function (r) {
      return r.some(function (c) {
        return c.trim() !== "";
      });
    });
  }

  function initAdminPage() {
    var tbody = document.querySelector("#ordersTable tbody");
    if (!tbody) return;

    var COLS = 6;

    function showMessage(msg) {
      tbody.innerHTML =
        '<tr><td colspan="' + COLS + '" style="text-align:center">' +
        escapeHtml(msg) + "</td></tr>";
    }

    showMessage("กำลังโหลดข้อมูล...");

    fetch(ORDERS_CSV_URL, { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      })
      .then(function (text) {
        var rows = parseCSV(text);
        rows.shift(); /* ตัดแถวหัวตาราง */

        if (!rows.length) {
          showMessage("ยังไม่มีรายการสั่งซื้อ");
          return;
        }

        /* ออเดอร์ใหม่ถูกต่อท้ายชีตเสมอ → กลับลำดับให้ล่าสุดขึ้นก่อน */
        rows.reverse();

        tbody.innerHTML = rows.map(function (r) {
          var cells = [];
          for (var i = 0; i < COLS; i++) {
            cells.push("<td>" + escapeHtml(r[i] || "") + "</td>");
          }
          return "<tr>" + cells.join("") + "</tr>";
        }).join("");
      })
      .catch(function (err) {
        console.error(err);
        showMessage("ไม่สามารถโหลดข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
      });
  }

  /* ---------- Init ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    initProductPage();
    initOrderPage();
    initAdminPage();
  });
})();
