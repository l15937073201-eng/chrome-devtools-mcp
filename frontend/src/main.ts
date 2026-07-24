import "./index.css";

type Filter = "all" | "active" | "completed";

type Todo = {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
  assignee: string;
};

const STORAGE_KEY = "todos.v1";
const FILTER_KEY = "todos.filter.v1";
const ASSIGNEES_KEY = "assignees.v1";
const ASSIGNEE_FILTER_KEY = "todos.assigneeFilter.v1";

type State = {
  todos: Todo[];
  filter: Filter;
  assignees: string[];
  assigneeFilter: string; // 空串表示"所有负责人"
};

const state: State = {
  todos: [],
  filter: "all",
  assignees: [],
  assigneeFilter: "",
};

// ---------- 工具函数 ----------

function uid(): string {
  // 兼容老旧浏览器，不依赖 crypto.randomUUID
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function loadState(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        state.todos = parsed
          .filter(
            (t): t is Todo =>
              !!t &&
              typeof t === "object" &&
              typeof (t as Todo).id === "string" &&
              typeof (t as Todo).text === "string" &&
              typeof (t as Todo).completed === "boolean",
          )
          .map((t) => ({
            ...t,
            // 兼容旧数据：没有 assignee 字段时填空串
            assignee: typeof (t as Todo).assignee === "string" ? (t as Todo).assignee : "",
          }));
      }
    }
  } catch {
    state.todos = [];
  }

  try {
    const f = localStorage.getItem(FILTER_KEY);
    if (f === "all" || f === "active" || f === "completed") {
      state.filter = f;
    }
  } catch {
    state.filter = "all";
  }

  try {
    const raw = localStorage.getItem(ASSIGNEES_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        state.assignees = parsed.filter(
          (v): v is string => typeof v === "string" && v.trim().length > 0,
        );
      }
    }
  } catch {
    state.assignees = [];
  }

  try {
    const af = localStorage.getItem(ASSIGNEE_FILTER_KEY);
    if (typeof af === "string") {
      state.assigneeFilter = af;
    }
  } catch {
    state.assigneeFilter = "";
  }
}

function saveTodos(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.todos));
  } catch {
    // 忽略写入失败（例如隐私模式配额已满）
  }
}

function saveFilter(): void {
  try {
    localStorage.setItem(FILTER_KEY, state.filter);
  } catch {
    // 忽略
  }
}

function saveAssignees(): void {
  try {
    localStorage.setItem(ASSIGNEES_KEY, JSON.stringify(state.assignees));
  } catch {
    // 忽略
  }
}

function saveAssigneeFilter(): void {
  try {
    localStorage.setItem(ASSIGNEE_FILTER_KEY, state.assigneeFilter);
  } catch {
    // 忽略
  }
}

// ---------- DOM 引用 ----------

function el<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) {
    throw new Error(`缺少必需元素：${selector}`);
  }
  return node;
}

const form = el<HTMLFormElement>("#todo-form");
const input = el<HTMLInputElement>("#todo-input");
const assigneeInput = el<HTMLInputElement>("#todo-assignee");
const assigneeDatalist = el<HTMLDataListElement>("#assignee-datalist");
const list = el<HTMLUListElement>("#todo-list");
const emptyState = el<HTMLParagraphElement>("#empty-state");
const filterGroup = el<HTMLDivElement>("#filter-group");
const assigneeFilterSelect = el<HTMLSelectElement>("#assignee-filter");
const countAll = el<HTMLSpanElement>("#count-all");
const countActive = el<HTMLSpanElement>("#count-active");
const countCompleted = el<HTMLSpanElement>("#count-completed");

// 负责人管理区（个人信息页）
const assigneeAddForm = document.querySelector<HTMLFormElement>("#assignee-add-form");
const assigneeAddInput = document.querySelector<HTMLInputElement>("#assignee-add-input");
const assigneeListEl = document.querySelector<HTMLUListElement>("#assignee-list");
const assigneeEmptyEl = document.querySelector<HTMLParagraphElement>("#assignee-empty");

// ---------- 业务操作 ----------

