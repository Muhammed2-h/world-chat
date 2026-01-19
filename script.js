
const API_URL = 'api.php';
let currentRoom = { id: 'world', name: '🌍 World Chat', is_private: false };
let roomPins = {};
let lastMessageId = -1;
let pollInterval = null;
let roomInterval = null;
let savedName = localStorage.getItem('chat_username') || '';
let adminAuthToken = null;

// DOM Elements
const elements = {
    roomList: document.getElementById('roomList'),
    chatHeaderTitle: document.querySelector('.chat-header h2'),
    headerPin: document.getElementById('headerPin'),
    adminControls: document.getElementById('adminHeaderControls'),
    activeUsersList: document.getElementById('activeUsersList'),
    messagesContainer: document.getElementById('messages'),
    messageForm: document.getElementById('messageForm'),
    nameInput: document.getElementById('nameInput'),
    contentInput: document.getElementById('contentInput'),

    // Create Room Modal
    createRoomBtn: document.getElementById('createRoomBtn'),
    modal: document.getElementById('createRoomModal'),
    cancelRoomBtn: document.getElementById('cancelRoomBtn'),
    confirmRoomBtn: document.getElementById('confirmRoomBtn'),
    newRoomName: document.getElementById('newRoomName'),
    newRoomPin: document.getElementById('newRoomPin'),

    // Pin Modal
    pinModal: document.getElementById('pinModal'),
    pinInput: document.getElementById('pinInput'),
    cancelPinBtn: document.getElementById('cancelPinBtn'),
    confirmPinBtn: document.getElementById('confirmPinBtn')
};

let pendingRoomJoin = null;

// Initialize
function init() {
    if (savedName) elements.nameInput.value = savedName;
    loadRooms();
    switchRoom('world', '🌍 World Chat', false);

    pollInterval = setInterval(pollMessages, 2000);
    roomInterval = setInterval(loadRooms, 5000);

    elements.messageForm.addEventListener('submit', handleSend);
    elements.nameInput.addEventListener('change', (e) => {
        localStorage.setItem('chat_username', e.target.value);
        savedName = e.target.value;
    });

    elements.createRoomBtn.addEventListener('click', () => {
        elements.modal.classList.add('active');
        elements.newRoomName.focus();
    });
    elements.cancelRoomBtn.addEventListener('click', closeModal);
    elements.confirmRoomBtn.addEventListener('click', handleCreateRoom);

    elements.cancelPinBtn.addEventListener('click', () => {
        elements.pinModal.classList.remove('active');
        elements.pinInput.value = '';
        pendingRoomJoin = null;
    });
    elements.confirmPinBtn.addEventListener('click', () => {
        const pin = elements.pinInput.value.trim();
        if (pin && pendingRoomJoin) {
            roomPins[pendingRoomJoin.id] = pin;
            elements.pinModal.classList.remove('active');
            elements.pinInput.value = '';
            switchRoom(pendingRoomJoin.id, pendingRoomJoin.name, true);
            pendingRoomJoin = null;
        }
    });

    document.getElementById('clearChatBtn').addEventListener('click', handleClearChat);
    document.getElementById('exitRoomBtn').addEventListener('click', () => {
        if (currentRoom.id !== 'world') {
            switchRoom('world', '🌍 World Chat', false);
        }
    });
}

function closeModal() {
    elements.modal.classList.remove('active');
    elements.newRoomName.value = '';
    elements.newRoomPin.value = '';
}

// Data Fetching
async function loadRooms() {
    try {
        const headers = adminAuthToken ? { 'X-Admin-Auth': adminAuthToken } : {};
        const res = await fetch(`${API_URL}?action=list_rooms`, { headers });
        const rooms = await res.json();
        renderRooms(rooms);
    } catch (e) { console.error(e); }
}

async function pollMessages() {
    const pin = roomPins[currentRoom.id] || '';
    const user = encodeURIComponent(elements.nameInput.value || 'Anonymous');
    const headers = { 'X-PIN': pin };
    if (adminAuthToken) headers['X-Admin-Auth'] = adminAuthToken;

    try {
        const res = await fetch(`${API_URL}?action=poll&room=${currentRoom.id}&user=${user}`, { headers });

        if (res.status === 403) {
            const data = await res.json().catch(() => ({}));
            if (data.error === 'kicked') {
                document.body.innerHTML = '<h1 style="color:white; text-align:center; margin-top:20%;">🚫 You have been kicked.</h1>';
                clearInterval(pollInterval);
                clearInterval(roomInterval);
                return;
            }

            if (currentRoom.id !== 'world' && !adminAuthToken) {
                delete roomPins[currentRoom.id];
                switchRoom('world', '🌍 World Chat', false);
            }
            return;
        }
        if (!res.ok) return;

        const data = await res.json();
        renderMessages(data.messages);
        renderActiveUsers(data.users);
    } catch (e) { console.error(e); }
}

