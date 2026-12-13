from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.services.document_manager import get_document_path
from app.services.document_reader import read_document
from app.services.preprocessing import preprocess_text
from app.services.stemming import list_stemmers

router=APIRouter(prefix="/api",tags=["Processing"])
class TextRequest(BaseModel):
    text:str=Field(min_length=1)
    stemmer:str="sastrawi"

@router.get("/documents/{filename}/preprocess")
def preprocess_document(filename:str,stemmer:str="sastrawi"):
    try:
        doc=read_document(get_document_path(filename)); return {"filename":filename,**preprocess_text(doc['text'],stemmer)}
    except FileNotFoundError as exc: raise HTTPException(status_code=404,detail=str(exc))
    except Exception as exc: raise HTTPException(status_code=422,detail=str(exc))

@router.post("/preprocess")
def preprocess_query(payload:TextRequest):
    try:return preprocess_text(payload.text,payload.stemmer)
    except Exception as exc:raise HTTPException(status_code=422,detail=str(exc))

@router.get("/stemmers")
def get_stemmers(): return {"items":list_stemmers()}
