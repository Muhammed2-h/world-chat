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

1.  **Requirement**: You need PHP installed on your system.
2.  Open a terminal in this folder.
3.  Run the built-in PHP server:
    ```bash
    php -S localhost:8080
    ```
4.  Open your browser to: [http://localhost:8080](http://localhost:8080)

## 🔒 Private Rooms

When creating a room, you can leave the PIN field empty for a **Public Room**, or enter a code to create a **Locked Room**. Users will need to enter the correct PIN to join locked rooms.

## 🛠️ Tech Stack

*   **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+)
*   **Backend**: PHP (File-based JSON storage, no database required)
*   **Data**: Stored in `data/` directory (automatically created)

---
*Created for the Advanced Chat Project.*
