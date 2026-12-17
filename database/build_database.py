"""
D4SP — Construção da base de dados local SQLite.

Cria database/d4sp.db a partir de schema.sql + seed.sql, acrescenta os
utilizadores iniciais (password PBKDF2-SHA256 com salt aleatório) e duas
simulações AHP de exemplo, calculadas com o mesmo algoritmo de shared/ahp.ts.

Uso:
    python build_database.py            # cria d4sp.db (recusa se já existir)
    python build_database.py --force    # apaga e recria d4sp.db
    python build_database.py --out outro.db

Só usa a biblioteca padrão do Python (sqlite3, hashlib).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import secrets
import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCHEMA = HERE / "schema.sql"
SEED = HERE / "seed.sql"
DEFAULT_DB = HERE / "d4sp.db"

PBKDF2_ITERATIONS = 100_000


# -----------------------------------------------------------------------------
# Passwords (RF1)
# -----------------------------------------------------------------------------
def hash_password(password: str, iterations: int = PBKDF2_ITERATIONS) -> tuple[str, str]:
    """Devolve (hash_hex, salt_hex) com PBKDF2-HMAC-SHA256, 32 bytes de saída."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations, dklen=32)
    return digest.hex(), salt.hex()


def verify_password(password: str, hash_hex: str, salt_hex: str, iterations: int) -> bool:
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), iterations, dklen=32)
    return secrets.compare_digest(digest.hex(), hash_hex)


# -----------------------------------------------------------------------------
# Motor AHP — porta fiel de shared/ahp.ts
# -----------------------------------------------------------------------------
def clamp_saaty(v: float) -> float:
    return min(9.0, max(1.0 / 9.0, v))


def matrix_from_importance(importance: list[float]) -> list[list[float]]:
    return [[clamp_saaty(a / b) for b in importance] for a in importance]


def priority_vector(m: list[list[float]], iterations: int = 200, tol: float = 1e-12) -> list[float]:
    n = len(m)
    w = [1.0 / n] * n
    for _ in range(iterations):
        nxt = [sum(a * w[j] for j, a in enumerate(row)) for row in m]
        s = sum(nxt)
        norm = [v / s for v in nxt]
        delta = sum(abs(v - w[i]) for i, v in enumerate(norm))
        w = norm
        if delta < tol:
            break
    return w


def consistency(m: list[list[float]], w: list[float], ri_table: dict[int, float], threshold: float) -> dict:
    n = len(m)
    if n <= 2:
        return {"lambda_max": float(n), "ci": 0.0, "ri": 0.0, "cr": 0.0, "consistent": True}
    aw = [sum(a * w[j] for j, a in enumerate(row)) for row in m]
    lambda_max = sum(v / w[i] for i, v in enumerate(aw)) / n
    ci = max(0.0, (lambda_max - n) / (n - 1))
    ri = ri_table.get(n, max(ri_table.values()))
    cr = 0.0 if ri == 0 else ci / ri
    return {"lambda_max": lambda_max, "ci": ci, "ri": ri, "cr": cr, "consistent": cr < threshold}


def normalized_performance(values: list[float], ctype: str) -> list[float]:
    lo, hi = min(values), max(values)
    if hi == lo:
        return [1.0] * len(values)
    if ctype == "benefit":
        return [(v - lo) / (hi - lo) for v in values]
    return [(hi - v) / (hi - lo) for v in values]


def alternatives_matrix(values: list[float], ctype: str) -> list[list[float]]:
    perf = normalized_performance(values, ctype)
    return [[1 + 8 * (pi - pj) if pi >= pj else 1 / (1 + 8 * (pj - pi)) for pj in perf] for pi in perf]