function addTodo(text: string, assignee: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  const assigned = assignee.trim();
  state.todos.unshift({
    id: uid(),
    text: trimmed,
    completed: false,
    createdAt: Date.now(),
    assignee: assigned,
  });
  // 如果输入的负责人不在列表中，自动加入（便于后续筛选）
  if (assigned && !state.assignees.includes(assigned)) {
    state.assignees.push(assigned);
    saveAssignees();
    renderAssigneeList();
    renderAssigneeFilterOptions();
    refreshAssigneeDatalist();
  }
  saveTodos();
  render();
}

function toggleTodo(id: string): void {
  const todo = state.todos.find((t) => t.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  saveTodos();
  render();
}

function deleteTodo(id: string): void {
  const idx = state.todos.findIndex((t) => t.id === id);
  if (idx === -1) return;
  state.todos.splice(idx, 1);
  saveTodos();
  render();
}

function setFilter(filter: Filter): void {
  state.filter = filter;
  saveFilter();
  render();
}

function setAssigneeFilter(name: string): void {
  state.assigneeFilter = name;
  saveAssigneeFilter();
  render();
}

// 根据负责人姓名生成确定性的颜色（用于头像背景）
const ASSIGNEE_PALETTE = [
  { bg: "#eef2ff", fg: "#4338ca" }, // indigo
  { bg: "#fef3c7", fg: "#b45309" }, // amber
  { bg: "#dcfce7", fg: "#15803d" }, // green
  { bg: "#fee2e2", fg: "#b91c1c" }, // red
  { bg: "#e0e7ff", fg: "#1d4ed8" }, // blue
  { bg: "#f3e8ff", fg: "#7e22ce" }, // purple
  { bg: "#ccfbf1", fg: "#0f766e" }, // teal
  { bg: "#fce7f3", fg: "#be185d" }, // pink
];

function assigneeColor(name: string): { bg: string; fg: string } {
  if (!name) return { bg: "#f4f4f7", fg: "#6b7280" };
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % ASSIGNEE_PALETTE.length;
  return ASSIGNEE_PALETTE[idx]!;
}

// ---------- 渲染 ----------

function getFilteredTodos(): Todo[] {
  let items = state.todos;
  if (state.filter === "active") items = items.filter((t) => !t.completed);
  else if (state.filter === "completed") items = items.filter((t) => t.completed);
  if (state.assigneeFilter) {
    items = items.filter((t) => t.assignee === state.assigneeFilter);
  }
  return items;
}

function renderFilterButtons(): void {
  const buttons = filterGroup.querySelectorAll<HTMLButtonElement>(".filter-btn");
  buttons.forEach((btn) => {
    const active = btn.dataset.filter === state.filter;
    btn.classList.toggle("bg-primary", active);
    btn.classList.toggle("text-primary-fg", active);
    btn.classList.toggle("text-ink", !active);
    btn.classList.toggle("hover:bg-surface-alt", !active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function renderCounter(): void {
  const total = state.todos.length;
  const completed = state.todos.filter((t) => t.completed).length;
  const active = total - completed;
  countAll.textContent = String(total);
  countActive.textContent = String(active);
  countCompleted.textContent = String(completed);
}

function buildTodoItem(todo: Todo): HTMLLIElement {
  const li = document.createElement("li");
  li.className =
    "group flex items-center gap-3 rounded border border-line bg-surface-alt/40 px-3 py-2 transition hover:border-primary/40";

  // 复选框
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = todo.completed;
  checkbox.className =
    "h-4 w-4 cursor-pointer accent-primary";
  checkbox.setAttribute("aria-label", todo.completed ? "标记为未完成" : "标记为已完成");
  checkbox.addEventListener("change", () => toggleTodo(todo.id));

  // 文本容器
  const textWrap = document.createElement("div");
  textWrap.className = "flex min-w-0 flex-1 flex-col";

  const textSpan = document.createElement("span");
  textSpan.className = "break-words text-sm";
  // 使用 textContent 避免 XSS
  textSpan.textContent = todo.text;
  if (todo.completed) {
    textSpan.classList.add("line-through", "text-muted");
  }

  const metaRow = document.createElement("div");
  metaRow.className = "mt-1 flex flex-wrap items-center gap-2";

  const statusLabel = document.createElement("span");
  statusLabel.className = "text-[11px] text-muted";
  statusLabel.textContent = todo.completed ? "已完成" : "进行中";
  metaRow.appendChild(statusLabel);

  // 负责人标签（首字母头像 + 姓名）
  const assigneeTag = document.createElement("span");
  assigneeTag.className =
    "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium";
  const colors = assigneeColor(todo.assignee);
  assigneeTag.style.backgroundColor = colors.bg;
  assigneeTag.style.color = colors.fg;

  const assigneeAvatar = document.createElement("span");
  assigneeAvatar.className =
    "inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold";
  assigneeAvatar.style.backgroundColor = colors.fg;
  assigneeAvatar.style.color = colors.bg;
  assigneeAvatar.textContent = getInitial(todo.assignee);

  const assigneeName = document.createElement("span");
  assigneeName.textContent = todo.assignee || "未分配";

  assigneeTag.append(assigneeAvatar, assigneeName);
  metaRow.appendChild(assigneeTag);

  textWrap.append(textSpan, metaRow);

  // 删除按钮
  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className =
    "ml-auto rounded px-2 py-1 text-xs text-muted transition opacity-0 group-hover:opacity-100 hover:bg-danger/10 hover:text-danger focus:opacity-100";
  deleteBtn.textContent = "删除";
  deleteBtn.setAttribute("aria-label", `删除任务：${todo.text}`);
  deleteBtn.addEventListener("click", () => deleteTodo(todo.id));

  li.append(checkbox, textWrap, deleteBtn);
  return li;
}

function renderList(): void {
  list.innerHTML = "";
  const filtered = getFilteredTodos();

  if (filtered.length === 0) {
    emptyState.hidden = false;
    if (state.assigneeFilter) {
      emptyState.textContent = `暂无「${state.assigneeFilter}」负责的任务`;
    } else if (state.todos.length === 0) {
      emptyState.textContent = "还没有任务，开始添加吧 ✨";
    } else if (state.filter === "active") {
      emptyState.textContent = "没有进行中的任务，全部都完成啦 🎉";
    } else if (state.filter === "completed") {
      emptyState.textContent = "还没有已完成的任务，先去勾一个吧 ✍️";
    } else {
      emptyState.textContent = "暂无匹配的任务";
    }
  } else {
    emptyState.hidden = true;
    const frag = document.createDocumentFragment();
    for (const todo of filtered) {
      frag.appendChild(buildTodoItem(todo));
    }
    list.appendChild(frag);
  }
}

function refreshAssigneeDatalist(): void {
  if (!assigneeDatalist) return;
  assigneeDatalist.innerHTML = "";
  for (const name of state.assignees) {
    const opt = document.createElement("option");
    opt.value = name;
    assigneeDatalist.appendChild(opt);
  }
}

function renderAssigneeFilterOptions(): void {
  if (!assigneeFilterSelect) return;
  const current = state.assigneeFilter;
  // 保留第一项"所有负责人"
  assigneeFilterSelect.innerHTML = "";
  const allOpt = document.createElement("option");
  allOpt.value = "";
  allOpt.textContent = "所有负责人";
  assigneeFilterSelect.appendChild(allOpt);
  for (const name of state.assignees) {
    const opt = document.createElement("option");
    opt.value = name;
    opt.textContent = name;
    assigneeFilterSelect.appendChild(opt);
  }
  assigneeFilterSelect.value = current;
}

function renderAssigneeList(): void {
  if (!assigneeListEl) return;
  assigneeListEl.innerHTML = "";
  if (state.assignees.length === 0) {
    if (assigneeEmptyEl) assigneeEmptyEl.hidden = false;
    return;
  }
  if (assigneeEmptyEl) assigneeEmptyEl.hidden = true;
  const frag = document.createDocumentFragment();
  for (const name of state.assignees) {
    const li = document.createElement("li");
    li.className =
      "flex items-center justify-between gap-3 rounded border border-line bg-surface-alt/40 px-3 py-2";

    const left = document.createElement("div");
    left.className = "flex items-center gap-2";

    const colors = assigneeColor(name);
    const avatar = document.createElement("span");
    avatar.className =
      "inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold";
    avatar.style.backgroundColor = colors.fg;
    avatar.style.color = colors.bg;
    avatar.textContent = getInitial(name);

    const label = document.createElement("span");
    label.className = "text-sm text-ink";
    label.textContent = name;

    left.append(avatar, label);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className =
      "rounded px-2 py-1 text-xs text-muted transition hover:bg-danger/10 hover:text-danger";
    removeBtn.textContent = "移除";
    removeBtn.setAttribute("aria-label", `移除成员：${name}`);
    removeBtn.addEventListener("click", () => removeAssignee(name));

    li.append(left, removeBtn);
    frag.appendChild(li);
  }
  assigneeListEl.appendChild(frag);
}

function render(): void {
  renderFilterButtons();
  renderCounter();
  renderList();
  renderAssigneeFilterOptions();
  refreshAssigneeDatalist();
}

// ============================================================
// 负责人管理
// ============================================================

function addAssignee(name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  if (state.assignees.includes(trimmed)) return;
  state.assignees.push(trimmed);
  saveAssignees();
  renderAssigneeList();
  renderAssigneeFilterOptions();
  refreshAssigneeDatalist();
}

function removeAssignee(name: string): void {
  const idx = state.assignees.indexOf(name);
  if (idx === -1) return;
  state.assignees.splice(idx, 1);
  saveAssignees();
  // 如果当前筛选的是被移除的负责人，重置为"所有"
  if (state.assigneeFilter === name) {
    state.assigneeFilter = "";
    saveAssigneeFilter();
  }
  renderAssigneeList();
  renderAssigneeFilterOptions();
  refreshAssigneeDatalist();
  renderList();
}

// ---------- 事件绑定 ----------

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const assignee = assigneeInput.value.trim() || getCurrentUserName();
  addTodo(input.value, assignee);
  input.value = "";
  // 保留负责人输入框内容，便于连续添加同一负责人的任务
  input.focus();
});

filterGroup.addEventListener("click", (e) => {
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>(".filter-btn");
  if (!target) return;
  const f = target.dataset.filter;
  if (f === "all" || f === "active" || f === "completed") {
    setFilter(f);
  }
});

assigneeFilterSelect.addEventListener("change", () => {
  setAssigneeFilter(assigneeFilterSelect.value);
});

assigneeAddForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!assigneeAddInput) return;
  addAssignee(assigneeAddInput.value);
  assigneeAddInput.value = "";
  assigneeAddInput.focus();
});

