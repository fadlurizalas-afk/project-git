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

let items = JSON.parse(localStorage.getItem(STORAGE_KEY)) || structuredClone(DEFAULT_ITEMS);
let transactions = JSON.parse(localStorage.getItem(TRANSACTION_KEY)) || [];
let adminProfile = JSON.parse(localStorage.getItem(ADMIN_PROFILE_KEY)) || { ...DEFAULT_ADMIN_PROFILE };
let adminSettings = JSON.parse(localStorage.getItem(ADMIN_SETTINGS_KEY)) || { ...DEFAULT_ADMIN_SETTINGS };
let monthlyChartInstance = null;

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
        maximumFractionDigits: 0
    }).format(value);
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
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

    const totalStock = items.reduce((total, item) => total + item.stock, 0);
    document.getElementById("totalStock").textContent = totalStock;

    const lowStock = items.filter(item => item.stock <= item.minimum).length;
    document.getElementById("lowStock").textContent = lowStock;

    const totalValue = items.reduce((total, item) => total + item.price * item.stock, 0);
    document.getElementById("totalValue").textContent = rupiah(totalValue);
}

// GRAFIK INVENTORY PER BULAN (CHART.JS)
function parseTransactionMonth(dateStr) {
    if (!dateStr) return null;

    // Coba parsing format ISO / standar Date dulu
    const isoDate = new Date(dateStr);
    if (!Number.isNaN(isoDate.getTime())) {
        return isoDate.getMonth();
    }

    // Fallback format id-ID umum: "4/12/2026, 10.55.00" atau "04/12/2026 10:55:00"
    const datePart = String(dateStr).split(",")[0].trim();
    const parts = datePart.split(/[\/\-]/);
    if (parts.length === 3) {
        const monthNum = Number(parts[1]);
        if (monthNum >= 1 && monthNum <= 12) {
            return monthNum - 1;
        }
    }

    return null;
}