// Rendering
function renderRooms(rooms) {
    elements.roomList.innerHTML = '';
    rooms.sort((a, b) => {
        if (a.id === 'world') return -1;
        if (b.id === 'world') return 1;
        return b.created_at - a.created_at;
    });

    rooms.forEach(room => {
        const li = document.createElement('li');
        li.className = `room-item ${room.id === currentRoom.id ? 'active' : ''}`;

        const icon = room.is_private ? '🔒' : '#';
        let html = `<span>${icon} ${room.name}</span>`;

        if (adminAuthToken && room.is_private && room.pin) {
            html += `<small style="color:#2ea043; margin-left:5px;">(${room.pin})</small>`;
        }

        if (adminAuthToken && room.id !== 'world') {
            html += `<span class="admin-del-room" onclick="handleDeleteRoom(event, '${room.id}')" title="Delete Room">🗑️</span>`;
        }

        li.innerHTML = html;
        li.onclick = (e) => {
            if (!e.target.classList.contains('admin-del-room')) {
                trySwitchRoom(room.id, room.name, room.is_private)
            }
        };
        elements.roomList.appendChild(li);
    });
}

function renderActiveUsers(users) {
    elements.activeUsersList.innerHTML = '';
    if (!users || users.length === 0) {
        elements.activeUsersList.innerHTML = '<li><small>No one else here...</small></li>';
        return;
    }
    users.forEach(u => {
        const li = document.createElement('li');

        // Admin Kick Button
        let kickBtn = '';
        if (adminAuthToken && u !== elements.nameInput.value) { // Cant kick self
            kickBtn = ` <span style="cursor:pointer; font-size:0.8rem;" onclick="handleKickUser('${u}')">🚫</span>`;
        }

        li.innerHTML = `• ${u}${kickBtn}`;
        li.style.color = '#2ea043';
        li.style.fontSize = '0.9rem'; li.style.padding = '2px 0';
        elements.activeUsersList.appendChild(li);
    });
}

function renderMessages(messages) {
    const newMessages = messages.filter(m => m.id > lastMessageId);
    if (newMessages.length === 0 && !adminAuthToken && messages.length > 0) return;

    const container = elements.messagesContainer;
    const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
    container.innerHTML = '';

    if (messages.length === 0) {
        container.innerHTML = '<div class="empty-state">Welcome to the chat!</div>';
        lastMessageId = -1;
        return;
    }

    messages.forEach(msg => {
        const div = document.createElement('div');
        const isSelf = msg.name === savedName;
        div.className = `message ${isSelf ? 'self' : 'other'}`;

        const time = new Date(msg.time * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        let adminTools = '';
        if (adminAuthToken) {
            adminTools = `
            <div class="msg-admin-tools">
                <button onclick="handleMsgEdit('${msg.id}', '${msg.content.replace(/'/g, "\\'")}')">✎</button>
                <button onclick="handleMsgDelete('${msg.id}')">🗑️</button>
            </div>
            `;
        }

        div.innerHTML = `
            <div class="message-meta">
                <span class="sender">${msg.name}</span>
                <span class="time">${time}</span>
                ${adminTools}
            </div>
            <div class="message-content">${msg.content}</div>
        `;

        container.appendChild(div);
        lastMessageId = Math.max(lastMessageId, msg.id);
    });

    if (isAtBottom) container.scrollTop = container.scrollHeight;
}

// Actions
function trySwitchRoom(id, name, isPrivate) {
    if (currentRoom.id === id) return;
    if (isPrivate && !roomPins[id] && !adminAuthToken) {
        pendingRoomJoin = { id, name };
        elements.pinModal.classList.add('active');
        elements.pinInput.focus();
    } else {
        switchRoom(id, name, isPrivate);
    }
}

function switchRoom(id, name, isPrivate) {
    currentRoom = { id, name, is_private: isPrivate };
    elements.chatHeaderTitle.textContent = name;
    elements.messagesContainer.innerHTML = '';
    elements.activeUsersList.innerHTML = '<li>Loading...</li>';
    lastMessageId = -1;

    if (isPrivate && !adminAuthToken) {
        elements.headerPin.textContent = `PIN: ${roomPins[id]}`;
        elements.headerPin.style.display = 'inline-block';
    } else {
        elements.headerPin.style.display = 'none';
    }

    // Toggle Exit Button
    const exitBtn = document.getElementById('exitRoomBtn');
    exitBtn.style.display = (id === 'world') ? 'none' : 'block';

    loadRooms();
    pollMessages();
}

async function handleSend(e) {
    e.preventDefault();
    const content = elements.contentInput.value.trim();
    const name = elements.nameInput.value.trim() || 'Anonymous';

    if (!content) return;

    // --- COMMANDS ---
    if (content.startsWith('/')) {
        const cmd = content.substring(1);

        // ADMIN LOGOUT
        if (cmd === 'althafexit') {
            adminAuthToken = null;
            elements.adminControls.style.display = 'none';
            alert("Admin Logged Out");
            elements.contentInput.value = '';
            loadRooms(); pollMessages();
            return;
        }

        // CHANGE PASSWORD
        if (cmd.startsWith('althaf2')) {
            // Check auth first (client side check, server verifies token)
            if (!adminAuthToken) {
                alert("You need to be admin first!");
                elements.contentInput.value = ''; return;
            }
            const newPass = cmd.substring(7); // Remove 'althaf2'
            if (newPass.length > 0) {
                try {
                    await fetch(`${API_URL}?action=change_password`, {
                        method: 'POST',
                        headers: { 'X-Admin-Auth': adminAuthToken },
                        body: JSON.stringify({ new_password: newPass })
                    });
                    alert("Password Changed! Please logging in again.");
                    adminAuthToken = null; // Force logout
                    elements.adminControls.style.display = 'none';
                } catch (e) { }
            }
            elements.contentInput.value = '';
            return;
        }

        // LOGIN ATTEMPT
        if (!adminAuthToken) {
            try {
                const res = await fetch(`${API_URL}?action=login`, {
                    method: 'POST',
                    body: JSON.stringify({ password: cmd })
                });

                if (res.ok) {
                    adminAuthToken = cmd;
                    alert("Admin Access Granted 🕶️");
                    elements.contentInput.value = '';
                    elements.adminControls.style.display = 'flex';
                    loadRooms(); pollMessages();
                    return;
                }
            } catch (ignore) { }
        }
    }
    // ---------------------------

    elements.contentInput.value = '';
    const pin = roomPins[currentRoom.id] || '';

    try {
        const headers = { 'Content-Type': 'application/json', 'X-PIN': pin };
        if (adminAuthToken) headers['X-Admin-Auth'] = adminAuthToken;

        await fetch(`${API_URL}?action=send`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ room: currentRoom.id, name: name, content: content })
        });
        pollMessages();
    } catch (e) { console.error("Msg fail"); }
}

