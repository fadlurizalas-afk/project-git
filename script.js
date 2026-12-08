const STORAGE_KEY = "inventory_management";
const TRANSACTION_KEY = "inventory_transactions";

const ADMIN_PROFILE_KEY = "inventory_admin_profile";
const ADMIN_SETTINGS_KEY = "inventory_admin_settings";
const DEFAULT_ITEMS = [];

const DEFAULT_ADMIN_PROFILE = {
    name: "Administrator",
    role: "Kepala Gudang & Inventaris"
};

const DEFAULT_ADMIN_SETTINGS = {
    defaultMinStock: 5
};

let transactions = JSON.parse(localStorage.getItem(TRANSACTION_KEY)) || [];
let adminProfile = JSON.parse(localStorage.getItem(ADMIN_PROFILE_KEY)) || { ...DEFAULT_ADMIN_PROFILE };
let adminSettings = JSON.parse(localStorage.getItem(ADMIN_SETTINGS_KEY)) || { ...DEFAULT_ADMIN_SETTINGS };
let monthlyChartInstance = null;

// Ambil data dari LocalStorage
let items = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [
    {
        id: 1,
        code: "BRG001",
        name: "Laptop Asus",
        category: "Elektronik",
        price: 7500000,
        stock: 10,
        minimum: 3
    },
    {
        id: 2,
        code: "BRG002",
        name: "Mouse Wireless",
        category: "Elektronik",
        price: 85000,
        stock: 4,
        minimum: 5
    },
    {
        id: 3,
        code: "BRG003",
        name: "Buku Tulis",
        category: "ATK",
        price: 5000,
        stock: 50,
        minimum: 10
    }
];

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  localStorage.setItem(TRANSACTION_KEY, JSON.stringify(transactions));
}

function saveAdminData() {
    localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(adminProfile));
    localStorage.setItem(ADMIN_SETTINGS_KEY, JSON.stringify(adminSettings));
}

// HELPER PESAN ERROR INPUT (<small>)
function setFieldError(inputId, errorId, message) {
    const inputEl = document.getElementById(inputId);
    const errorEl = document.getElementById(errorId);
    if (errorEl) {
        errorEl.textContent = message || "";
        errorEl.classList.toggle("show", Boolean(message));
    }
    if (inputEl) {
        inputEl.classList.toggle("input-invalid", Boolean(message));
    }
}

function clearFormErrors(pairs) {
    pairs.forEach(([inputId, errorId]) => setFieldError(inputId, errorId, ""));
}

function rupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function escapeHTML(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}


// fungsi button toggle sidebar
function setupSidebarToggle() {
    const toggleBtn = document.getElementById("toggleSidebarBtn");
    const toggleIcon = document.getElementById("toggleSidebarIcon");
    if (!toggleBtn) return;

    function syncToggleIcon() {
        if (!toggleIcon) return;
        const isOpenState = window.innerWidth <= 700
            ? document.body.classList.contains("sidebar-open")
            : document.body.classList.contains("sidebar-collapsed");

        toggleIcon.classList.toggle("bi-list", !isOpenState);
        toggleIcon.classList.toggle("bi-x-lg", isOpenState);
    }

    toggleBtn.addEventListener("click", function () {
        if (window.innerWidth <= 700) {
            document.body.classList.toggle("sidebar-open");
        } else {
            document.body.classList.toggle("sidebar-collapsed");
        }

        syncToggleIcon();

        if (typeof monthlyChartInstance !== "undefined" && monthlyChartInstance) {
            setTimeout(() => {
                monthlyChartInstance.resize();
            }, 260);
        }

        if (typeof AOS !== "undefined") {
            setTimeout(() => {
                AOS.refresh();
            }, 260);
        }
    });

    window.addEventListener("resize", syncToggleIcon);
    syncToggleIcon();
}

// SWEETALERT2 HELPERS
function showAlert(title, text, icon = "info") {
    if (typeof Swal !== "undefined") {
        return Swal.fire({
            title,
            text,
            icon,
            confirmButtonColor: "#356ae6"
        });
    }
    alert(`${title}: ${text}`);
    return Promise.resolve();
}

async function confirmAction(title, text, confirmText = "Ya, lanjutkan") {
    if (typeof Swal !== "undefined") {
        const result = await Swal.fire({
            title,
            text,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#d33b3b",
            cancelButtonColor: "#6c757d",
            confirmButtonText: confirmText,
            cancelButtonText: "Batal"
        });
        return result.isConfirmed;
    }
    return confirm(`${title}\n${text}`);
}

