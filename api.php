<?php
/**
 * 万刊网 PHP 后端 API
 * 基于 PHP + SQLite，无需任何服务器配置
 * 数据持久化在 data.db 文件中，全站共享
 */

session_start();

// ============ 数据库初始化 ============
$dbFile = __DIR__ . '/data.db';
$db = new PDO('sqlite:' . $dbFile);
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

// 创建表结构
$db->exec("
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    email TEXT,
    bio TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now', '+8 hours'))
)");

$db->exec("
CREATE TABLE IF NOT EXISTS publications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    tags TEXT DEFAULT '',
    owner_id INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now', '+8 hours')),
    FOREIGN KEY (owner_id) REFERENCES users(id)
)");

$db->exec("
CREATE TABLE IF NOT EXISTS issues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    publication_id INTEGER NOT NULL,
    issue_number INTEGER NOT NULL,
    title TEXT DEFAULT '',
    description TEXT DEFAULT '',
    published_at TEXT DEFAULT (datetime('now', '+8 hours')),
    FOREIGN KEY (publication_id) REFERENCES publications(id),
    UNIQUE(publication_id, issue_number)
)");

$db->exec("
CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    publication_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    author_email TEXT DEFAULT '',
    abstract TEXT DEFAULT '',
    body TEXT NOT NULL,
    tags TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    review_comment TEXT DEFAULT '',
    reviewed_by INTEGER,
    reviewed_at TEXT,
    issue_id INTEGER,
    created_at TEXT DEFAULT (datetime('now', '+8 hours')),
    FOREIGN KEY (publication_id) REFERENCES publications(id),
    FOREIGN KEY (reviewed_by) REFERENCES users(id),
    FOREIGN KEY (issue_id) REFERENCES issues(id)
)");

