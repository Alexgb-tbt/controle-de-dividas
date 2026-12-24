const form = document.querySelector("#debt-form");
const monthInput = document.querySelector("#month");
const nameInput = document.querySelector("#name");
const valueInput = document.querySelector("#value");
const dueDateInput = document.querySelector("#due-date");
const installmentCountInput = document.querySelector("#installment-count");
const recurringInput = document.querySelector("#recurring");
const submitDebtButton = document.querySelector("#submit-debt");
const companyOneInput = document.querySelector("#company-one");
const companyTwoInput = document.querySelector("#company-two");
const salaryOneInput = document.querySelector("#salary-one");
const salaryTwoInput = document.querySelector("#salary-two");
const list = document.querySelector("#list");
const totalElement = document.querySelector("#total");
const pendingElement = document.querySelector("#pending");
const paidElement = document.querySelector("#paid");
const balanceElement = document.querySelector("#balance");
const countElement = document.querySelector("#count");
const authScreen = document.querySelector("#auth-screen");
const appShell = document.querySelector("#app-shell");
const authForm = document.querySelector("#auth-form");
const emailInput = document.querySelector("#auth-email");
const passwordInput = document.querySelector("#auth-password");
const authMessage = document.querySelector("#auth-message");
const syncStatus = document.querySelector("#sync-status");

const config = window.APP_CONFIG || {};
const supabaseUrl = String(config.supabaseUrl || "").replace(/\/$/, "");
const publishableKey = config.publishableKey || "";
const sessionKey = "finance-auth-session";
const userKey = "finance-cloud-user";
const debtKey = "monthly-debts";
const salaryKey = "monthly-salaries";
const namesKey = "employment-names";
let editingDebtId = null;

const today = new Date();
const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
monthInput.value = currentMonth;
dueDateInput.value = `${currentMonth}-${String(today.getDate()).padStart(2, "0")}`;

function readStorage(key, fallback) {
  const value = localStorage.getItem(key);
  return value ? JSON.parse(value) : fallback;
}

let debts = readStorage(debtKey, []);
let salaries = readStorage(salaryKey, {});
let employmentNames = readStorage(namesKey, ["Emprego 1", "Emprego 2"]);
let authSession = readStorage(sessionKey, null);
let syncQueue = Promise.resolve();

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function showAuth(message = "", isError = false) {
  authScreen.hidden = false;
  appShell.hidden = true;
  authMessage.textContent = message;
  authMessage.classList.toggle("error", isError);
}

function showApp() {
  authScreen.hidden = true;
  appShell.hidden = false;
}

function setSyncStatus(message, isError = false) {
  syncStatus.textContent = message;
  syncStatus.classList.toggle("error", isError);
}

function getPayload() {
  return { debts, salaries, employmentNames };
}

function normalizePayload(payload) {
  const value = payload && typeof payload === "object" ? payload : {};
  return {
    debts: Array.isArray(value.debts) ? value.debts : [],
    salaries: value.salaries && typeof value.salaries === "object" ? value.salaries : {},
    employmentNames: Array.isArray(value.employmentNames)
      ? [value.employmentNames[0] || "Emprego 1", value.employmentNames[1] || "Emprego 2"]
      : ["Emprego 1", "Emprego 2"],
  };
}

function saveLocal() {
  localStorage.setItem(debtKey, JSON.stringify(debts));
  localStorage.setItem(salaryKey, JSON.stringify(salaries));
  localStorage.setItem(namesKey, JSON.stringify(employmentNames));
}

function applyPayload(payload) {
  const normalized = normalizePayload(payload);
  debts = normalized.debts;
  salaries = normalized.salaries;
  employmentNames = normalized.employmentNames;
  saveLocal();
}

function mergePayload(localPayload, cloudPayload) {
  const local = normalizePayload(localPayload);
  const cloud = normalizePayload(cloudPayload);
  const byId = new Map();

  local.debts.forEach((debt) => byId.set(debt.id, debt));
  cloud.debts.forEach((debt) => byId.set(debt.id, debt));

  return {
    debts: [...byId.values()],
    salaries: { ...local.salaries, ...cloud.salaries },
    employmentNames: cloud.employmentNames || local.employmentNames,
  };
}

function hasLocalData(payload) {
  const value = normalizePayload(payload);
  return value.debts.length > 0 ||
    Object.keys(value.salaries).length > 0 ||
    value.employmentNames.some((name, index) => name !== `Emprego ${index + 1}`);
}