// NAVIGASI SIDEBAR
function setupNavigation() {
    const navLinks = document.querySelectorAll(".sidebar nav a[data-target]");
    const sections = document.querySelectorAll(".page-section");

    function showSection(targetId) {
        sections.forEach(section => {
            section.style.display = section.id === targetId ? "block" : "none";
        });

        navLinks.forEach(link => {
            link.classList.toggle("active", link.dataset.target === targetId);
        });

        if (targetId === "dashboard") {
            renderMonthlyChart();
        }

        if (typeof AOS !== "undefined") {
            AOS.refreshHard();
        }
    }

    navLinks.forEach(link => {
        link.addEventListener("click", function (e) {
            e.preventDefault();
            const targetId = this.dataset.target;
            if (targetId) {
                showSection(targetId);
            }
        });
    });

    const activeLink = document.querySelector(".sidebar nav a.active[data-target]");
    showSection(activeLink ? activeLink.dataset.target : "dashboard");
}

// DASHBOARD
function renderDashboard() {
  document.getElementById("totalItems").textContent = items.length;

    const totalStock = items.reduce(
        (total, item) => total + item.stock, 0
    );

    document.getElementById("totalStock").textContent = totalStock;

    const lowStock = items.filter(
        item => item.stock <= item.minimum
    ).length;

    document.getElementById("lowStock").textContent = lowStock;

    const totalValue = items.reduce(
        (total, item) => total + item.price * item.stock, 0
    );

    document.getElementById("totalValue").textContent =
        rupiah(totalValue);
}

// STATUS BARANG
function getStatus(item) {
  if (item.stock === 0) {
    return `<span class="status empty">Habis</span>`;
  }

  if (item.stock <= item.minimum) {
    return `<span class="status low">Menipis</span>`;
  }

  return `<span class="status available">Tersedia</span>`;
}

// TAMPILKAN BARANG
function renderItems() {
    const search = document
        .getElementById("searchInput").value.toLowerCase();

    const category = document
        .getElementById("categoryFilter").value;

  const filteredItems = items.filter((item) => {
    const matchSearch =
      item.name.toLowerCase().includes(search) ||
      item.code.toLowerCase().includes(search);

        const matchCategory =
            category === "" || item.category === category;

    return matchSearch && matchCategory;
  });

  const table = document.getElementById("itemTable");

  table.innerHTML = filteredItems
    .map(
      (item) => `
        <tr>
            <td>${escapeHTML(item.code)}</td>
            <td><strong>${escapeHTML(item.name)}</strong></td>
            <td>${escapeHTML(item.category)}</td>
            <td>${rupiah(item.price)}</td>
            <td>${item.stock} unit</td>
            <td>${getStatus(item)}</td>
            <td>
                <div class="action-buttons">
                    <button class="in-btn" onclick="openStockModal(${item.id}, 'in')">+ Masuk</button>
                    <button class="out-btn" onclick="openStockModal(${item.id}, 'out')">- Keluar</button>
                    <button class="edit-btn" onclick="editItem(${item.id})">Edit</button>
                    <button class="delete-btn" onclick="deleteItem(${item.id})">Hapus</button>
                </div>
            </td>
        </tr>
    `,
    )
    .join("");
}

// HALAMAN ADMINISTRATOR
function renderAdminPage() {
    const headerProfile = document.querySelector(".header .profile");
    if (headerProfile) {
        headerProfile.textContent = `${adminProfile.name} (${adminProfile.role})`;
    }

    const nameInput = document.getElementById("adminNameInput");
    const roleInput = document.getElementById("adminRoleInput");
    const minInput = document.getElementById("defaultMinStock");

    if (nameInput && document.activeElement !== nameInput) {
        nameInput.value = adminProfile.name;
    }
    if (roleInput && document.activeElement !== roleInput) {
        roleInput.value = adminProfile.role;
    }
    if (minInput && document.activeElement !== minInput) {
        minInput.value = adminSettings.defaultMinStock;
    }

    const belowMinimumCount = items.filter(item => item.stock < item.minimum).length;

    const trxEl = document.getElementById("adminTotalTransactions");
    const belowMinEl = document.getElementById("adminBelowMinimum");

    if (trxEl) trxEl.textContent = transactions.length;
    if (belowMinEl) belowMinEl.textContent = belowMinimumCount;
}

