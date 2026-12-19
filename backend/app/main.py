from pathlib import Path
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from app.services.documents import DocumentService
from app.services.search import SearchService

BASE = Path(__file__).resolve().parents[1]
documents = DocumentService(BASE / "carikata.db", BASE / "storage")
searcher = SearchService(documents, BASE / "data" / "root_words.txt", BASE / "data" / "stopwords.txt")

app = FastAPI(title="CariKata API", version="2.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_methods=["*"], allow_headers=["*"])

@app.get("/api/health")
def health():
    return {"status": "ok"}

@app.get("/api/documents")
def list_documents():
    return documents.list()

@app.get("/api/documents/{doc_id}/preview")
def preview_saved_document(doc_id: int):
    try:
        result = documents.preview_saved(doc_id)
    except ValueError as exc:
        raise HTTPException(404, str(exc))
    if result is None:
        raise HTTPException(404, "Dokumen tidak ditemukan")
    return result

@app.get("/api/documents/{doc_id}/analysis")
def analyze_document(doc_id: int):
    result = searcher.analyze_document(doc_id)
    if result is None:
        raise HTTPException(404, "Dokumen tidak ditemukan")
    return result

@app.post("/api/documents")
async def upload_document(file: UploadFile = File(...), relative_path: str | None = Form(None)):
    try:
        return await documents.add(file, relative_path)
    except ValueError as exc:
        raise HTTPException(400, str(exc))

@app.delete("/api/documents/{doc_id}")
def delete_document(doc_id: int):
    if not documents.delete(doc_id):
        raise HTTPException(404, "Dokumen tidak ditemukan")
    return {"message": "Dokumen dihapus"}

@app.post("/api/search")
def search(payload: dict):
    query = str(payload.get("query", "")).strip()
    if not query:
        raise HTTPException(400, "Query tidak boleh kosong")
    try:
        mu = float(payload.get("mu", 1500))
        if mu <= 0 or not __import__("math").isfinite(mu):
            raise ValueError("μ harus berupa angka positif.")
        return searcher.search(query, min(max(int(payload.get("limit", 10)), 1), 50), mu)
    except (ValueError, TypeError) as exc:
        raise HTTPException(400, str(exc))
