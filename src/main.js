// AUEB-WEB-2026
const form = document.querySelector("#user-form");
const dateInput = document.querySelector("#registrationDate");
const tableBody = document.querySelector("#users-table-body");
const formMessage = document.querySelector("#form-message");
const searchInput = document.querySelector("#user-search");
const roleFilter = document.querySelector("#role-filter");
const sortBy = document.querySelector("#sort-by");
const sortDirection = document.querySelector("#sort-direction");
const pagination = document.querySelector("#pagination");
const prevPage = document.querySelector("#prev-page");
const nextPage = document.querySelector("#next-page");
const pageInfo = document.querySelector("#page-info");
const undoBar = document.querySelector("#undo-bar");
const undoText = document.querySelector("#undo-text");
const undoButton = document.querySelector("#undo-button");
const PAGE_SIZE = 10;
const UNDO_SECONDS = 6;
let ascending = true;
let editingUserId = null;
let currentPage = 1;
let lastDeleted = null; // { user, index } για την αναίρεση διαγραφής
let undoTimer = null;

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

  // Αναζήτηση με λέξη-κλειδί (όνομα, επώνυμο, email) και φίλτρο ρόλου.
  search(keyword = "", role = "all") {
    const term = keyword.trim().toLocaleLowerCase("el");
    return this.users.filter(user => {
      const matchesSearch = [user.firstName, user.lastName, user.email]
        .some(value => value.toLocaleLowerCase("el").includes(term));
      const matchesRole = role === "all" || user.role === role;
      return matchesSearch && matchesRole;
    });
  }

  // Επιστρέφει τον χρήστη και τη θέση του, ώστε να γίνεται αναίρεση.
  delete(id) {
    const index = this.users.findIndex(user => user.id === id);
    if (index === -1) return null;
    const [user] = this.users.splice(index, 1);
    this.save();
    return { user, index };
  }

  // Επαναφέρει διαγραμμένο χρήστη στην αρχική του θέση.
  restore(user, index) {
    if (this.hasEmail(user.email)) return false;
    this.users.splice(Math.min(index, this.users.length), 0, user);
    this.save();
    return true;
  }

  save() {
    localStorage.setItem("users", JSON.stringify(this.users));
  }
}