// 取当前用户姓名（来自个人信息），作为默认负责人
function getCurrentUserName(): string {
  return profileState.data.name.trim() || "未分配";
}

// ---------- 启动（待办） ----------

loadState();
render();
renderAssigneeList();
input.focus();

// ============================================================
// 路由与视图切换
// ============================================================

type Route = "home" | "about";

const viewHome = document.querySelector<HTMLElement>("#view-home");
const viewAbout = document.querySelector<HTMLElement>("#view-about");
const navLinks = document.querySelectorAll<HTMLAnchorElement>(".nav-link");

function parseHash(hash: string): Route {
  const h = hash.replace(/^#/, "").trim();
  if (h === "about") return "about";
  return "home";
}

function activateRoute(route: Route): void {
  if (viewHome) viewHome.hidden = route !== "home";
  if (viewAbout) viewAbout.hidden = route !== "about";

  navLinks.forEach((link) => {
    const active = link.dataset.route === route;
    link.classList.toggle("text-ink", active);
    link.classList.toggle("text-muted", !active);
  });

  // 切换到首页时自动聚焦输入框，提升键盘可达性
  if (route === "home") {
    window.requestAnimationFrame(() => input.focus());
  }
}

function handleHashChange(): void {
  activateRoute(parseHash(window.location.hash));
}

window.addEventListener("hashchange", handleHashChange);
// 首次启动时根据 hash 决定初始视图
handleHashChange();

// ============================================================
// 个人信息（LocalStorage 持久化）
// ============================================================

type Profile = {
  name: string;
  email: string;
  bio: string;
};

const PROFILE_KEY = "profile.v1";

const defaultProfile: Profile = {
  name: "",
  email: "",
  bio: "",
};

const profileState: { data: Profile; editing: boolean } = {
  data: { ...defaultProfile },
  editing: false,
};

const profileAvatar = document.querySelector<HTMLElement>("#profile-avatar");
const profileDisplayName = document.querySelector<HTMLElement>("#profile-display-name");
const profileDisplayEmail = document.querySelector<HTMLElement>("#profile-display-email");
const profileDisplayBio = document.querySelector<HTMLElement>("#profile-display-bio");
const profileEditBtn = document.querySelector<HTMLButtonElement>("#profile-edit-btn");
const profileForm = document.querySelector<HTMLFormElement>("#profile-form");
const profileNameInput = document.querySelector<HTMLInputElement>("#profile-name");
const profileEmailInput = document.querySelector<HTMLInputElement>("#profile-email");
const profileBioInput = document.querySelector<HTMLTextAreaElement>("#profile-bio");
const profileCancelBtn = document.querySelector<HTMLButtonElement>("#profile-cancel-btn");

function loadProfile(): void {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const p = parsed as Partial<Profile>;
        profileState.data = {
          name: typeof p.name === "string" ? p.name : "",
          email: typeof p.email === "string" ? p.email : "",
          bio: typeof p.bio === "string" ? p.bio : "",
        };
      }
    }
  } catch {
    profileState.data = { ...defaultProfile };
  }
}