async function saveDefaultMinStock() {
    setFieldError("defaultMinStock", "defaultMinStockError", "");
    const input = document.getElementById("defaultMinStock");
    const rawVal = input.value.trim();
    const minVal = Number(rawVal);

    if (rawVal === "" || !Number.isInteger(minVal) || minVal < 1) {
        setFieldError("defaultMinStock", "defaultMinStockError", "Batas minimum stok tidak boleh kosong (minimal 1).");
        return;
    }

    adminSettings.defaultMinStock = minVal;
    saveAdminData();

    const modalMinInput = document.getElementById("minimum");
    if (modalMinInput) {
        modalMinInput.value = minVal;
    }

    renderAdminPage();
    await showAlert("Tersimpan", `Batas minimum stok default disimpan ke ${minVal} unit.`, "success");
}

const adminProfileForm = document.getElementById("adminProfileForm");
if (adminProfileForm) {
    adminProfileForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        clearFormErrors([
            ["adminNameInput", "adminNameError"],
            ["adminRoleInput", "adminRoleError"]
        ]);

        const name = document.getElementById("adminNameInput").value.trim();
        const role = document.getElementById("adminRoleInput").value.trim();
        let valid = true;

        if (!name) {
            setFieldError("adminNameInput", "adminNameError", "Nama administrator tidak boleh kosong.");
            valid = false;
        }
        if (!role) {
            setFieldError("adminRoleInput", "adminRoleError", "Role / jabatan tidak boleh kosong.");
            valid = false;
        }
        if (!valid) return;

        adminProfile = { name, role };
        saveAdminData();
        renderAdminPage();
        await showAlert("Tersimpan", "Profil administrator berhasil diperbarui.", "success");
    });
}

async function saveDefaultMinStock() {
    const input = document.getElementById("defaultMinStock");
    const minVal = Number(input.value);

    if (!Number.isInteger(minVal) || minVal < 1) {
        await showAlert("Input Tidak Valid", "Batas minimum stok default minimal 1.", "warning");
        return;
    }

    adminSettings.defaultMinStock = minVal;
    saveAdminData();

    const modalMinInput = document.getElementById("minimum");
    if (modalMinInput) {
        modalMinInput.value = minVal;
    }

    renderAdminPage();
    await showAlert("Pengaturan Diterapkan", `Batas minimum stok default diatur ke ${minVal} unit.`, "success");
}

