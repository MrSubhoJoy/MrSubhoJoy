"""Quick test for a local FreeLLMAPI gateway.

Usage:
    pip install openai
    export FREELLMAPI_API_KEY="freellmapi-your-unified-key"   # from dashboard Keys page
    python examples/test_api.py
"""

import os
import sys

from openai import OpenAI

BASE_URL = os.environ.get("FREELLMAPI_URL", "http://localhost:3001/v1")
API_KEY = os.environ.get("FREELLMAPI_API_KEY", "freellmapi-your-unified-key")


def main() -> int:
    client = OpenAI(base_url=BASE_URL, api_key=API_KEY)

    print(f"Testing gateway at {BASE_URL} ...")
    try:
        response = client.chat.completions.with_raw_response.create(
            model="auto",  # let the router pick; or "auto:fast", "auto:smart", a model id
            messages=[{"role": "user", "content": "Say hello in one short sentence."}],
        )
    except Exception as exc:  # noqa: BLE001
        print(f"FAILED: {exc}")
        print("Is FreeLLMAPI running? See docs/setup.md")
        return 1

    completion = response.parse()
    print("Reply:", completion.choices[0].message.content)
    print("Routed via:", response.headers.get("x-routed-via"))
    print("OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