function saveProfile(): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profileState.data));
  } catch {
    // 忽略写入失败
  }
}

// 取姓名首字（支持中英文），用作头像占位
function getInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "U";
  const first = trimmed.charAt(0);
  return first.toUpperCase();
}

function renderProfileDisplay(): void {
  const { name, email, bio } = profileState.data;

  if (profileAvatar) {
    profileAvatar.textContent = getInitial(name);
  }
  if (profileDisplayName) {
    profileDisplayName.textContent = name || "用户";
  }
  if (profileDisplayEmail) {
    profileDisplayEmail.textContent = email || "尚未设置邮箱";
  }
  if (profileDisplayBio) {
    if (bio) {
      profileDisplayBio.textContent = bio;
    } else {
      profileDisplayBio.textContent = "还没有填写简介，点击右上角「编辑」开始完善你的资料吧。";
    }
  }
}

function enterEditMode(): void {
  profileState.editing = true;
  if (profileForm) profileForm.hidden = false;
  if (profileEditBtn) profileEditBtn.hidden = true;
  if (profileNameInput) profileNameInput.value = profileState.data.name;
  if (profileEmailInput) profileEmailInput.value = profileState.data.email;
  if (profileBioInput) profileBioInput.value = profileState.data.bio;
  // 聚焦第一个输入框
  window.requestAnimationFrame(() => profileNameInput?.focus());
}

function exitEditMode(): void {
  profileState.editing = false;
  if (profileForm) profileForm.hidden = true;
  if (profileEditBtn) profileEditBtn.hidden = false;
}

profileEditBtn?.addEventListener("click", () => {
  enterEditMode();
});

profileCancelBtn?.addEventListener("click", () => {
  exitEditMode();
});

profileForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  profileState.data = {
    name: (profileNameInput?.value ?? "").trim(),
    email: (profileEmailInput?.value ?? "").trim(),
    bio: (profileBioInput?.value ?? "").trim(),
  };
  saveProfile();
  renderProfileDisplay();
  exitEditMode();
});

// 初始化个人信息
loadProfile();
renderProfileDisplay();

// 在个人信息加载完成后，设置默认的负责人输入值
if (profileState.data.name.trim()) {
  assigneeInput.value = profileState.data.name.trim();
}
