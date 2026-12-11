export default async function handler(req, res) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    return res.status(500).json({ error: "数据库未连接，请检查 Vercel Storage" });
  }

  const headers = { Authorization: `Bearer ${token}` };
  const key = "class_group_chat";

  if (req.method === "GET") {
    const response = await fetch(`${url}/lrange/${key}/0/99`, { headers });
    const data = await response.json();
    const messages = (data.result || []).map((item) => JSON.parse(item)).reverse();
    return res.status(200).json(messages);
  }

  if (req.method === "POST") {
    const { name, text } = req.body;
    if (!name || !text) return res.status(400).json({ error: "名字和内容不能为空" });

    const safeName = String(name).trim().slice(0, 15);
    const safeText = String(text).trim().slice(0, 200);
    const time = new Date().toLocaleTimeString("ja-JP", {
      timeZone: "Asia/Tokyo",
      hour: "2-digit",
      minute: "2-digit"
    });

    const msgObj = JSON.stringify({ name: safeName, text: safeText, time });

    await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["LPUSH", key, msgObj],
        ["LTRIM", key, 0, 99],
        ["EXPIRE", key, 86400]
      ]),
    });

    return res.status(200).json({ success: true });
  }
}