function dateForMonth(startDate, month) {
  const day = Number(startDate.slice(8, 10));
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return `${month}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

function monthOffset(startMonth, month) {
  const [startYear, startMonthNumber] = startMonth.split("-").map(Number);
  const [year, monthNumber] = month.split("-").map(Number);
  return (year - startYear) * 12 + monthNumber - startMonthNumber;
}

function getInstallmentCount(debt) {
  return Number.isInteger(debt.installments) && debt.installments > 0
    ? debt.installments
    : 1;
}

function render() {
  const month = monthInput.value;
  const monthlyDebts = debts
    .flatMap((debt) => {
      if (debt.recurring) {
        if (debt.month > month) return [];

        return [{
          ...debt,
          dueDate: dateForMonth(debt.dueDate, month),
          paid: (debt.paidMonths || []).includes(month),
          occurrenceMonth: month,
        }];
      }

      const installmentCount = getInstallmentCount(debt);
      const installmentNumber = monthOffset(debt.month, month) + 1;
      if (installmentNumber < 1 || installmentNumber > installmentCount) return [];
      if (installmentCount === 1) return debt.month === month ? [debt] : [];

      return [{
        ...debt,
        dueDate: dateForMonth(debt.dueDate, month),
        paid: (debt.paidMonths || []).includes(month),
        occurrenceMonth: month,
        installmentNumber,
        installmentCount,
      }];
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const total = monthlyDebts.reduce((sum, debt) => sum + debt.value, 0);
  const paid = monthlyDebts
    .filter((debt) => debt.paid)
    .reduce((sum, debt) => sum + debt.value, 0);
  const pending = total - paid;

  totalElement.textContent = money.format(total);
  pendingElement.textContent = money.format(pending);
  paidElement.textContent = money.format(paid);
  const monthlySalaries = salaries[month];
  const salaryOne = typeof monthlySalaries === "number"
    ? monthlySalaries
    : Number(monthlySalaries?.first || 0);
  const salaryTwo = typeof monthlySalaries === "number"
    ? 0
    : Number(monthlySalaries?.second || 0);
  companyOneInput.value = employmentNames[0] || "Emprego 1";
  companyTwoInput.value = employmentNames[1] || "Emprego 2";
  salaryOneInput.value = salaryOne ? salaryOne.toFixed(2) : "";
  salaryTwoInput.value = salaryTwo ? salaryTwo.toFixed(2) : "";
  balanceElement.textContent = money.format(salaryOne + salaryTwo - pending);
  countElement.textContent = `${monthlyDebts.length} ${monthlyDebts.length === 1 ? "conta" : "contas"}`;

  if (monthlyDebts.length === 0) {
    list.innerHTML = '<div class="empty">Nenhuma dívida neste mês</div>';
    return;
  }

  list.innerHTML = monthlyDebts.map((debt) => {
    const debtLabel = debt.recurring
      ? "recorrência"
      : getInstallmentCount(debt) > 1
        ? "parcelamento"
        : "dívida";

    return `
      <article class="debt ${debt.paid ? "paid" : ""}">
        <span class="debt-name">${escapeHtml(debt.name)}${debt.installmentNumber ? `<small class="installment-label">Parcela ${debt.installmentNumber}/${debt.installmentCount}</small>` : ""}</span>
        <span class="debt-date">${formatDate(debt.dueDate)}</span>
        <span class="debt-value">${money.format(debt.value)}</span>
        <button class="status-button" type="button" data-action="toggle" data-id="${debt.id}"
          data-month="${debt.occurrenceMonth || debt.month}"
          aria-label="${debt.paid ? "Marcar como pendente" : "Marcar como paga"}">
          <span class="status ${debt.paid ? "paid-status" : ""}">
            <span class="status-dot"></span>${debt.paid ? "Pago" : "Pendente"}${debt.recurring ? " · Recorrente" : ""}
          </span>
        </button>
        <div class="debt-actions">
          <button class="edit-debt" type="button" data-action="edit" data-id="${debt.id}"
            aria-label="Editar ${debtLabel}" title="Editar ${debtLabel}">✎</button>
          <button class="delete" type="button" data-action="delete" data-id="${debt.id}"
            aria-label="Excluir ${debtLabel}" title="Excluir ${debtLabel}">×</button>
        </div>
      </article>
    `;
  }).join("");
}

function formatDate(date) {
  return new Intl.DateTimeFormat("pt-BR").format(new Date(`${date}T12:00:00`));
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

async function apiRequest(path, options = {}, accessToken = publishableKey) {
  const headers = new Headers(options.headers || {});
  headers.set("apikey", publishableKey);
  headers.set("Authorization", `Bearer ${accessToken}`);
  if (options.body) headers.set("Content-Type", "application/json");

  const response = await fetch(`${supabaseUrl}${path}`, { ...options, headers });
  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("O Supabase retornou uma resposta inesperada.");
    }
  }

  if (!response.ok) {
    throw new Error(data?.msg || data?.message || data?.error_description || `Erro ${response.status} do Supabase.`);
  }

  return data;
}

function saveSession(session) {
  if (!session?.access_token || !session?.user?.id) {
    throw new Error("O Supabase não retornou uma sessão válida.");
  }

  authSession = {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: Date.now() + Number(session.expires_in || 3600) * 1000,
    user: session.user,
  };
  localStorage.setItem(sessionKey, JSON.stringify(authSession));
}

async function ensureSession() {
  if (!authSession) throw new Error("Entre novamente para sincronizar seus dados.");
  if (authSession.expires_at > Date.now() + 60000) return authSession;

  const refreshed = await apiRequest("/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    body: JSON.stringify({ refresh_token: authSession.refresh_token }),
  });
  saveSession(refreshed);
  return authSession;
}

async function writeCloud(payload) {
  const session = await ensureSession();
  await apiRequest("/rest/v1/personal_finance_data?on_conflict=user_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      user_id: session.user.id,
      payload,
      updated_at: new Date().toISOString(),
    }),
  }, session.access_token);
  localStorage.setItem(userKey, session.user.id);
}

function persistAndSync() {
  saveLocal();
  if (!authSession) return;

  const payload = getPayload();
  setSyncStatus("Salvando no Supabase…");
  syncQueue = syncQueue
    .then(() => writeCloud(payload))
    .then(() => setSyncStatus("Sincronizado com o Supabase"))
    .catch((error) => setSyncStatus(`Falha ao sincronizar: ${error.message}`, true));
  return syncQueue;
}

async function loadCloudData() {
  const session = await ensureSession();
  setSyncStatus("Carregando seus dados…");
  const rows = await apiRequest(
    `/rest/v1/personal_finance_data?select=payload&user_id=eq.${encodeURIComponent(session.user.id)}`,
    {},
    session.access_token,
  );

  const marker = localStorage.getItem(userKey);
  if (marker && marker !== session.user.id) {
    debts = [];
    salaries = {};
    employmentNames = ["Emprego 1", "Emprego 2"];
    saveLocal();
  }

  if (rows.length > 0) {
    const payload = marker === session.user.id
      ? normalizePayload(rows[0].payload)
      : mergePayload(getPayload(), rows[0].payload);
    applyPayload(payload);
  }

  showApp();
  render();

  if (rows.length === 0 || marker !== session.user.id) {
    await writeCloud(getPayload());
  }
  localStorage.setItem(userKey, session.user.id);
  setSyncStatus("Sincronizado com o Supabase");
}

async function signIn(event) {
  event.preventDefault();
  showAuth("Conectando ao Supabase…");

  try {
    const session = await apiRequest("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: emailInput.value.trim(), password: passwordInput.value }),
    });
    saveSession(session);
    passwordInput.value = "";
    await loadCloudData();
  } catch (error) {
    showAuth(error.message, true);
  }
}

async function signUp() {
  showAuth("Criando sua conta…");

  try {
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const result = await apiRequest(`/auth/v1/signup?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: "POST",
      body: JSON.stringify({ email: emailInput.value.trim(), password: passwordInput.value }),
    });

    if (result?.access_token) {
      saveSession(result);
      passwordInput.value = "";
      await loadCloudData();
    } else {
      passwordInput.value = "";
      showAuth("Conta criada. Confira seu e-mail para confirmar e depois entre no app.");
    }
  } catch (error) {
    showAuth(error.message, true);
  }
}

