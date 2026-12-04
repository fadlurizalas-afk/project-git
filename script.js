const STORAGE_KEY = "inventory_management";
const TRANSACTION_KEY = "inventory_transactions";

// Ambil data dari LocalStorage
let items = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [
  {
    id: 1,
    code: "BRG001",
    name: "Laptop Asus",
    category: "Elektronik",
    price: 7500000,
    stock: 10,
    minimum: 3,
  },
  {
    id: 2,
    code: "BRG002",
    name: "Mouse Wireless",
    category: "Elektronik",
    price: 85000,
    stock: 4,
    minimum: 5,
  },
  {
    id: 3,
    code: "BRG003",
    name: "Buku Tulis",
    category: "ATK",
    price: 5000,
    stock: 50,
    minimum: 10,
  },
];

let transactions = JSON.parse(localStorage.getItem(TRANSACTION_KEY)) || [];

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  localStorage.setItem(TRANSACTION_KEY, JSON.stringify(transactions));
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

// ==========================================
// BAGIAN DASHBOARD & INVENTORY (KHUSUS INDEX.HTML)
// ==========================================
if (document.getElementById("itemForm")) {
  function renderDashboard() {
    document.getElementById("totalItems").textContent = items.length;

    const totalStock = items.reduce((total, item) => total + item.stock, 0);
    document.getElementById("totalStock").textContent = totalStock;

    const lowStock = items.filter((item) => item.stock <= item.minimum).length;
    document.getElementById("lowStock").textContent = lowStock;

    const totalValue = items.reduce(
      (total, item) => total + item.price * item.stock,
      0,
    );
    document.getElementById("totalValue").textContent = rupiah(totalValue);
  }

  function getStatus(item) {
    if (item.stock === 0) {
      return `<span class="status empty">Habis</span>`;
    }
    if (item.stock <= item.minimum) {
      return `<span class="status low">Menipis</span>`;
    }
    return `<span class="status available">Tersedia</span>`;
  }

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

  function renderAll() {
    renderDashboard();
    renderItems();
    renderTransactions();
  }

  window.openModal = function () {
    document.getElementById("itemForm").reset();
    document.getElementById("editId").value = "";
    document.getElementById("modalTitle").textContent = "Tambah Barang";
    document.getElementById("itemModal").style.display = "flex";
  };

  window.closeModal = function () {
    document.getElementById("itemModal").style.display = "none";
  };

  document.getElementById("itemForm").addEventListener("submit", function (e) {
    e.preventDefault();
    const id = document.getElementById("editId").value;
    const code = document.getElementById("code").value.trim().toUpperCase();

    const duplicate = items.some(
      (item) =>
        item.code.toLowerCase() === code.toLowerCase() &&
        String(item.id) !== id,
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
      minimum: Number(document.getElementById("minimum").value),
    };

    if (id) {
      const oldItem = items.find((item) => item.id === Number(id));
      if (oldItem.stock !== data.stock) {
        transactions.push({
          date: new Date().toLocaleString("id-ID"),
          name: data.name,
          type: data.stock > oldItem.stock ? "Masuk" : "Keluar",
          quantity: Math.abs(data.stock - oldItem.stock),
          note: "Penyesuaian stok saat edit",
        });
      }
      items = items.map((item) => (item.id === Number(id) ? data : item));
    } else {
      items.push(data);
      if (data.stock > 0) {
        transactions.push({
          date: new Date().toLocaleString("id-ID"),
          name: data.name,
          type: "Masuk",
          quantity: data.stock,
          note: "Stok awal",
        });
      }
    }

    saveData();
    renderAll();
    closeModal();
  });

  window.editItem = function (id) {
    const item = items.find((item) => item.id === id);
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
  };

  window.deleteItem = function (id) {
    const item = items.find((item) => item.id === id);
    if (!item) return;
    if (confirm(`Yakin ingin menghapus ${item.name}?`)) {
      items = items.filter((item) => item.id !== id);
      saveData();
      renderAll();
    }
  };

  window.openStockModal = function (id, type) {
    const item = items.find((item) => item.id === id);
    if (!item) return;
    document.getElementById("stockForm").reset();
    document.getElementById("stockItemId").value = id;
    document.getElementById("stockType").value = type;
    document.getElementById("stockModalTitle").textContent =
      type === "in" ? "Stok Masuk" : "Stok Keluar";
    document.getElementById("selectedItem").textContent =
      `${item.name} | Stok saat ini: ${item.stock}`;
    document.getElementById("stockModal").style.display = "flex";
  };

  window.closeStockModal = function () {
    document.getElementById("stockModal").style.display = "none";
  };

  document.getElementById("stockForm").addEventListener("submit", function (e) {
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

  document.getElementById("searchInput").addEventListener("input", renderItems);
  document
    .getElementById("categoryFilter")
    .addEventListener("change", renderItems);

  renderAll();
}

// ==========================================
// AUTENTIKASI UPGRADE (LOGIN, REGISTER & LOGOUT)
// ==========================================
const USERS_KEY = "inventory_users";
const SESSION_KEY = "inventory_current_user";
const REMEMBER_KEY = "inventory_remember_username";

function getUsers() {
  const users = JSON.parse(localStorage.getItem(USERS_KEY));
  if (!users || users.length === 0) {
    const defaultAdmin = [
      {
        name: "Administrator",
        username: "admin",
        password: "123",
        role: "Administrator",
      },
    ];
    localStorage.setItem(USERS_KEY, JSON.stringify(defaultAdmin));
    return defaultAdmin;
  }
  return users;
}

function showToast(message, type = "success") {
  const toastBox = document.getElementById("toastBox");
  if (!toastBox) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toastBox.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  if (input.type === "password") {
    input.type = "text";
    btn.textContent = "🙈";
  } else {
    input.type = "password";
    btn.textContent = "👁️";
  }
}

function checkPasswordStrength(password) {
  const bar = document.getElementById("strengthBar");
  const text = document.getElementById("strengthText");
  if (!bar || !text) return;

  if (password.length === 0) {
    bar.style.width = "0%";
    text.textContent = "";
    return;
  }

  let score = 0;
  if (password.length >= 6) score++;
  if (/[A-Z]/.test(password) && /[0-9]/.test(password)) score++;
  if (password.length >= 8 && /[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) {
    bar.style.width = "35%";
    bar.style.background = "#d33b3b";
    text.textContent = "Kekuatan password: Lemah";
  } else if (score === 2) {
    bar.style.width = "70%";
    bar.style.background = "#e59a26";
    text.textContent = "Kekuatan password: Sedang";
  } else {
    bar.style.width = "100%";
    bar.style.background = "#16864f";
    text.textContent = "Kekuatan password: Kuat";
  }
}

// PROSES REGISTER (Hanya aktif di register.html)
const registerForm = document.getElementById("registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", function (e) {
    e.preventDefault();

    const name = document.getElementById("regName").value.trim();
    const username = document.getElementById("regUsername").value.trim();
    const role = document.getElementById("regRole").value;
    const password = document.getElementById("regPassword").value;
    const confirm = document.getElementById("regConfirm").value;
    const errorEl = document.getElementById("registerError");

    if (password !== confirm) {
      errorEl.textContent = "Konfirmasi password tidak cocok!";
      showToast("Konfirmasi password tidak cocok!", "error");
      return;
    }

    const users = getUsers();
    const exists = users.some(
      (u) => u.username.toLowerCase() === username.toLowerCase(),
    );

    if (exists) {
      errorEl.textContent = "Username sudah terdaftar, pilih yang lain!";
      showToast("Username sudah digunakan!", "error");
      return;
    }

    users.push({ name, username, password, role });
    localStorage.setItem(USERS_KEY, JSON.stringify(users));

    errorEl.textContent = "";
    showToast("Registrasi berhasil! Mengalihkan ke login...", "success");
    setTimeout(() => {
      window.location.href = "login.html";
    }, 1200);
  });
}

// PROSES LOGIN (Hanya aktif di login.html)
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  const savedUsername = localStorage.getItem(REMEMBER_KEY);
  if (savedUsername) {
    document.getElementById("loginUsername").value = savedUsername;
    document.getElementById("rememberMe").checked = true;
  }

  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();

    const username = document.getElementById("loginUsername").value.trim();
    const password = document.getElementById("loginPassword").value;
    const remember = document.getElementById("rememberMe").checked;
    const errorEl = document.getElementById("loginError");

    const users = getUsers();
    const validUser = users.find(
      (u) => u.username === username && u.password === password,
    );

    if (!validUser) {
      errorEl.textContent = "Username atau password salah!";
      showToast("Login gagal! Periksa kembali akun Anda.", "error");
      return;
    }

    if (remember) {
      localStorage.setItem(REMEMBER_KEY, username);
    } else {
      localStorage.removeItem(REMEMBER_KEY);
    }

    localStorage.setItem(SESSION_KEY, JSON.stringify(validUser));
    errorEl.textContent = "";
    showToast(`Selamat datang, ${validUser.name}!`, "success");
    setTimeout(() => {
      window.location.href = "index.html";
    }, 900);
  });
}

// TAMPILKAN NAMA + ROLE USER & FUNGSI LOGOUT (Hanya aktif di index.html)
const userNameEl = document.getElementById("loggedUserName");
if (userNameEl) {
  const currentUser = JSON.parse(localStorage.getItem(SESSION_KEY));
  if (currentUser && currentUser.name) {
    userNameEl.textContent = currentUser.name;
    const roleEl = document.getElementById("loggedUserRole");
    if (roleEl) {
      roleEl.textContent = currentUser.role || "Administrator";
    }
  }
}

function logoutUser() {
  if (confirm("Yakin ingin keluar dari sistem?")) {
    localStorage.removeItem(SESSION_KEY);
    window.location.href = "login.html";
  }
}
