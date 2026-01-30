import { Server } from "socket.io";
import http from "http";
import { registerUserEvents } from "./userEvents";

let io: Server;

export const initSocket = (server: http.Server) => {
  io = new Server(server, {
    cors: {
      origin: "*",
    },
  });

  io.on("connection", (socket) => {
    console.log("🟢 User connected:", socket.id);

    // Join room (userId)
    socket.on("join", (userId) => {
      socket.join(userId);
      console.log("User joined room:", userId);
    });

    // Send message
    socket.on("sendMessage", ({ senderId, receiverId, message }) => {
      io.to(receiverId).emit("receiveMessage", {
        senderId,
        message,
        time: new Date(),
      });
    });


    registerUserEvents(io, socket);



    socket.on("disconnect", () => {
      console.log("🔴 User disconnected:", socket.id);
    });
  });
};
