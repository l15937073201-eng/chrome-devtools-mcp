import "./index.css";

// ============ 类型定义 ============
interface Todo {
  id: number;
  text: string;
  completed: boolean;
  important: boolean;
}

type Filter = "all" | "active" | "completed";

// ============ 常量 ============
const STORAGE_KEY = "todo-app-data";

// ============ 状态 ============
const state: {
  todos: Todo[];
  filter: Filter;
  nextId: number;
} = {
  todos: [],
  filter: "all",
  nextId: 1,
};

// ============ DOM 引用 ============
function requireEl<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`缺少必要的 DOM 元素: ${selector}`);
  return el;
}

const input = requireEl<HTMLInputElement>("#todo-input");
const addBtn = requireEl<HTMLButtonElement>("#add-btn");
const listEl = requireEl<HTMLUListElement>("#todo-list");
const emptyEl = requireEl<HTMLParagraphElement>("#empty-state");
const countAll = requireEl<HTMLSpanElement>("#count-all");
const countActive = requireEl<HTMLSpanElement>("#count-active");
const countCompleted = requireEl<HTMLSpanElement>("#count-completed");
const filterBtns = document.querySelectorAll<HTMLButtonElement>(".filter-btn");

// ============ LocalStorage 持久化 ============
function loadFromStorage(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Todo[];
    if (!Array.isArray(parsed)) return;
    state.todos = parsed
      .filter(
        (t) =>
          t &&
          typeof t.id === "number" &&
          typeof t.text === "string" &&
          typeof t.completed === "boolean",
      )
      .map((t) => ({
        ...t,
        // 向后兼容：旧数据没有 important 字段，默认 false
        important: typeof t.important === "boolean" ? t.important : false,
      }));
    state.nextId =
      state.todos.length === 0
        ? 1
        : Math.max(...state.todos.map((t) => t.id)) + 1;
  } catch {
    // 数据损坏时重置为空
    state.todos = [];
  }
}

function saveToStorage(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.todos));
  } catch {
    // 存储空间不足时静默失败
  }
}

// ============ 业务操作 ============
function addTodo(text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  state.todos.push({
    id: state.nextId++,
    text: trimmed,
    completed: false,
    important: false,
  });
  saveToStorage();
  render();
}

function removeTodo(id: number): void {
  state.todos = state.todos.filter((t) => t.id !== id);
  saveToStorage();
  render();
}

function toggleTodo(id: number): void {
  const todo = state.todos.find((t) => t.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  saveToStorage();
  render();
}

function toggleImportant(id: number): void {
  const todo = state.todos.find((t) => t.id === id);
  if (!todo) return;
  todo.important = !todo.important;
  saveToStorage();
  render();
}

function setFilter(filter: Filter): void {
  state.filter = filter;
  render();
}

// ============ 渲染 ============
function getFilteredTodos(): Todo[] {
  switch (state.filter) {
    case "active":
      return state.todos.filter((t) => !t.completed);
    case "completed":
      return state.todos.filter((t) => t.completed);
    default:
      return state.todos;
  }
}

function createTodoElement(todo: Todo): HTMLLIElement {
  const li = document.createElement("li");
  li.className =
    "group flex items-center gap-3 px-4 py-3 hover:bg-surface-alt/50 transition-colors";
  li.dataset.todoId = String(todo.id);

  // 重要标记按钮（星标）
  const importantBtn = document.createElement("button");
  importantBtn.type = "button";
  importantBtn.textContent = todo.important ? "★" : "☆";
  importantBtn.className = todo.important
    ? "shrink-0 text-xl text-warning hover:scale-110 transition-transform cursor-pointer"
    : "shrink-0 text-xl text-muted hover:text-warning hover:scale-110 transition-transform cursor-pointer";
  importantBtn.setAttribute("aria-label", todo.important ? "取消重要标记" : "标记为重要");
  importantBtn.addEventListener("click", () => toggleImportant(todo.id));

  // 复选框
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = todo.completed;
  checkbox.className =
    "h-4 w-4 shrink-0 cursor-pointer rounded border-line accent-primary";
  checkbox.addEventListener("change", () => toggleTodo(todo.id));

  // 任务文本
  const span = document.createElement("span");
  span.className = "flex-1 text-sm break-all";
  span.textContent = todo.text;
  if (todo.completed) {
    span.classList.add("todo-text-completed");
  }
  if (todo.important && !todo.completed) {
    span.classList.add("todo-text-important");
  }

  // 状态标签
  const badge = document.createElement("span");
  badge.className =
    "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium";
  if (todo.completed) {
    badge.textContent = "已完成";
    badge.classList.add("bg-success/10", "text-success");
  } else {
    badge.textContent = "进行中";
    badge.classList.add("bg-accent/10", "text-accent");
  }

  // 删除按钮
  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.textContent = "✕";
  deleteBtn.className =
    "shrink-0 rounded p-1 text-muted opacity-0 hover:bg-danger/10 hover:text-danger group-hover:opacity-100 focus:opacity-100 transition-all";
  deleteBtn.setAttribute("aria-label", "删除任务");
  deleteBtn.addEventListener("click", () => removeTodo(todo.id));

  li.append(importantBtn, checkbox, span, badge, deleteBtn);
  return li;
}

function render(): void {
  // 渲染列表
  const filtered = getFilteredTodos();
  listEl.innerHTML = "";
  if (filtered.length === 0) {
    emptyEl.hidden = false;
    if (state.todos.length === 0) {
      emptyEl.textContent = "暂无任务，添加一个开始吧 ✨";
    } else {
      emptyEl.textContent = `当前筛选下没有任务（共 ${state.todos.length} 条）`;
    }
  } else {
    emptyEl.hidden = true;
    const fragment = document.createDocumentFragment();
    for (const todo of filtered) {
      fragment.appendChild(createTodoElement(todo));
    }
    listEl.appendChild(fragment);
  }

  // 更新计数器
  const total = state.todos.length;
  const activeCount = state.todos.filter((t) => !t.completed).length;
  const completedCount = total - activeCount;
  countAll.textContent = String(total);
  countActive.textContent = String(activeCount);
  countCompleted.textContent = String(completedCount);

  // 更新筛选按钮样式
  filterBtns.forEach((btn) => {
    const isActive = btn.dataset.filter === state.filter;
    btn.classList.toggle("is-active", isActive);
  });
}

// ============ 事件绑定 ============
function bindEvents(): void {
  // 输入框 Enter 添加
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addTodo(input.value);
      input.value = "";
    }
  });

  // 按钮点击添加
  addBtn.addEventListener("click", () => {
    addTodo(input.value);
    input.value = "";
    input.focus();
  });

  // 筛选按钮
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.dataset.filter as Filter | undefined;
      if (filter) setFilter(filter);
    });
  });
}

// ============ 启动 ============
function init(): void {
  loadFromStorage();
  bindEvents();
  render();
  input.focus();
}

init();
