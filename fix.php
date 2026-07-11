<?php
/**
 * 万刊网 修复脚本
 * 用法：在宝塔面板文件管理器中，用此代码替换 seed.php 的全部内容
 * 然后浏览器访问 https://wankan.fuxsto.gay/seed.php
 * 脚本会自动下载更新、修复数据库、删除自身
 */
error_reporting(E_ALL);
ini_set('display_errors', 1);
header('Content-Type: text/html; charset=utf-8');
echo '<!DOCTYPE html><html><head><meta charset="utf-8"><title>万刊网修复</title>';
echo '<style>body{font-family:system-ui,sans-serif;max-width:680px;margin:40px auto;padding:20px;background:#f8f9fa;color:#333}';
echo '.ok{color:#27ae60} .fail{color:#e74c3c} .log{background:#fff;padding:12px 16px;border-radius:8px;margin:8px 0;border-left:4px solid #1f6feb}</style>';
echo '</head><body><h1>万刊网 修复脚本</h1>';

$allOk = true;

// 要更新的文件列表：路径 => GitHub上的多个下载源
$files = [
    'api.php' => [
        'https://cdn.jsdelivr.net/gh/Oseter/wankan@main/api.php',
        'https://raw.githubusercontent.com/Oseter/wankan/main/api.php',
        'https://ghproxy.com/https://raw.githubusercontent.com/Oseter/wankan/main/api.php',
    ],
    'js/app.js' => [
        'https://cdn.jsdelivr.net/gh/Oseter/wankan@main/js/app.js',
        'https://raw.githubusercontent.com/Oseter/wankan/main/js/app.js',
        'https://ghproxy.com/https://raw.githubusercontent.com/Oseter/wankan/main/js/app.js',
    ],
];

foreach ($files as $path => $urls) {
    echo "<div class='log'>更新: $path</div>";
    $content = false;
    foreach ($urls as $url) {
        $content = @file_get_contents($url);
        if ($content && strlen($content) > 100) {
            echo "<div class='log'>下载成功 (" . strlen($content) . " 字节) - " . parse_url($url, PHP_URL_HOST) . "</div>";
            break;
        }
        $content = false;
    }

    if ($content === false) {
        // 尝试用 cURL
        foreach ($urls as $url) {
            $ch = @curl_init($url);
            if ($ch) {
                curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                curl_setopt($ch, CURLOPT_TIMEOUT, 15);
                $content = @curl_exec($ch);
                $code = @curl_getinfo($ch, CURLINFO_HTTP_CODE);
                curl_close($ch);
                if ($content && strlen($content) > 100 && $code == 200) {
                    echo "<div class='log'>cURL 下载成功 (" . strlen($content) . " 字节)</div>";
                    break;
                }
                $content = false;
            }
        }
    }

    if ($content === false) {
        echo "<div class='log fail'>下载失败：$path — 请检查服务器网络或手动替换文件</div>";
        $allOk = false;
        continue;
    }

    $fullPath = __DIR__ . '/' . $path;
    $dir = dirname($fullPath);
    if (!is_dir($dir)) @mkdir($dir, 0755, true);

    $r = file_put_contents($fullPath, $content);
    if ($r === false) {
        echo "<div class='log fail'>写入失败：$path (权限不足)</div>";
        $allOk = false;
    } else {
        echo "<div class='log ok'>写入成功：$path ($r 字节)</div>";
    }
}

// 数据库迁移：确保管理员有邮箱
echo "<div class='log'>数据库迁移</div>";
try {
    $db = new PDO('sqlite:' . __DIR__ . '/data.db');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    // 确保管理员有邮箱
    $stmt = $db->prepare("UPDATE users SET email = 'admin@wankan.local' WHERE username = 'admin' AND (email IS NULL OR email = '')");
    $stmt->execute();
    echo "<div class='log ok'>管理员邮箱: admin@wankan.local</div>";

    // 统计
    $count = $db->query('SELECT COUNT(*) FROM users')->fetchColumn();
    $withEmail = $db->query("SELECT COUNT(*) FROM users WHERE email IS NOT NULL AND email != ''")->fetchColumn();
    echo "<div class='log ok'>用户: {$count} 总数, {$withEmail} 有邮箱</div>";

    // 给没有邮箱的用户设置默认邮箱
    $noEmail = $db->query("SELECT id, username FROM users WHERE email IS NULL OR email = ''")->fetchAll();
    foreach ($noEmail as $u) {
        $email = $u['username'] . '@wankan.local';
        $db->prepare("UPDATE users SET email = ? WHERE id = ?")->execute([$email, $u['id']]);
        echo "<div class='log ok'>用户 {$u['username']} 设置邮箱: {$email}</div>";
    }
} catch (Exception $e) {
    echo "<div class='log fail'>数据库错误: " . $e->getMessage() . "</div>";
    $allOk = false;
}

// 结果
echo '<hr>';
if ($allOk) {
    echo '<div class="ok" style="font-size:18px;font-weight:bold">全部修复成功！</div>';
    echo '<p>现在可以：</p><ul>';
    echo '<li>访问 <a href="./"><strong>网站首页</strong></a></li>';
    echo '<li>用邮箱登录（管理员: admin@wankan.local / admin123）</li>';
    echo '<li>用户名 admin 也能登录（兼容旧账号）</li>';
    echo '<li>新注册用户必须填写邮箱</li>';
    echo '</ul>';
} else {
    echo '<div class="fail" style="font-size:18px;font-weight:bold">部分修复失败，请查看上方日志</div>';
    echo '<p>如果下载失败，请手动操作：<br>';
    echo '1. 在 GitHub 下载 api.php: <a href="https://github.com/Oseter/wankan/blob/main/api.php" target="_blank">点击下载</a><br>';
    echo '2. 在 GitHub 下载 app.js: <a href="https://github.com/Oseter/wankan/blob/main/js/app.js" target="_blank">点击下载</a><br>';
    echo '3. 用宝塔面板文件管理器上传到网站根目录</p>';
}

// 删除自身
if (@unlink(__FILE__)) {
    echo '<p style="color:#888">修复脚本已自动删除</p>';
} else {
    echo '<p style="color:#e74c3c">请手动删除 seed.php 文件！</p>';
}
echo '</body></html>';
