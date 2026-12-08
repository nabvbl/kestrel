<div align="center">
  <img src="public/brand/kestrel-github-banner.png" alt="Kestrel — High-Throughput 64-Bit Memory Analysis & Struct Dissection Suite" width="100%" />

  <br />
  <br />

  <img src="public/brand/kestrel-mark.svg" alt="Kestrel Mark" width="48" height="48" />

  <h1>KESTREL</h1>

  <p><strong>A high-performance 64-bit Windows process memory scanner, live structure dissector, and reverse-engineering workstation.</strong></p>

  <p>
    <a href="https://github.com/nabvbl/kestrel/actions/workflows/ci.yml">
      <img src="https://github.com/nabvbl/kestrel/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
    </a>
    <img src="https://img.shields.io/badge/platform-Windows%20x64-06B6D4?style=flat-square" alt="Platform Windows x64" />
    <img src="https://img.shields.io/badge/backend-Rust%20%2B%20Tauri%20v2-11151C?style=flat-square&labelColor=0D1117" alt="Rust + Tauri v2" />
    <img src="https://img.shields.io/badge/frontend-React%2019%20%2B%20TypeScript-38BDF8?style=flat-square&labelColor=0D1117" alt="React 19 + TypeScript" />
  </p>
</div>

---

## Overview

**Kestrel** is a native Windows (`x86_64-pc-windows-msvc`) reverse-engineering workstation built with a **Rust + Tauri v2** backend and a **React 19 + TypeScript** interface. It pairs direct Win32 virtual memory APIs (`VirtualQueryEx`, `ReadProcessMemory`, `WriteProcessMemory`) and `rayon` multi-core scanning with a dense, zero-scroll 3-zone desktop UI.

## Demo

<div align="center">
  <a href="https://github.com/nabvbl/kestrel/raw/main/public/brand/kestrel-demo.mp4">
    <img src="public/brand/kestrel-demo.webp" alt="Kestrel — Real-Time Memory Engine Demo" width="100%" />
  </a>
  <p><em>Attach &amp; Multi-Core Scan &rarr; Delta Refinement &rarr; Struct Peek &amp; 25ms Freeze &rarr; Live Memory Locked (<a href="https://github.com/nabvbl/kestrel/raw/main/public/brand/kestrel-demo.mp4">Watch 60fps MP4</a>)</em></p>
</div>

## Feature Dashboard

| Component | Description | Status |
| :--- | :--- | :--- |
| **Memory Scanner** | Parallel `rayon` First/Next scans across `MEM_COMMIT` regions (`Exact`, `Increased`, `Decreased`, `Changed`, `Unchanged`) | Implemented |
| **Struct Dissector** | Live `-0x40` to `+0x100` offset inspector with configurable `i32`, `i64`, `f32`, `f64`, and `Hex` columns | Implemented |
| **Process Explorer** | `Ctrl+K` Process Picker with **Applications** (`EnumWindows`) & **All Processes** tabs and cached `.exe` icons | Implemented |
| **Memory Viewer** | Live Hex + ASCII dump (`read_memory_chunk`) with changed-byte highlights and Loaded Modules browser | Implemented |
| **Data Types** | Simultaneous `All Types` scan mode plus `Int32`, `Int64`, `Float`, and `Double` parsing and formatting | Implemented |
| **Search Engine** | Paginated IPC result streaming (`get_scan_page`), multi-level ASLR pointer scanner, and dynamic chain resolver | Implemented |
| **Workspace Profiles** | `.kestrel` JSON trainer profile save/load with automatic pointer chain re-resolution on attach | Implemented |
| **AI Copilot** | OpenAI-compatible tool-calling assistant with native Windows HUD OCR capture and automated struct labeling | Implemented |

---

## Core Capabilities

