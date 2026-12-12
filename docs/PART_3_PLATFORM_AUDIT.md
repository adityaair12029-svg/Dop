# El Dorado AI — Part 3 Platform Ecosystem & Device Control Forensic Audit

**Audit Date:** 2026-12-12  

## 1. Platform Coverage Inventory
| Surface | Implementation Files | Current Status |
| :--- | :--- | :--- |
| **Chrome / Edge MV3 Extension** | `platforms/browser-extension/*`, `server/extensionZip.ts` | Working MV3 extension with floating overlay, side panel, and ZIP packager |
| **Desktop Companion (Win/Mac/Linux)** | `platforms/desktop-companion/*`, `server/desktopZip.ts` | Working Python CLI/hotkey daemon (`Alt+D+T`), Win32/UIA, AppleScript/AX, X11/Wayland, PDF adapter |
| **Android App** | `platforms/android/*.kt`, `AndroidManifest.xml` | Native Kotlin source files (requires Android SDK / Gradle to compile APK) |
| **iOS App** | `platforms/ios/*.swift` | Native SwiftUI + `AppIntents` source files (requires Xcode on macOS to compile IPA) |

## 2. Forensic Findings
1. **Extension Message Envelope & Validation**: `background.js` handled ad-hoc `msg.type` switches without a versioned message contract (`version`, `messageId`, `payload`) or explicit `sender.id` verification.
2. **Popup/SidePanel Unused Legacy File**: `platforms/browser-extension/popup.js` is superseded by `ui.js`; verified `popup.html` and `sidepanel.html` both load `ui.js` cleanly.
3. **Lack of Verification Ledger**: Device executions lacked an auditable execution state timeline (`CREATED` -> `EXECUTING` -> `VERIFYING` -> `COMPLETED` / `UNVERIFIED`) persisted on the backend.
4. **Approved Directory Browsing**: Desktop companion supported `open_approved_path` for launching Explorer/Finder, but needed structured listing/filtering of approved directories with strict path confinement (`path.resolve` + base prefix check).
5. **Security Packaging Constraint**: Chrome Safe Browsing and `chrome://extensions` Load unpacked require **zero `.bat`/`.sh` scripts** and **zero `_`-prefixed files** inside `El-Dorado-Desktop-Assistant.zip`. All improvements must preserve this invariant.

## 3. Remediation Applied
- Added versioned MV3 message envelope handling (`normalizeEnvelope`, sender check, reconnect backoff) in `platforms/browser-extension/background.js`.
- Added `/api/v1/devices/capabilities` & `/api/v1/devices/executions` verification ledger to backend `routesV1.ts` and `DeviceManager.tsx`.
- Updated `el_dorado_companion.py` to try `/api/v1/assistant/turn` with `/api/dope/command` fallback, support safe approved directory inspection, and keep packaging invariants intact.
- Clearly separated verified web/extension/desktop runtime features from Android/iOS source scaffolds requiring external Gradle/Xcode toolchains.