async function signOut() {
  if (!authSession) return;
  setSyncStatus("Saindo…");

  try {
    await apiRequest("/auth/v1/logout", { method: "POST" }, authSession.access_token);
    authSession = null;
    localStorage.removeItem(sessionKey);
    showAuth("Você saiu da conta.");
  } catch (error) {
    setSyncStatus(`Não foi possível sair: ${error.message}`, true);
  }
}

function formatDateForInput(date) {
  const day = String(today.getDate()).padStart(2, "0");
  return `${date}-${day}`;
}

function updateInstallmentCountInput() {
  installmentCountInput.setCustomValidity("");
  installmentCountInput.disabled = recurringInput.checked;
  if (recurringInput.checked) installmentCountInput.value = "1";
}

function resetDebtForm() {
  editingDebtId = null;
  form.reset();
  submitDebtButton.textContent = "Adicionar";
  updateInstallmentCountInput();
  dueDateInput.value = formatDateForInput(monthInput.value);
}

installmentCountInput.addEventListener("input", () => {
  installmentCountInput.setCustomValidity("");
});
recurringInput.addEventListener("change", updateInstallmentCountInput);
updateInstallmentCountInput();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = nameInput.value.trim();
  const value = Number(valueInput.value);
  const dueDate = dueDateInput.value;
  const installmentCount = recurringInput.checked ? 1 : Number(installmentCountInput.value);
  if (!name || !value || !dueDate) return;
  if (!Number.isInteger(installmentCount) || installmentCount < 1) {
    installmentCountInput.setCustomValidity("Informe uma quantidade inteira de parcelas.");
    installmentCountInput.reportValidity();
    return;
  }

  const month = dueDate.slice(0, 7);
  const updatedFields = {
    name,
    value,
    dueDate,
    month,
    recurring: recurringInput.checked,
    installments: installmentCount,
  };

  if (editingDebtId) {
    const existing = debts.find((debt) => debt.id === editingDebtId);
    if (!existing) {
      setSyncStatus("A dívida selecionada não foi encontrada.", true);
      return;
    }

    const wasSeries = existing.recurring || getInstallmentCount(existing) > 1;
    const isSeries = updatedFields.recurring || updatedFields.installments > 1;
    let paidMonths = wasSeries && Array.isArray(existing.paidMonths)
      ? [...existing.paidMonths]
      : [];

    if (!wasSeries && isSeries && existing.paid) paidMonths.push(month);
    if (isSeries && !updatedFields.recurring && updatedFields.installments > 1) {
      paidMonths = paidMonths.filter((paidMonth) => {
        const offset = monthOffset(month, paidMonth);
        return offset >= 0 && offset < updatedFields.installments;
      });
    }

    const paid = wasSeries ? paidMonths.includes(month) : existing.paid;
    debts = debts.map((debt) => debt.id === editingDebtId
      ? {
        ...debt,
        ...updatedFields,
        paid: isSeries ? false : paid,
        paidMonths: isSeries ? paidMonths : [],
      }
      : debt);
  } else {
    debts.push({
      id: crypto.randomUUID(),
      ...updatedFields,
      paid: false,
      paidMonths: [],
    });
  }

  monthInput.value = month;
  resetDebtForm();
  form.hidden = true;
  render();
  await persistAndSync();
});

