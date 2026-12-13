import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_DIR = BACKEND_DIR.parent
load_dotenv(BACKEND_DIR / ".env")

APP_NAME = os.getenv("APP_NAME", "Document Retrieval API")
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "25"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

CORS_ORIGINS = [
    item.strip()
    for item in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if item.strip()
]

STEMMER_BACKEND = os.getenv("STEMMER_BACKEND", "sastrawi").lower()
RETRIEVAL_METHOD = os.getenv("RETRIEVAL_METHOD", "bm25").lower()

DATA_DIR = BACKEND_DIR / "data"
DOCUMENT_DIR = DATA_DIR / "documents"
STOPWORDS_FILE = BACKEND_DIR / "app" / "core" / "stopwords_id.txt"

ALLOWED_EXTENSIONS = {".pdf", ".doc", ".docx", ".txt"}
