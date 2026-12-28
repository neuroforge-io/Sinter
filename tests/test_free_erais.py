"""Free-tier requests use no credentials, no paid fallback and no automatic retry."""

import io
import json
from types import SimpleNamespace
from unittest.mock import patch

import pytest

from sinter import client, tool_guide


def free_item(**changes):
    return {
        "id": client.FREE_MODEL,
        "neuroforge": {
            "tier": "free",
            "requires_api_key": False,
            "pricing_usd_per_1m": {"fresh_input": 0, "output": 0, "cache_hit": 0},
            **changes,
        },
    }


def reply(content="meeting", model=client.FREE_MODEL):
    return {
        "model": model,
        "choices": [{"message": {"content": content}, "finish_reason": "stop"}],
    }


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    monkeypatch.setenv("NEUROFORGE_API_KEY", "fictional-inherited")
    monkeypatch.setenv("SINTER_API_KEY", "fictional-custom")
    with (
        client.connection_settings({
            "api_url": client.BASE_URL,
            "model": "auto",
            "max_tokens": 64,
            "api_key": "fictional-session",
        }),
        patch.object(client.urllib.request, "build_opener") as opener,
    ):
        opener.side_effect = AssertionError("Unexpected outbound call")
        yield


@pytest.mark.parametrize("stream", [True, False])
def test_mixed_catalogue_keyless_transport(stream):
    calls = []

    def send(request, timeout):
        assert not request.has_header("Authorization")
        calls.append(request.full_url)
        if request.data:
            body = json.loads(request.data)
            assert body["model"] == client.FREE_MODEL
            assert body["stream"] is False and body["max_tokens"] == 64
            value = reply()
        else:
            value = {"data": [
                {"id": "neuroforge/erais"},
                {**free_item(), "id": "neuroforge/erais-free"},
                free_item(),
            ]}
        response = io.BytesIO(json.dumps(value).encode())
        response.headers = {"Content-Type": "application/json"}
        return response

    messages = [client.Message("user", "Turn my transcript into minutes")]
    with (
        patch.object(client.urllib.request, "build_opener",
                     return_value=SimpleNamespace(open=send)),
        patch.object(client, "destination_key", side_effect=AssertionError),
    ):
        if stream:
            assert list(client.chat_stream(messages)) == ["meeting"]
        else:
            assert client.chat(messages).content == "meeting"
    assert calls == [client.BASE_URL + "/models", client.BASE_URL + "/chat/completions"]


@pytest.mark.parametrize("item", [
    {"id": "neuroforge/erais-turbo"},
    {"id": client.FREE_MODEL},
    free_item(tier="pro"),
    free_item(requires_api_key=0),
    free_item(pricing_usd_per_1m={"output": 0}),
    free_item(pricing_usd_per_1m={"output": 1, "fresh_input": 0, "cache_hit": 0}),
    free_item(subscription_usd_per_month=29),
])
def test_unconfirmed_tier_stops_before_generation(item):
    with (
        patch.object(client, "_get", return_value={"data": [item]}),
        patch.object(client, "_post") as post,
    ):
        with pytest.raises(client.APIError):
            client.chat([client.Message("user", "Hello")])
        with pytest.raises(client.APIError):
            tool_guide.suggest({"question": "A report"})
        post.assert_not_called()


@pytest.mark.parametrize("answer,tool", [
    ("meeting", "meeting"), ("  Library\n", "library"),
    ("open this <script>", None), ("meeting or grants", None), ("unknown", None),
])
def test_guide_sends_only_fixed_menu_and_question(answer, tool):
    with (
        client.connection_settings({
            "api_url": "https://another.example/v1", "model": "custom",
            "max_tokens": 512, "api_key": "fictional", "full_name": "Private User",
        }),
        client.model_selection("custom"),
        patch.object(client, "_get", return_value={"data": [free_item()]}),
        patch.object(client, "_post", return_value=reply(answer)) as post,
    ):
        assert tool_guide.suggest({"question": "Minutes?"}) == {
            "model": client.FREE_MODEL, "tool": tool,
        }
        assert client.selected_model() == "custom"
    post.assert_called_once_with("/chat/completions", {
        "messages": [{"role": "system", "content": tool_guide.GUIDE},
                     {"role": "user", "content": "Minutes?"}],
        "model": client.FREE_MODEL, "max_tokens": 64, "stream": False,
    })


@pytest.mark.parametrize("body", [
    {"question": ""}, {"question": "x" * 321}, {"question": 1},
    {"question": "Help", "api_url": "https://elsewhere.example"},
])
def test_invalid_guide_input_never_discovers(body):
    with pytest.raises(ValueError):
        tool_guide.suggest(body)


@pytest.mark.parametrize("failure", [
    reply(model="neuroforge/erais"), reply(""), client.APIError("busy", 429),
    client.APIError("timeout", 504),
])
def test_rejected_or_failed_generation_is_not_retried(failure):
    with (
        patch.object(client, "_get", return_value={"data": [free_item()]}),
        patch.object(client, "_post", side_effect=[failure]) as post,
    ):
        with pytest.raises(client.APIError):
            tool_guide.suggest({"question": "Help me write a letter"})
        post.assert_called_once()


@pytest.mark.parametrize("response,expected", [
    ("Reopen Saved Report", ["reopen", "saved", "report"]),
    ("Open Saved Report", None),
    ("reopen saved report!", None),
    ("reopen reopen", None),
])
def test_extraction_is_limited_to_a_subset_of_user_words(response, expected):
    with (
        patch.object(client, "_get", return_value={"data": [free_item()]}),
        patch.object(client, "_post", return_value=reply(response)),
    ):
        answer = tool_guide.suggest({"question": "Where do I reopen my saved report?"})
    assert answer.get("keywords") == expected
    assert answer["tool"] is None
