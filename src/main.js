// AUEB-WEB-2026
const form = document.querySelector("#user-form");
const dateInput = document.querySelector("#registrationDate");
const tableBody = document.querySelector("#users-table-body");
const formMessage = document.querySelector("#form-message");
const searchInput = document.querySelector("#user-search");
const roleFilter = document.querySelector("#role-filter");
const sortBy = document.querySelector("#sort-by");
const sortDirection = document.querySelector("#sort-direction");
let ascending = true;
let editingUserId = null;

// Το input type="date" περιμένει ημερομηνία σε μορφή YYYY-MM-DD.
const today = new Date();
const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60_000)
  .toISOString()
  .slice(0, 10);
dateInput.value = localToday;

class User {
  constructor({ firstName, lastName, email, role, registrationDate, password }) {
    this.id = crypto.randomUUID();
    this.firstName = firstName;
    this.lastName = lastName;
    this.email = email;
    this.role = role;
    this.registrationDate = registrationDate;
    this.password = password;
  }
}

class UserStore {
  constructor() {
    try {
      this.users = JSON.parse(localStorage.getItem("users") || "[]");
    } catch {
      this.users = [];
    }
  }

  hasEmail(email, exceptId = null) {
    return this.users.some(
      user => user.id !== exceptId && user.email.toLowerCase() === email.toLowerCase()
    );
  }

  add(user) {
    if (this.hasEmail(user.email)) return false;
    this.users.push(user);
    this.save();
    return true;
  }

  update(id, values) {
    if (this.hasEmail(values.email, id)) return false;
    const index = this.users.findIndex(user => user.id === id);
    if (index === -1) return false;

    const updates = { ...values };
    delete updates.confirmPassword;
    if (!updates.password) delete updates.password;
    this.users[index] = { ...this.users[index], ...updates, id };
    this.save();
    return true;
  }

  delete(id) {
    this.users = this.users.filter(user => user.id !== id);
    this.save();
  }

  save() {
    localStorage.setItem("users", JSON.stringify(this.users));
  }
}

const userStore = new UserStore();
const fields = ["firstName", "lastName", "email", "password", "confirmPassword"];
const statusElements = new Map();

for (const name of fields) {
  const field = form.elements.namedItem(name);
  const status = document.createElement("small");
  status.setAttribute("aria-live", "polite");
  field.insertAdjacentElement("afterend", status);
  statusElements.set(name, status);
}

function validateField(field) {
  field.setCustomValidity("");

  if (field.name === "firstName" || field.name === "lastName") {
    const greekUppercaseName = /^[Α-Ω]+(?:[ -][Α-Ω]+)*$/;
    if (field.value && !greekUppercaseName.test(field.value)) {
      field.setCustomValidity("Χρησιμοποίησε κεφαλαία ελληνικά χωρίς τόνους.");
    }
  }

  if (field.name === "email" && field.value) {
    if (userStore.hasEmail(field.value.trim(), editingUserId)) {
      field.setCustomValidity("Υπάρχει ήδη χρήστης με αυτό το email.");
    }
  }

  if (field.name === "password" && field.value) {
    const hasLength = field.value.length >= 8;
    const hasLetter = /[A-Za-zΑ-Ωα-ω]/.test(field.value);
    const hasNumber = /[0-9]/.test(field.value);
    const hasSymbol = /[!@#$%^&*]/.test(field.value);
    if (!hasLength || !hasLetter || !hasNumber || !hasSymbol) {
      field.setCustomValidity("Χρειάζονται 8+ χαρακτήρες, γράμμα, αριθμός και σύμβολο !@#$%^&*.");
    }
  }

  if (field.name === "confirmPassword" && (field.value || form.elements.password.value)) {
    if (field.value !== form.elements.password.value) {
      field.setCustomValidity("Τα passwords δεν ταιριάζουν.");
    }
  }

  const status = statusElements.get(field.name);
  if (!field.value) status.textContent = "";
  else if (field.validity.valid) status.textContent = "Έγκυρο";
  else status.textContent = field.validationMessage;
  status.classList.toggle("is-valid", Boolean(field.value) && field.validity.valid);
}

for (const name of fields) {
  const field = form.elements.namedItem(name);
  field.addEventListener("input", () => {
    validateField(field);
    if (name === "password") validateField(form.elements.confirmPassword);
  });
  field.addEventListener("blur", () => validateField(field));
}

function getVisibleUsers() {
  const keyword = searchInput.value.trim().toLocaleLowerCase("el");
  const selectedRole = roleFilter.value;
  const key = sortBy.value;

  return userStore.users
    .filter(user => {
      const matchesSearch = [user.firstName, user.lastName, user.email]
        .some(value => value.toLocaleLowerCase("el").includes(keyword));
      const matchesRole = selectedRole === "all" || user.role === selectedRole;
      return matchesSearch && matchesRole;
    })
    .sort((a, b) => {
      const result = String(a[key]).localeCompare(String(b[key]), "el", { sensitivity: "base" });
      return ascending ? result : -result;
    });
}

function renderUsers() {
  tableBody.replaceChildren();
  const visibleUsers = getVisibleUsers();

  if (visibleUsers.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.textContent = "Δεν βρέθηκαν χρήστες";
    row.append(cell);
    tableBody.append(row);
    return;
  }

  for (const user of visibleUsers) {
    const row = document.createElement("tr");
    const values = [user.firstName, user.lastName, user.email, user.role, user.registrationDate];
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }

    const actions = document.createElement("td");
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.dataset.action = "edit";
    editButton.dataset.id = user.id;
    editButton.textContent = "Επεξεργασία";

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.dataset.action = "delete";
    deleteButton.dataset.id = user.id;
    deleteButton.textContent = "Διαγραφή";

    actions.append(editButton, deleteButton);
    row.append(actions);
    tableBody.append(row);
  }
}

