/* ==========================================================================
   TaskFlow — Vanilla JavaScript (ES6+)
   Handles CRUD operations, localStorage persistence, filtering, sorting,
   live search, theme toggling, date formatting, and accessible DOM updates.
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Constants & Configuration
     ------------------------------------------------------------------------ */
  const STORAGE_KEYS = {
    tasks: 'taskflow_tasks',
    theme: 'taskflow_theme',
  };

  const PRIORITY_WEIGHT = {
    high: 3,
    medium: 2,
    low: 1,
  };

  const VALID_PRIORITIES = new Set(['low', 'medium', 'high']);
  const VALID_CATEGORIES = new Set(['work', 'personal', 'shopping', 'other']);

  const VIEW_METADATA = {
    all: {
      title: 'All Tasks',
      subtitle: 'Stay organized and keep track of everything on your plate.',
    },
    today: {
      title: 'Today',
      subtitle: 'Focus on tasks due today.',
    },
    upcoming: {
      title: 'Upcoming',
      subtitle: 'Plan ahead for tasks with future due dates.',
    },
    completed: {
      title: 'Completed',
      subtitle: 'Review everything you have accomplished.',
    },
    pending: {
      title: 'Pending Tasks',
      subtitle: 'Tasks that still need your attention.',
    },
    work: {
      title: 'Work',
      subtitle: 'Manage projects, deadlines, and professional priorities.',
    },
    personal: {
      title: 'Personal',
      subtitle: 'Keep track of daily habits, errands, and personal goals.',
    },
    shopping: {
      title: 'Shopping',
      subtitle: 'Organize groceries, supplies, and items to pick up.',
    },
    other: {
      title: 'Other',
      subtitle: 'Miscellaneous tasks and reminders.',
    },
  };

  /* ------------------------------------------------------------------------
     Application State
     ------------------------------------------------------------------------ */
  const state = {
    tasks: [],
    activeNav: { type: 'view', value: 'all' },
    statusFilter: 'all',
    sortBy: 'newest',
    searchQuery: '',
    editingTaskId: null,
    toastTimerId: null,
  };

  /* ------------------------------------------------------------------------
     DOM References
     ------------------------------------------------------------------------ */
  const dom = {
    root: document.documentElement,
    colorSchemeMeta: document.querySelector('meta[name="color-scheme"]'),
    currentDate: document.getElementById('current-date'),
    themeToggleBtn: document.getElementById('theme-toggle'),
    openTaskFormBtn: document.getElementById('open-task-form-btn'),
    sidebar: document.getElementById('app-sidebar'),
    pageHeading: document.getElementById('page-heading'),
    pageSubtitle: document.getElementById('page-subtitle'),
    totalCount: document.getElementById('total-tasks-count'),
    pendingCount: document.getElementById('pending-tasks-count'),
    completedCount: document.getElementById('completed-tasks-count'),
    controlsForm: document.getElementById('task-controls-form'),
    searchInput: document.getElementById('search-input'),
    filterSelect: document.getElementById('filter-select'),
    sortSelect: document.getElementById('sort-select'),
    taskFormSection: document.getElementById('task-form-section'),
    taskFormHeading: document.getElementById('task-form-heading'),
    taskForm: document.getElementById('task-form'),
    taskTitleInput: document.getElementById('task-title'),
    taskDescriptionInput: document.getElementById('task-description'),
    taskDueDateInput: document.getElementById('task-due-date'),
    taskPrioritySelect: document.getElementById('task-priority'),
    taskCategorySelect: document.getElementById('task-category'),
    submitTaskBtn: document.getElementById('submit-task-btn'),
    cancelTaskBtn: document.getElementById('cancel-task-btn'),
    taskList: document.getElementById('task-list'),
    emptyState: document.getElementById('empty-state'),
    emptyStateTitle: document.querySelector('#empty-state .empty-state-title'),
    emptyStateMessage: document.querySelector('#empty-state .empty-state-message'),
    addFirstTaskBtn: document.getElementById('add-first-task-btn'),
    taskCardTemplate: document.getElementById('task-card-template'),
    toast: null,
    toastMessage: null,
  };

  /* ------------------------------------------------------------------------
     Date Utilities (Local Calendar Safe)
     ------------------------------------------------------------------------ */

  /**
   * Formats a Date object as YYYY-MM-DD in the user's local timezone.
   * Avoids UTC offset shifts when comparing with <input type="date"> values.
   */
  function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Returns a Date object at local midnight for a YYYY-MM-DD string.
   */
  function parseLocalDate(dateStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  /**
   * Formats the current date in the application header.
   */
  function renderCurrentDate() {
    if (!dom.currentDate) return;
    const now = new Date();
    const formatted = new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(now);

    dom.currentDate.textContent = formatted;
    dom.currentDate.setAttribute('datetime', getLocalDateString(now));
  }

  /**
   * Builds a readable due date label and status CSS class (overdue / due today).
   */
  function formatDueDateInfo(dueDateStr, isCompleted) {
    if (!dueDateStr) {
      return { text: 'No due date', statusClass: '', iso: '' };
    }

    const parsedDate = parseLocalDate(dueDateStr);
    if (!parsedDate) {
      return { text: dueDateStr, statusClass: '', iso: dueDateStr };
    }

    const formattedShort = new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(parsedDate);

    const todayStr = getLocalDateString();
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrowStr = getLocalDateString(tomorrowDate);

    if (!isCompleted && dueDateStr < todayStr) {
      return {
        text: `Overdue · ${formattedShort}`,
        statusClass: 'is-overdue',
        iso: dueDateStr,
      };
    }

    if (!isCompleted && dueDateStr === todayStr) {
      return {
        text: `Today · ${formattedShort}`,
        statusClass: 'is-due-today',
        iso: dueDateStr,
      };
    }

    if (dueDateStr === tomorrowStr) {
      return {
        text: `Tomorrow · ${formattedShort}`,
        statusClass: '',
        iso: dueDateStr,
      };
    }

    return {
      text: `Due ${formattedShort}`,
      statusClass: '',
      iso: dueDateStr,
    };
  }

  /* ------------------------------------------------------------------------
     Storage Helpers
     ------------------------------------------------------------------------ */

  /**
   * Safely normalizes a task object loaded from localStorage.
   */
  function sanitizeTask(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const title = typeof raw.title === 'string' ? raw.title.trim() : '';
    if (!title) return null;

    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : generateTaskId(),
      title,
      description: typeof raw.description === 'string' ? raw.description.trim() : '',
      dueDate: typeof raw.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dueDate) ? raw.dueDate : '',
      priority: VALID_PRIORITIES.has(raw.priority) ? raw.priority : 'medium',
      category: VALID_CATEGORIES.has(raw.category) ? raw.category : 'other',
      completed: Boolean(raw.completed),
      createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString(),
    };
  }

  function loadTasksFromStorage() {
    try {
      const serialized = localStorage.getItem(STORAGE_KEYS.tasks);
      if (!serialized) return [];
      const parsed = JSON.parse(serialized);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(sanitizeTask).filter(Boolean);
    } catch {
      return [];
    }
  }

  function saveTasksToStorage(tasks) {
    try {
      localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks));
      return true;
    } catch {
      showToast('Unable to save tasks to browser storage.', 'error');
      return false;
    }
  }

  function loadThemeFromStorage() {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.theme);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  function saveThemeToStorage(theme) {
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // Ignore storage failures in restricted browsing contexts.
    }
  }

  function generateTaskId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `task-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  /* ------------------------------------------------------------------------
     Theme Management
     ------------------------------------------------------------------------ */

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    dom.root.classList.toggle('dark-theme', isDark);

    if (dom.colorSchemeMeta) {
      dom.colorSchemeMeta.setAttribute('content', isDark ? 'dark' : 'light');
    }

    if (dom.themeToggleBtn) {
      dom.themeToggleBtn.setAttribute('aria-pressed', String(isDark));
      dom.themeToggleBtn.setAttribute(
        'aria-label',
        isDark ? 'Switch to light theme' : 'Switch to dark theme',
      );
    }
  }

  function handleThemeToggle() {
    const isCurrentlyDark = dom.root.classList.contains('dark-theme');
    const nextTheme = isCurrentlyDark ? 'light' : 'dark';
    applyTheme(nextTheme);
    saveThemeToStorage(nextTheme);
  }

  /* ------------------------------------------------------------------------
     Status Toast Notifications
     ------------------------------------------------------------------------ */

  function ensureToastElement() {
    if (dom.toast) return;

    const toast = document.createElement('div');
    toast.id = 'status-toast';
    toast.className = 'status-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.hidden = true;

    const messageSpan = document.createElement('span');
    messageSpan.className = 'status-toast-message';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'status-toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '\u00d7';
    closeBtn.addEventListener('click', hideToast);

    toast.append(messageSpan, closeBtn);
    document.body.append(toast);

    dom.toast = toast;
    dom.toastMessage = messageSpan;
  }

  function hideToast() {
    if (!dom.toast) return;
    if (state.toastTimerId !== null) {
      window.clearTimeout(state.toastTimerId);
      state.toastTimerId = null;
    }
    dom.toast.hidden = true;
    dom.toast.classList.remove('is-success', 'is-error');
  }

  function showToast(message, variant = 'success') {
    ensureToastElement();

    if (state.toastTimerId !== null) {
      window.clearTimeout(state.toastTimerId);
    }

    dom.toastMessage.textContent = message;
    dom.toast.classList.remove('is-success', 'is-error');
    dom.toast.classList.add(variant === 'error' ? 'is-error' : 'is-success');
    dom.toast.hidden = false;

    state.toastTimerId = window.setTimeout(() => {
      hideToast();
    }, 3500);
  }

  /* ------------------------------------------------------------------------
     Form Visibility & Mode Helpers (Create vs Edit)
     ------------------------------------------------------------------------ */

  function setFormVisibility(isVisible, { focusTitle = false } = {}) {
    if (!dom.taskFormSection) return;

    dom.taskFormSection.hidden = !isVisible;
    if (dom.openTaskFormBtn) {
      dom.openTaskFormBtn.setAttribute('aria-expanded', String(isVisible));
    }

    if (isVisible && focusTitle && dom.taskTitleInput) {
      dom.taskTitleInput.focus();
    }
  }

  function resetTaskForm() {
    state.editingTaskId = null;
    if (dom.taskForm) dom.taskForm.reset();
    if (dom.taskPrioritySelect) dom.taskPrioritySelect.value = 'medium';
    if (dom.taskCategorySelect) dom.taskCategorySelect.value = 'personal';
    if (dom.taskFormHeading) dom.taskFormHeading.textContent = 'Create New Task';
    if (dom.submitTaskBtn) dom.submitTaskBtn.textContent = 'Add Task';
  }

  function openCreateForm() {
    resetTaskForm();

    // Pre-select the active category if user is currently browsing a category view
    if (state.activeNav.type === 'category' && dom.taskCategorySelect) {
      dom.taskCategorySelect.value = state.activeNav.value;
    }

    setFormVisibility(true, { focusTitle: true });
    dom.taskFormSection?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function openEditForm(task) {
    state.editingTaskId = task.id;

    if (dom.taskTitleInput) dom.taskTitleInput.value = task.title;
    if (dom.taskDescriptionInput) dom.taskDescriptionInput.value = task.description;
    if (dom.taskDueDateInput) dom.taskDueDateInput.value = task.dueDate;
    if (dom.taskPrioritySelect) dom.taskPrioritySelect.value = task.priority;
    if (dom.taskCategorySelect) dom.taskCategorySelect.value = task.category;

    if (dom.taskFormHeading) dom.taskFormHeading.textContent = 'Edit Task';
    if (dom.submitTaskBtn) dom.submitTaskBtn.textContent = 'Save Changes';

    setFormVisibility(true, { focusTitle: true });
    dom.taskFormSection?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ------------------------------------------------------------------------
     Task CRUD Operations
     ------------------------------------------------------------------------ */

  function createTask(payload) {
    const newTask = {
      id: generateTaskId(),
      title: payload.title,
      description: payload.description,
      dueDate: payload.dueDate,
      priority: payload.priority,
      category: payload.category,
      completed: false,
      createdAt: new Date().toISOString(),
    };

    state.tasks = [newTask, ...state.tasks];
    saveTasksToStorage(state.tasks);
    renderApp();
    showToast('Task added successfully.');
  }

  function updateTask(taskId, payload) {
    const exists = state.tasks.some((task) => task.id === taskId);
    if (!exists) return;

    state.tasks = state.tasks.map((task) => {
      if (task.id !== taskId) return task;
      // Preserve original id, createdAt, and completed state
      return {
        ...task,
        title: payload.title,
        description: payload.description,
        dueDate: payload.dueDate,
        priority: payload.priority,
        category: payload.category,
      };
    });

    saveTasksToStorage(state.tasks);
    renderApp();
    showToast('Task updated successfully.');
  }

  function toggleTaskCompletion(taskId, completed) {
    state.tasks = state.tasks.map((task) =>
      task.id === taskId ? { ...task, completed } : task,
    );
    saveTasksToStorage(state.tasks);
    renderApp();
  }

  function deleteTask(taskId) {
    const target = state.tasks.find((task) => task.id === taskId);
    if (!target) return;

    const confirmed = window.confirm(`Are you sure you want to delete "${target.title}"?`);
    if (!confirmed) return;

    state.tasks = state.tasks.filter((task) => task.id !== taskId);
    saveTasksToStorage(state.tasks);

    // If the user was editing the deleted task, close and reset the form
    if (state.editingTaskId === taskId) {
      resetTaskForm();
      setFormVisibility(false);
    }

    renderApp();
    showToast('Task deleted.');
  }

  /* ------------------------------------------------------------------------
     Filtering, Searching & Sorting
     ------------------------------------------------------------------------ */

  function matchesSidebarNav(task, todayStr) {
    const { type, value } = state.activeNav;

    if (type === 'category') {
      return task.category === value;
    }

    switch (value) {
      case 'today':
        return task.dueDate === todayStr;
      case 'upcoming':
        return Boolean(task.dueDate) && task.dueDate > todayStr;
      case 'completed':
        return task.completed;
      case 'all':
      default:
        return true;
    }
  }

  function matchesStatusFilter(task) {
    if (state.statusFilter === 'pending') return !task.completed;
    if (state.statusFilter === 'completed') return task.completed;
    return true;
  }

  function matchesSearchQuery(task, normalizedQuery) {
    if (!normalizedQuery) return true;
    const titleMatch = task.title.toLowerCase().includes(normalizedQuery);
    const descriptionMatch = task.description.toLowerCase().includes(normalizedQuery);
    return titleMatch || descriptionMatch;
  }

  function sortTasks(tasks) {
    return tasks.toSorted((a, b) => {
      switch (state.sortBy) {
        case 'oldest':
          return a.createdAt.localeCompare(b.createdAt);

        case 'priority': {
          const priorityDiff = (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0);
          if (priorityDiff !== 0) return priorityDiff;
          return b.createdAt.localeCompare(a.createdAt);
        }

        case 'due-date': {
          // Tasks with a due date appear before tasks without one (earliest first)
          if (a.dueDate && b.dueDate) {
            const dateDiff = a.dueDate.localeCompare(b.dueDate);
            if (dateDiff !== 0) return dateDiff;
          } else if (a.dueDate && !b.dueDate) {
            return -1;
          } else if (!a.dueDate && b.dueDate) {
            return 1;
          }
          return b.createdAt.localeCompare(a.createdAt);
        }

        case 'newest':
        default:
          return b.createdAt.localeCompare(a.createdAt);
      }
    });
  }

  function getVisibleTasks() {
    const todayStr = getLocalDateString();
    const normalizedQuery = state.searchQuery.trim().toLowerCase();

    const filtered = state.tasks.filter(
      (task) =>
        matchesSidebarNav(task, todayStr) &&
        matchesStatusFilter(task) &&
        matchesSearchQuery(task, normalizedQuery),
    );

    return sortTasks(filtered);
  }

  /* ------------------------------------------------------------------------
     DOM Rendering
     ------------------------------------------------------------------------ */

  function renderSummaryStats() {
    const total = state.tasks.length;
    const completed = state.tasks.reduce((count, task) => (task.completed ? count + 1 : count), 0);
    const pending = total - completed;

    if (dom.totalCount) dom.totalCount.textContent = String(total);
    if (dom.pendingCount) dom.pendingCount.textContent = String(pending);
    if (dom.completedCount) dom.completedCount.textContent = String(completed);
  }

  function renderPageHeader() {
    let metaKey = state.activeNav.value;
    if (state.activeNav.type === 'view' && state.activeNav.value === 'all' && state.statusFilter === 'pending') {
      metaKey = 'pending';
    }

    const meta = VIEW_METADATA[metaKey] || VIEW_METADATA.all;
    if (dom.pageHeading) dom.pageHeading.textContent = meta.title;
    if (dom.pageSubtitle) dom.pageSubtitle.textContent = meta.subtitle;
  }

  function renderSidebarActiveState() {
    if (!dom.sidebar) return;
    const navButtons = dom.sidebar.querySelectorAll('.nav-button');

    navButtons.forEach((btn) => {
      const isMatch =
        (state.activeNav.type === 'view' && btn.dataset.view === state.activeNav.value) ||
        (state.activeNav.type === 'category' && btn.dataset.category === state.activeNav.value);

      btn.classList.toggle('is-active', isMatch);
      if (isMatch) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
  }

  function createTaskCardElement(task) {
    const fragment = dom.taskCardTemplate.content.cloneNode(true);
    const listItem = fragment.querySelector('.task-item');
    const card = fragment.querySelector('.task-card');
    const checkbox = fragment.querySelector('.task-checkbox');
    const checkboxLabel = fragment.querySelector('.task-complete-control label');
    const titleEl = fragment.querySelector('.task-title');
    const priorityEl = fragment.querySelector('.task-priority');
    const categoryEl = fragment.querySelector('.task-category');
    const descriptionEl = fragment.querySelector('.task-description');
    const dueDateEl = fragment.querySelector('.task-due-date');
    const editBtn = fragment.querySelector('.task-edit-btn');
    const deleteBtn = fragment.querySelector('.task-delete-btn');

    const checkboxId = `task-checkbox-${task.id}`;
    listItem.dataset.taskId = task.id;
    listItem.classList.toggle('is-completed', task.completed);

    card.dataset.priority = task.priority;
    card.dataset.completed = String(task.completed);
    card.classList.toggle('is-completed', task.completed);

    checkbox.id = checkboxId;
    checkbox.checked = task.completed;
    checkboxLabel.setAttribute('for', checkboxId);
    checkboxLabel.textContent = `Mark "${task.title}" as ${task.completed ? 'pending' : 'completed'}`;

    titleEl.textContent = task.title;
    descriptionEl.textContent = task.description;

    priorityEl.textContent = `${task.priority} priority`;
    priorityEl.dataset.priority = task.priority;
    priorityEl.classList.add(`priority-${task.priority}`);

    categoryEl.textContent = task.category;
    categoryEl.dataset.category = task.category;
    categoryEl.classList.add(`category-${task.category}`);

    const dueInfo = formatDueDateInfo(task.dueDate, task.completed);
    dueDateEl.textContent = dueInfo.text;
    if (dueInfo.iso) {
      dueDateEl.setAttribute('datetime', dueInfo.iso);
    } else {
      dueDateEl.removeAttribute('datetime');
    }
    if (dueInfo.statusClass) {
      dueDateEl.classList.add(dueInfo.statusClass);
    }

    editBtn.setAttribute('aria-label', `Edit "${task.title}"`);
    deleteBtn.setAttribute('aria-label', `Delete "${task.title}"`);

    return listItem;
  }

  function renderEmptyState(visibleCount) {
    if (!dom.emptyState) return;

    const isEmpty = visibleCount === 0;
    dom.emptyState.hidden = !isEmpty;
    if (!isEmpty) return;

    const hasStoredTasks = state.tasks.length > 0;
    if (hasStoredTasks) {
      if (dom.emptyStateTitle) dom.emptyStateTitle.textContent = 'No matching tasks';
      if (dom.emptyStateMessage) {
        dom.emptyStateMessage.textContent =
          'No tasks match your current search or filter. Try adjusting your criteria.';
      }
      if (dom.addFirstTaskBtn) dom.addFirstTaskBtn.hidden = true;
    } else {
      if (dom.emptyStateTitle) dom.emptyStateTitle.textContent = 'No tasks yet';
      if (dom.emptyStateMessage) {
        dom.emptyStateMessage.textContent =
          'Your task list is empty. Add your first task to start organizing your day.';
      }
      if (dom.addFirstTaskBtn) dom.addFirstTaskBtn.hidden = false;
    }
  }

  function renderTaskList() {
    if (!dom.taskList || !dom.taskCardTemplate) return;

    const visibleTasks = getVisibleTasks();
    const cardElements = visibleTasks.map(createTaskCardElement);

    dom.taskList.replaceChildren(...cardElements);
    renderEmptyState(visibleTasks.length);
  }

  function renderApp() {
    renderSummaryStats();
    renderPageHeader();
    renderSidebarActiveState();
    renderTaskList();
  }

  /* ------------------------------------------------------------------------
     Event Handlers
     ------------------------------------------------------------------------ */

  function handleFormSubmit(event) {
    event.preventDefault();

    const title = dom.taskTitleInput ? dom.taskTitleInput.value.trim() : '';
    if (!title) {
      if (dom.taskTitleInput) {
        dom.taskTitleInput.value = '';
        dom.taskTitleInput.focus();
      }
      showToast('Please enter a task title.', 'error');
      return;
    }

    const payload = {
      title,
      description: dom.taskDescriptionInput ? dom.taskDescriptionInput.value.trim() : '',
      dueDate: dom.taskDueDateInput ? dom.taskDueDateInput.value : '',
      priority: dom.taskPrioritySelect ? dom.taskPrioritySelect.value : 'medium',
      category: dom.taskCategorySelect ? dom.taskCategorySelect.value : 'personal',
    };

    if (state.editingTaskId) {
      updateTask(state.editingTaskId, payload);
    } else {
      createTask(payload);
    }

    resetTaskForm();
    setFormVisibility(false);
  }

  function handleSidebarClick(event) {
    const button = event.target.closest('.nav-button');
    if (!button) return;

    if (button.dataset.view) {
      state.activeNav = { type: 'view', value: button.dataset.view };

      // Keep the status dropdown synchronized with the Completed view
      if (button.dataset.view === 'completed') {
        state.statusFilter = 'completed';
      } else if (state.statusFilter === 'completed') {
        state.statusFilter = 'all';
      }
      if (dom.filterSelect) {
        dom.filterSelect.value = state.statusFilter;
      }
    } else if (button.dataset.category) {
      state.activeNav = { type: 'category', value: button.dataset.category };
      if (state.statusFilter === 'completed') {
        state.statusFilter = 'all';
        if (dom.filterSelect) dom.filterSelect.value = 'all';
      }
    }

    renderApp();
  }

  function handleTaskListClick(event) {
    const listItem = event.target.closest('.task-item');
    if (!listItem) return;

    const taskId = listItem.dataset.taskId;
    if (!taskId) return;

    if (event.target.closest('.task-edit-btn')) {
      const task = state.tasks.find((item) => item.id === taskId);
      if (task) openEditForm(task);
      return;
    }

    if (event.target.closest('.task-delete-btn')) {
      deleteTask(taskId);
    }
  }

  function handleTaskListChange(event) {
    const checkbox = event.target.closest('.task-checkbox');
    if (!checkbox) return;

    const listItem = checkbox.closest('.task-item');
    if (!listItem || !listItem.dataset.taskId) return;

    toggleTaskCompletion(listItem.dataset.taskId, checkbox.checked);
  }

  function handleFilterChange(event) {
    state.statusFilter = event.target.value;

    // Avoid trapping user in an empty intersection when leaving Completed view via dropdown
    if (state.activeNav.type === 'view' && state.activeNav.value === 'completed' && state.statusFilter !== 'completed') {
      state.activeNav = { type: 'view', value: 'all' };
    } else if (state.statusFilter === 'completed' && state.activeNav.type === 'view' && state.activeNav.value === 'all') {
      state.activeNav = { type: 'view', value: 'completed' };
    }

    renderApp();
  }

  function bindEventListeners() {
    dom.themeToggleBtn?.addEventListener('click', handleThemeToggle);

    dom.openTaskFormBtn?.addEventListener('click', () => {
      const isHidden = dom.taskFormSection ? dom.taskFormSection.hidden : true;
      if (isHidden) {
        openCreateForm();
      } else {
        resetTaskForm();
        setFormVisibility(false);
      }
    });

    dom.addFirstTaskBtn?.addEventListener('click', openCreateForm);

    dom.cancelTaskBtn?.addEventListener('click', () => {
      resetTaskForm();
      setFormVisibility(false);
    });

    dom.taskForm?.addEventListener('submit', handleFormSubmit);

    dom.sidebar?.addEventListener('click', handleSidebarClick);

    dom.controlsForm?.addEventListener('submit', (event) => {
      event.preventDefault();
    });

    dom.searchInput?.addEventListener('input', (event) => {
      state.searchQuery = event.target.value;
      renderApp();
    });

    dom.filterSelect?.addEventListener('change', handleFilterChange);

    dom.sortSelect?.addEventListener('change', (event) => {
      state.sortBy = event.target.value;
      renderApp();
    });

    // Event delegation for dynamically rendered task cards
    dom.taskList?.addEventListener('click', handleTaskListClick);
    dom.taskList?.addEventListener('change', handleTaskListChange);
  }

  /* ------------------------------------------------------------------------
     Initialization
     ------------------------------------------------------------------------ */

  function init() {
    applyTheme(loadThemeFromStorage());
    renderCurrentDate();

    state.tasks = loadTasksFromStorage();
    setFormVisibility(false);

    bindEventListeners();
    renderApp();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
