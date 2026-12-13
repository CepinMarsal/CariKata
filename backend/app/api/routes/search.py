from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.services.document_manager import list_documents
from app.services.document_reader import read_document
from app.services.preprocessing import preprocess_text
from app.services.retrieval import RETRIEVAL_CATALOG, search_documents
from app.services.stemming import list_stemmers

router = APIRouter(prefix="/api/search", tags=["Retrieval"])
class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    retrieval_methods: list[str] = Field(default_factory=lambda: ["vsm","bm25","lsi"])
    stemmers: list[str] = Field(default_factory=lambda: ["nazief","sastrawi","arifin"])

@router.post("")
def search(payload: SearchRequest):
    try:
        methods=list(dict.fromkeys(payload.retrieval_methods)); stemmers=list(dict.fromkeys(payload.stemmers))
        method_ids={x['id'] for x in RETRIEVAL_CATALOG}; stemmer_ids={x['id'] for x in list_stemmers()}
        if not methods or not stemmers: raise ValueError("Pilih minimal satu metode retrieval dan satu stemmer.")
        if set(methods)-method_ids: raise ValueError(f"Metode tidak tersedia: {', '.join(sorted(set(methods)-method_ids))}")
        if set(stemmers)-stemmer_ids: raise ValueError(f"Stemmer tidak tersedia: {', '.join(sorted(set(stemmers)-stemmer_ids))}")
        paths=list_documents()
        if not paths: raise ValueError("Belum ada dokumen. Unggah dokumen terlebih dahulu.")
        corpus_by_stemmer={}
        for sid in stemmers:
            corpus=[]
            for path in paths:
                extracted=read_document(path); processed=preprocess_text(extracted['text'],sid)
                corpus.append({"metadata":{"filename":path.name,"extension":path.suffix.lower(),"word_count":extracted['word_count']},"tokens":processed['stemmed_tokens']})
            corpus_by_stemmer[sid]=corpus
        combinations=search_documents(payload.query,corpus_by_stemmer,methods,stemmers)
        return {"query":payload.query,"total_documents":len(paths),"retrieval_methods":methods,"stemmers":stemmers,"combinations":combinations,"total_combinations":len(combinations)}
    except Exception as exc: raise HTTPException(status_code=422,detail=str(exc))