searchInput.addEventListener("input", renderUsers);
roleFilter.addEventListener("change", renderUsers);
sortBy.addEventListener("change", renderUsers);
sortDirection.addEventListener("click", () => {
  ascending = !ascending;
  sortDirection.textContent = ascending ? "Αύξουσα ↑" : "Φθίνουσα ↓";
  renderUsers();
});

function resetForm() {
  form.reset();
  editingUserId = null;
  dateInput.value = localToday;
  form.elements.password.required = true;
  form.elements.confirmPassword.required = true;
  form.querySelector('button[type="submit"]').textContent = "Προσθήκη πελάτη";
  for (const name of fields) {
    form.elements.namedItem(name).setCustomValidity("");
    statusElements.get(name).textContent = "";
    statusElements.get(name).classList.remove("is-valid");
  }
}

tableBody.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const user = userStore.users.find(item => item.id === button.dataset.id);
  if (!user) return;

  if (button.dataset.action === "edit") {
    editingUserId = user.id;
    for (const name of ["firstName", "lastName", "email", "role", "registrationDate"]) {
      form.elements.namedItem(name).value = user[name];
    }
    // Κενό password στην επεξεργασία σημαίνει ότι διατηρείται το υπάρχον.
    form.elements.password.value = "";
    form.elements.confirmPassword.value = "";
    form.elements.password.required = false;
    form.elements.confirmPassword.required = false;
    form.querySelector('button[type="submit"]').textContent = "Αποθήκευση αλλαγών";
    formMessage.textContent = "Επεξεργάζεσαι τον πελάτη. Άφησε το password κενό για να διατηρηθεί.";
    form.elements.firstName.focus();
    return;
  }

  if (button.dataset.action === "delete" && confirm(`Να διαγραφεί ο πελάτης ${user.firstName} ${user.lastName};`)) {
    userStore.delete(user.id);
    if (editingUserId === user.id) resetForm();
    renderUsers();
    formMessage.textContent = "Ο πελάτης διαγράφηκε.";
  }
});

form.addEventListener("submit", event => {
  event.preventDefault();
  formMessage.textContent = "";
  for (const name of fields) validateField(form.elements.namedItem(name));
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const values = Object.fromEntries(new FormData(form).entries());
  const saved = editingUserId
    ? userStore.update(editingUserId, values)
    : userStore.add(new User(values));

  if (!saved) {
    form.elements.email.setCustomValidity("Υπάρχει ήδη χρήστης με αυτό το email.");
    validateField(form.elements.email);
    return;
  }

  renderUsers();
  const wasEditing = Boolean(editingUserId);
  resetForm();
  formMessage.textContent = wasEditing ? "Οι αλλαγές αποθηκεύτηκαν." : "Ο πελάτης προστέθηκε.";
});

renderUsers();