function renderMonthlyChart() {
    const canvas = document.getElementById("monthlyInventoryChart");
    if (!canvas || typeof Chart === "undefined") return;

    const monthLabels = [
        "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
        "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
    ];
    const stockInPerMonth = Array(12).fill(0);
    const stockOutPerMonth = Array(12).fill(0);

    transactions.forEach(trx => {
        const monthIndex = parseTransactionMonth(trx.date);
        const qty = Number(trx.quantity) || 0;
        if (monthIndex === null || qty <= 0) return;

        if (trx.type === "Masuk") {
            stockInPerMonth[monthIndex] += qty;
        } else if (trx.type === "Keluar") {
            stockOutPerMonth[monthIndex] += qty;
        }
    });

    if (monthlyChartInstance) {
        monthlyChartInstance.destroy();
    }

    monthlyChartInstance = new Chart(canvas.getContext("2d"), {
        type: "bar",
        data: {
            labels: monthLabels,
            datasets: [
                {
                    label: "Stok Masuk (Unit)",
                    data: stockInPerMonth,
                    backgroundColor: "rgba(22, 134, 79, 0.75)",
                    borderColor: "rgb(22, 134, 79)",
                    borderWidth: 1,
                    borderRadius: 6
                },
                {
                    label: "Stok Keluar (Unit)",
                    data: stockOutPerMonth,
                    backgroundColor: "rgba(229, 154, 38, 0.75)",
                    borderColor: "rgb(229, 154, 38)",
                    borderWidth: 1,
                    borderRadius: 6
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: "index",
                intersect: false
            },
            plugins: {
                legend: {
                    position: "top"
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    });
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
    const search = document.getElementById("searchInput").value.toLowerCase();
    const category = document.getElementById("categoryFilter").value;

    const filteredItems = items.filter(item => {
        const matchSearch =
            item.name.toLowerCase().includes(search) ||
            item.code.toLowerCase().includes(search);

        const matchCategory = category === "" || item.category === category;

        return matchSearch && matchCategory;
    });

    const table = document.getElementById("itemTable");

    table.innerHTML = filteredItems.map(item => `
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
    `).join("");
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

    const uniqueCategories = new Set(
        items.map(item => item.category).filter(Boolean)
    ).size;
    const outOfStockCount = items.filter(item => item.stock === 0).length;

    const catEl = document.getElementById("adminTotalCategories");
    const trxEl = document.getElementById("adminTotalTransactions");
    const emptyEl = document.getElementById("adminOutOfStock");

    if (catEl) catEl.textContent = uniqueCategories;
    if (trxEl) trxEl.textContent = transactions.length;
    if (emptyEl) emptyEl.textContent = outOfStockCount;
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
    renderMonthlyChart();
    renderAdminPage();

    if (typeof AOS !== "undefined") {
        AOS.refresh();
    }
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
    clearFormErrors(ITEM_ERROR_FIELDS);
    document.getElementById("editId").value = "";
    document.getElementById("minimum").value = adminSettings.defaultMinStock || 5;
    document.getElementById("modalTitle").textContent = "Tambah Barang";
    document.getElementById("itemModal").style.display = "flex";
}

function closeModal() {
    document.getElementById("itemModal").style.display = "none";
}

document.getElementById("itemForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    clearFormErrors(ITEM_ERROR_FIELDS);

    const id = document.getElementById("editId").value;
    const code = document.getElementById("code").value.trim().toUpperCase();
    const name = document.getElementById("name").value.trim();
    const category = document.getElementById("category").value;
    const priceRaw = document.getElementById("price").value.trim();
    const stockRaw = document.getElementById("stock").value.trim();

    const price = Number(priceRaw);
    const stock = Number(stockRaw);
    const minimum = Number(document.getElementById("minimum").value) || 5;
    let valid = true;

    if (!code) {
        setFieldError("code", "codeError", "Kode barang tidak boleh kosong.");
        valid = false;
    } else {
        const duplicate = items.some(item =>
            item.code.toLowerCase() === code.toLowerCase() &&
            String(item.id) !== id
        );
        if (duplicate) {
            setFieldError("code", "codeError", "Kode barang sudah digunakan.");
            valid = false;
        }
    }

    if (!name) {
        setFieldError("name", "nameError", "Nama barang tidak boleh kosong.");
        valid = false;
    }

    if (!category) {
        setFieldError("category", "categoryError", "Kategori wajib dipilih.");
        valid = false;
    }

    if (priceRaw === "" || Number.isNaN(price) || price < 0) {
        setFieldError("price", "priceError", "Harga satuan tidak boleh kosong (minimal 0).");
        valid = false;
    }

    if (stockRaw === "" || !Number.isInteger(stock) || stock < 0) {
        setFieldError("stock", "stockError", "Jumlah stok tidak boleh kosong (bilangan bulat minimal 0).");
        valid = false;
    }

    if (!valid) return;

    const data = {
        id: id ? Number(id) : Date.now(),
        code,
        name,
        category,
        price,
        stock,
        minimum
    };

    if (id) {
        const oldItem = items.find(item => item.id === Number(id));
        if (oldItem && oldItem.stock !== data.stock) {
            transactions.push({
                date: new Date().toLocaleString("id-ID"),
                name: data.name,
                type: data.stock > oldItem.stock ? "Masuk" : "Keluar",
                quantity: Math.abs(data.stock - oldItem.stock),
                note: "Penyesuaian stok saat edit"
            });
        }
        items = items.map(item => item.id === Number(id) ? data : item);
        saveData();
        renderAll();
        closeModal();
        await showAlert("Berhasil", "Data barang berhasil diperbarui.", "success");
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
        saveData();
        renderAll();
        closeModal();
        await showAlert("Berhasil", "Barang baru berhasil ditambahkan.", "success");
    }
});

function editItem(id) {
    const item = items.find(item => item.id === id);
    if (!item) return;

    clearFormErrors(ITEM_ERROR_FIELDS);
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
async function deleteItem(id) {
    const item = items.find(item => item.id === id);
    if (!item) return;

    const confirmed = await confirmAction(
        "Hapus Barang?",
        `Yakin ingin menghapus ${item.name}?`,
        "Ya, hapus"
    );

    if (confirmed) {
        items = items.filter(item => item.id !== id);
        saveData();
        renderAll();
        await showAlert("Terhapus", `${item.name} telah dihapus dari inventaris.`, "success");
    }
}

// MODAL STOK
function openStockModal(id, type) {
    const item = items.find(item => item.id === id);
    if (!item) return;

    document.getElementById("stockForm").reset();
    setFieldError("quantity", "quantityError", "");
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
function openStockModal(id, type) {
    const item = items.find(item => item.id === id);
    if (!item) return;

    document.getElementById("stockForm").reset();
    setFieldError("quantity", "quantityError", "");
    document.getElementById("stockItemId").value = id;
    document.getElementById("stockType").value = type;

    document.getElementById("stockModalTitle").textContent =
        type === "in" ? "Stok Masuk" : "Stok Keluar";

    document.getElementById("selectedItem").textContent =
        `${item.name} | Stok saat ini: ${item.stock}`;

    document.getElementById("stockModal").style.display = "flex";
}

document.getElementById("stockForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    setFieldError("quantity", "quantityError", "");

    const id = Number(document.getElementById("stockItemId").value);
    const type = document.getElementById("stockType").value;
    const qtyRaw = document.getElementById("quantity").value.trim();
    const quantity = Number(qtyRaw);
    const note = document.getElementById("note").value.trim();

    const item = items.find(item => item.id === id);

    if (!item || qtyRaw === "" || !Number.isInteger(quantity) || quantity <= 0) {
        setFieldError("quantity", "quantityError", "Jumlah tidak boleh kosong (minimal 1).");
        return;
    }

    if (type === "out" && quantity > item.stock) {
        setFieldError("quantity", "quantityError", `Stok tidak mencukupi (tersedia: ${item.stock} unit).`);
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
        note: note || "-"
    });

    saveData();
    renderAll();
    closeStockModal();
    await showAlert("Transaksi Tercatat", `Stok ${item.name} berhasil diperbarui.`, "success");
});

// RIWAYAT TRANSAKSI
function renderTransactions() {
    const table = document.getElementById("transactionTable");

    table.innerHTML = transactions.slice().reverse().map(t => `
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
    `).join("");
}

// PENCARIAN DAN FILTER
document.getElementById("searchInput").addEventListener("input", renderItems);
document.getElementById("categoryFilter").addEventListener("change", renderItems);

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