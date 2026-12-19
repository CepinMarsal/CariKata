import sqlite3
from io import BytesIO
from pathlib import Path
from datetime import datetime, timezone
from fastapi import UploadFile
import fitz
from docx import Document as WordDocument

class DocumentService:
    def __init__(self, db: Path, storage: Path):
        self.db, self.storage = db, storage
        self.storage.mkdir(parents=True, exist_ok=True)
        with self.connect() as con:
            con.execute("CREATE TABLE IF NOT EXISTS docs (id INTEGER PRIMARY KEY, filename TEXT, stored TEXT, content TEXT, words INTEGER, size INTEGER, created TEXT)")

    def connect(self):
        con = sqlite3.connect(self.db)
        con.row_factory = sqlite3.Row
        return con

    def extract(self, path: Path):
        if path.suffix == ".txt":
            return path.read_text(encoding="utf-8", errors="replace")
        if path.suffix == ".pdf":
            with fitz.open(path) as pdf:
                return "\n".join(page.get_text() for page in pdf)
        if path.suffix == ".docx":
            return "\n".join(p.text for p in WordDocument(path).paragraphs)
        raise ValueError("Gunakan file PDF, DOCX, atau TXT.")

    def extract_bytes(self, filename: str, data: bytes):
        suffix = Path(filename).suffix.lower()
        if suffix == ".txt":
            return data.decode("utf-8", errors="replace")
        if suffix == ".pdf":
            with fitz.open(stream=data, filetype="pdf") as pdf:
                return "\n".join(page.get_text() for page in pdf)
        if suffix == ".docx":
            return "\n".join(p.text for p in WordDocument(BytesIO(data)).paragraphs)
        raise ValueError("Gunakan file PDF, DOCX, atau TXT.")

    def preview_saved(self, doc_id: int):
        with self.connect() as con:
            row = con.execute("SELECT filename,stored FROM docs WHERE id=?", (doc_id,)).fetchone()
        if not row:
            return None
        path = self.storage / row["stored"]
        if not path.is_file():
            raise ValueError("File sumber dokumen tidak ditemukan di penyimpanan.")
        return {"filename": row["filename"], "text": self.extract_bytes(row["filename"], path.read_bytes())}

    async def add(self, upload: UploadFile, relative_path: str | None = None):
        filename = (relative_path or upload.filename or "dokumen").replace("\\", "/").lstrip("/")
        if ".." in Path(filename).parts:
            filename = Path(filename).name
        suffix = Path(filename).suffix.lower()
        if suffix not in {".pdf", ".docx", ".txt"}:
            raise ValueError("Format tidak didukung. Gunakan PDF, DOCX, atau TXT.")
        data = await upload.read()
        if not data or len(data) > 15 * 1024 * 1024:
            raise ValueError("File kosong atau melebihi batas 15 MB.")
        stored = datetime.now().strftime("%Y%m%d%H%M%S%f") + suffix
        path = self.storage / stored
        path.write_bytes(data)
        try:
            content = self.extract(path).strip()
            if not content:
                raise ValueError("Teks tidak ditemukan. PDF hasil scan gambar belum didukung.")
            words = len(content.split())
            with self.connect() as con:
                cur = con.execute("INSERT INTO docs(filename,stored,content,words,size,created) VALUES(?,?,?,?,?,?)",
                    (filename, stored, content, words, len(data), datetime.now(timezone.utc).isoformat()))
                doc_id = cur.lastrowid
            return {"id": doc_id, "filename": filename, "word_count": words, "size_bytes": len(data)}
        except Exception:
            path.unlink(missing_ok=True)
            raise

    def list(self):
        with self.connect() as con:
            rows = con.execute("SELECT id,filename,words AS word_count,size AS size_bytes,created AS created_at FROM docs ORDER BY id DESC").fetchall()
        return [dict(r) for r in rows]

    def all_content(self):
        with self.connect() as con:
            rows = con.execute("SELECT id,filename,content,words AS word_count FROM docs").fetchall()
        return [dict(r) for r in rows]

    def delete(self, doc_id):
        with self.connect() as con:
            row = con.execute("SELECT stored FROM docs WHERE id=?", (doc_id,)).fetchone()
            if not row:
                return False
            con.execute("DELETE FROM docs WHERE id=?", (doc_id,))
        (self.storage / row["stored"]).unlink(missing_ok=True)
        return True
