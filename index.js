const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const bodyParser = require("body-parser");
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");
const db = require("./database");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(bodyParser.json());

// --- API ROUTES ---

// تسجيل حساب جديد
app.post("/api/register", (req, res) => {
  const { username, password, name } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: "Missing fields" });

  const existing = db.findUser(username);
  if (existing)
    return res.status(400).json({ error: "Username already taken" });

  const newUser = { id: uuidv4(), username, password, name: name || username };
  db.saveUser(newUser);
  res.json({
    success: true,
    user: { id: newUser.id, username: newUser.username, name: newUser.name },
  });
});

// تسجيل دخول
app.post("/api/login", (req, res) => {
  const { username, password } = req.body;
  const user = db.findUser(username);

  if (!user || user.password !== password) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  res.json({
    success: true,
    user: { id: user.id, username: user.username, name: user.name },
  });
});

// بحث عن مستخدمين
app.get("/api/users/search", (req, res) => {
  const query = req.query.q || "";
  const results = db.searchUsers(query);
  res.json(results);
});

// جلب المحادثة
app.get("/api/messages/:userId/:otherId", (req, res) => {
  const msgs = db.getMessages(req.params.userId, req.params.otherId);
  res.json(msgs);
});

// --- SOCKET.IO SIGNALING & CHAT ---

// تتبع المستخدمين المتصلين: userId -> socketId
const operationalUsers = {};

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  // عند دخول المستخدم للتطبيق، يسجل هويته
  socket.on("identify", (userId) => {
    operationalUsers[userId] = socket.id;
    console.log(`User identified: ${userId} -> ${socket.id}`);
    socket.userId = userId; // حفظ المعرف في السوكت نفسه
  });

  // إرسال رسالة نصية
  socket.on("send_text_message", (data) => {
    // data: { from, to, text, id, timestamp }
    const { from, to, text, timestamp } = data;
    const msg = {
      id: uuidv4(),
      from,
      to,
      text,
      timestamp: timestamp || Date.now(),
    };

    // حفظ في القاعدة
    db.saveMessage(msg);

    // إرسال للطرف الاستقبال إذا كان متصل
    const recipientSocket = operationalUsers[to];
    if (recipientSocket) {
      io.to(recipientSocket).emit("receive_text_message", msg);
    }
    // إرسال تأكيد للمرسل (ليظهر الصح)
    socket.emit("message_sent", msg);
  });

  // --- WebRTC Signaling (Updated for 1-to-1 Calling) ---

  // طلب مكالمة
  socket.on("call_user", (data) => {
    // data: { fromId, toId, offer }
    const recipientSocket = operationalUsers[data.toId];
    if (recipientSocket) {
      io.to(recipientSocket).emit("incoming_call", {
        fromId: data.fromId,
        offer: data.offer,
      });
    }
  });

  // قبول المكالمة
  socket.on("answer_call", (data) => {
    // data: { toId, answer }
    const recipientSocket = operationalUsers[data.toId]; // الشخص الذي طلب المكالمة أصلاً
    if (recipientSocket) {
      io.to(recipientSocket).emit("call_accepted", {
        fromId: socket.userId, // أنا من قبلت
        answer: data.answer,
      });
    }
  });

  // مرشحات ICE
  socket.on("ice_candidate", (data) => {
    // data: { toId, candidate }
    const recipientSocket = operationalUsers[data.toId];
    if (recipientSocket) {
      io.to(recipientSocket).emit("receive_ice_candidate", {
        fromId: socket.userId,
        candidate: data.candidate,
      });
    }
  });

  socket.on("disconnect", () => {
    if (socket.userId) {
      delete operationalUsers[socket.userId];
      console.log(`User ${socket.userId} disconnected`);
    }
  });
});

const PORT = 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Backend Server running on port ${PORT}`);
});