async function handleCreateRoom() {
    const name = elements.newRoomName.value.trim();
    const pin = elements.newRoomPin.value.trim();
    if (!name) return;
    try {
        const res = await fetch(`${API_URL}?action=create_room`, { method: 'POST', body: JSON.stringify({ name, pin }) });
        if (res.ok) {
            const data = await res.json();
            if (pin) roomPins[data.room.id] = pin;
            closeModal();
            loadRooms();
            switchRoom(data.room.id, data.room.name, !!pin);
        } else { alert("Failed"); }
    } catch (e) { }
}

// Admin Exports
window.handleDeleteRoom = async function (e, id) {
    e.stopPropagation();
    if (!confirm('Delete room?')) return;
    await fetch(`${API_URL}?action=delete_room`, {
        method: 'POST',
        headers: { 'X-Admin-Auth': adminAuthToken },
        body: JSON.stringify({ room_id: id })
    });
    if (currentRoom.id === id) switchRoom('world', '🌍 World Chat', false);
    loadRooms();
};

window.handleMsgDelete = async function (msgId) {
    if (!confirm('Delete message?')) return;
    await fetch(`${API_URL}?action=delete_message`, {
        method: 'POST',
        headers: { 'X-Admin-Auth': adminAuthToken },
        body: JSON.stringify({ room_id: currentRoom.id, msg_id: msgId })
    });
    pollMessages();
};

window.handleMsgEdit = async function (msgId, oldContent) {
    const fresh = prompt("Edit message:", oldContent);
    if (fresh === null || fresh === oldContent) return;
    await fetch(`${API_URL}?action=edit_message`, {
        method: 'POST',
        headers: { 'X-Admin-Auth': adminAuthToken },
        body: JSON.stringify({ room_id: currentRoom.id, msg_id: msgId, content: fresh })
    });
    pollMessages();
};

window.handleKickUser = async function (user) {
    if (!confirm(`Kick ${user} from the server?`)) return;
    await fetch(`${API_URL}?action=kick_user`, {
        method: 'POST',
        headers: { 'X-Admin-Auth': adminAuthToken },
        body: JSON.stringify({ user: user })
    });
    // Visual update relies on server eventually
};

async function handleClearChat() {
    if (!confirm('Clear ALL messages?')) return;
    await fetch(`${API_URL}?action=clear_chat`, {
        method: 'POST',
        headers: { 'X-Admin-Auth': adminAuthToken },
        body: JSON.stringify({ room_id: currentRoom.id })
    });
    pollMessages();
}

init();
