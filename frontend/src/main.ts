import "./index.css";

type Filter = "all" | "active" | "completed";

type Todo = {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
};

const STORAGE_KEY = "todos.v1";
const FILTER_KEY = "todos.filter.v1";

type State = {
  todos: Todo[];
  filter: Filter;
};

const state: State = {
  todos: [],
  filter: "all",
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
        state.todos = parsed.filter(
          (t): t is Todo =>
            !!t &&
            typeof t === "object" &&
            typeof (t as Todo).id === "string" &&
            typeof (t as Todo).text === "string" &&
            typeof (t as Todo).completed === "boolean",
        );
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
const list = el<HTMLUListElement>("#todo-list");
const emptyState = el<HTMLParagraphElement>("#empty-state");
const filterGroup = el<HTMLDivElement>("#filter-group");
const countAll = el<HTMLSpanElement>("#count-all");
const countActive = el<HTMLSpanElement>("#count-active");
const countCompleted = el<HTMLSpanElement>("#count-completed");

// ---------- 业务操作 ----------

function addTodo(text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  state.todos.unshift({
    id: uid(),
    text: trimmed,
    completed: false,
    createdAt: Date.now(),
  });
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

// ---------- 渲染 ----------

function getFilteredTodos(): Todo[] {
  if (state.filter === "active") return state.todos.filter((t) => !t.completed);
  if (state.filter === "completed") return state.todos.filter((t) => t.completed);
  return state.todos;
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

  const statusLabel = document.createElement("span");
  statusLabel.className = "mt-0.5 text-[11px] text-muted";
  statusLabel.textContent = todo.completed ? "已完成" : "进行中";

  textWrap.append(textSpan, statusLabel);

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
    if (state.todos.length === 0) {
      emptyState.textContent = "还没有任务，开始添加吧 ✨";
    } else if (state.filter === "active") {
      emptyState.textContent = "没有进行中的任务，全部都完成啦 🎉";
    } else if (state.filter === "completed") {
      emptyState.textContent = "还没有已完成的任务，先去勾一个吧 ✍️";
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

function render(): void {
  renderFilterButtons();
  renderCounter();
  renderList();
}

// ---------- 事件绑定 ----------

form.addEventListener("submit", (e) => {
  e.preventDefault();
  addTodo(input.value);
  input.value = "";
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

// ---------- 启动（待办） ----------

loadState();
render();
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
