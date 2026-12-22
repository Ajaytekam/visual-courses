# Learn Rust

An interactive, visual Rust course that runs completely in your browser—**code, ownership/memory/runtime diagrams, and compiler output side by side**, plus **live `rustc` execution via the official Rust Playground API**.

Built with plain HTML, CSS, and native ES Modules (zero npm dependencies, zero React, no JS build step).

## Features

- **16 chapters · 40 lessons · 50 animated steps · 40 quizzes**
  - Chapters **01–06**: Basics & Mutability, Control Flow & Expressions, Ownership/Borrowing/Lifetimes, Structs/Enums/Traits, Error Handling, Collections/Strings/Iterators
  - Chapters **07–13**: Smart Pointers & Memory Internals, Concurrency & Async (Tokio), Project Layout & DI, Network Services & SQL (`axum`/`reqwest`/`sqlx`), Observability (`tracing`/OTel), Testing & CI, Release Builds/`musl` Containers
  - Chapter **14**: Cargo, Workspaces & Supply Chain (`Cargo.toml`, `Cargo.lock`, features, workspaces, vendoring, `cargo-audit`, `cargo-deny`)
  - Chapter **15**: Rust WebAssembly (`wasm32-unknown-unknown`, `wasm-bindgen`, `wasm-opt`, `wasm32-wasip2`)
  - Chapter **16**: **5 Hands-On Multi-File Rust Projects** with clickable file tabs, a `structure` tree tab first, and per-file role descriptions (URL Shortener, Uptime & TLS Checker, Notes/Bookmark API, Log Analyzer CLI, File Upload & SHA-256 Service)
- **Live `rustc` execution**: Click **Edit** (`E`) and **▶ Run** (`⌘Enter` / `Ctrl+Enter`) to compile and run against `https://play.rust-lang.org/execute` (stable channel, edition 2024) with Stop/Reset controls and a 15-second timeout.
- **Interactive mini-labs**: Ownership move vs clone, borrowing conflict vs NLL, `Result`/`Option` matcher, and live `Vec` capacity reallocation.
- **Smooth UI & accessibility**: Animated folder accordions and drawer transitions, OS-aware light/dark themes, command palette search (`⌘K` / `/`), autoplay with speed selector, local progress tracking (`localStorage`), and `prefers-reduced-motion` support.

## Project Structure

```text
.
├── index.html                  # App shell & CSP policy (allows play.rust-lang.org)
├── styles.css                  # Warm editorial light/dark design system
├── app.js                      # Routing, state, animations, labs, Playground runner
├── renderer.js                 # Rust syntax tokenizer, runtime diagram & output renderers
├── lessons-part1.js            # Chapters 01–03
├── lessons-part2.js            # Chapters 04–06
├── lessons-part3.js            # Chapters 07–08
├── lessons-prod.js             # Chapters 09–13
├── lessons-cargo.js            # Chapter 14 (Cargo, Workspaces & Supply Chain)
├── lessons-wasm.js             # Chapter 15 (Rust WebAssembly)
├── lessons-projects.js         # Chapter 16 (5 multi-file projects)
└── .nojekyll                   # Bypass Jekyll on GitHub Pages
```

## Run Locally

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `⌘K` / `/` | Open lesson search palette |
| `←` / `→` | Previous / next step |
| `E` | Toggle Edit / View mode in code panel |
| `G` | Open full-page Playground dialog (Editor + Output only) |
| `⌘Enter` / `Ctrl+Enter` | Run current Rust code on Rust Playground |
| `P` | Toggle autoplay |
| `R` | Replay step animation |
| `[` | Toggle course sidebar drawer |
| `T` | Toggle light / dark theme |
| `Esc` | Close modal or mobile drawer |

## Verification

```bash
node --check app.js renderer.js
```

## Deploy to GitHub Pages

Deployed from the repository root by `/.github/workflows/pages.yml` alongside the other courses under `/visual-rust-course/`:

1. Push the root `/Users/ajaykt/ATGSystems/Visual-Courses` repository to GitHub (`main` branch).
2. Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Pushing to `main` triggers the root `.github/workflows/pages.yml` and publishes the portal (`index.html`) and all courses automatically.
