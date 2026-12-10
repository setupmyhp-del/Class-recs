[readme_md.md](https://github.com/user-attachments/files/36186487/readme_md.md)
# Mahad Course Player

A lightweight, web-based course video player designed to organize and stream Alim course recordings.

> **⚠️ Current Status & Limitations**  
> This version only includes recordings up to **December 3**. We are actively working on implementing live updates to automatically fetch and sync newer sessions.

---

## 📁 Project Structure

```text
Mahad_Course_Player/
├── alim-recordings.html   # Main web interface for the course player
├── app.js                 # Core application logic, UI controls, and video loading
├── styles.css             # Styling and responsive layout
├── videos.js              # JavaScript data module containing video metadata
├── videos.json            # Structured JSON catalog of course recordings
└── README.txt             # Original plain-text notes
```

## 🚀 Getting Started

### Running Locally
Because this project uses standard web technologies (HTML, CSS, and vanilla JavaScript), no complex build steps are required:

1. **Clone the repository:**
   ```bash
   git clone https://github.com/YOUR_USERNAME/mahad-course-player.git
   cd mahad-course-player
   ```
2. **Open the player:**
   * Simply double-click `alim-recordings.html` to open it in your default web browser.
   * *(Recommended)* If your browser restricts local `fetch()` requests for `videos.json`, serve the directory using a local development server (such as VS Code's **Live Server** extension or Python):
     ```bash
     python3 -m http.server 8000
     ```
     Then visit `http://localhost:8000/alim-recordings.html` in your browser.

## 🗺️ Roadmap

- [x] Static player interface with recordings through **December 3**
- [ ] Live updates integration for newly published course recordings
- [ ] Search and filter improvements across sessions