# -----------------------------------------------------------------------------
# Simulação completa: calcula e grava em todas as tabelas de RF6
# -----------------------------------------------------------------------------
def run_simulation(con: sqlite3.Connection, *, user_id: int, name: str, description: str,
                   park_ids: list[str], area_m2: float, months: int,
                   importance: dict[str, int] | None = None,
                   upper: dict[tuple[str, str], float] | None = None,
                   created_at: str) -> int:
    cur = con.cursor()
    settings = dict(cur.execute("SELECT key, value FROM settings"))
    threshold = float(settings["cr_threshold"])
    strong = float(settings["strength_threshold"])
    weak = float(settings["weakness_threshold"])
    max_hl = int(settings["max_highlights"])
    ri_table = {n: ri for n, ri in cur.execute("SELECT n, ri FROM random_index")}
    criteria = cur.execute(
        "SELECT id, type FROM criteria WHERE is_active = 1 ORDER BY position").fetchall()
    cids = [c[0] for c in criteria]
    ctype = dict(criteria)
    n = len(cids)

    # Matriz de critérios
    if importance is not None:
        mode = "simple"
        matrix = matrix_from_importance([float(importance[c]) for c in cids])
    else:
        mode = "pairwise"
        matrix = [[1.0] * n for _ in range(n)]
        for i in range(n):
            for j in range(i + 1, n):
                v = float(upper.get((cids[i], cids[j]), 1.0))
                matrix[i][j] = v
                matrix[j][i] = 1.0 / v
    w = priority_vector(matrix)
    weights = dict(zip(cids, w))
    cons = consistency(matrix, w, ri_table, threshold)

    # Valores dos parques
    values: dict[str, dict[str, float]] = {}
    names: dict[str, str] = {}
    for pid in park_ids:
        names[pid] = cur.execute("SELECT name FROM parks WHERE id = ?", (pid,)).fetchone()[0]
        values[pid] = dict(cur.execute(
            "SELECT criterion_id, value FROM park_values WHERE park_id = ?", (pid,)))

    local: dict[str, list[float]] = {}
    perf: dict[str, list[float]] = {}
    alt_cons: dict[str, dict] = {}
    for c in cids:
        vals = [values[p][c] for p in park_ids]
        am = alternatives_matrix(vals, ctype[c])
        pv = priority_vector(am)
        local[c] = pv
        perf[c] = normalized_performance(vals, ctype[c])
        alt_cons[c] = consistency(am, pv, ri_table, threshold)

    # Custos operacionais extra (park_costs)
    def extra_costs(pid: str) -> tuple[float, float]:
        monthly, one_off = 0.0, 0.0
        for amount, basis in cur.execute(
                "SELECT pc.amount, ct.basis FROM park_costs pc JOIN cost_types ct ON ct.id = pc.cost_type_id "
                "WHERE pc.park_id = ?", (pid,)):
            if basis == "per_m2_month":
                monthly += amount * area_m2
            elif basis == "per_month":
                monthly += amount
            else:
                one_off += amount
        return monthly, one_off

    results = []
    for i, pid in enumerate(park_ids):
        score = sum(weights[c] * local[c][i] for c in cids)
        rent = values[pid]["preco"] * area_m2
        extra, one_off = extra_costs(pid)
        monthly = rent + extra
        varying = [c for c in cids if len({values[p][c] for p in park_ids}) > 1]
        strengths = sorted([c for c in varying if perf[c][i] >= strong],
                           key=lambda c: -weights[c] * perf[c][i])[:max_hl]
        weaknesses = sorted([c for c in varying if perf[c][i] <= weak],
                            key=lambda c: -weights[c] * (1 - perf[c][i]))[:max_hl]
        results.append({"pid": pid, "i": i, "score": score, "rent": rent, "extra": extra,
                        "one_off": one_off, "monthly": monthly,
                        "total": monthly * months + one_off,
                        "strengths": strengths, "weaknesses": weaknesses})
    results.sort(key=lambda r: -r["score"])

    # Gravar
    cur.execute(
        """INSERT INTO simulations (user_id, name, description, input_mode, area_m2, months, status,
                                    lambda_max, ci, ri, cr, is_consistent, recommended_park_id,
                                    created_at, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?, ?)""",
        (user_id, name, description, mode, area_m2, months, cons["lambda_max"], cons["ci"],
         cons["ri"], cons["cr"], int(cons["consistent"]), results[0]["pid"], created_at, created_at))
    sid = cur.lastrowid

    for pid in park_ids:
        cur.execute("INSERT INTO simulation_parks VALUES (?, ?, ?)", (sid, pid, names[pid]))
        cur.executemany("INSERT INTO simulation_park_values VALUES (?, ?, ?, ?)",
                        [(sid, pid, c, values[pid][c]) for c in cids])
    if importance is not None:
        cur.executemany("INSERT INTO simulation_importance VALUES (?, ?, ?)",
                        [(sid, c, importance[c]) for c in cids])
    cur.executemany("INSERT INTO simulation_comparisons VALUES (?, ?, ?, ?)",
                    [(sid, cids[i], cids[j], matrix[i][j]) for i in range(n) for j in range(i + 1, n)])
    cur.executemany("INSERT INTO simulation_weights VALUES (?, ?, ?)",
                    [(sid, c, weights[c]) for c in cids])
    cur.executemany("INSERT INTO simulation_alt_consistency VALUES (?, ?, ?, ?, ?, ?, ?)",
                    [(sid, c, a["lambda_max"], a["ci"], a["ri"], a["cr"], int(a["consistent"]))
                     for c, a in alt_cons.items()])
    for rank, r in enumerate(results, start=1):
        pid, i = r["pid"], r["i"]
        cur.execute("INSERT INTO simulation_results VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (sid, pid, rank, r["score"], r["rent"], r["extra"], r["one_off"],
                     r["monthly"], r["total"]))
        cur.executemany("INSERT INTO simulation_result_details VALUES (?, ?, ?, ?, ?, ?)",
                        [(sid, pid, c, perf[c][i], local[c][i], weights[c] * local[c][i]) for c in cids])
        for kind, lst in (("strength", r["strengths"]), ("weakness", r["weaknesses"])):
            cur.executemany("INSERT INTO simulation_highlights VALUES (?, ?, ?, ?, ?, ?, ?)",
                            [(sid, pid, kind, pos, c, values[pid][c], perf[c][i])
                             for pos, c in enumerate(lst, start=1)])
    cur.execute("INSERT INTO audit_log (user_id, entity, entity_id, action, details, at) "
                "VALUES (?, 'simulation', ?, 'insert', ?, ?)",
                (user_id, str(sid), json.dumps({"name": name, "mode": mode}, ensure_ascii=False), created_at))
    return sid


