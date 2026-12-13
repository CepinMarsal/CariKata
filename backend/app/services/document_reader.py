from pathlib import Path
import shutil
import subprocess
import tempfile

import fitz
from docx import Document
from charset_normalizer import from_bytes

SUPPORTED_EXTENSIONS = {".pdf", ".doc", ".docx", ".txt"}


def read_txt(path: Path) -> str:
    raw = path.read_bytes()
    match = from_bytes(raw).best()
    if match is not None:
        return str(match)
    return raw.decode("utf-8", errors="replace")


def read_pdf(path: Path) -> str:
    chunks = []
    with fitz.open(path) as pdf:
        for page in pdf:
            chunks.append(page.get_text("text"))
    return "\n".join(chunks)


def read_docx(path: Path) -> str:
    doc = Document(path)
    chunks = [p.text for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            chunks.append(" | ".join(cell.text.strip() for cell in row.cells))
    return "\n".join(chunks)


def _find_soffice() -> str | None:
    found = shutil.which("soffice")
    if found:
        return found
    candidates = [
        Path(r"C:\Program Files\LibreOffice\program\soffice.exe"),
        Path(r"C:\Program Files (x86)\LibreOffice\program\soffice.exe"),
    ]
    return str(next((p for p in candidates if p.exists()), "")) or None


def read_doc(path: Path) -> str:
    soffice = _find_soffice()
    if not soffice:
        raise RuntimeError(
            "Membaca .doc lama memerlukan LibreOffice. Instal LibreOffice "
            "dan pastikan perintah 'soffice' tersedia."
        )
    with tempfile.TemporaryDirectory() as tmp:
        result = subprocess.run(
            [soffice, "--headless", "--convert-to", "txt:Text",
             "--outdir", tmp, str(path.resolve())],
            capture_output=True, text=True, timeout=90
        )
        output = Path(tmp) / f"{path.stem}.txt"
        if result.returncode != 0 or not output.exists():
            raise RuntimeError(f"Konversi DOC gagal: {result.stderr.strip()}")
        return read_txt(output)


def read_document(path: Path) -> dict:
    path = Path(path)
    if not path.exists() or not path.is_file():
        raise FileNotFoundError("Dokumen tidak ditemukan.")
    ext = path.suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"Format {ext or '(tanpa ekstensi)'} tidak didukung.")

    if ext == ".pdf":
        text = read_pdf(path)
    elif ext == ".docx":
        text = read_docx(path)
    elif ext == ".doc":
        text = read_doc(path)
    else:
        text = read_txt(path)

    return {
        "filename": path.name,
        "extension": ext,
        "text": text,
        "word_count": len(text.split()),
        "char_count": len(text),
    }
