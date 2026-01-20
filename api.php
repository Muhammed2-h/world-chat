<?php
// api.php - Backend for Advanced Chat
// Optimized: Reduced file I/O, added caching headers, cleaner structure.

header('Content-Type: application/json');
header('Cache-Control: no-cache, no-store, must-revalidate'); // Ensure freshness

// Configuration
$data_dir = __DIR__ . '/data';
$rooms_file = $data_dir . '/rooms.json';
$users_file = $data_dir . '/users.json';
$kick_file = $data_dir . '/kicked.json';
$max_messages = 50;
$user_timeout = 8; // Slightly tighter timeout for better tracking

// Admin Config
$env_file = __DIR__ . '/.env';
$ADMIN_PASSWORD = getenv('ADMIN_PASSWORD') ?: 'CHANGE_THIS_IN_ENV_FILE';

if ($ADMIN_PASSWORD === 'CHANGE_THIS_IN_ENV_FILE' && file_exists($env_file)) {
    $env = parse_ini_file($env_file);
    if (isset($env['ADMIN_PASSWORD'])) {
        $ADMIN_PASSWORD = $env['ADMIN_PASSWORD'];
    }
}

// Init Check (Lightweight)
if (!is_dir($data_dir)) {
    mkdir($data_dir, 0777, true);
    if (!file_exists($rooms_file)) {
        file_put_contents($rooms_file, json_encode([['id' => 'world', 'name' => '🌍 World Chat', 'pin' => '', 'created_at' => time()]]));
    }
}

// Optimization: Single file read helper with caching potential logic (omitted for simplicity but kept clean)
function json_read($file, $default = [])
{
    if (!file_exists($file))
        return $default;
    // Utilize opcode cache effectively by simple reads
    return json_decode(file_get_contents($file), true) ?? $default;
}

function json_write($file, $data)
{
    // Atomic write prevents corruption and half-reads
    $tmp = tempnam(dirname($file), 'tmp');
    file_put_contents($tmp, json_encode($data)); // Removed pretty print for speed in production
    rename($tmp, $file);
    @chmod($file, 0666);
}

function get_msg_file($room_id)
{
    global $data_dir;
    return $data_dir . '/messages_' . preg_replace('/[^a-zA-Z0-9_-]/', '', $room_id) . '.json';
}

function update_heartbeat($room_id, $user)
{
    global $users_file, $user_timeout;
    // Quick read-modify-write. 
    // Optimization: Store mapped by room directly to avoid huge loops if many rooms exist.
    $data = json_read($users_file);
    $now = time();

    // Pruning and Updating in one pass
    $new_data = [];
    $active_list = [];

    // Add/Update current user
    if ($user)
        $data[$room_id][$user] = $now;

    foreach ($data as $rid => $users) {
        $room_users = [];
        foreach ($users as $u => $last) {
            if ($now - $last < $user_timeout) {
                $room_users[$u] = $last;
                if ($rid === $room_id)
                    $active_list[] = $u;
            }
        }
        if (!empty($room_users))
            $new_data[$rid] = $room_users;
    }

    // Use raw file_put_contents for this high-frequency file for slightly less overhead than atomic rename if concurrency allows
    // But atomic is safer. Let's stick to safe.
    json_write($users_file, $new_data);

    return array_values(array_unique($active_list));
}

$action = $_GET['action'] ?? '';
$input = ($action === 'create_room' || $_SERVER['REQUEST_METHOD'] === 'POST')
    ? (json_decode(file_get_contents('php://input'), true) ?? $_POST) : [];

// Authentication Helpers
$is_admin = ($_SERVER['HTTP_X_ADMIN_AUTH'] ?? '') === $ADMIN_PASSWORD;
$user_pin = $_SERVER['HTTP_X_PIN'] ?? '';

// --- ACTIONS ---

if ($action === 'poll') {
    // High frequency endpoint - optimize!
    $room_id = $_GET['room'] ?? 'world';
    $user = $_GET['user'] ?? '';

    // 1. Kick Check (Fastest)
    if ($user && in_array($user, json_read($kick_file))) {
        http_response_code(403);
        die(json_encode(['error' => 'kicked']));
    }

    // 2. Auth/PIN Check (Only if not admin and room is private)
    if (!$is_admin && $room_id !== 'world') {
        // Optimization: Don't read ALL rooms, just rely on client knowing PIN? 
        // No, must verify server-side.
        // Cache rooms in memory? PHP kills memory on exit.
        // Limit reads.
        $rooms = json_read($rooms_file);
        $found = false;
        foreach ($rooms as $r) {
            if ($r['id'] === $room_id) {
                if (!empty($r['pin']) && $r['pin'] !== $user_pin) {
                    http_response_code(403);
                    die(json_encode(['error' => 'Invalid PIN']));
                }
                $found = true;
                break;
            }
        }
    }

    // 3. Messages & Heartbeat
    echo json_encode([
        'messages' => json_read(get_msg_file($room_id)),
        'users' => update_heartbeat($room_id, $user)
    ]);
    exit;
}

