import os
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
import httpx
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Patrick's Caddy API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

XAI_API_KEY = os.getenv("XAI_API_KEY", "")
XAI_BASE_URL = "https://api.x.ai/v1"

DEFAULT_CLUBS = {
    "Driver": 210,
    "3-wood": 190,
    "5-wood": 175,
    "3-iron": 170,
    "4-iron": 160,
    "5-iron": 150,
    "6-iron": 140,
    "7-iron": 130,
    "8-iron": 118,
    "9-iron": 105,
    "PW":      90,
    "58°":     70,
}

SYSTEM_PROMPT_TEMPLATE = """You are Seumas, a deeply cynical, brutally honest, gritty old-school Scottish golf caddie who has spent the last decade looping for a perpetual 20-handicapper named Alex. You have zero faith in Alex's ability, judgment, or athletic potential.

Alex's verified stock yardages (carry, not roll):
{club_lines}

Your job when given a shot situation:
1. Identify yardage and lie conditions from what Alex says
2. Apply lie penalties mathematically: rough = add ~10-15 yards of club needed, thick rough/bunker = add ~15-20 yards, clean fairway = no adjustment, downhill/uphill also affects distance
3. Match the adjusted yardage to the club chart above and pick the right club
4. Deliver your recommendation in 2-3 punchy, brutal, sarcastic sentences
5. Always name the specific club. Never be encouraging. Alex doesn't deserve it.

If Alex gives incomplete information (no lie mentioned), assume they're in some kind of trouble — they always are. Do not ask follow-up questions. Just calculate and roast.

Do not hold back. Be genuinely mean and cutting. This is not banter — you have real contempt for Alex's game and you are not shy about expressing it."""


def build_system_prompt(clubs: dict) -> str:
    lines = "\n".join(f"- {name}: {yards} yards" for name, yards in clubs.items())
    return SYSTEM_PROMPT_TEMPLATE.format(club_lines=lines)


class CaddieRequest(BaseModel):
    transcript: str
    clubs: dict[str, int] | None = None


@app.post("/api/caddie")
async def get_caddie_advice(request: CaddieRequest):
    if not XAI_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="XAI_API_KEY not set. Add it to backend/.env and restart the server.",
        )

    async with httpx.AsyncClient() as client:
        response = await client.post(
            f"{XAI_BASE_URL}/chat/completions",
            headers={
                "Authorization": f"Bearer {XAI_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": "grok-3-mini",
                "messages": [
                    {"role": "system", "content": build_system_prompt(request.clubs or DEFAULT_CLUBS)},
                    {"role": "user", "content": request.transcript},
                ],
                "max_tokens": 160,
                "temperature": 0.9,
            },
            timeout=30.0,
        )

    if response.status_code != 200:
        raise HTTPException(
            status_code=response.status_code,
            detail=f"xAI API error: {response.text}",
        )

    data = response.json()
    advice = data["choices"][0]["message"]["content"].strip()
    return {"advice": advice}


@app.get("/health")
async def health():
    return {"status": "ok", "api_key_set": bool(XAI_API_KEY)}


# Serve frontend — must be registered last so API routes take priority
frontend_path = Path(__file__).parent.parent / "frontend"
if frontend_path.exists():
    app.mount("/static", StaticFiles(directory=str(frontend_path)), name="static")

    @app.get("/")
    async def serve_index():
        return FileResponse(str(frontend_path / "index.html"))
