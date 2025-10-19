import json, random, os, datetime as dt

CITIES = [
    ("Bengaluru","Karnataka"), ("Hyderabad","Telangana"), ("Pune","Maharashtra"),
    ("Mumbai","Maharashtra"), ("NCR","Delhi"), ("Chennai","Tamil Nadu")
]

ROLES = {
    "Software Engineer": ["python","django","postgresql","docker","aws","git"],
    "Frontend Engineer": ["javascript","typescript","react","nextjs","css","html"],
    "Data Analyst": ["sql","python","pandas","excel","tableau"],
    "Data Engineer": ["python","pyspark","airflow","s3","kafka","sql"],
    "ML Engineer": ["python","pytorch","tensorflow","mlops","docker","kubernetes"],
    "Product Manager": ["roadmapping","analytics","sql","jira","confluence"]
}

COMPANIES = ["TCS","Infosys","Wipro","Accenture","Flipkart","Swiggy","Zomato","PhonePe","Freshworks","Zoho","Gojek","Razorpay"]

random.seed(42)

records = []
now = dt.datetime.now()

for role, skills in ROLES.items():
    for _ in range(80):
        city, state = random.choice(CITIES)
        comp = random.choice(COMPANIES)
        base = {
            "Software Engineer": (600000, 1800000),
            "Frontend Engineer": (600000, 1600000),
            "Data Analyst": (500000, 1400000),
            "Data Engineer": (900000, 2200000),
            "ML Engineer": (1200000, 3000000),
            "Product Manager": (1200000, 2800000)
        }[role]
        smin = random.randrange(base[0], base[1], 50000)
        smax = smin + random.randrange(100000, 600000, 50000)
        posted = now - dt.timedelta(days=random.randint(0, 60))
        exp_band = random.choice(["0-2","2-5","5-8"])
        rec_skills = random.sample(skills, k=min(len(skills), random.randint(3, len(skills))))
        records.append({
            "title": role,
            "company": comp,
            "city": city,
            "state": state,
            "remote_flag": random.random() < 0.2,
            "salary_min": smin,
            "salary_max": smax,
            "currency": "INR",
            "salary_period": "ANNUAL",
            "posted_at": posted.isoformat(),
            "experience_band": exp_band,
            "skills": rec_skills
        })

os.makedirs("data", exist_ok=True)
with open("data/sample_postings_in.json", "w") as f:
    json.dump(records, f, indent=2)
print(f"Wrote {len(records)} sample postings to data/sample_postings_in.json")