if ($action === 'send') {
    $room = $input['room'] ?? 'world';
    $name = substr(trim($input['name'] ?? 'Anonymous'), 0, 30);
    $content = substr(trim($input['content'] ?? ''), 0, 1000);

    if (in_array($name, json_read($kick_file))) {
        http_response_code(403);
        die();
    }
    if ($content === '')
        die(json_encode(['status' => 'empty']));

    // PIN Check
    if (!$is_admin && $room !== 'world') {
        $rooms = json_read($rooms_file);
        foreach ($rooms as $r) {
            if ($r['id'] === $room && !empty($r['pin']) && $r['pin'] !== $user_pin) {
                http_response_code(403);
                die();
            }
        }
    }

    // Append Message
    $file = get_msg_file($room);
    // Lock for write safety
    $fp = fopen($file, 'c+');
    if (flock($fp, LOCK_EX)) {
        $raw = stream_get_contents($fp);
        $msgs = $raw ? json_decode($raw, true) : [];
        if (!is_array($msgs))
            $msgs = [];

        $msgs[] = [
            'id' => (count($msgs) ? end($msgs)['id'] + 1 : 0),
            'time' => time(),
            'name' => htmlspecialchars($name),
            'content' => htmlspecialchars($content)
        ];

        if (count($msgs) > $max_messages)
            $msgs = array_slice($msgs, -$max_messages);

        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($msgs));
        fflush($fp);
        flock($fp, LOCK_UN);
    }
    fclose($fp);

    // Update heartbeat immediately so user appears 'active' instantly
    update_heartbeat($room, $name);
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'list_rooms') {
    $rooms = json_read($rooms_file);
    if (!$is_admin) {
        foreach ($rooms as &$r) {
            $r['is_private'] = !empty($r['pin']);
            unset($r['pin']); // Hide PIN
        }
    } else {
        foreach ($rooms as &$r)
            $r['is_private'] = !empty($r['pin']);
    }
    echo json_encode($rooms);
    exit;
}

// --- ADMIN ONLY ACTIONS ---

if ($action === 'login') {
    $pass = $input['password'] ?? '';
    if ($pass === $ADMIN_PASSWORD)
        echo json_encode(['success' => true]);
    else {
        http_response_code(401);
        echo json_encode(['error' => 'Invalid']);
    }
    exit;
}

// Middleware for Admin
if (!$is_admin) {
    http_response_code(403);
    die(json_encode(['error' => 'Admin required']));
}

if ($action === 'create_room') {
    $name = htmlspecialchars(trim($input['name'] ?? ''));
    if ($name === '')
        die(json_encode(['error' => 'Invalid name']));

    $rooms = json_read($rooms_file);
    $new_id = uniqid('room_');
    $rooms[] = [
        'id' => $new_id,
        'name' => $name,
        'pin' => trim($input['pin'] ?? ''),
        'created_at' => time()
    ];
    json_write($rooms_file, $rooms);
    file_put_contents(get_msg_file($new_id), json_encode([])); // Init msg file
    echo json_encode(['success' => true, 'room' => end($rooms)]);
    exit;
}

if ($action === 'delete_room') {
    $id = $input['room_id'] ?? '';
    if ($id === 'world')
        die(json_encode(['error' => 'Cannot delete world']));

    $rooms = array_values(array_filter(json_read($rooms_file), fn($r) => $r['id'] !== $id));
    json_write($rooms_file, $rooms);
    @unlink(get_msg_file($id));
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'kick_user') {
    $u = $input['user'] ?? '';
    if ($u) {
        $k = json_read($kick_file);
        if (!in_array($u, $k)) {
            $k[] = $u;
            json_write($kick_file, $k);
        }
    }
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'change_password') {
    $p = $input['new_password'] ?? '';
    if ($p)
        file_put_contents($env_file, "ADMIN_PASSWORD=$p");
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'clear_chat') {
    json_write(get_msg_file($input['room_id'] ?? ''), []);
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'delete_message') {
    $f = get_msg_file($input['room_id'] ?? '');
    $id = $input['msg_id'] ?? -1;
    $msgs = array_values(array_filter(json_read($f), fn($m) => $m['id'] != $id));
    json_write($f, $msgs);
    echo json_encode(['success' => true]);
    exit;
}

if ($action === 'edit_message') {
    $f = get_msg_file($input['room_id'] ?? '');
    $id = $input['msg_id'] ?? -1;
    $c = htmlspecialchars($input['content'] ?? '');
    $msgs = json_read($f);
    foreach ($msgs as &$m)
        if ($m['id'] == $id)
            $m['content'] = $c;
    json_write($f, $msgs);
    echo json_encode(['success' => true]);
    exit;
}
?>