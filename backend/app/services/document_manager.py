from pathlib import Path
from uuid import uuid4

from app.core.config import DOCUMENT_DIR, ALLOWED_EXTENSIONS


def ensure_document_dir() -> None:
    DOCUMENT_DIR.mkdir(parents=True, exist_ok=True)


def safe_display_name(filename: str) -> str:
    # Remove any client-supplied directory components.
    return Path(filename.replace("\\", "/")).name


def save_document(filename: str, content: bytes) -> Path:
    ensure_document_dir()
    display_name = safe_display_name(filename)
    ext = Path(display_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError("Format file harus PDF, DOC, DOCX, atau TXT.")
    if not content:
        raise ValueError("File kosong tidak dapat disimpan.")

    stored_name = f"{uuid4().hex[:10]}_{display_name}"
    destination = DOCUMENT_DIR / stored_name
    destination.write_bytes(content)
    return destination


def list_documents() -> list[Path]:
    ensure_document_dir()
    return sorted(
        [p for p in DOCUMENT_DIR.iterdir()
         if p.is_file() and p.suffix.lower() in ALLOWED_EXTENSIONS],
        key=lambda p: p.name.lower()
    )


def get_document_path(filename: str) -> Path:
    # API only accepts the stored basename; no arbitrary paths.
    if Path(filename).name != filename or filename in {"", ".", ".."}:
        raise ValueError("Nama file tidak valid.")
    path = DOCUMENT_DIR / filename
    if not path.is_file() or path.parent.resolve() != DOCUMENT_DIR.resolve():
        raise FileNotFoundError("Dokumen tidak ditemukan.")
    return path


def delete_document(filename: str) -> None:
    get_document_path(filename).unlink()
