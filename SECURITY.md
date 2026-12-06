# Security Policy

## Scope & Intended Use

Kestrel is a local Windows process memory inspection, structure dissection, and debugging workstation intended for authorized reverse engineering, software diagnostics, and offline testing (including with the bundled `dummy-target` binary).

- **Local-only operation:** Kestrel performs no network telemetry, external API calls, or remote reporting.
- **Privilege model:** Attaching to elevated or protected processes on Windows requires Administrator elevation (`requireAdministrator` UAC manifest) and `SeDebugPrivilege`.

## Reporting a Vulnerability

If you discover a memory-safety bug, IPC validation issue, or privilege/file-handling vulnerability in Kestrel:

1. Do **not** open a public issue with exploit details.
2. Report it privately via GitHub Security Advisories on `nabvbl/kestrel` or contact the maintainer directly.
3. Include reproduction steps, affected component (`src-tauri/src/` or `src/`), and environment details (Windows version, architecture).