const userStore = new UserStore();
const fields = ["firstName", "lastName", "email", "role", "registrationDate", "password", "confirmPassword"];
const statusElements = new Map();
const passwordRules = {
  length: value => value.length >= 8,
  letter: value => /[A-Za-zΑ-Ωα-ω]/.test(value),
  number: value => /[0-9]/.test(value),
  symbol: value => /[!@#$%^&*]/.test(value)
};
const ruleItems = document.querySelectorAll("#password-rules li");

// Ενημερώνει τις ενδείξεις ✔ / ✘ για κάθε κανόνα του password.
function updatePasswordRules(value) {
  for (const item of ruleItems) {
    const passed = passwordRules[item.dataset.rule](value);
    item.classList.toggle("passed", passed);
    item.dataset.mark = passed ? "✔" : "✘";
  }
}
updatePasswordRules("");

for (const name of fields) {
  const field = form.elements.namedItem(name);
  const status = document.createElement("small");
  status.setAttribute("aria-live", "polite");
  field.insertAdjacentElement("afterend", status);
  statusElements.set(name, status);
}

// showEmpty: σε blur/submit δείχνει μήνυμα και για κενά υποχρεωτικά πεδία.
function validateField(field, showEmpty = false) {
  field.setCustomValidity("");
  const value = field.name === "password" || field.name === "confirmPassword"
    ? field.value
    : field.value.trim();

  if (field.name === "firstName" || field.name === "lastName") {
    const greekUppercaseName = /^[Α-Ω]+(?:[ -][Α-Ω]+)*$/;
    if (value && !greekUppercaseName.test(value)) {
      field.setCustomValidity("Χρησιμοποίησε κεφαλαία ελληνικά χωρίς τόνους.");
    }
  }

  if (field.name === "email" && value) {
    if (field.validity.typeMismatch || field.validity.patternMismatch) {
      field.setCustomValidity("Μη έγκυρη μορφή email (π.χ. onoma@domain.gr).");
    } else if (userStore.hasEmail(value, editingUserId)) {
      field.setCustomValidity("Υπάρχει ήδη χρήστης με αυτό το email.");
    }
  }

  if (field.name === "password") {
    updatePasswordRules(value);
    if (value && !Object.values(passwordRules).every(rule => rule(value))) {
      field.setCustomValidity("Χρειάζονται 8+ χαρακτήρες, γράμμα, αριθμός και σύμβολο !@#$%^&*.");
    }
  }

  if (field.name === "confirmPassword" && (value || form.elements.password.value)) {
    if (value !== form.elements.password.value) {
      field.setCustomValidity("Τα passwords δεν ταιριάζουν.");
    }
  }

  if (!value && field.required) field.setCustomValidity("Το πεδίο είναι υποχρεωτικό.");

  const status = statusElements.get(field.name);
  const valid = field.validity.valid;
  if (!value && !(showEmpty && !valid)) status.textContent = "";
  else if (valid) status.textContent = "Έγκυρο";
  else status.textContent = field.validationMessage;
  status.classList.toggle("is-valid", Boolean(value) && valid);
}

for (const name of fields) {
  const field = form.elements.namedItem(name);
  const eventName = field.tagName === "SELECT" ? "change" : "input";
  field.addEventListener(eventName, () => {
    validateField(field);
    if (name === "password") validateField(form.elements.confirmPassword);
  });
  field.addEventListener("blur", () => validateField(field, true));
}

function getVisibleUsers() {
  const key = sortBy.value;

  return userStore.search(searchInput.value, roleFilter.value)
    .sort((a, b) => {
      const result = String(a[key]).localeCompare(String(b[key]), "el", { sensitivity: "base" });
      return ascending ? result : -result;
    });
}

const sortHeaders = document.querySelectorAll("#users-table th[data-sort]");

function renderUsers() {
  for (const th of sortHeaders) {
    if (th.dataset.sort === sortBy.value) th.setAttribute("aria-sort", ascending ? "ascending" : "descending");
    else th.removeAttribute("aria-sort");
  }
  tableBody.replaceChildren();
  const visibleUsers = getVisibleUsers();

  // Σελιδοποίηση: εφαρμόζεται μετά την αναζήτηση, το φίλτρο και την ταξινόμηση.
  const totalPages = Math.max(1, Math.ceil(visibleUsers.length / PAGE_SIZE));
  currentPage = Math.min(Math.max(currentPage, 1), totalPages);
  pagination.hidden = totalPages <= 1;
  pageInfo.textContent = `Σελίδα ${currentPage} από ${totalPages}`;
  prevPage.disabled = currentPage === 1;
  nextPage.disabled = currentPage === totalPages;

  if (visibleUsers.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.textContent = "Δεν βρέθηκαν χρήστες";
    row.append(cell);
    tableBody.append(row);
    return;
  }

  const start = (currentPage - 1) * PAGE_SIZE;
  for (const user of visibleUsers.slice(start, start + PAGE_SIZE)) {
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

// Όταν αλλάζει η αναζήτηση, το φίλτρο ή η ταξινόμηση, επιστρέφουμε στην πρώτη σελίδα.
function renderFromFirstPage() {
  currentPage = 1;
  renderUsers();
}

searchInput.addEventListener("input", renderFromFirstPage);
roleFilter.addEventListener("change", renderFromFirstPage);
sortBy.addEventListener("change", renderFromFirstPage);
prevPage.addEventListener("click", () => {
  currentPage--;
  renderUsers();
});
nextPage.addEventListener("click", () => {
  currentPage++;
  renderUsers();
});

function setDirection(isAscending) {
  ascending = isAscending;
  sortDirection.textContent = ascending ? "Αύξουσα ↑" : "Φθίνουσα ↓";
  renderFromFirstPage();
}

sortDirection.addEventListener("click", () => setDirection(!ascending));

// Κλικ στην επικεφαλίδα: ταξινόμηση με αυτή τη στήλη, δεύτερο κλικ αλλάζει κατεύθυνση.
for (const th of sortHeaders) {
  th.querySelector("button").addEventListener("click", () => {
    if (sortBy.value === th.dataset.sort) {
      setDirection(!ascending);
    } else {
      sortBy.value = th.dataset.sort;
      setDirection(true);
    }
  });
}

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
  updatePasswordRules("");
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
    const deleted = userStore.delete(user.id);
    if (editingUserId === user.id) resetForm();
    renderUsers();
    if (deleted) showUndo(deleted);
  }
});

// Δείχνει για λίγα δευτερόλεπτα μήνυμα με κουμπί «Αναίρεση».
function showUndo(deleted) {
  lastDeleted = deleted;
  undoText.textContent = `Ο πελάτης ${deleted.user.firstName} ${deleted.user.lastName} διαγράφηκε.`;
  undoBar.hidden = false;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hideUndo, UNDO_SECONDS * 1000);
}

function hideUndo() {
  clearTimeout(undoTimer);
  undoBar.hidden = true;
  lastDeleted = null;
}

undoButton.addEventListener("click", () => {
  if (!lastDeleted) return;
  const { user, index } = lastDeleted;
  const restored = userStore.restore(user, index);
  hideUndo();
  renderUsers();
  formMessage.textContent = restored
    ? `Ο πελάτης ${user.firstName} ${user.lastName} επαναφέρθηκε.`
    : "Δεν έγινε επαναφορά: υπάρχει ήδη χρήστης με αυτό το email.";
});

form.addEventListener("submit", event => {
  event.preventDefault();
  formMessage.textContent = "";
  for (const name of fields) validateField(form.elements.namedItem(name), true);
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const values = Object.fromEntries(new FormData(form).entries());
  for (const name of ["firstName", "lastName", "email"]) values[name] = values[name].trim();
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