async function exportInventoryJSON() {
    const payload = {
        exportedAt: new Date().toISOString(),
        adminProfile,
        adminSettings,
        items,
        transactions
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stockify-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    await showAlert("Export Berhasil", "Data inventaris dan transaksi berhasil diunduh dalam format JSON.", "success");
}

async function resetSystemData() {
    const confirmed = await confirmAction(
        "Reset Data ke Awal?",
        "Semua perubahan barang, transaksi, dan pengaturan admin di browser akan dikembalikan ke kondisi awal.",
        "Ya, reset data"
    );

    if (!confirmed) return;

    items = structuredClone(DEFAULT_ITEMS);
    transactions = [];
    adminProfile = { ...DEFAULT_ADMIN_PROFILE };
    adminSettings = { ...DEFAULT_ADMIN_SETTINGS };

    saveData();
    saveAdminData();
    renderAll();
    await showAlert("Data Direset", "Seluruh data berhasil dikembalikan ke pengaturan awal.", "success");
}

// RENDER SEMUA
function renderAll() {
    renderDashboard();
    renderItems();
    renderTransactions();
}

// MODAL BARANG
const ITEM_ERROR_FIELDS = [
    ["code", "codeError"],
    ["name", "nameError"],
    ["category", "categoryError"],
    ["price", "priceError"],
    ["stock", "stockError"]
];

function openModal() {
    document.getElementById("itemForm").reset();
    document.getElementById("editId").value = "";
    document.getElementById("modalTitle").textContent = "Tambah Barang";

    document.getElementById("itemModal").style.display = "flex";
}

function closeModal() {
  document.getElementById("itemModal").style.display = "none";
}

// TAMBAH DAN EDIT BARANG
document.getElementById("itemForm").addEventListener("submit", function(e) {
    e.preventDefault();

    const id = document.getElementById("editId").value;
    const code = document.getElementById("code").value.trim().toUpperCase();

    const duplicate = items.some(item =>
        item.code.toLowerCase() === code.toLowerCase() &&
        String(item.id) !== id
    );

    if (duplicate) {
        alert("Kode barang sudah digunakan!");
        return;
    }

    const data = {
        id: id ? Number(id) : Date.now(),
        code,
        name: document.getElementById("name").value.trim(),
        category: document.getElementById("category").value,
        price: Number(document.getElementById("price").value),
        stock: Number(document.getElementById("stock").value),
        minimum: Number(document.getElementById("minimum").value)
    };

    if (id) {
        const oldItem = items.find(item => item.id === Number(id));

        if (oldItem.stock !== data.stock) {
            transactions.push({
                date: new Date().toLocaleString("id-ID"),
                name: data.name,
                type: data.stock > oldItem.stock ? "Masuk" : "Keluar",
                quantity: Math.abs(data.stock - oldItem.stock),
                note: "Penyesuaian stok saat edit"
            });
        }

        items = items.map(item =>
            item.id === Number(id) ? data : item
        );

    } else {
        items.push(data);

        if (data.stock > 0) {
            transactions.push({
                date: new Date().toLocaleString("id-ID"),
                name: data.name,
                type: "Masuk",
                quantity: data.stock,
                note: "Stok awal"
            });
        }
    }

    saveData();
    renderAll();
    closeModal();
});

// EDIT BARANG
function editItem(id) {
    const item = items.find(item => item.id === id);

    if (!item) return;

    document.getElementById("editId").value = item.id;
    document.getElementById("code").value = item.code;
    document.getElementById("name").value = item.name;
    document.getElementById("category").value = item.category;
    document.getElementById("price").value = item.price;
    document.getElementById("stock").value = item.stock;
    document.getElementById("minimum").value = item.minimum;

  document.getElementById("modalTitle").textContent = "Edit Barang";
  document.getElementById("itemModal").style.display = "flex";
}

// HAPUS BARANG
function deleteItem(id) {
    const item = items.find(item => item.id === id);

    if (!item) return;

    if (confirm(`Yakin ingin menghapus ${item.name}?`)) {
        items = items.filter(item => item.id !== id);

        saveData();
        renderAll();
    }
}

// MODAL STOK
function openStockModal(id, type) {
    const item = items.find(item => item.id === id);

    if (!item) return;

    document.getElementById("stockForm").reset();
    document.getElementById("stockItemId").value = id;
    document.getElementById("stockType").value = type;

  document.getElementById("stockModalTitle").textContent =
    type === "in" ? "Stok Masuk" : "Stok Keluar";

  document.getElementById("selectedItem").textContent =
    `${item.name} | Stok saat ini: ${item.stock}`;

  document.getElementById("stockModal").style.display = "flex";
}

function closeStockModal() {
  document.getElementById("stockModal").style.display = "none";
}

// PROSES STOK MASUK DAN KELUAR
document.getElementById("stockForm").addEventListener("submit", function(e) {
    e.preventDefault();

    const id = Number(document.getElementById("stockItemId").value);
    const type = document.getElementById("stockType").value;
    const quantity = Number(document.getElementById("quantity").value);
    const note = document.getElementById("note").value.trim();

  const item = items.find((item) => item.id === id);

    if (!item || !Number.isInteger(quantity) || quantity <= 0) {
        alert("Jumlah transaksi tidak valid!");
        return;
    }

    if (type === "out" && quantity > item.stock) {
        alert("Stok tidak mencukupi!");
        return;
    }

  if (type === "in") {
    item.stock += quantity;
  } else {
    item.stock -= quantity;
  }

  transactions.push({
    date: new Date().toLocaleString("id-ID"),
    name: item.name,
    type: type === "in" ? "Masuk" : "Keluar",
    quantity,
    note: note || "-",
  });

    saveData();
    renderAll();
    closeStockModal();
});

// RIWAYAT TRANSAKSI
function renderTransactions() {
  const table = document.getElementById("transactionTable");

  table.innerHTML = transactions
    .slice()
    .reverse()
    .map(
      (t) => `
        <tr>
            <td>${escapeHTML(t.date)}</td>
            <td>${escapeHTML(t.name)}</td>
            <td>
                <span class="status ${t.type === "Masuk" ? "available" : "low"}">
                    ${escapeHTML(t.type)}
                </span>
            </td>
            <td>${t.quantity} unit</td>
            <td>${escapeHTML(t.note)}</td>
        </tr>
    `,
    )
    .join("");
}

// PENCARIAN DAN FILTER
document.getElementById("searchInput")
    .addEventListener("input", renderItems);

document.getElementById("categoryFilter")
    .addEventListener("change", renderItems);

// INISIALISASI AOS & JALANKAN APLIKASI
if (typeof AOS !== "undefined") {
    AOS.init({
        duration: 500,
        once: true
    });
}

closeModal();
setupSidebarToggle();
setupNavigation();
renderAll();


// THEME
// DARK MODE TOGGLE
const THEME_STORAGE_KEY = "theme";
const themeToggleBtn = document.getElementById("themeToggle");
const darkMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "dark" || saved === "light" ? saved : null;
  } catch (err) {
    return null;
  }
}

