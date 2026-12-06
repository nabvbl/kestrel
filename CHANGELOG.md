# Changelog

All notable changes to **Kestrel** are documented in this file.

## [0.1.0] - 2026-12-06

### Added
- **Stage 1 — Core Scanner & Workstation:**
  - Win32 process enumeration (`CreateToolhelp32Snapshot`), RAII `ProcessHandle`, and `VirtualQueryEx` memory region filtering.
  - Multi-threaded `rayon` First/Next scanner supporting `All Types`, `Int32`, `Int64`, `Float`, and `Double` (`Exact`, `Increased`, `Decreased`, `Changed`, `Unchanged`) with paginated IPC (`get_scan_page`).
  - Live Struct Peeker (`-0x40` to `+0x100`), Watch Dock with 25ms background value freezer, and `dummy-target` test CLI.
- **Stage 1.5 — Persistence & ASLR Pointers:**
  - `SeDebugPrivilege` elevation and Windows UAC `requireAdministrator` manifest.
  - Loaded module enumeration (`TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32`), parallel multi-level ASLR pointer scanner (`scan_pointers`), and dynamic chain resolver (`resolve_pointer_chain`).
  - `.kestrel` JSON profile save/load via `tauri-plugin-dialog`.
- **Brand & Workstation Overhaul:**
  - Official Kestrel Variant A/B brand assets, Windows `.ico`, favicons, and `1280×320` / `1280×640` repository graphics.
  - `EnumWindows` application discovery + cached `ExtractIconExW` `.exe` icons in the Process Picker (`Applications` / `All Processes` tabs).
  - Persistent `kestrel_settings.json`, Live Hex Dump viewer (`read_memory_chunk`), Loaded Modules inspector, desktop Menu Bar, and Status Bar telemetry.
