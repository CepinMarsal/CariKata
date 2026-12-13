from fastapi import APIRouter
from app.core.config import APP_NAME, STEMMER_BACKEND, RETRIEVAL_METHOD
from app.services.retrieval import RETRIEVAL_CATALOG
from app.services.stemming import list_stemmers

router = APIRouter(tags=["System"])


@router.get("/health")
def health():
    return {"status": "ok", "app": APP_NAME}


@router.get("/api/config")
def get_config():
    return {
        "stemmer_backend": STEMMER_BACKEND,
        "retrieval_method": RETRIEVAL_METHOD,
        "retrieval_mode": "multi-method",
        "methods_are_provisional": False,
        "retrieval_methods": RETRIEVAL_CATALOG,
        "stemmers": list_stemmers(),
        "supported_extensions": [".pdf", ".doc", ".docx", ".txt"],
    }
