#!/usr/bin/env python3
"""
Injecte un jeu fabriqué par generer.py dans l'app qui tourne, puis compare tout avec attendu.json.
ATTENTION : vide la base de l'app. À lancer sur une base de test.

  python3 verifier.py DOSSIER [--mode zip|cp850|dossier] [--api http://localhost:2538] [--garder]
"""
import argparse, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from collections import Counter

A = argparse.ArgumentParser(); A.add_argument("jeu"); A.add_argument("--mode", default="zip"); A.add_argument("--api", default="http://localhost:2538")
A.add_argument("--garder", action="store_true", help="ne pas vider la base avant"); a = A.parse_args()
att = json.load(open(os.path.join(a.jeu, "attendu.json"))); rate = 0
O = urllib.request.build_opener(urllib.request.ProxyHandler({}))

def api(m, p, corps=None, brut=None):
    d = brut if brut is not None else json.dumps(corps).encode() if corps is not None else None
    r = urllib.request.Request(a.api + p, d, method=m, headers={"Content-Type": "application/octet-stream" if brut is not None else "application/json"})
    try:
        with O.open(r) as x: t = x.read()
    except urllib.error.HTTPError as e: sys.exit(f"{m} {p} -> {e.code} {e.read().decode()[:400]}")
    return json.loads(t) if t[:1] in b"{[" and t else None

def verif(nom, obtenu, voulu):
    global rate
    bon = obtenu == voulu; rate += not bon
    print(("  ok   " if bon else "  RATÉ ") + nom + (f" : {obtenu}" if bon else f" : obtenu {obtenu}, attendu {voulu}"))

def attendre(i, finis):
    t = time.time()
    while True:
        d = api("GET", f"/api/injections/{i}")
        if d["injection"]["statut"] in finis: return d, time.time() - t
        if d["injection"]["statut"] == "ERREUR" or d["injection"]["message"]: sys.exit("ERREUR " + str(d["injection"]))
        time.sleep(.3)

if not a.garder: api("DELETE", "/api/donnees")
i = api("POST", "/api/injections")["id"]; t = time.time()
if a.mode == "dossier":
    rac = os.path.join(a.jeu, "dossier")
    envoi = [(os.path.relpath(os.path.join(d, f), rac), os.path.join(d, f)) for d, _, fs in os.walk(rac) for f in fs]
else: envoi = [("donnees.zip", os.path.join(a.jeu, "donnees.zip" if a.mode == "zip" else "donnees-cp850.zip"))]
for ch, p in envoi: api("PUT", f"/api/injections/{i}/fichiers?chemin=" + urllib.parse.quote(ch), brut=open(p, "rb").read())
print(f"Envoi {time.time() - t:.1f} s"); api("POST", f"/api/injections/{i}/lecture"); d, s = attendre(i, ["A_VALIDER"]); print(f"Lecture {s:.1f} s")

print("Reconnaissance")
verif("fichiers lus", Counter(f["statut"] for f in d["fichiers"]), Counter({"LU": 47}))
fs = [f for f in d["feuilles"] if f["role"] == "CROISEE"]
juin = [f for f in fs if f["periode"] == "2025-M06"]
verif("« 06 - JUIN 2025 » contredit par DATE_RDV", [(f["moisRdv"], f["partRdv"]) for f in juin], [("2026-M06", 100)])
verif("seule contradiction signalée", sum(f["moisRdv"] not in (None, f["periode"]) for f in fs), 1)
for f in juin: api("PATCH", f"/api/feuilles/{f['id']}", {"periode": "2026-M06"}); f["periode"] = "2026-M06"
vus = {f"{f['source']}|{f['type']}|{f['periode']}": [f["nbLignes"], round(float(f["total"]), 2)] for f in fs}
verif("feuilles dont lignes et total sont exacts", sum(vus.get(k) == v for k, v in att["totaux"].items()), len(att["totaux"]))
verif("feuilles croisées", len(fs), len(att["totaux"])); verif("lignes rejetées", sum(f["nbRejets"] for f in fs), att["rejets"])
verif("lignes sans montant", sum(f["nbSansMontant"] for f in fs), att["sans_montant"])

api("POST", f"/api/injections/{i}/validation"); _, s = attendre(i, ["VALIDEE"]); print(f"Croisement {s:.1f} s\nAnomalies")
tab = api("GET", "/api/tableau"); verif("EPS distincts", tab["nbEps"], att["nb_eps"]); verif("lignes en base", sum(c["lignes"] for c in tab["cases"]), att["nb_lignes"])
lib = {"Kyntus": "KYNTUS", "Gringotts": "GRINGOTTS", "Synthèse": "SYNTHESE"}
for b in tab["bilans"]:
    cat = b["categorie"]; voulu = Counter((e, t, s) for e, t, s in att["anomalies"].get(cat, [])); obtenu = Counter()
    for src in (["KYNTUS", "GRINGOTTS", "SYNTHESE"] if any(k[2] for k in voulu) else [None]):
        n = 0
        while True:
            p = api("GET", f"/api/eps?categorie={cat}&page={n}&tri=eps" + (f"&source={src}" if src else ""))["lignes"]
            for l in p: obtenu[(l["eps"], l["type"], src)] += 1
            if len(p) < 100: break
            n += 1
    m, x = voulu - obtenu, obtenu - voulu
    verif(f"{cat} : trouvés / non trouvés / en trop", (sum((obtenu & voulu).values()), sum(m.values()), sum(x.values())), (sum(voulu.values()), 0, 0))
    if m or x: print("     ", list(m)[:3], list(x)[:3])
print("\nTOUT EST BON" if not rate else f"\n{rate} vérification(s) ratée(s)"); sys.exit(bool(rate))