monthInput.addEventListener("change", render);

function saveSalaries() {
  const month = monthInput.value;
  const salaryOne = Number(salaryOneInput.value);
  const salaryTwo = Number(salaryTwoInput.value);
  if (!month || !Number.isFinite(salaryOne) || !Number.isFinite(salaryTwo) || salaryOne < 0 || salaryTwo < 0) return;

  salaries[month] = { first: salaryOne, second: salaryTwo };
  render();
  void persistAndSync();
}

salaryOneInput.addEventListener("change", saveSalaries);
salaryTwoInput.addEventListener("change", saveSalaries);

function saveEmploymentNames() {
  employmentNames = [
    companyOneInput.value.trim() || "Emprego 1",
    companyTwoInput.value.trim() || "Emprego 2",
  ];
  render();
  void persistAndSync();
}

companyOneInput.addEventListener("change", saveEmploymentNames);
companyTwoInput.addEventListener("change", saveEmploymentNames);

list.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const debt = debts.find((item) => item.id === button.dataset.id);
  if (!debt) return;

  if (button.dataset.action === "edit") {
    editingDebtId = debt.id;
    nameInput.value = debt.name;
    valueInput.value = Number(debt.value).toFixed(2);
    dueDateInput.value = debt.dueDate;
    installmentCountInput.value = String(getInstallmentCount(debt));
    recurringInput.checked = Boolean(debt.recurring);
    updateInstallmentCountInput();
    submitDebtButton.textContent = "Salvar alterações";
    form.hidden = false;
    nameInput.focus();
    return;
  }

  if (button.dataset.action === "toggle") {
    if (debt.recurring || getInstallmentCount(debt) > 1) {
      debt.paidMonths ||= [];
      const occurrenceMonth = button.dataset.month;
      if (debt.paidMonths.includes(occurrenceMonth)) {
        debt.paidMonths = debt.paidMonths.filter((month) => month !== occurrenceMonth);
      } else {
        debt.paidMonths.push(occurrenceMonth);
      }
    } else {
      debt.paid = !debt.paid;
    }
  } else if (button.dataset.action === "delete") {
    debts = debts.filter((item) => item.id !== debt.id);
  }

  render();
  await persistAndSync();
});

document.querySelector("#show-form").addEventListener("click", () => {
  resetDebtForm();
  form.hidden = false;
  nameInput.focus();
});

document.querySelector("#cancel-form").addEventListener("click", () => {
  form.hidden = true;
  resetDebtForm();
});

authForm.addEventListener("submit", signIn);
document.querySelector("#sign-up").addEventListener("click", signUp);
document.querySelector("#sign-out").addEventListener("click", signOut);

if (!supabaseUrl || !publishableKey) {
  showAuth("Configuração do Supabase ausente.", true);
} else if (authSession) {
  loadCloudData().catch((error) => showAuth(error.message, true));
} else {
  showAuth();
}
