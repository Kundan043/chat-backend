import { Router } from "express";
import db from "../db";
import multer from "multer";
import path from "path";
import { ResultSetHeader } from "mysql2";
const router = Router();

/* ================= MULTER SETUP ================= */
const storage = multer.diskStorage({
  destination: "uploads/",
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  },
});
const upload = multer({ storage });

/* ================= REGISTER ================= */
router.post("/register", async (req, res) => {
  try {
    let { name, email, mobile, password } = req.body;

    // 🔥 normalize mobile
    mobile = mobile.replace(/\D/g, "");

    if (mobile.startsWith("91") && mobile.length === 12)
      mobile = mobile.slice(2);

    if (mobile.startsWith("0") && mobile.length === 11)
      mobile = mobile.slice(1);

    if (mobile.length !== 10) {
      return res.status(400).json({ message: "Invalid mobile number" });
    }

    const [exist]: any = await db.query("SELECT id FROM users WHERE email=?", [
      email,
    ]);
    if (exist.length)
      return res.status(400).json({ message: "Email already exists" });

    const [result]: any = await db.query(
      "INSERT INTO users (name,email,mobile,password) VALUES (?,?,?,?)",
      [name, email, mobile, password],
    );

    const userId = result.insertId;

    await db.query(
      `INSERT INTO profile 
       (user_id,dob,gender,location,status,avatar,theme,chats,aiChats,contacts)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [userId, "", "", "", "", "", "light", 0, 0, 0],
    );

    res.json({ message: "Registration successful" });
  } catch (err) {
    console.log("REGISTER ERROR:", err);
    res.status(500).json({ message: "Register failed" });
  }
});

/* ================= LOGIN ================= */
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const [rows]: any = await db.query(
      `SELECT u.id, u.name, u.email, u.mobile,
              p.dob, p.gender, p.location, p.status, p.avatar
       FROM users u
       LEFT JOIN profile p ON p.user_id = u.id
       WHERE u.email=? AND u.password=?`,
      [email, password],
    );

    if (!rows.length)
      return res.status(401).json({ message: "Invalid credentials" });

    res.json({ message: "Login successful", user: rows[0] });
  } catch (err) {
    console.log("LOGIN ERROR:", err);
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= GET PROFILE ================= */
router.get("/profile/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const [user]: any = await db.query(
      "SELECT id, name, email, mobile FROM users WHERE id=?",
      [id],
    );
    if (!user.length)
      return res.status(404).json({ message: "User not found" });

    const [profile]: any = await db.query(
      "SELECT * FROM profile WHERE user_id=?",
      [id],
    );
    if (!profile.length)
      return res.status(404).json({ message: "Profile not found" });

    res.json({ ...user[0], ...profile[0] });
  } catch (err) {
    console.log("PROFILE ERROR:", err);
    res.status(500).json({ message: "Profile error" });
  }
});

/* ================= UPDATE PROFILE ================= */
router.put("/profile/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { dob, gender, location, status } = req.body;

    await db.query(
      `UPDATE profile SET dob=?, gender=?, location=?, status=? WHERE user_id=?`,
      [dob, gender, location, status, id],
    );

    const [updated]: any = await db.query(
      "SELECT * FROM profile WHERE user_id=?",
      [id],
    );
    res.json(updated[0]);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= UPLOAD AVATAR ================= */
router.post("/upload-avatar/:id", upload.single("avatar"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "No file uploaded" });

  const avatarUrl = `${req.protocol}://${req.get("host")}/uploads/${req.file.filename}`;
  await db.query("UPDATE profile SET avatar=? WHERE user_id=?", [
    avatarUrl,
    req.params.id,
  ]);
  res.json({ avatar: avatarUrl });
});

/* ================= DELETE ACCOUNT ================= */
router.delete("/delete/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await db.query("DELETE FROM profile WHERE user_id=?", [id]);
    await db.query("DELETE FROM users WHERE id=?", [id]);
    res.json({ message: "Account deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= RESET PASSWORD ================= */
router.post("/reset-password", async (req, res) => {
  try {
    const { email, newPassword } = req.body;
    await db.query("UPDATE users SET password=? WHERE email=?", [
      newPassword,
      email,
    ]);
    res.json({ message: "Password reset successful" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= CONTACTS (FOR MODAL) ================= */
// MATCH CONTACTS
router.post("/match-contacts", async (req, res) => {
  try {
    let { numbers } = req.body;
    if (!Array.isArray(numbers) || !numbers.length) {
      return res.json([]);
    }

    // clean numbers
    numbers = [...new Set(
      numbers.map(n => n.replace(/\D/g, "").slice(-10))
    )];

    const CHUNK_SIZE = 200;
    let results: any[] = [];

    for (let i = 0; i < numbers.length; i += CHUNK_SIZE) {
      const chunk = numbers.slice(i, i + CHUNK_SIZE);
      const placeholders = chunk.map(() => "?").join(",");

      const [rows]: any = await db.query(
        `SELECT id, name, mobile FROM users WHERE mobile IN (${placeholders})`,
        chunk
      );

      results.push(...rows);
    }

    res.json(results);
  } catch (err: any) {
    console.log("MATCH CONTACT ERROR:", err.sqlMessage || err.message);
    res.status(500).json([]);
  }
});




/* ================= CONVERSATIONS ================= */
router.get("/conversations", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT c.id, c.title, c.type, c.last_message, c.created_at
      FROM conversations c
    `);
    res.json(rows);
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Server error" });
  }
});

// POST new conversation
router.post("/conversations", async (req, res) => {
  const { title, type, createdBy, members } = req.body;

  try {
    const [result] = await db.query<ResultSetHeader>(
      "INSERT INTO conversations (title, type, created_by) VALUES (?, ?, ?)",
      [title, type, createdBy],
    );

    const conversationId = result.insertId;
    const memberValues = members.map((id: number) => [conversationId, id]);
    await db.query(
      "INSERT INTO conversation_members (conversation_id, user_id) VALUES ?",
      [memberValues],
    );

    res.json({ id: conversationId, title });
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Failed to create conversation" });
  }
});




// FIND DM
router.post("/conversations/find-dm", async (req, res) => {
  const { userId, otherUserId } = req.body;

  try {
    const [rows]: any = await db.query(
      `SELECT c.id
       FROM conversations c
       JOIN conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = ?
       JOIN conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = ?
       WHERE c.type='dm'`,
      [userId, otherUserId]
    );

    res.json(rows[0] || null); // null if not found
  } catch (err) {
    console.log("FIND DM ERROR:", err);
    res.status(500).json({ error: "Server error" });
  }
});


// FIND GROUP
router.post("/conversations/find-group", async (req, res) => {
  const { members } = req.body; // includes creator id

  try {
    const placeholders = members.map(() => "?").join(",");
    const [rows]: any = await db.query(
      `SELECT c.id
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id
       WHERE c.type='group'
       GROUP BY c.id
       HAVING COUNT(*) = ? AND SUM(cm.user_id IN (${placeholders})) = ?`,
      [members.length, members.length, ...members]
    );

    res.json(rows[0] || null);
  } catch (err) {
    console.log("FIND GROUP ERROR:", err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
