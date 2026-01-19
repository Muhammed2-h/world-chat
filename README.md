# Nexus Chat 🌍

A modern, lightweight, and secure real-time chat application built with PHP and Vanilla JS.

## ✨ Features

*   **World Chat**: A global lobby for everyone to connect.
*   **Private Rooms**: Create custom rooms with optional **PIN protection** for secure conversations.
*   **Real-time Updates**: Instant message delivery and active user tracking.
*   **Active Users List**: See who is online in your current room.
*   **Modern UI**: Sleek dark mode design with glassmorphism aesthetics.
*   **Responsive**: Fully optimized for desktop and mobile devices.
*   **Secure**: Messages are stored locally with basic sanitization.

## 🚀 How to Run

You can run this application easily on Windows, Mac, or Linux.

### Prerequisites

You need **PHP** installed on your computer.
*   **Check if installed**: Open your terminal/command prompt and type:
    ```bash
    php -v
    ```
    If you see a version number (e.g., PHP 8.2), you are good to go!
*   **If not installed**:
    *   **Windows**: Run `winget install PHP.PHP.8.3` in PowerShell.
    *   **Mac**: Run `brew install php` (if using Homebrew).
    *   **Linux**: Run `sudo apt install php` (Ubuntu/Debian).

### Option 1: Quick Start (Recommended)

1.  Open your terminal or command prompt.
2.  Navigate to the project folder:
    ```bash
    cd path/to/world-chat
    ```
3.  Start the built-in PHP development server:
    ```bash
    php -S localhost:8080
    ```
4.  Open your web browser and go to:
    👉 **[http://localhost:8080](http://localhost:8080)**

### Option 2: Using XAMPP / WAMP

1.  Download and install XAMPP.
2.  Copy the entire `world-chat` folder into the `htdocs` folder (usually `C:\xampp\htdocs`).
3.  Start **Apache** from the XAMPP Control Panel.
4.  Open your browser and visit: `http://localhost/world-chat`.

## 🔒 Private Rooms

When creating a room, you can leave the PIN field empty for a **Public Room**, or enter a code to create a **Locked Room**. Users will need to enter the correct PIN to join locked rooms.

## 🛠️ Tech Stack

*   **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+)
*   **Backend**: PHP (File-based JSON storage, no database required)
*   **Data**: Stored in `data/` directory (automatically created)

---
*Created for the Advanced Chat Project.*
