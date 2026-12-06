# Contributing to Kestrel

Thank you for your interest in contributing to **Kestrel**.

## Development Prerequisites

- **OS:** Windows 10/11 (64-bit, `x86_64-pc-windows-msvc`)
- **Rust:** Stable toolchain (`rustup default stable-x86_64-pc-windows-msvc`)
- **Node.js:** v20+ (v22 recommended)
- **Visual Studio Build Tools:** C++ desktop development workload (MSVC + Windows SDK) & WebView2 Runtime

## Local Setup

```powershell
npm install
cd dummy-target
cargo build
cd ..
npm run tauri dev
```

## Verification Before Opening a Pull Request

1. Frontend typecheck and bundle:
   ```powershell
   npm run build
   ```
2. Rust formatting, checks, and tests:
   ```powershell
   cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
   cargo fmt --manifest-path dummy-target/Cargo.toml -- --check
   cargo check --manifest-path src-tauri/Cargo.toml
   cargo test --manifest-path dummy-target/Cargo.toml
   ```
3. Full Tauri binary check:
   ```powershell
   npx tauri build --no-bundle
   ```

## Guidelines

- Keep changes focused and preserve existing Win32 safety invariants (`CloseHandle` RAII guards, `PAGE_GUARD` / `PAGE_NOACCESS` exclusions, and bounded reads).
- Use `dummy-target` for offline testing of scans, struct peeking, pointer chains, and value freezing.
- Do not commit credentials, `.env` files, or compiled binaries.
