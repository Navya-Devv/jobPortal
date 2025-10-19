import psycopg2
DSN = "postgres://postgres:postgres@localhost:5432/jobintel"

def get_conn():
    return psycopg2.connect(DSN)
