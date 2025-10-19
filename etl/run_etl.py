import json, psycopg2, numpy as np
from datetime import datetime

DSN = "postgres://postgres:postgres@localhost:5432/jobintel"

def connect():
    return psycopg2.connect(DSN)

def upsert_skill(cur, name, synonyms=None):
    cur.execute("""
        INSERT INTO skills_dim(name, synonyms)
        VALUES(%s, %s)
        ON CONFLICT (name) DO UPDATE SET synonyms=EXCLUDED.synonyms
        RETURNING skill_id
    """, (name.lower(), synonyms or []))
    return cur.fetchone()[0]

def upsert_job(cur, rec):
    cur.execute("""
        INSERT INTO jobs_fact(
            title, company, city, state, location, remote_flag,
            salary_min, salary_max, currency, salary_period,
            posted_at, experience_band, source
        )
        VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,'seed')
        RETURNING job_id
    """, (
        rec["title"], rec["company"], rec["city"], rec.get("state"),
        f"{rec['city']}, {rec.get('state','')}",
        rec.get("remote_flag", False),
        rec.get("salary_min"), rec.get("salary_max"),
        rec.get("currency","INR"), rec.get("salary_period","ANNUAL"),
        datetime.fromisoformat(rec["posted_at"]),
        rec.get("experience_band")
    ))
    return cur.fetchone()[0]

def attach_skills(cur, job_id, skills):
    for s in skills:
        cur.execute("SELECT skill_id FROM skills_dim WHERE name=%s", (s.lower(),))
        row = cur.fetchone()
        if row:
            sid = row[0]
        else:
            sid = upsert_skill(cur, s)
        cur.execute("""
            INSERT INTO job_skills(job_id, skill_id, weight, confidence)
            VALUES(%s,%s,%s,%s)
            ON CONFLICT (job_id, skill_id) DO NOTHING
        """, (job_id, sid, 1.0, 0.95))

WINDOWS = {"7d": 7, "30d": 30, "90d": 90}

def compute_trends(cur):
    cur.execute("DELETE FROM trend_metrics")
    cities = ["Bengaluru","Hyderabad","Pune","Mumbai","NCR","Chennai"]
    roles = ["Software Engineer","Frontend Engineer","Data Analyst",
             "Data Engineer","ML Engineer","Product Manager"]

    for city in cities:
        for role in roles:
            for wlabel, days in WINDOWS.items():
                cur.execute("""
                    SELECT salary_min, salary_max
                    FROM jobs_fact
                    WHERE city=%s AND title=%s
                      AND posted_at >= NOW() - INTERVAL '%s days'
                """, (city, role, days))
                rows = cur.fetchall()

                # Cast Decimal -> float
                salaries = [
                    float((r[0] + r[1]) / 2)
                    for r in rows
                    if r[0] is not None and r[1] is not None
                ]
                if not salaries:
                    continue

                arr = np.asarray(salaries, dtype=float)
                if arr.size >= 3:
                    p25, p50, p75 = np.percentile(arr, [25, 50, 75]).tolist()
                else:
                    p25 = p50 = p75 = float(arr[0])

                count = int(arr.size)
                growth = 0.0  # placeholder for demo

                cur.execute("""
                    INSERT INTO trend_metrics(
                        city, role, skill, time_window, postings_count,
                        growth_rate, salary_p25, salary_p50, salary_p75
                    )
                    VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)
                """, (city, role, None, wlabel, count, growth, p25, p50, p75))


if __name__ == "__main__":
    with open("data/sample_postings_in.json") as f:
        data = json.load(f)
    con = connect(); con.autocommit = False
    cur = con.cursor()
    try:
        for rec in data:
            jid = upsert_job(cur, rec)
            attach_skills(cur, jid, rec.get("skills", []))
        compute_trends(cur)
        con.commit()
        print(f"Loaded {len(data)} jobs and computed trends.")
    except Exception as e:
        con.rollback()
        raise
    finally:
        cur.close()
        con.close()
