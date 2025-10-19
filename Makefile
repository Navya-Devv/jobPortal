.PHONY: up db seed etl api web

up:
	docker compose up -d

echo_url:
	@echo "API: http://127.0.0.1:8000/docs" && echo "Web: http://127.0.0.1:3000"

db:
	psql postgres://postgres:postgres@localhost:5432/jobintel -f sql/schema.sql

seed:
	python etl/seed_data.py

etl:
	python etl/run_etl.py

api:
	uvicorn backend.api.main:app --reload

web:
	cd web && npm run dev
