"""An opt-in, keyless tool suggestion. Never execute an answer or read a project."""

from __future__ import annotations

from . import client
from .operations import budget

# Model output is restricted to these IDs. The UI looks up all copy locally.
TOOLS = {
    "campaigns": "plan a funding application, budget or quote",
    "casebooks": "collect sources and prepare a handover",
    "library": "reopen a saved report",
    "activity": "inspect a running task or recover a result",
    "research": "research a topic with citations",
    "grants": "find funding opportunities",
    "brief": "draft a letter or agenda",
    "meeting": "make minutes from a transcript or recording",
    "tools": "compare text or export a calendar",
    "watches": "monitor repeated searches",
    "explore": "chat with a model or draft with a template",
    "atlas": "look up a knowledge atlas",
    "settings": "change preferences, profile or provider",
    "help": "learn to use Sinter",
}
GUIDE = (
    "Select one Sinter tool for the user's task. Reply with only its ID, "
    "or unknown if none fits.\n"
    + "\n".join(f"{key} = {detail}" for key, detail in TOOLS.items())
)


def suggest(body: dict) -> dict:
    """Send one short, explicit question with a fixed public menu."""
    if not isinstance(body, dict) or set(body) != {"question"}:
        raise ValueError("Provide only a question for the tool finder.")
    question = body["question"]
    if not isinstance(question, str) or not 1 <= len(question.strip()) <= 320:
        raise ValueError("Describe the task in 1 to 320 characters.")
    settings = {
        "api_url": client.BASE_URL,
        "model": client.FREE_MODEL,
        "max_tokens": 64,
        "anonymous": True,
    }
    messages = [
        client.Message("system", GUIDE),
        client.Message("user", question.strip()),
    ]
    with (
        budget(20),
        client.connection_settings(settings),
        client.model_selection(client.FREE_MODEL),
    ):
        result = client.require_complete(client.chat(messages, 64), 64)
    answer = result.content.strip().lower()
    return {"tool": answer if answer in TOOLS else None, "model": result.model}