# -----------------------------------------------------------------------------
# Dados de exemplo criados por código
# -----------------------------------------------------------------------------
USERS = [
    # username, email, nome, password inicial, role_id, obrigar a mudar
    ("admin",    "admin@d4sp.local",    "Administrador D4SP", "Admin@2026",    1, 1),
    ("analista", "analista@d4sp.local", "Analista D4SP",      "Analista@2026", 2, 0),
    ("demo",     "demo@d4sp.local",     "Utilizador Demo",    "Demo@2026",     3, 0),
]


def iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.000Z")


def seed_dynamic(con: sqlite3.Connection) -> None:
    cur = con.cursor()
    ids = {}
    for username, email, full_name, pwd, role_id, must_change in USERS:
        h, s = hash_password(pwd)
        cur.execute(
            """INSERT INTO users (username, email, full_name, password_hash, password_salt,
                                  password_iterations, role_id, must_change_password)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (username, email, full_name, h, s, PBKDF2_ITERATIONS, role_id, must_change))
        ids[username] = cur.lastrowid

    base = datetime(2026, 12, 10, 10, 0, tzinfo=timezone.utc)

    # Simulação 1 — modo simples (importâncias 1..9)
    s1 = run_simulation(
        con, user_id=ids["demo"],
        name="Startup TIC no Norte/Centro",
        description="Startup de software com 6 pessoas; valoriza Wi-Fi, preço e localização.",
        park_ids=["uptec", "tecmaia", "avepark", "ipn", "sanjotec"],
        area_m2=80, months=24,
        importance={"zona": 7, "rececionista": 3, "wifi": 9, "salas": 5, "estacionamento": 3,
                    "transportes": 5, "cantina": 3, "lazer": 2, "climatizacao": 4, "preco": 8},
        created_at=iso(base))

    # Simulação 2 — comparação par-a-par (45 comparações na escala de Saaty)
    order = ["zona", "rececionista", "wifi", "salas", "estacionamento",
             "transportes", "cantina", "lazer", "climatizacao", "preco"]
    imp = [6, 2, 5, 3, 4, 7, 2, 1, 3, 8]     # importância subjacente usada para gerar juízos
    saaty = [1/9, 1/8, 1/7, 1/6, 1/5, 1/4, 1/3, 1/2, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    upper = {}
    for i in range(len(order)):
        for j in range(i + 1, len(order)):
            ratio = imp[i] / imp[j]
            upper[(order[i], order[j])] = min(saaty, key=lambda s: abs(s - ratio))
    s2 = run_simulation(
        con, user_id=ids["analista"],
        name="Empresa de serviços na AML",
        description="Equipa de 15 pessoas; transportes públicos e localização são decisivos.",
        park_ids=["taguspark", "lispolis", "madan", "uptec"],
        area_m2=200, months=36, upper=upper,
        created_at=iso(base + timedelta(days=3, hours=4)))

    # Exportação de exemplo (RF7) e histórico de logins (RF1)
    cur.execute("INSERT INTO exports (simulation_id, user_id, format, file_name, exported_at) "
                "VALUES (?, ?, 'csv', 'd4sp-simulacao-1.csv', ?)",
                (s1, ids["demo"], iso(base + timedelta(minutes=5))))
    cur.execute("INSERT INTO exports (simulation_id, user_id, format, file_name, exported_at) "
                "VALUES (?, ?, 'pdf', 'd4sp-simulacao-2.pdf', ?)",
                (s2, ids["analista"], iso(base + timedelta(days=3, hours=4, minutes=10))))
    cur.executemany(
        "INSERT INTO login_audit (user_id, username_attempted, success, reason, ip_address, attempted_at) "
        "VALUES (?, ?, ?, ?, '127.0.0.1', ?)",
        [(ids["demo"], "demo", 1, None, iso(base - timedelta(minutes=2))),
         (ids["analista"], "analista", 0, "wrong_password", iso(base + timedelta(days=3, hours=3, minutes=58))),
         (ids["analista"], "analista", 1, None, iso(base + timedelta(days=3, hours=3, minutes=59)))])
    cur.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (iso(base - timedelta(minutes=2)), ids["demo"]))
    cur.execute("UPDATE users SET last_login_at = ? WHERE id = ?",
                (iso(base + timedelta(days=3, hours=3, minutes=59)), ids["analista"]))


# -----------------------------------------------------------------------------
# Verificações
# -----------------------------------------------------------------------------
def check(con: sqlite3.Connection) -> None:
    cur = con.cursor()
    problems = []
    if cur.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        problems.append("integrity_check falhou")
    fk = cur.execute("PRAGMA foreign_key_check").fetchall()
    if fk:
        problems.append(f"chaves estrangeiras inválidas: {fk}")
    if cur.execute("SELECT COUNT(*) FROM v_parks_incomplete").fetchone()[0]:
        problems.append("há parques com valores em falta")
    for sid, total in cur.execute("SELECT simulation_id, SUM(weight) FROM simulation_weights GROUP BY 1"):
        if abs(total - 1) > 1e-9:
            problems.append(f"pesos da simulação {sid} somam {total}")
    for sid, total in cur.execute("SELECT simulation_id, SUM(score) FROM simulation_results GROUP BY 1"):
        if abs(total - 1) > 1e-9:
            problems.append(f"pontuações da simulação {sid} somam {total}")
    for username, _, _, pwd, *_ in USERS:
        h, s, it = cur.execute("SELECT password_hash, password_salt, password_iterations FROM users "
                               "WHERE username = ?", (username,)).fetchone()
        if not verify_password(pwd, h, s, it):
            problems.append(f"password de {username} não verifica")
    if problems:
        raise SystemExit("ERROS:\n  - " + "\n  - ".join(problems))


def build(out: Path, force: bool) -> None:
    if out.exists():
        if not force:
            raise SystemExit(f"{out.name} já existe. Use --force para o recriar (os dados atuais perdem-se).")
        out.unlink()
    con = sqlite3.connect(out)
    try:
        con.execute("PRAGMA foreign_keys = ON")
        con.executescript(SCHEMA.read_text(encoding="utf-8"))
        con.executescript(SEED.read_text(encoding="utf-8"))
        with con:
            seed_dynamic(con)
        check(con)
        con.execute("VACUUM")
    except BaseException:
        con.close()
        out.unlink(missing_ok=True)
        raise
    con.close()


def summary(path: Path) -> None:
    con = sqlite3.connect(path)
    tables = [r[0] for r in con.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' "
        "AND name NOT LIKE 'parks_fts_%' ORDER BY name")]
    views = con.execute("SELECT COUNT(*) FROM sqlite_master WHERE type = 'view'").fetchone()[0]
    triggers = con.execute("SELECT COUNT(*) FROM sqlite_master WHERE type = 'trigger'").fetchone()[0]
    print(f"Base de dados criada: {path}")
    print(f"  {len(tables)} tabelas · {views} vistas · {triggers} triggers\n")
    for t in tables:
        print(f"  {t:<28} {con.execute(f'SELECT COUNT(*) FROM \"{t}\"').fetchone()[0]:>5} linhas")
    print("\nRanking das simulações de exemplo:")
    for row in con.execute("SELECT simulation_id, rank, park_name, score_pct, total_cost FROM v_simulation_ranking "
                           "ORDER BY simulation_id, rank"):
        print(f"  sim {row[0]}  #{row[1]}  {row[2]:<24} {row[3]:6.2f}%  custo total {row[4]:>10,.2f} €")
    for row in con.execute("SELECT id, input_mode, cr, is_consistent FROM simulations"):
        print(f"  sim {row[0]} ({row[1]}): RC = {row[2]:.4f} -> {'consistente' if row[3] else 'INCONSISTENTE'}")
    con.close()


def main() -> None:
    ap = argparse.ArgumentParser(description="Cria a base de dados SQLite do D4SP.")
    ap.add_argument("--out", type=Path, default=DEFAULT_DB, help="ficheiro de saída (default: database/d4sp.db)")
    ap.add_argument("--force", action="store_true", help="recria o ficheiro se já existir")
    args = ap.parse_args()
    build(args.out, args.force)
    summary(args.out)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