function setSavedTheme(theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (err) {
    // Tetap lanjut meski gagal menyimpan ke localStorage
  }
}

function isDarkThemeActive() {
  const saved = document.documentElement.getAttribute("data-theme");
  if (saved === "dark" || saved === "light") {
    return saved === "dark";
  }
  return darkMediaQuery.matches;
}

function renderThemeButton() {
  if (!themeToggleBtn) return;
  const isDark = isDarkThemeActive();
  themeToggleBtn.textContent = isDark ? " Dark Mode" : " Light Mode";
  themeToggleBtn.setAttribute("aria-pressed", String(isDark));
}

if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const nextTheme = isDarkThemeActive() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", nextTheme);
    localStorage.setItem("theme", nextTheme);
    renderThemeButton();
  });
}

darkMediaQuery.addEventListener("change", () => {
  if (!document.documentElement.hasAttribute("data-theme")) {
    renderThemeButton();
  }
});

renderThemeButton();

// PAGINATION

// TAMPILKAN BARANG (DENGAN PAGINATION)
function renderItems() {
  const search = document.getElementById("searchInput").value.toLowerCase();

  const category = document.getElementById("categoryFilter").value;

  const filteredItems = items.filter((item) => {
    const matchSearch =
      item.name.toLowerCase().includes(search) ||
      item.code.toLowerCase().includes(search);

    const matchCategory = category === "" || item.category === category;

    return matchSearch && matchCategory;
  });

  const totalPages = Math.max(
    1,
    Math.ceil(filteredItems.length / ITEMS_PER_PAGE),
  );

  // Jaga agar currentPage tidak melebihi total halaman (misal setelah hapus data)
  if (currentPage > totalPages) {
    currentPage = totalPages;
  }

  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedItems = filteredItems.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE,
  );

  const table = document.getElementById("itemTable");

  if (paginatedItems.length === 0) {
    table.innerHTML = `
            <tr>
                <td colspan="7" class="empty-state">Tidak ada data barang yang sesuai.</td>
            </tr>
        `;
  } else {
    table.innerHTML = paginatedItems
      .map(
        (item) => `
            <tr>
                <td>${escapeHTML(item.code)}</td>
                <td><strong>${escapeHTML(item.name)}</strong></td>
                <td>${escapeHTML(item.category)}</td>
                <td>${rupiah(item.price)}</td>
                <td>${item.stock} unit</td>
                <td>${getStatus(item)}</td>

                <td>
                    <div class="action-buttons">

                        <button class="in-btn"
                            onclick="openStockModal(${item.id}, 'in')">
                            + Masuk
                        </button>

                        <button class="out-btn"
                            onclick="openStockModal(${item.id}, 'out')">
                            - Keluar
                        </button>

                        <button class="edit-btn"
                            onclick="editItem(${item.id})">
                            Edit
                        </button>

                        <button class="delete-btn"
                            onclick="deleteItem(${item.id})">
                            Hapus
                        </button>

                    </div>
                </td>
            </tr>
        `,
      )
      .join("");
  }

  renderPagination(filteredItems.length, totalPages);
}

// RENDER TOMBOL HALAMAN (1, 2, DST.)
function renderPagination(totalItems, totalPages) {
  const container = document.getElementById("pagination");
  if (!container) return;

  if (totalItems === 0) {
    container.innerHTML = "";
    return;
  }

  let buttonsHTML = `
        <button type="button" class="page-btn" ${currentPage === 1 ? "disabled" : ""} onclick="goToPage(${currentPage - 1})">
            &laquo;
        </button>
    `;

  for (let page = 1; page <= totalPages; page++) {
    buttonsHTML += `
            <button
                type="button"
                class="page-btn ${page === currentPage ? "active" : ""}"
                onclick="goToPage(${page})"
            >
                ${page}
            </button>
        `;
  }

  buttonsHTML += `
        <button type="button" class="page-btn" ${currentPage === totalPages ? "disabled" : ""} onclick="goToPage(${currentPage + 1})">
            &raquo;
        </button>
    `;

  container.innerHTML = `
        <span class="pagination-info">Halaman ${currentPage} dari ${totalPages} (${totalItems} barang)</span>
        <div class="pagination-buttons">${buttonsHTML}</div>
    `;
}

function goToPage(page) {
  currentPage = page;
  renderItems();
}

document.getElementById("searchInput").addEventListener("input", () => {
  currentPage = 1;
  renderItems();
});

document.getElementById("categoryFilter").addEventListener("change", () => {
  currentPage = 1;
  renderItems();
});