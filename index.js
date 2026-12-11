import express from "express";
import http from "node:http";
import path from "node:path";
import createBareServer from "@tomphttp/bare-server-node";

const __dirname = process.cwd();
const server = http.createServer();
const app = express(server);
const bareServer = createBareServer("/bare/");

app.use(express.json());
app.use(
  express.urlencoded({
    extended: true,
  })
);

app.use(express.static(path.join(__dirname, "static")));

// --- 新增：全班聊天室后端接口 (连接 Upstash Redis) ---
app.get('/api/chat', async (req, res) => {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return res.status(500).json({ error: "数据库未连接" });

  try {
    const response = await fetch(`${url}/lrange/class_group_chat/0/99`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await response.json();
    const messages = (data.result || []).map((item) => JSON.parse(item)).reverse();
    res.status(200).json(messages);
  } catch (e) {
    res.status(500).json([]);
  }
});

app.post('/api/chat', async (req, res) => {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return res.status(500).json({ error: "数据库未连接" });

  const { name, text } = req.body;
  if (!name || !text) return res.status(400).json({ error: "不能为空" });

  const safeName = String(name).trim().slice(0, 15);
  const safeText = String(text).trim().slice(0, 200);
  const time = new Date().toLocaleTimeString("ja-JP", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit"
  });

  const msgObj = JSON.stringify({ name: safeName, text: safeText, time });

  try {
    await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify([
        ["LPUSH", "class_group_chat", msgObj],
        ["LTRIM", "class_group_chat", 0, 99],
        ["EXPIRE", "class_group_chat", 86400] // 24小时自动清空
      ]),
    });
    res.status(200).json({ success: true });
  } catch (e) {
    res.status(500).json({ error: "发送失败" });
  }
});

// --- 新增：聊天室网页路由 ---
app.get('/chat', (req, res) => {
  res.sendFile(path.join(process.cwd(), './static/chat.html'));
});

// --- 原有页面路由 ---
app.get('/app', (req, res) => {
  res.sendFile(path.join(process.cwd(), './static/index.html'));
});
app.get('/student', (req, res) => {
  res.sendFile(path.join(process.cwd(), './static/loader.html'));
});
app.get('/apps', (req, res) => {
  res.sendFile(path.join(process.cwd(), './static/apps.html'));
});
app.get('/gms', (req, res) => {
  res.sendFile(path.join(process.cwd(), './static/gms.html'));
});
app.get('/lessons', (req, res) => {
  res.sendFile(path.join(process.cwd(), './static/agloader.html'));
});
app.get('/credits', (req, res) => {
  res.sendFile(path.join(process.cwd(), './static/credits.html'));
});
app.get('/partners', (req, res) => {
  res.sendFile(path.join(process.cwd(), './static/partners.html'));
});
app.use((req, res) => {
  res.statusCode = 404;
  res.sendFile(path.join(process.cwd(), './static/404.html'))
});

server.on("request", (req, res) => {
  if (bareServer.shouldRoute(req)) {
    bareServer.routeRequest(req, res);
  } else {
    app(req, res);
  }
});

server.on("upgrade", (req, socket, head) => {
  if (bareServer.shouldRoute(req)) {
    bareServer.routeUpgrade(req, socket, head);
  } else {
    socket.end();
  }
});

server.on("listening", () => {
  console.log(`Doge Unblocker has sucessfully started!\nListening on localhost (Port 8000).`);
});

server.listen({
  port: 8000,
});
