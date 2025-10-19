# backend/api/main.py
from fastapi import FastAPI, Query, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Optional, Set
from pathlib import Path
from datetime import datetime, timezone
import os, csv, json, re, asyncio

import httpx
import psycopg2.extras
from dotenv import load_dotenv, find_dotenv

from .db import get_conn
from .ext import adzuna_search, jooble_search, extract_skill_hits

# --- env ---
load_dotenv(find_dotenv())

# ---------- helpers ----------
_EXP_KEYWORDS = [
    (re.compile(r'\bfresher|entry[-\s]?level\b', re.I), 'fresher'),
    (re.compile(r'\bjunior|jr\.\b', re.I), 'junior'),
    (re.compile(r'\bsenior|sr\.\b', re.I), 'senior'),
    (re.compile(r'\blead|principal|staff\b', re.I), 'lead'),
]
_RANGE_MAP = [
    (re.compile(r'\b(0|1|2)\s*[-–to]{1,3}\s*(2|3)\s*(yrs?|years?)\b', re.I), 'junior'),
    (re.compile(r'\b(2|3|4)\s*[-–to]{1,3}\s*(5|6)\s*(yrs?|years?)\b', re.I), 'mid'),
    (re.compile(r'\b(5|6|7)\s*[-–to]{1,3}\s*(8|9|10)\s*(yrs?|years?)\b', re.I), 'senior'),
    (re.compile(r'\b(8|9|10)\s*\+?\s*(yrs?|years?)\b', re.I), 'lead'),
]

def _infer_bucket(text: str) -> str:
    """Heuristic exp level from title/description."""
    t = text.lower()
    for pat, lab in _EXP_KEYWORDS:
        if pat.search(t):
            return lab
    for pat, lab in _RANGE_MAP:
        if pat.search(t):
            return lab
    if any(x in t for x in ['intern', 'graduate', 'trainee']):
        return 'fresher'
    if any(x in t for x in ['sde ii', 'sde 2', 'engineer ii', 'engineer 2']):
        return 'mid'
    return 'mid'

def _allowed_buckets(exp: Optional[str]) -> Optional[Set[str]]:
    if not exp or exp.lower() in ('any', 'all'):
        return None
    exp = exp.lower()
    mapping = {
        'fresher': {'fresher'},
        '0-2': {'fresher', 'junior'},
        '1-3': {'fresher', 'junior'},
        '2-5': {'junior', 'mid'},
        '5-8': {'senior'},
        '8+': {'lead', 'senior'},
    }
    return mapping.get(exp)

def _posted_dt(s):
    """Return a tz-aware datetime (UTC) for mixed provider timestamps."""
    if not s:
        return datetime.min.replace(tzinfo=timezone.utc)
    try:
        if isinstance(s, (int, float)):
            return datetime.fromtimestamp(float(s), tz=timezone.utc)
        if isinstance(s, datetime):
            return s if s.tzinfo else s.replace(tzinfo=timezone.utc)
        if isinstance(s, str):
            s = s.strip()
            if s.endswith('Z'):
                s = s[:-1] + '+00:00'
            dt = datetime.fromisoformat(s)  # handles ISO formats
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt
    except Exception:
        pass
    return datetime.min.replace(tzinfo=timezone.utc)

