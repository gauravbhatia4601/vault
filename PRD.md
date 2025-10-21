Develop a simple and elegant Progressive Web App (PWA) for a development team to securely store and manage software keys and passwords. The app must support entries with or without associated links, be protected by a single master password for the only account, and prioritize a clean, user-friendly interface. Use HTML, CSS, and JavaScript for the core implementation, incorporating Service Workers for PWA functionality to enable offline access and installation on devices.

**Key Requirements and Features:**
- **Single Account Setup:** Implement a single-user system with one master password for authentication. Upon first use, prompt the user to set this password. All subsequent accesses require entering this password to unlock the app.
- **Data Storage:** Store entries locally using IndexedDB or LocalStorage (prefer IndexedDB for better security and structure). Each entry should include fields: title (string), key/password (string, encrypted), optional link (string, URL format).
- **Encryption:** Encrypt all stored keys and passwords using the master password as the key (e.g., via Web Crypto API with AES-GCM). Do not store the master password itself.
- **User Interface:** Design a minimalistic UI with:
 - A login screen for master password entry.
 - A dashboard to view, add, edit, or delete entries.
 - Search functionality to filter entries.
 - Buttons for copying passwords to clipboard (with auto-clear after 30 seconds for security).
- **PWA Features:** Include a manifest.json for installability, Service Worker for caching assets and enabling offline mode (app should load and display stored data offline, but editing requires online if needed-no server backend).

**Inputs and Outputs:**
- **Inputs:** User-provided master password (string, minimum 8 characters); Entry data: title (string, 1-100 chars), key/password (string, 1-500 chars), optional link (valid URL or empty).
- **Outputs:** The complete source code for the PWA, including HTML, CSS, JS files, manifest.json, and Service Worker script. Provide code in a structured format with file names and contents.

**Constraints and Guardrails:**
- Keep the app simple: No backend server, no multi-user support, no cloud sync.
- Security: Warn that this is for development purposes only and not a production-grade password manager; recommend using established tools for sensitive data.
- Elegance: Use modern CSS (e.g., Flexbox/Grid) for responsive design, neutral color scheme, and intuitive navigation.
- Edge Cases: Handle incorrect master password (deny access with error message), empty database (show placeholder), invalid links (validate URL format), offline mode (graceful degradation).
- Dependencies: Vanilla JS only; no external libraries like React or jQuery to keep it lightweight.

**Output Format:**
Provide the code as a ZIP-like structure in text: list each file name followed by its content in code blocks. Include installation instructions and a brief usage guide. Ensure the app is testable in a browser with PWA support (e.g., Chrome).