- **Multi-Core Memory Scanning:** Parallel chunked reads (`4 MiB` blocks) checking `Int32`, `Int64`, `Float`, and `Double` in a single pass, with proximity-batched `Next Scan` refinement and paginated IPC (`get_scan_page`) so large hit sets stay responsive.
- **ASLR Pointer Scanner & Freezer:** Reverse-BFS pointer map scanner (`scan_pointers`) resolving static `"module.exe"+base_offset -> [offsets...]` chains, backed by a configurable background freeze loop (`freeze_interval_ms`, default `25ms`).
- **Native Windows Integration:** `SeDebugPrivilege` token elevation, UAC `requireAdministrator` manifest, `IsWow64Process` `x64`/`x86` detection, and `ExtractIconExW` icon extraction.
- **Live Hex & Module Inspection:** Inspect arbitrary `0x...` or `"module.exe"+0x...` addresses in a 16/32-byte Hex + ASCII view and jump directly to any loaded `.exe` or `.dll` base address.
- **Persistent Settings:** Automatically saves scanner alignment, thread count, memory region filters (`MEM_PRIVATE`, `MEM_IMAGE`, `MEM_MAPPED`), freeze interval, and pause hotkey to `kestrel_settings.json`.

---

## Architecture Overview

```text
+-------------------------------------------------------------------+
|  React 19 + TypeScript + Tailwind CSS (Tactical Obsidian UI)      |
|  MenuBar | ScannerPane | InspectorPane (Struct/Hex/Mod) | Watch   |
+---------------------------------+---------------------------------+
                                  | Tauri v2 IPC (invoke)
+---------------------------------v---------------------------------+
|  Rust Core (src-tauri/src/)                                       |
|  - state.rs: AppState, WatchEntry, dynamic freeze worker loop     |
|  - scanner/: rayon engine, struct_peek, ASLR pointer BFS/resolver |
|  - win32/:   Toolhelp32, EnumWindows, ExtractIconExW, VirtualQuery|
|  - project.rs & settings.rs: .kestrel profiles & engine settings  |
+---------------------------------+---------------------------------+
                                  | Win32 API (windows v0.58)
+---------------------------------v---------------------------------+
|  Target 64-bit / WoW64 Windows Process                            |
+-------------------------------------------------------------------+
```

---

## Technology Stack

- **Backend:** Rust (`edition = "2021"`), Tauri v2, `windows` (`v0.58`), `rayon`, `tokio`, `serde` / `serde_json`, `bytemuck`, `image`, `base64`, `tauri-plugin-dialog`
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Zustand, `@tanstack/react-virtual`, `lucide-react`, Vite 6
- **Test Target:** `dummy-target` (standalone Rust CLI holding a heap-allocated `#[repr(C)] PlayerStats` struct behind a static `AtomicUsize` pointer)

---

## Interface Overview

Kestrel uses a fixed-viewport (`h-screen w-screen overflow-hidden`) **Tactical Obsidian** (`#090B0E` / `#11151C` / `#06B6D4`) desktop layout:

1. **Menu Bar & Toolbar:** `File | Edit | View | Tools | Settings` menus, target `.exe` attach pill (`Ctrl+K`), `.kestrel` Open/Save, inspector view switchers, scan telemetry, Master Freeze toggle (`F9`), and Settings.
2. **Upper Split Workspace:**
   - **Left (`55%`):** Value Scanner controls, mode/type segmented pills, and virtualized 60 FPS hit table with emerald/rose delta flashes.
   - **Right (`45%`):** Tabbed **Struct Peeker** | **Hex View** | **Modules** inspector.
3. **Bottom Watch Dock & Status Bar:** Resizable watchlist with Freeze toggles, `PTR` chain badges, inline editing, quick-bump actions (`+100`, `+10k`, `999,999`), and a 24px native status bar.

---

## Prerequisites & Installation

