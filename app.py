"""Public, stateless web demonstration of the support knowledge search."""

import json
from datetime import datetime, timezone
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from agente import BASE, Indice


PUBLIC = Path(__file__).parent / "public"
INDEX = Indice(json.loads(BASE.read_text(encoding="utf-8")))

app = FastAPI(title="Laboratório de suporte com RAG", docs_url=None, redoc_url=None)
if PUBLIC.is_dir():
    app.mount("/assets", StaticFiles(directory=PUBLIC), name="assets")


class Question(BaseModel):
    question: str = Field(min_length=4, max_length=500)
    attempted_ids: list[str] = Field(default_factory=list, max_length=3)


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(PUBLIC / "index.html")


@app.get("/api/health")
def health():
    return {"ok": True, "articles": len(INDEX.artigos)}


@app.post("/api/answer")
def answer(body: Question):
    question = body.question.strip()
    if len(question) < 4:
        raise HTTPException(422, "Descreva o problema com pelo menos 4 caracteres.")

    candidates = INDEX.buscar_relevantes(question)
    ids = [article["id"] for _, article in candidates]
    attempted_ids = list(dict.fromkeys(body.attempted_ids))
    if any(article_id not in ids for article_id in attempted_ids):
        raise HTTPException(422, "Histórico de tentativas incompatível com esta pergunta.")

    next_article = next(((score, article) for score, article in candidates if article["id"] not in attempted_ids), None)
    if next_article:
        score, article = next_article
        return {
            "status": "solution",
            "article": {
                "id": article["id"],
                "category": article["categoria"],
                "title": article["titulo"],
                "steps": article["passos"],
                "score": round(score, 2),
            },
            "remaining": len(ids) - len(attempted_ids) - 1,
        }

    attempted_articles = [next(a for a in INDEX.artigos if a["id"] == article_id) for article_id in attempted_ids]
    ticket = {
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "report": question,
        "category": attempted_articles[0]["categoria"] if attempted_articles else "nao_classificado",
        "tried": [{"article": a["titulo"], "result": "não resolveu"} for a in attempted_articles],
        "note": "Prévia demonstrativa. Nenhum chamado real foi aberto no GLPI.",
    }
    return {"status": "ticket", "reason": "no_match" if not candidates else "not_resolved", "ticket": ticket}
