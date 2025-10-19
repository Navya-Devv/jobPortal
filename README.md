# Job-Intel (Local) – Starter Repo (v2)

## Quickstart
docker compose up -d
psql postgres://postgres:postgres@localhost:5432/jobintel -f sql/schema.sql
python -m venv .venv && source .venv/bin/activate && pip install -r backend/api/requirements.txt
python etl/seed_data.py && python etl/run_etl.py
uvicorn backend.api.main:app --reload
# new terminal
cd web && npm install && npm run dev
