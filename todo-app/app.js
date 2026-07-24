(() => {
  'use strict';

  // ===== 常量 =====
  const STORAGE_KEY = 'todo-list-app:v1';

  // ===== 状态 =====
  /** @type {Array<{id:number, text:string, completed:boolean}>} */
  let todos = [];
  /** @type {'all' | 'active' | 'completed'} */
  let currentFilter = 'all';

  // ===== DOM 引用 =====
  const inputEl = document.getElementById('todo-input');
  const addBtnEl = document.getElementById('add-btn');
  const listEl = document.getElementById('todo-list');
  const emptyTipEl = document.getElementById('empty-tip');
  const countAllEl = document.getElementById('count-all');
  const countActiveEl = document.getElementById('count-active');
  const countCompletedEl = document.getElementById('count-completed');
  const filterBtns = document.querySelectorAll('.filter-btn');

  // ===== 持久化 =====
  function loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item) =>
            item &&
            typeof item.id === 'number' &&
            typeof item.text === 'string' &&
            typeof item.completed === 'boolean'
        )
        .map((item) => ({
          id: item.id,
          text: item.text.trim().slice(0, 200),
          completed: item.completed,
        }));
    } catch (e) {
      console.warn('读取本地存储失败，已重置：', e);
      return [];
    }
  }

  function saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
    } catch (e) {
      console.warn('写入本地存储失败：', e);
    }
  }

  // ===== 生成 ID =====
  let nextIdSeed = Date.now();
  function nextId() {
    nextIdSeed += 1;
    return nextIdSeed;
  }

  // ===== 业务操作 =====
  function addTodo(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    todos.push({
      id: nextId(),
      text: trimmed.slice(0, 200),
      completed: false,
    });
    saveToStorage();
    render();
  }

  function removeTodo(id) {
    const idx = todos.findIndex((t) => t.id === id);
    if (idx === -1) return;
    todos.splice(idx, 1);
    saveToStorage();
    render();
  }

  function toggleTodo(id) {
    const todo = todos.find((t) => t.id === id);
    if (!todo) return;
    todo.completed = !todo.completed;
    saveToStorage();
    render();
  }

  function setFilter(filter) {
    if (filter !== 'all' && filter !== 'active' && filter !== 'completed') return;
    currentFilter = filter;
    filterBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    render();
  }

  // ===== 渲染 =====
  function escapeHtml(str) {
    return String(str).replace(/[&<>"'`]/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
      '`': '&#96;',
    }[ch]));
  }

  function render() {
    // 计算计数（始终基于全部）
    const countAll = todos.length;
    const countCompleted = todos.filter((t) => t.completed).length;
    const countActive = countAll - countCompleted;

    countAllEl.textContent = String(countAll);
    countActiveEl.textContent = String(countActive);
    countCompletedEl.textContent = String(countCompleted);

    // 过滤
    /** @type {Array<{id:number, text:string, completed:boolean}>} */
    let visible;
    if (currentFilter === 'active') {
      visible = todos.filter((t) => !t.completed);
    } else if (currentFilter === 'completed') {
      visible = todos.filter((t) => t.completed);
    } else {
      visible = todos;
    }

    // 清空列表
    listEl.innerHTML = '';

    if (visible.length === 0) {
      emptyTipEl.classList.add('visible');
      if (countAll === 0) {
        emptyTipEl.textContent = '还没有任务，开始添加吧 ✨';
      } else if (currentFilter === 'active') {
        emptyTipEl.textContent = '当前没有进行中的任务 🎉';
      } else if (currentFilter === 'completed') {
        emptyTipEl.textContent = '还没有已完成的任务，继续加油 💪';
      }
    } else {
      emptyTipEl.classList.remove('visible');
      const frag = document.createDocumentFragment();
      for (const todo of visible) {
        frag.appendChild(buildTodoItem(todo));
      }
      listEl.appendChild(frag);
    }
  }

  function buildTodoItem(todo) {
    const li = document.createElement('li');
    li.className = 'todo-item' + (todo.completed ? ' completed' : '');
    li.dataset.id = String(todo.id);

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'todo-checkbox';
    checkbox.checked = todo.completed;
    checkbox.setAttribute('aria-label', todo.completed ? '标记为未完成' : '标记为已完成');
    checkbox.addEventListener('change', () => toggleTodo(todo.id));

    const textSpan = document.createElement('span');
    textSpan.className = 'todo-text';
    textSpan.textContent = todo.text;

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'delete-btn';
    deleteBtn.title = '删除任务';
    deleteBtn.setAttribute('aria-label', '删除任务');
    deleteBtn.textContent = '×';
    deleteBtn.addEventListener('click', () => removeTodo(todo.id));

    li.appendChild(checkbox);
    li.appendChild(textSpan);
    li.appendChild(deleteBtn);
    return li;
  }

  // ===== 事件绑定 =====
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const value = inputEl.value;
      addTodo(value);
      inputEl.value = '';
      inputEl.focus();
    }
  });

  addBtnEl.addEventListener('click', () => {
    const value = inputEl.value;
    addTodo(value);
    inputEl.value = '';
    inputEl.focus();
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setFilter(btn.dataset.filter);
    });
  });

  // ===== 初始化 =====
  todos = loadFromStorage();
  setFilter('all');
})();
