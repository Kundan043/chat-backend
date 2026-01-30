import { Router } from "express";
import db from "../db";

const router = Router();

/* SEND MESSAGE */
router.post("/send", async (req, res) => {
  const { conversation_id, sender_id, message } = req.body;

  await db.query(
    "INSERT INTO messages (conversation_id, sender_id, message) VALUES (?,?,?)",
    [conversation_id, sender_id, message]
  );

  res.json({ success: true });
});

/* GET MESSAGES */
router.get("/:conversationId", async (req, res) => {
  const { conversationId } = req.params;

  const [rows] = await db.query(
    `SELECT m.*, u.name AS sender_name
     FROM messages m
     JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = ?
     ORDER BY m.created_at`,
    [conversationId]
  );

  res.json(rows);
});

export default router;
