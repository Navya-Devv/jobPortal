# backend/api/ext.py
import os, re, json
from typing import List, Dict, Any, Iterable, Set
import httpx
from dotenv import load_dotenv

load_dotenv()

ADZ_APP_ID  = os.getenv("ADZUNA_APP_ID")
ADZ_APP_KEY = os.getenv("ADZUNA_APP_KEY")
JOOBLE_KEY  = os.getenv("JOOBLE_KEY")

def _norm_city(city: str) -> str:
    return {"Bengaluru":"Bangalore","NCR":"Delhi"}.get(city, city)

def _skills_q(skills: Iterable[str]) -> str:
    # join skills for query string; keep it simple
    return " ".join(sorted({s.strip().lower() for s in skills if s}))

def extract_skill_hits(text: str, vocab: Set[str]) -> Set[str]:
    """Very simple contains-based matcher (case-insensitive)."""
    t = (text or "").lower()
    hits: Set[str] = set()
    for s in vocab:
        if not s: continue
        # word-ish contains; good enough for demo
        if s in t:
            hits.add(s)
    return hits

async def adzuna_search(skills: List[str], city: str, page: int = 1) -> List[Dict[str, Any]]:
    if not (ADZ_APP_ID and ADZ_APP_KEY):
        return []
    params = {
        "app_id": ADZ_APP_ID,
        "app_key": ADZ_APP_KEY,
        "results_per_page": 50,
        "what": _skills_q(skills) or "",
        "where": _norm_city(city),
        "content-type": "application/json",
    }
    url = f"https://api.adzuna.com/v1/api/jobs/in/search/{max(1,int(page))}"
    timeout = httpx.Timeout(8.0, connect=5.0, read=8.0, write=8.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.get(url, params=params)
    data = r.json()
    out = []
    for it in data.get("results", []):
        out.append({
            "source": "adzuna",
            "title": it.get("title"),
            "company": (it.get("company") or {}).get("display_name"),
            "city": (it.get("location") or {}).get("display_name"),
            "salary_min": it.get("salary_min"),
            "salary_max": it.get("salary_max"),
            "link": it.get("redirect_url"),
            "snippet": it.get("description"),
            "posted_at": it.get("created"),  # ISO8601
        })
    return out

async def jooble_search(skills: List[str], city: str, page: int = 1) -> List[Dict[str, Any]]:
    if not JOOBLE_KEY:
        return []
    url = f"https://jooble.org/api/{JOOBLE_KEY}"
    payload = {
        "keywords": _skills_q(skills) or "",
        "location": _norm_city(city),
        "page": str(max(1,int(page))),
        "ResultOnPage": "50",
    }
    timeout = httpx.Timeout(8.0, connect=5.0, read=8.0, write=8.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(url, json=payload, headers={"Content-Type":"application/json"})
    data = r.json() if r.content else {}
    out = []
    for it in data.get("jobs", []):
        out.append({
            "source": "jooble",
            "title": it.get("title"),
            "company": it.get("company"),
            "city": it.get("location"),
            "salary_min": None,
            "salary_max": None,
            "link": it.get("link"),
            "snippet": it.get("snippet"),
            "posted_at": it.get("updated"),  # often ISO date/time
        })
    return out
