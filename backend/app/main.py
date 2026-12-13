from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import APP_NAME, CORS_ORIGINS, DOCUMENT_DIR
from app.api.routes.system import router as system_router
from app.api.routes.documents import router as documents_router
from app.api.routes.processing import router as processing_router
from app.api.routes.search import router as search_router

DOCUMENT_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title=APP_NAME,
    description="Baseline aplikasi temu balik dokumen berbahasa Indonesia.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(system_router)
app.include_router(documents_router)
app.include_router(processing_router)
app.include_router(search_router)


@app.get("/")
def root():
    return {"message": "Document Retrieval API is running."}
