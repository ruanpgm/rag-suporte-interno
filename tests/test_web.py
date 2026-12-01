import json
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from agente import BASE, Indice
from app import app


class SupportDemoTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_home_and_health(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        self.assertIn("Assistente de suporte", self.client.get("/").text)
        self.assertEqual(self.client.get("/api/health").json()["articles"], 12)

    def test_relevant_answer_then_ticket(self):
        question = "não consigo acessar a rede nem a pasta compartilhada"
        answer = self.client.post("/api/answer", json={"question": question}).json()
        self.assertEqual(answer["status"], "solution")
        self.assertEqual(answer["article"]["id"], "KB-009")
        self.assertEqual(answer["remaining"], 0)
        ticket = self.client.post("/api/answer", json={"question": question, "attempted_ids": ["KB-009"]}).json()
        self.assertEqual(ticket["status"], "ticket")
        self.assertEqual(len(ticket["ticket"]["tried"]), 1)

    def test_unknown_question_escalates(self):
        result = self.client.post("/api/answer", json={"question": "qual o horário do almoço do refeitório?"}).json()
        self.assertEqual(result["status"], "ticket")
        self.assertEqual(result["reason"], "no_match")

    def test_invalid_attempt_is_rejected(self):
        response = self.client.post("/api/answer", json={"question": "a vpn não conecta", "attempted_ids": ["KB-012"]})
        self.assertEqual(response.status_code, 422)

    def test_irrelevant_alternatives_filtered(self):
        index = Indice(json.loads(Path(BASE).read_text(encoding="utf-8")))
        ids = [article["id"] for _, article in index.buscar_relevantes("não consigo acessar a rede nem a pasta compartilhada")]
        self.assertEqual(ids, ["KB-009"])


if __name__ == "__main__":
    unittest.main()