# --- app ---
app = FastAPI(title="Job Intel (Local)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_DIR = Path("data"); DATA_DIR.mkdir(exist_ok=True)

# -------------------- health --------------------
@app.get("/health")
def health():
    return {"ok": True}

# -------------------- local DB search --------------------
@app.get("/search/jobs")
def search_jobs(
    q: Optional[str] = None,
    skills: Optional[List[str]] = Query(default=None),
    city: Optional[str] = None,
    exp: Optional[str] = None,
    remote: Optional[bool] = None,
    sort: str = "fit",
    limit: int = 20,
    offset: int = 0,
):
    con = get_conn()
    cur = con.cursor(cursor_factory=psycopg2.extras.RealDictCursor)

    clauses, params = [], []
    if city:
        clauses.append("j.city = %s"); params.append(city)
    if remote is not None:
        clauses.append("j.remote_flag = %s"); params.append(remote)
    if q:
        clauses.append("(j.title ILIKE %s OR j.company ILIKE %s)")
        params += [f"%{q}%", f"%{q}%"]

    base = (
        "SELECT j.*, COALESCE(AVG(js.weight),0) AS skill_score "
        "FROM jobs_fact j LEFT JOIN job_skills js ON js.job_id=j.job_id"
    )
    if skills:
        placeholders = ",".join(["%s"] * len(skills))
        base += " JOIN skills_dim sd ON sd.skill_id = js.skill_id"
        clauses.append(f"sd.name IN ({placeholders})")
        params += [s.lower() for s in skills]

    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    group = " GROUP BY j.job_id"
    order = {
        "fit": " ORDER BY skill_score DESC, posted_at DESC",
        "recency": " ORDER BY posted_at DESC",
        "salary": " ORDER BY COALESCE(j.salary_max,j.salary_min) DESC NULLS LAST",
    }.get(sort, " ORDER BY posted_at DESC")

    sql = base + where + group + order + " LIMIT %s OFFSET %s"
    params += [limit, offset]

    cur.execute(sql, params)
    rows = cur.fetchall()
    cur.close(); con.close()
    return {"count": len(rows), "items": rows}

# -------------------- trends from local table --------------------
@app.get("/trends/skills")
def trends_skills(city: str, window: str = "30d"):
    con = get_conn()
    cur = con.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
    cur.execute(
        """
        SELECT role, postings_count, salary_p25, salary_p50, salary_p75
        FROM trend_metrics
        WHERE city=%s AND time_window=%s
        ORDER BY postings_count DESC
        LIMIT 20
        """,
        (city, window),
    )
    rows = cur.fetchall()
    cur.close(); con.close()
    return {"city": city, "window": window, "items": rows}

@app.get("/benchmarks/salary")
def salary_benchmarks(role: str, city: str, normalize_to: str = "Bengaluru"):
    con = get_conn()
    cur = con.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
    cur.execute(
        "SELECT salary_p25, salary_p50, salary_p75 "
        "FROM trend_metrics "
        "WHERE city=%s AND role=%s AND time_window='30d' LIMIT 1",
        (city, role),
    )
    row = cur.fetchone()
    if not row:
        cur.close(); con.close()
        return {"role": role, "city": city, "items": None}

    def idx(c: str) -> float:
        cur.execute("SELECT index_num FROM cpi_iw WHERE city=%s", (c,))
        x = cur.fetchone()
        return float(x["index_num"]) if x else 100.0

    base_idx = idx(normalize_to)
    city_idx = idx(city)
    factor = (base_idx / city_idx) if city_idx else 1.0
    out = {k: (float(row[k]) * factor if row[k] is not None else None)
           for k in ("salary_p25","salary_p50","salary_p75")}
    cur.close(); con.close()
    return {"role": role, "city": city, "normalize_to": normalize_to, **out}

# -------------------- profile recs (local) --------------------
@app.post("/profile/recommendations")
def recommendations(payload: dict):
    skills = [s.lower() for s in payload.get("skills", [])]
    city = payload.get("city")
    target_role = payload.get("target_role")

    con = get_conn()
    cur = con.cursor(cursor_factory=psycopg2.extras.RealDictCursor)

    where, params = "", []
    if city:
        where += " AND j.city=%s"; params.append(city)
    if target_role:
        where += " AND j.title=%s"; params.append(target_role)

    if skills:
        placeholders = ",".join(["%s"] * len(skills))
        cur.execute(
            f"""
            SELECT j.*, COUNT(*) AS overlap
            FROM jobs_fact j
            JOIN job_skills js ON js.job_id=j.job_id
            JOIN skills_dim sd ON sd.skill_id=js.skill_id
            WHERE sd.name IN ({placeholders}) {where}
            GROUP BY j.job_id
            ORDER BY overlap DESC, posted_at DESC
            LIMIT 20
            """.replace("{where}", where),
            skills + params,
        )
    else:
        cur.execute(
            f"SELECT j.* FROM jobs_fact j WHERE 1=1 {where} "
            "ORDER BY posted_at DESC LIMIT 20".replace("{where}", where),
            params,
        )
    jobs = cur.fetchall()

    cur.execute(
        """
        SELECT sd.name, COUNT(*) cnt
        FROM jobs_fact j
        JOIN job_skills js ON js.job_id=j.job_id
        JOIN skills_dim sd ON sd.skill_id=js.skill_id
        WHERE j.city=%s AND j.title=%s
        GROUP BY sd.name
        ORDER BY cnt DESC
        LIMIT 20
        """,
        (city, target_role),
    )
    freq = cur.fetchall()
    gaps = [r["name"] for r in freq if r["name"] not in skills][:10]

    cur.execute(
        "SELECT salary_p50 FROM trend_metrics "
        "WHERE city=%s AND role=%s AND time_window='30d' LIMIT 1",
        (city, target_role),
    )
    bench = cur.fetchone()

    cur.close(); con.close()
    return {"matching_jobs": jobs, "skill_gaps": gaps,
            "expected_salary": (bench["salary_p50"] if bench else None)}

# -------------------- LIVE search (Adzuna + Jooble) --------------------
@app.post("/live/search")
async def live_search(payload: dict):
    skills = [s.lower() for s in payload.get("skills", [])]
    city = payload.get("city", "Bengaluru")
    page = int(payload.get("page", 1))
    experience = (payload.get("experience") or payload.get("exp") or "any").lower()
    worked_as = (payload.get("worked_as") or payload.get("role") or "").strip().lower()

    # fetch both providers in parallel
    a_res, j_res = await asyncio.gather(
        adzuna_search(skills, city, page=page),
        jooble_search(skills, city, page=page),
        return_exceptions=True,
    )

    # merge + dedupe
    items = []
    for res in (a_res, j_res):
        if isinstance(res, Exception):
            print("[live_search] provider error:", repr(res))
            continue
        items.extend(res or [])

    seen, dedup = set(), []
    for it in items:
        key = (it.get("title"), it.get("company"), it.get("link"))
        if key in seen:
            continue
        seen.add(key); dedup.append(it)

    # vocab for overlap (fallback to user skills if DB down)
    try:
        con = get_conn(); cur = con.cursor()
        cur.execute("SELECT name FROM skills_dim")
        vocab = {r[0] for r in cur.fetchall()}
        cur.close(); con.close()
    except Exception as e:
        print("[live_search] DB unavailable, using user skills only:", repr(e))
        vocab = set(skills)

    allowed = _allowed_buckets(experience)

    # enrich + filter + score
    ranked = []
    for it in dedup:
        title = (it.get("title") or "")
        snippet = (it.get("snippet") or "")
        text = f"{title} {snippet}"

        hits = extract_skill_hits(text, vocab)
        it["skill_overlap"] = sorted(hits)
        it["overlap_count"] = len(hits)

        bucket = _infer_bucket(text)
        it["exp_bucket"] = bucket

        # hard filter if user chose a band
        if allowed is not None and bucket not in allowed:
            continue

        score = it["overlap_count"]

        # soft bonuses
        if worked_as:
            t = title.lower()
            if worked_as in t:
                score += 2
            else:
                toks = [w for w in worked_as.replace("/", " ").split() if len(w) > 2]
                if any(tok in t for tok in toks):
                    score += 1

        # if an exp band was chosen and this item passed, add a small bonus
        if allowed is not None:
            score += 1

        it["_score"] = score
        ranked.append(it)

    # newest first, then higher score
    ranked.sort(
        key=lambda it: (
            _posted_dt(it.get('posted_at') or it.get('created')),
            it.get('_score', it.get('overlap_count', 0)),
        ),
        reverse=True
    )

    return {"count": len(ranked), "items": ranked}

# -------------------- OPTIONAL: Adzuna market analytics --------------------
@app.get("/trends/market")
async def trends_market(role: str = "Software Engineer", city: str = "Bengaluru"):
    app_id = os.getenv("ADZUNA_APP_ID")
    app_key = os.getenv("ADZUNA_APP_KEY")
    if not app_id or not app_key:
        return {"salary_histogram": {}, "salary_history": {}, "top_companies": []}

    params = {
        "app_id": app_id, "app_key": app_key,
        "what": role, "where": city, "content-type": "application/json",
    }
    timeout = httpx.Timeout(8.0, connect=5.0, read=8.0, write=8.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        hist    = await client.get("https://api.adzuna.com/v1/api/jobs/in/histogram", params=params)
        history = await client.get("https://api.adzuna.com/v1/api/jobs/in/history", params=params)
        topco   = await client.get("https://api.adzuna.com/v1/api/jobs/in/top_companies", params=params)
    return {
        "salary_histogram": hist.json().get("histogram", {}),
        "salary_history":   history.json().get("month", {}),
        "top_companies":    topco.json().get("leaderboard", []),
    }

# -------------------- Insights: Foundit/Monster (CSV -> JSON) --------------------
@app.get("/insights/foundit")
def foundit_insights():
    p = DATA_DIR / "foundit_monthly.json"
    if not p.exists():
        return {"series": []}  # [{month:"2024-01",hiring_index:123}, ...]
    return {"series": json.loads(p.read_text())}

@app.post("/insights/foundit/upload")
def foundit_upload(file: UploadFile = File(...)):
    text = file.file.read().decode("utf-8")
    reader = csv.DictReader(text.splitlines())
    series = [{"month": r["month"], "hiring_index": float(r["hiring_index"])} for r in reader]
    (DATA_DIR / "foundit_monthly.json").write_text(json.dumps(series, indent=2))
    return {"ok": True, "count": len(series)}

# -------------------- Insights: LinkedIn (drop-in JSON) --------------------
@app.get("/insights/linkedin")
def linkedin_insights():
    p = DATA_DIR / "linkedin_talent.json"
    if not p.exists():
        return {"top_skills": [], "migration": []}
    return json.loads(p.read_text())

# -------------------- CPI-IW --------------------
@app.get("/metrics/cpi")
def cpi_all():
    con = get_conn()
    cur = con.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
    cur.execute("SELECT city, index_num FROM cpi_iw ORDER BY city")
    rows = cur.fetchall()
    cur.close(); con.close()
    return {"items": rows}

@app.post("/metrics/cpi")
def cpi_upsert(payload: dict):
    items = payload.get("items", [])
    con = get_conn(); cur = con.cursor()
    for it in items:
        cur.execute(
            """INSERT INTO cpi_iw(city,index_num) VALUES(%s,%s)
               ON CONFLICT (city) DO UPDATE SET index_num=EXCLUDED.index_num""",
            (it["city"], float(it["index_num"]))
        )
    con.commit(); cur.close(); con.close()
    return {"ok": True, "count": len(items)}
