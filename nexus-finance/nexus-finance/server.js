// Servidor local usado apenas em desenvolvimento (npm run server).
// Em produção na Vercel, api/chat.js assume esse papel automaticamente.
import "dotenv/config";
import express from "express";
import chatHandler from "./api/chat.js";

const app = express();
app.use(express.json());

app.post("/api/chat", (req, res) => chatHandler(req, res));

const PORT = process.env.PORT || 8787;
app.listen(PORT, () => {
  console.log(`API local rodando em http://localhost:${PORT}`);
});
