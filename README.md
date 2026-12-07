# TaskFlow — Modern Todo Application

A clean, semantic, accessible Todo List web application built with **HTML5**, **pure CSS3**, and **vanilla JavaScript (ES6+)** using `localStorage` persistence.

## Project Structure

```text
to-do-app/
├── index.html      # Semantic HTML5 document structure
├── css/
│   └── style.css   # Complete CSS3 styles, theme tokens, and responsive layout
├── js/
│   └── script.js   # Vanilla ES6+ CRUD, filtering, sorting, search, and storage
└── README.md       # Project documentation
```

## HTML5 Structure Overview

- **Header (`<header>`)**: Brand logo and `TaskFlow` title, current date (`<time>`), color theme toggle button, and primary `Add Task` trigger.
- **Sidebar (`<aside>` + `<nav>`)**: Navigation views (`All Tasks`, `Today`, `Upcoming`, `Completed`) and categories (`Work`, `Personal`, `Shopping`, `Other`) with inline SVG icons.
- **Main Content (`<main>`)**:
  - Dynamic page heading (`<h1>`) and subtitle.
  - Task summary metrics (`Total Tasks`, `Pending`, `Completed`).
  - Search, filter, and sort controls wrapped in a semantic `<search>` landmark.
  - Task creation `<form>` with title, description, due date, priority, category, and action buttons.
  - Task list container (`<ul id="task-list">`) paired with an empty state and an HTML5 `<template id="task-card-template">` for future JavaScript rendering.
- **Footer (`<footer>`)**: Simple copyright notice.

## GitHub Pages Compatibility

All asset references (`css/style.css`, `js/script.js`, and `./`) use relative paths so the site can be hosted directly from a GitHub Pages root or repository subpath without configuration changes.