$db->exec("
CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    article_id INTEGER NOT NULL,
    user_id INTEGER,
    author_name TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now', '+8 hours')),
    FOREIGN KEY (article_id) REFERENCES articles(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
)");

$db->exec("
CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    publication_id INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now', '+8 hours')),
    UNIQUE(user_id, publication_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (publication_id) REFERENCES publications(id)
)");

// ============ 工具函数 ============
function json_response($data, $code = 200) {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function get_input() {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    if (!$data) $data = $_POST;
    return $data ?: [];
}

function current_user($db) {
    if (!isset($_SESSION['user_id'])) return null;
    $stmt = $db->prepare('SELECT id, username, email, bio, created_at FROM users WHERE id = ?');
    $stmt->execute([$_SESSION['user_id']]);
    $user = $stmt->fetch();
    return $user ?: null;
}

function require_login($db) {
    $user = current_user($db);
    if (!$user) json_response(['error' => '请先登录'], 401);
    return $user;
}

function slugify($text) {
    $text = preg_replace('~[^\pL\d]+~u', '-', $text);
    $text = iconv('utf-8', 'us-ascii//TRANSLIT', $text);
    $text = preg_replace('~[^-\w]+~', '', $text);
    $text = trim($text, '-');
    $text = preg_replace('~-+~', '-', $text);
    $text = strtolower($text);
    if (empty($text)) $text = 'pub-' . time();
    return $text;
}

// ============ 路由 ============
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($action) {

        // ---- 认证 ----
        case 'register':
            if ($method !== 'POST') json_response(['error' => 'Method not allowed'], 405);
            $input = get_input();
            $username = trim($input['username'] ?? '');
            $password = $input['password'] ?? '';
            $email = trim($input['email'] ?? '');
            if (mb_strlen($username) < 2) json_response(['error' => '用户名至少2个字符'], 400);
            if (strlen($password) < 6) json_response(['error' => '密码至少6个字符'], 400);
            if (empty($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                json_response(['error' => '请输入有效的邮箱地址'], 400);
            }
            $stmt = $db->prepare('SELECT id FROM users WHERE username = ?');
            $stmt->execute([$username]);
            if ($stmt->fetch()) json_response(['error' => '用户名已存在'], 400);
            $stmt = $db->prepare('SELECT id FROM users WHERE email = ?');
            $stmt->execute([$email]);
            if ($stmt->fetch()) json_response(['error' => '该邮箱已注册'], 400);
            $hash = password_hash($password, PASSWORD_DEFAULT);
            $stmt = $db->prepare('INSERT INTO users (username, password, email) VALUES (?, ?, ?)');
            $stmt->execute([$username, $hash, $email]);
            $_SESSION['user_id'] = $db->lastInsertId();
            json_response(['user' => ['id' => (int)$_SESSION['user_id'], 'username' => $username, 'email' => $email]]);
            break;

        case 'login':
            if ($method !== 'POST') json_response(['error' => 'Method not allowed'], 405);
            $input = get_input();
            $email = trim($input['email'] ?? '');
            $password = $input['password'] ?? '';
            if (empty($email)) json_response(['error' => '请输入邮箱'], 400);
            // 支持邮箱登录，兼容用户名（管理员旧账号）
            $stmt = $db->prepare('SELECT * FROM users WHERE email = ? OR username = ?');
            $stmt->execute([$email, $email]);
            $user = $stmt->fetch();
            if (!$user || !password_verify($password, $user['password'])) {
                json_response(['error' => '邮箱或密码错误'], 401);
            }
            $_SESSION['user_id'] = $user['id'];
            json_response(['user' => ['id' => $user['id'], 'username' => $user['username'], 'email' => $user['email']]]);
            break;

        case 'logout':
            session_destroy();
            json_response(['ok' => true]);
            break;

        case 'me':
            $user = current_user($db);
            json_response(['user' => $user]);
            break;

        // ---- 刊物 ----
        case 'publications':
            if ($method === 'GET') {
                $stmt = $db->query("
                    SELECT p.*, u.username as owner_name,
                           (SELECT COUNT(*) FROM articles a WHERE a.publication_id = p.id) as article_count,
                           (SELECT COUNT(*) FROM articles a WHERE a.publication_id = p.id AND a.status = 'published') as published_count
                    FROM publications p JOIN users u ON p.owner_id = u.id
                    ORDER BY p.created_at DESC
                ");
                json_response(['publications' => $stmt->fetchAll()]);
            }
            if ($method === 'POST') {
                $user = require_login($db);
                $input = get_input();
                $name = trim($input['name'] ?? '');
                $description = trim($input['description'] ?? '');
                $tags = trim($input['tags'] ?? '');
                if (mb_strlen($name) < 2) json_response(['error' => '刊名至少2个字符'], 400);
                $slug = slugify($name);
                // 确保 slug 唯一
                $base = $slug;
                $i = 1;
                while (true) {
                    $stmt = $db->prepare('SELECT id FROM publications WHERE slug = ?');
                    $stmt->execute([$slug]);
                    if (!$stmt->fetch()) break;
                    $slug = $base . '-' . $i++;
                }
                $stmt = $db->prepare('INSERT INTO publications (slug, name, description, tags, owner_id) VALUES (?, ?, ?, ?, ?)');
                $stmt->execute([$slug, $name, $description, $tags, $user['id']]);
                json_response(['publication' => ['id' => (int)$db->lastInsertId(), 'slug' => $slug, 'name' => $name, 'description' => $description, 'tags' => $tags, 'owner_id' => $user['id'], 'owner_name' => $user['username']]]);
            }
            break;

        case 'publication':
            $slug = $_GET['slug'] ?? '';
            $stmt = $db->prepare("
                SELECT p.*, u.username as owner_name
                FROM publications p JOIN users u ON p.owner_id = u.id
                WHERE p.slug = ?
            ");
            $stmt->execute([$slug]);
            $pub = $stmt->fetch();
            if (!$pub) json_response(['error' => '刊物不存在'], 404);

            if ($method === 'GET') {
                // 获取文章列表
                $stmt = $db->prepare("
                    SELECT a.* FROM articles a
                    WHERE a.publication_id = ?
                    ORDER BY a.created_at DESC
                ");
                $stmt->execute([$pub['id']]);
                $articles = $stmt->fetchAll();

                // 获取期刊列表
                $stmt = $db->prepare("SELECT * FROM issues WHERE publication_id = ? ORDER BY issue_number DESC");
                $stmt->execute([$pub['id']]);
                $issues = $stmt->fetchAll();

                json_response(['publication' => $pub, 'articles' => $articles, 'issues' => $issues]);
            }

            if ($method === 'DELETE') {
                $user = require_login($db);
                if ($pub['owner_id'] != $user['id']) json_response(['error' => '无权限'], 403);
                $db->prepare('DELETE FROM articles WHERE publication_id = ?')->execute([$pub['id']]);
                $db->prepare('DELETE FROM issues WHERE publication_id = ?')->execute([$pub['id']]);
                $db->prepare('DELETE FROM subscriptions WHERE publication_id = ?')->execute([$pub['id']]);
                $db->prepare('DELETE FROM publications WHERE id = ?')->execute([$pub['id']]);
                json_response(['ok' => true]);
            }
            break;

        // ---- 文章 ----
        case 'submit':
            if ($method !== 'POST') json_response(['error' => 'Method not allowed'], 405);
            $user = require_login($db);
            $input = get_input();
            $pubSlug = $input['pubSlug'] ?? '';
            $stmt = $db->prepare('SELECT * FROM publications WHERE slug = ?');
            $stmt->execute([$pubSlug]);
            $pub = $stmt->fetch();
            if (!$pub) json_response(['error' => '刊物不存在'], 404);

            $title = trim($input['title'] ?? '');
            $author = trim($input['author'] ?? $user['username']);
            $authorEmail = trim($input['authorEmail'] ?? $user['email'] ?? '');
            $abstract = trim($input['abstract'] ?? '');
            $body = trim($input['body'] ?? '');
            $tags = trim($input['tags'] ?? '');
            if (mb_strlen($title) < 2) json_response(['error' => '标题至少2个字符'], 400);
            if (mb_strlen($body) < 10) json_response(['error' => '正文至少10个字符'], 400);

            $stmt = $db->prepare('INSERT INTO articles (publication_id, title, author, author_email, abstract, body, tags, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
            $stmt->execute([$pub['id'], $title, $author, $authorEmail, $abstract, $body, $tags, 'pending']);
            json_response(['article' => ['id' => (int)$db->lastInsertId(), 'title' => $title]]);
            break;

        case 'article':
            $id = (int)($_GET['id'] ?? 0);
            $stmt = $db->prepare("
                SELECT a.*, p.slug as pub_slug, p.name as pub_name, u.username as reviewer_name
                FROM articles a
                JOIN publications p ON a.publication_id = p.id
                LEFT JOIN users u ON a.reviewed_by = u.id
                WHERE a.id = ?
            ");
            $stmt->execute([$id]);
            $article = $stmt->fetch();
            if (!$article) json_response(['error' => '文章不存在'], 404);

            if ($method === 'GET') {
                // 获取评论
                $stmt = $db->prepare("SELECT * FROM comments WHERE article_id = ? ORDER BY created_at ASC");
                $stmt->execute([$id]);
                $article['comments'] = $stmt->fetchAll();
                json_response(['article' => $article]);
            }
            break;

        case 'review':
            if ($method !== 'POST') json_response(['error' => 'Method not allowed'], 405);
            $user = require_login($db);
            $input = get_input();
            $articleId = (int)($input['articleId'] ?? 0);
            $reviewAction = $input['reviewAction'] ?? '';
            $comment = trim($input['comment'] ?? '');

            $stmt = $db->prepare("
                SELECT a.*, p.owner_id FROM articles a
                JOIN publications p ON a.publication_id = p.id
                WHERE a.id = ?
            ");
            $stmt->execute([$articleId]);
            $article = $stmt->fetch();
            if (!$article) json_response(['error' => '文章不存在'], 404);
            if ($article['owner_id'] != $user['id']) json_response(['error' => '只有刊物创建者可以审稿'], 403);

            $statusMap = [
                'accept' => 'accepted',
                'revise' => 'revise',
                'reject' => 'rejected'
            ];
            if (!isset($statusMap[$reviewAction])) json_response(['error' => '无效操作'], 400);
            $newStatus = $statusMap[$reviewAction];

            $stmt = $db->prepare("UPDATE articles SET status = ?, review_comment = ?, reviewed_by = ?, reviewed_at = datetime('now', '+8 hours') WHERE id = ?");
            $stmt->execute([$newStatus, $comment, $user['id'], $articleId]);
            json_response(['ok' => true, 'status' => $newStatus]);
            break;

        case 'publish':
            if ($method !== 'POST') json_response(['error' => 'Method not allowed'], 405);
            $user = require_login($db);
            $input = get_input();
            $pubSlug = $input['pubSlug'] ?? '';
            $issueTitle = trim($input['issueTitle'] ?? '');
            $issueDescription = trim($input['issueDescription'] ?? '');
            $articleIds = $input['articleIds'] ?? [];

            $stmt = $db->prepare("SELECT * FROM publications WHERE slug = ?");
            $stmt->execute([$pubSlug]);
            $pub = $stmt->fetch();
            if (!$pub) json_response(['error' => '刊物不存在'], 404);
            if ($pub['owner_id'] != $user['id']) json_response(['error' => '只有刊物创建者可以发刊'], 403);
            if (count($articleIds) === 0) json_response(['error' => '请至少选择一篇文章'], 400);

            // 获取下一个期号
            $stmt = $db->prepare("SELECT MAX(issue_number) as max_num FROM issues WHERE publication_id = ?");
            $stmt->execute([$pub['id']]);
            $row = $stmt->fetch();
            $nextNum = ($row['max_num'] ?? 0) + 1;

            // 创建新期刊
            $stmt = $db->prepare('INSERT INTO issues (publication_id, issue_number, title, description) VALUES (?, ?, ?, ?)');
            $stmt->execute([$pub['id'], $nextNum, $issueTitle, $issueDescription]);
            $issueId = $db->lastInsertId();

            // 更新文章状态为已发刊
            $placeholders = implode(',', array_fill(0, count($articleIds), '?'));
            $stmt = $db->prepare("UPDATE articles SET status = 'published', issue_id = ? WHERE id IN ($placeholders) AND publication_id = ?");
            $params = array_merge([$issueId], $articleIds, [$pub['id']]);
            $stmt->execute($params);

            json_response(['ok' => true, 'issueNumber' => $nextNum, 'issueId' => (int)$issueId]);
            break;

        case 'issues':
            $pubSlug = $_GET['slug'] ?? '';
            $stmt = $db->prepare("
                SELECT i.*, COUNT(a.id) as article_count
                FROM issues i
                LEFT JOIN articles a ON a.issue_id = i.id
                JOIN publications p ON i.publication_id = p.id
                WHERE p.slug = ?
                GROUP BY i.id
                ORDER BY i.issue_number DESC
            ");
            $stmt->execute([$pubSlug]);
            json_response(['issues' => $stmt->fetchAll()]);
            break;

        case 'issue':
            $pubSlug = $_GET['slug'] ?? '';
            $issueNum = (int)($_GET['num'] ?? 0);
            $stmt = $db->prepare("
                SELECT i.* FROM issues i
                JOIN publications p ON i.publication_id = p.id
                WHERE p.slug = ? AND i.issue_number = ?
            ");
            $stmt->execute([$pubSlug, $issueNum]);
            $issue = $stmt->fetch();
            if (!$issue) json_response(['error' => '期刊不存在'], 404);

            $stmt = $db->prepare("
                SELECT a.* FROM articles a
                WHERE a.issue_id = ?
                ORDER BY a.created_at ASC
            ");
            $stmt->execute([$issue['id']]);
            $issue['articles'] = $stmt->fetchAll();
            json_response(['issue' => $issue]);
            break;

        // ---- 评论 ----
        case 'comment':
            if ($method !== 'POST') json_response(['error' => 'Method not allowed'], 405);
            $user = require_login($db);
            $input = get_input();
            $articleId = (int)($input['articleId'] ?? 0);
            $body = trim($input['body'] ?? '');
            if (mb_strlen($body) < 1) json_response(['error' => '评论不能为空'], 400);

            $stmt = $db->prepare('INSERT INTO comments (article_id, user_id, author_name, body) VALUES (?, ?, ?, ?)');
            $stmt->execute([$articleId, $user['id'], $user['username'], $body]);
            json_response(['comment' => ['id' => (int)$db->lastInsertId(), 'author_name' => $user['username'], 'body' => $body]]);
            break;

        // ---- 订阅 ----
        case 'subscribe':
            if ($method !== 'POST') json_response(['error' => 'Method not allowed'], 405);
            $user = require_login($db);
            $input = get_input();
            $pubSlug = $input['pubSlug'] ?? '';
            $stmt = $db->prepare("SELECT id FROM publications WHERE slug = ?");
            $stmt->execute([$pubSlug]);
            $pub = $stmt->fetch();
            if (!$pub) json_response(['error' => '刊物不存在'], 404);

            $stmt = $db->prepare('INSERT OR IGNORE INTO subscriptions (user_id, publication_id) VALUES (?, ?)');
            $stmt->execute([$user['id'], $pub['id']]);
            json_response(['ok' => true]);
            break;

        case 'unsubscribe':
            if ($method !== 'POST') json_response(['error' => 'Method not allowed'], 405);
            $user = require_login($db);
            $input = get_input();
            $pubSlug = $input['pubSlug'] ?? '';
            $stmt = $db->prepare("SELECT id FROM publications WHERE slug = ?");
            $stmt->execute([$pubSlug]);
            $pub = $stmt->fetch();
            if (!$pub) json_response(['error' => '刊物不存在'], 404);

            $stmt = $db->prepare('DELETE FROM subscriptions WHERE user_id = ? AND publication_id = ?');
            $stmt->execute([$user['id'], $pub['id']]);
            json_response(['ok' => true]);
            break;

        case 'subscriptions':
            $user = require_login($db);
            $stmt = $db->prepare("
                SELECT p.* FROM subscriptions s
                JOIN publications p ON s.publication_id = p.id
                WHERE s.user_id = ?
                ORDER BY s.created_at DESC
            ");
            $stmt->execute([$user['id']]);
            json_response(['subscriptions' => $stmt->fetchAll()]);
            break;

        // ---- RSS 订阅源 ----
        case 'feed':
            $pubSlug = $_GET['slug'] ?? '';
            $stmt = $db->prepare("
                SELECT a.*, p.name as pub_name, p.slug as pub_slug
                FROM articles a
                JOIN publications p ON a.publication_id = p.id
                WHERE p.slug = ? AND a.status = 'published'
                ORDER BY a.created_at DESC
                LIMIT 50
            ");
            $stmt->execute([$pubSlug]);
            $articles = $stmt->fetchAll();
            $pubName = $articles ? $articles[0]['pub_name'] : $pubSlug;

            header('Content-Type: application/rss+xml; charset=utf-8');
            $base = (isset($_SERVER['HTTPS']) ? 'https' : 'http') . '://' . $_SERVER['HTTP_HOST'] . dirname($_SERVER['SCRIPT_NAME']);
            $base = rtrim($base, '/');

            echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
            echo '<rss version="2.0"><channel>' . "\n";
            echo '<title>' . htmlspecialchars($pubName) . ' — 万刊网</title>' . "\n";
            echo '<link>' . $base . '/#' . $pubSlug . '</link>' . "\n";
            echo '<description>' . htmlspecialchars($pubName) . ' 最新文章 RSS 订阅</description>' . "\n";
            echo '<language>zh-CN</language>' . "\n";

            foreach ($articles as $a) {
                echo '<item>' . "\n";
                echo '<title>' . htmlspecialchars($a['title']) . '</title>' . "\n";
                echo '<link>' . $base . '/#/pub/' . $a['pub_slug'] . '/article/' . $a['id'] . '</link>' . "\n";
                echo '<description>' . htmlspecialchars($a['abstract'] ?: mb_substr($a['body'], 0, 200)) . '</description>' . "\n";
                echo '<author>' . htmlspecialchars($a['author']) . '</author>' . "\n";
                echo '<pubDate>' . date('r', strtotime($a['created_at'])) . '</pubDate>' . "\n";
                echo '<guid>' . $base . '/#/pub/' . $a['pub_slug'] . '/article/' . $a['id'] . '</guid>' . "\n";
                echo '</item>' . "\n";
            }
            echo '</channel></rss>';
            exit;

        // ---- 用户主页 ----
        case 'profile':
            $username = $_GET['username'] ?? '';
            $stmt = $db->prepare("SELECT id, username, email, bio, created_at FROM users WHERE username = ?");
            $stmt->execute([$username]);
            $user = $stmt->fetch();
            if (!$user) json_response(['error' => '用户不存在'], 404);

            $stmt = $db->prepare("SELECT * FROM publications WHERE owner_id = ? ORDER BY created_at DESC");
            $stmt->execute([$user['id']]);
            $pubs = $stmt->fetchAll();

            $stmt = $db->prepare("SELECT a.*, p.name as pub_name, p.slug as pub_slug FROM articles a JOIN publications p ON a.publication_id = p.id WHERE a.author_email = ? OR a.author = ? ORDER BY a.created_at DESC");
            $stmt->execute([$user['email'] ?? '', $username]);
            $articles = $stmt->fetchAll();

            json_response(['user' => $user, 'publications' => $pubs, 'articles' => $articles]);
            break;

        // ---- 统计 ----
        case 'stats':
            $pubCount = $db->query("SELECT COUNT(*) FROM publications")->fetchColumn();
            $articleCount = $db->query("SELECT COUNT(*) FROM articles")->fetchColumn();
            $publishedCount = $db->query("SELECT COUNT(*) FROM articles WHERE status = 'published'")->fetchColumn();
            $userCount = $db->query("SELECT COUNT(*) FROM users")->fetchColumn();
            $issueCount = $db->query("SELECT COUNT(*) FROM issues")->fetchColumn();
            json_response([
                'publications' => (int)$pubCount,
                'articles' => (int)$articleCount,
                'published' => (int)$publishedCount,
                'users' => (int)$userCount,
                'issues' => (int)$issueCount
            ]);
            break;

        default:
            json_response(['error' => '未知操作: ' . $action], 400);
    }
} catch (Exception $e) {
    json_response(['error' => '服务器错误: ' . $e->getMessage()], 500);
}
