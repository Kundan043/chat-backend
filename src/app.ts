import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import { Server } from "socket.io";
import authRoutes from "./routes/routes";

import messageRoutes from "./routes/message.routes";
import fs from "fs";
import path from "path";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

/* uploads */
const uploadDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
app.use("/uploads", express.static(uploadDir));

app.use("/api/auth", authRoutes);

app.use("/api/messages", messageRoutes);

const server = http.createServer(app);

/* SOCKET */
export const io = new Server(server, {
  cors: { origin: "*" },
});

io.on("connection", (socket) => {
  socket.on("user-online", (id) => {
    socket.broadcast.emit("user-status", { id, status: "online" });
  });
});

server.listen(5000, () => {
  console.log("Server running on 5000");
});