### Requirements
- Windows 10 or Windows 11 (64-bit)
- [Rust toolchain](https://rustup.rs/) (`stable-x86_64-pc-windows-msvc`)
- [Node.js](https://nodejs.org/) (v20 or v22)
- Visual Studio Build Tools (MSVC C++ & Windows SDK) + Microsoft Edge WebView2 Runtime

### Clone & Install

```powershell
git clone https://github.com/nabvbl/kestrel.git
cd kestrel
npm install
```

---

## Build Instructions

### Development Mode

```powershell
npm run tauri dev
```

### Release Executable (No Console Window)

```powershell
npx tauri build --no-bundle
```

The optimized Windows binary is written to `src-tauri\target\release\kestrel.exe`.

### Build the Safe Dummy Target

```powershell
cd dummy-target
cargo build
```

---

## Usage Guide

1. **Start `dummy-target`:**
   ```powershell
   .\dummy-target\target\debug\dummy-target.exe
   ```
2. **Launch Kestrel** (`src-tauri\target\release\kestrel.exe`) and accept the UAC elevation prompt.
3. **Attach:** Press `Ctrl+K`, select `dummy-target.exe` from the **Applications** or **All Processes** tab, and press `Enter`.
4. **Scan & Refine:** Run **First Scan** for `1000` (`cash`), enter `1` in `dummy-target` to spend cash, then run **Next Scan** (`900` or **Decreased**).
5. **Dissect & Pin:** Single-click a hit to inspect adjacent `gems` (`+0x04`), `xp` (`+0x08`), and `health` (`+0x10`) in the **Struct Peeker**, or double-click to pin it to the **Watch Dock**.
6. **ASLR Pointers & Profiles:** Click **Find Pointers** on a Watch Dock row, bind a static `"dummy-target.exe"+...` chain, and click **Save** to export a `.kestrel` profile.

---

## Configuration

Engine preferences are stored in `kestrel_settings.json` inside the Tauri app config directory and edited via **Settings -> Preferences...**:

- **Scanner:** `fastScanAligned` (`true` = 4-byte aligned), `scanThreads` (`0` = auto all cores)
- **Freezer & Performance:** `freezeIntervalMs` (`25` ms default), `hexBytesPerRow` (`16` or `32`), `pauseHotkey` (`F9` default)
- **Memory Regions:** `scanMemPrivate` (`true`), `scanMemImage` (`true`), `scanMemMapped` (`false`)

---

## Project Structure

```text
kestrel/
├── .github/workflows/ci.yml    # Windows CI (tsc, vite, rustfmt, cargo test, tauri build)
├── dummy-target/               # Safe offline CLI target for scanning & pointer tests
├── public/brand/               # Official Variant A/B SVG/PNG icons, favicons & banners
├── src/                        # React 19 + TypeScript + Tailwind CSS frontend
│   ├── components/             # MenuBar, ProcessPalette, ScannerPane, InspectorPane, WatchDock, Modals
│   ├── store/                  # Zustand state & 200ms live polling loop
│   └── types/                  # TypeScript IPC contracts
└── src-tauri/                  # Rust + Tauri v2 backend
    └── src/
        ├── win32/              # Process icons, EnumWindows, modules, VirtualQueryEx, RPM/WPM
        ├── scanner/            # Multi-type Rayon scanner, struct_peek, ASLR pointer scanner
        ├── project.rs          # .kestrel profile save/load
        ├── settings.rs         # kestrel_settings.json persistence
        └── state.rs            # Thread-safe AppState & dynamic freeze loop
```

---

## Roadmap

- **AI Copilot (Stage 2):** Assisted struct layout labeling and signature analysis.
- **Pattern / AoB Scanner:** Masked byte-signature scanning (`48 8B ?? ??`) across executable regions.
- **Pointer Map Persistence:** Saving/comparing full pointer snapshots across sessions.

## Known Limitations

- **Windows-only:** Relies on Win32 memory, process, and GDI APIs (`x86_64-pc-windows-msvc`).
- **Kernel-protected processes:** Anti-cheat drivers or Protected Process Light (PPL) targets block user-mode `OpenProcess` handles even with `SeDebugPrivilege`.
- **Single-process attachment:** Kestrel attaches to one target process at a time.

## Security Considerations

Kestrel operates strictly locally with zero telemetry or external network connections. See [SECURITY.md](SECURITY.md) for details on privilege requirements and vulnerability reporting.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Licensed under the [MIT License](LICENSE).
