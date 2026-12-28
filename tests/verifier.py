#!/usr/bin/env python3
"""
Injecte un jeu fabriqué par generer.py dans l'app qui tourne, puis compare tout avec attendu.json.
ATTENTION : vide la base de l'app. À lancer sur une base de test.

  python3 verifier.py DOSSIER [--mode zip|cp850|dossier] [--api http://localhost:2538] [--garder] [--deja-injecte]
"""
import argparse, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from collections import Counter

A = argparse.ArgumentParser(); A.add_argument("jeu"); A.add_argument("--mode", default="zip"); A.add_argument("--api", default="http://localhost:2538")
A.add_argument("--garder", action="store_true", help="ne pas vider la base avant"); A.add_argument("--deja-injecte", action="store_true", help="n'injecte rien : compare ce qui est en base, par exemple après une mise à jour")
a = A.parse_args()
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

def injecter():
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

    api("POST", f"/api/injections/{i}/validation"); _, s = attendre(i, ["VALIDEE"]);
    return s

if not a.deja_injecte: print(f"Croisement {injecter():.1f} s")
print("Anomalies")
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

print("Technow contre Synthèse")
att_i = att["interventions"]; zero = lambda t: not t
def par_mois(garde):
    r = {}
    for st, m, _, _, tot, _ in filter(garde, att_i.values()):
        c = r.setdefault(m, [0, 0, 0, 0, 0.0, 0, 0.0]); c[0] += 1; c[1] += st == "DANS_SYNTHESE"
        if st == "PERDUE": c[2] += 1; c[3] += zero(tot); c[4] += tot or 0
        if st == "SANS_SYNTHESE": c[5] += 1; c[6] += tot or 0
    return {m: [round(x, 2) for x in c] for m, c in r.items()}
def lu(f):
    return {m["periode"]: [m["technow"], m["dansSynthese"], m["perdues"], m["perduesZero"], round(m["montantPerdu"], 2), m["sansSynthese"], round(m["montantSansSynthese"], 2)]
            for m in api("POST", "/api/interventions/comparaison", f)["mois"]}
for nom, f, garde in (("tout", {}, lambda i: True), ("RACC", {"type": "RACC"}, lambda i: "RACC" in i[5]), ("SAV", {"type": "SAV"}, lambda i: "SAV" in i[5]),
                      ("avec montant", {"montant": "AVEC"}, lambda i: not zero(i[4])), ("à 0 €", {"montant": "ZERO"}, lambda i: zero(i[4])),
                      ("absent de Gringotts", {"gringotts": "ABSENT"}, lambda i: i[3] == "ABSENT")):
    o, v = lu(f), par_mois(garde); verif(f"comparaison par mois, {nom} : mois identiques", sum(o.get(m) == c for m, c in v.items()), len(v)); verif(f"  aucun mois en trop, {nom}", len(o), len(v))
for st in ("PERDUE", "SANS_SYNTHESE"):
    o, n = {}, 0
    while True:
        p = api("POST", f"/api/interventions?page={n}", {"statut": st, "tri": "eps"})
        for l in p["lignes"]: o[l["eps"]] = [l["statut"], l["periode"], l["origine"], l["gringotts"], l["kTotal"], l["types"]]
        if n == 0: verif(f"{st} : total annoncé", p["total"], sum(i[0] == st for i in att_i.values()))
        if len(p["lignes"]) < 100: break
        n += 1
    v = {e: i for e, i in att_i.items() if i[0] == st}
    verif(f"{st} : lignes identiques (statut, période, origine, Gringotts, montant, type)", sum(o.get(e) == i for e, i in v.items()), len(v)); verif(f"{st} : en trop", len(o.keys() - v.keys()), 0)
    if st == "PERDUE": perdues = o
verif("cas écrits à la main retrouvés", sum((perdues.get(e, [None])[0] == "PERDUE") == (c[1] == "PERDUE") for e, c in att["cas"].items()), len(att["cas"]))
print("\nTOUT EST BON" if not rate else f"\n{rate} vérification(s) ratée(s)"); sys.exit(bool(rate))
