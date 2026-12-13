from fastapi import APIRouter, UploadFile, File, HTTPException
from app.core.config import MAX_UPLOAD_BYTES
from app.services.document_manager import (
    list_documents, save_document, get_document_path, delete_document
)
from app.services.document_reader import read_document

router = APIRouter(prefix="/api/documents", tags=["Documents"])


@router.get("")
def get_documents():
    items = []
    for path in list_documents():
        items.append({
            "filename": path.name,
            "extension": path.suffix.lower(),
            "size_bytes": path.stat().st_size,
        })
    return {"items": items, "total": len(items)}


@router.post("/upload")
async def upload_documents(files: list[UploadFile] = File(...)):
    saved, errors = [], []
    for upload in files:
        content = await upload.read()
        if len(content) > MAX_UPLOAD_BYTES:
            errors.append({
                "filename": upload.filename,
                "error": f"Melebihi batas {MAX_UPLOAD_BYTES // (1024*1024)} MB."
            })
            continue
        try:
            path = save_document(upload.filename or "", content)
            saved.append({"filename": path.name})
        except ValueError as exc:
            errors.append({"filename": upload.filename, "error": str(exc)})
    return {"saved": saved, "errors": errors}


@router.get("/{filename}/content")
def get_document_content(filename: str):
    try:
        path = get_document_path(filename)
        return read_document(path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.delete("/{filename}")
def remove_document(filename: str):
    try:
        delete_document(filename)
        return {"message": "Dokumen berhasil dihapus."}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
