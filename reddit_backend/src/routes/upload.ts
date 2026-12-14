import { Router } from "express";
import multer from "multer";
import path from "path";
import { mkdir, writeFile } from "fs/promises";
import { existsSync } from "fs";
import { asyncHandler } from "../utils/validate";

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const ALLOWED_MIME_PREFIXES = ["image/", "video/", "application/pdf", "text/plain"];
const ALLOWED_ARCHIVE_MIMES = new Set([
  "application/zip",
  "application/x-zip-compressed",
  "multipart/x-zip",
  "application/vnd.rar",
  "application/x-rar-compressed",
  "application/x-rar",
]);
const ALLOWED_DOC_EXTS = new Set([".pdf", ".txt", ".zip", ".rar"]);

function isAllowedUpload(mime: string, originalname: string): boolean {
  const m = (mime || "").toLowerCase();
  if (ALLOWED_MIME_PREFIXES.some((p) => m.startsWith(p))) return true;
  if (ALLOWED_ARCHIVE_MIMES.has(m)) return true;
  const ext = path.extname(originalname || "").toLowerCase();
  if (ALLOWED_DOC_EXTS.has(ext) && (!m || m === "application/octet-stream")) return true;
  return false;
}

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
});

export const uploadRoutes = Router();

uploadRoutes.post(
  "/upload",
  (req, res, next) => {
    if (!req.userId) {
      return res.status(401).json({ error: "Authentication required" });
    }
    uploadMiddleware.single("file")(req, res, (err: any) => {
      if (err) {
        if (err?.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({ error: "File too large. Max 25MB." });
        }
        return res.status(400).json({ error: err?.message || "Invalid file upload" });
      }
      next();
    });
  },
  asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    if (!isAllowedUpload(file.mimetype, file.originalname)) {
      return res.status(400).json({ error: "File type not allowed. Images, videos, PDF, TXT, ZIP, and RAR only (max 25MB)." });
    }

    await mkdir("public/uploads", { recursive: true });
    const ext = file.originalname.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "bin";
    const filename = `${Date.now()}.${ext}`;
    await writeFile(path.join("public", "uploads", filename), file.buffer);

    const proto = (req.headers["x-forwarded-proto"] as string | undefined) || req.protocol || "https";
    const host = (req.headers["x-forwarded-host"] as string | undefined) || req.get("host") || "localhost:3001";
    const baseUrl = process.env.PUBLIC_URL || `${proto}://${host}`;
    return res.json({ url: `${baseUrl}/uploads/${filename}` });
  })
);

uploadRoutes.get("/uploads/:filename", (req, res) => {
  const safe = path.basename(req.params.filename || "").replace(/[<>"|?*]/g, "");
  const filePath = path.resolve("public", "uploads", safe);
  if (!safe || !existsSync(filePath)) {
    return res.status(404).json({ error: "File not found" });
  }
  res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; media-src 'self'");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  return res.sendFile(filePath);
});
