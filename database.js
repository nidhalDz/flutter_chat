const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "data");

// إنشاء مجلد البيانات إذا لم يكن موجوداً
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR);
}

const USERS_FILE = path.join(DATA_DIR, "users.json");
const MESSAGES_FILE = path.join(DATA_DIR, "messages.json");

// دوال مساعدة لقراءة وكتابة البيانات
function readData(file) {
  if (!fs.existsSync(file)) return [];
  try {
    const data = fs.readFileSync(file, "utf8");
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
}

function writeData(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// تصدير دوال التعامل مع قاعدة البيانات
module.exports = {
  getUsers: () => readData(USERS_FILE),
  saveUser: (user) => {
    const users = readData(USERS_FILE);
    users.push(user);
    writeData(USERS_FILE, users);
  },
  findUser: (username) => {
    const users = readData(USERS_FILE);
    return users.find((u) => u.username === username);
  },
  findUserById: (id) => {
    const users = readData(USERS_FILE);
    return users.find((u) => u.id === id);
  },
  searchUsers: (query) => {
    const users = readData(USERS_FILE);
    return users
      .filter((u) => u.username.includes(query) || u.name.includes(query))
      .map((u) => ({ id: u.id, username: u.username, name: u.name })); // لا نرجع كلمة السر
  },
  getMessages: (userId1, userId2) => {
    const allMessages = readData(MESSAGES_FILE);
    return allMessages
      .filter(
        (m) =>
          (m.from === userId1 && m.to === userId2) ||
          (m.from === userId2 && m.to === userId1)
      )
      .sort((a, b) => a.timestamp - b.timestamp);
  },
  saveMessage: (msg) => {
    const messages = readData(MESSAGES_FILE);
    messages.push(msg);
    writeData(MESSAGES_FILE, messages);
  },
};
