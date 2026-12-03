import os
from typing import List
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from FlagEmbedding import BGEM3FlagModel

MODEL_NAME = os.getenv("BGE_M3_MODEL", "BAAI/bge-m3")
USE_FP16 = os.getenv("BGE_M3_FP16", "true").lower() == "true"

app = FastAPI(title="DevShare BGE-M3 Embedding Service", version="1.0.0")
model: BGEM3FlagModel | None = None


class EmbedRequest(BaseModel):
    texts: List[str] = Field(..., min_length=1, max_length=64)


class EmbedResponse(BaseModel):
    embeddings: List[List[float]]
    dimension: int


@app.on_event("startup")
def load_model() -> None:
    global model
    model = BGEM3FlagModel(MODEL_NAME, use_fp16=USE_FP16)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "model": MODEL_NAME, "loaded": model is not None}


@app.post("/embed", response_model=EmbedResponse)
def embed(req: EmbedRequest) -> EmbedResponse:
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded yet")

    output = model.encode(
        req.texts,
        batch_size=min(len(req.texts), 16),
        max_length=8192,
    )
    dense_vecs = output["dense_vecs"]
    embeddings = [vec.tolist() for vec in dense_vecs]
    dim = len(embeddings[0]) if embeddings else 1024
    return EmbedResponse(embeddings=embeddings, dimension=dim)
