#!/usr/bin/env python3
"""
Fabrique un faux dossier « Projet croisement synthèses » avec la même arborescence, les mêmes noms de
fichiers, feuilles et colonnes que le vrai, et des anomalies plantées dont on garde la liste.

  python3 generer.py SORTIE [--racc 1500] [--sav 600] [--graine 7] [--gonfler 2.4]

SORTIE/donnees.zip, SORTIE/dossier/ et SORTIE/attendu.json. Tout est inventé.
--gonfler X remplit les feuilles annexes ; 2.4 approche la taille des vrais fichiers (19 Mo par RACC, 30 Mo par Synthèse).
"""
import argparse, datetime as dt, json, os, random, shutil, zipfile
from collections import defaultdict
import xlsxwriter

A = argparse.ArgumentParser()
A.add_argument("sortie"); A.add_argument("--racc", type=int, default=1500); A.add_argument("--sav", type=int, default=600)
A.add_argument("--graine", type=int, default=7); A.add_argument("--gonfler", type=float, default=0, metavar="X")
a = A.parse_args()
R = random.Random(a.graine)

MOIS = [f"2025-M{m:02d}" for m in range(7, 13)] + [f"2026-M{m:02d}" for m in range(1, 11)]
DOSSIER_RACC = {"2026-M01": "01 - JANVIER 2026", "2026-M02": "02 - FEVRIER 2026", "2026-M03": "03 - MARS 2026", "2026-M04": "04 - ARIL 2026",
    "2026-M05": "05 - MAI 2026", "2026-M06": "06 - JUIN 2025",  # le vrai dossier dit 2025
    "2025-M07": "07 - Juillet 2025", "2026-M07": "07 - JUILLET 2026", "2025-M08": "08 - Aout 2025", "2026-M08": "08 - Aout 2026",
    "2025-M09": "09 - Septembre 2025", "2026-M09": "09 - Septembre 2026", "2025-M10": "10 - Octobre 2025", "2025-M11": "11 - NOVEMBRE 2025",
    "2025-M12": "12 - DECEMBRE 2025"}
DOSSIER_SAV = {"2025-M09": "2025/M9", "2025-M10": "2025/SAV M10", "2025-M11": "2025/SAV M11", "2025-M12": "2025/SAV M12",
    **{f"2026-M{m:02d}": f"2026/SAV M{m:02d}-2026" for m in range(1, 11)}}
FICHIERS = {("K", "RACC"): set(DOSSIER_RACC), ("K", "SAV"): set(DOSSIER_SAV), ("G", "RACC"): set(MOIS), ("G", "SAV"): set(),
            # des mois sans feuille de Synthèse : un EPS absent n'y est pas « perdu »
            ("S", "RACC"): set(MOIS) - {"2025-M10", "2026-M10"}, ("S", "SAV"): set(MOIS) - {"2026-M10"}}
NOMS = {"K": "KYNTUS", "G": "GRINGOTTS", "S": "SYNTHESE"}

lignes = defaultdict(list)          # (source, type, mois) -> [ligne]
attendu = defaultdict(list)         # categorie -> [[eps, type, source]]
compteur = iter(R.sample(range(12_000_000, 19_000_000), 1_500_000))
eps_neuf = lambda: f"EPS-{next(compteur):010d}"
ok = lambda s, t, m: m in FICHIERS[s, t]
suivant = lambda m: MOIS[MOIS.index(m) + 1]

def prix(t):
    if t == "RACC":
        inst, mes, mat = R.choice([67, 108, 218, 303]), R.choice([5, 10, 24, 34]), R.choice([1.46, 11.03, 31.28, 41.22])
        return dict(inst=inst, mes=mes, mat=mat, dep=0, total=round(inst + mes + mat, 2))
    inst, dep = R.choice([(68, 0), (0, 49), (113, 0), (13.6, 0), (0, 9.8)])
    return dict(inst=inst, mes=0, mat=0, dep=dep, total=round(inst + dep, 2))

ZERO = dict(inst=0, mes=0, mat=0, dep=0, total=0)

def poser(s, t, m, eps, p, **plus):
    if not ok(s, t, m): return False
    an, mo = int(m[:4]), int(m[6:])
    lignes[s, t, m].append(dict(eps=eps, date=dt.date(an, mo, R.randint(1, 28)), **{**p, **plus})); return True

def normal(t, m, sources="KGS", p=None, **plus):
    e = eps_neuf(); p = p or (ZERO if R.random() < .2 else prix(t))
    for s in sources: poser(s, t, m, e, p, **plus)
    return e, p

for t, n in (("RACC", a.racc), ("SAV", a.sav)):
    for m in MOIS:
        for _ in range(int(n * R.uniform(.6, 1.4))): normal(t, m)

complets = {t: [m for m in MOIS if all(ok(s, t, m) for s in ("KGS" if t == "RACC" else "KS"))] for t in ("RACC", "SAV")}
def plante(cat, eps, t, s): attendu[cat].append([eps, t, NOMS.get(s)])

for t in ("RACC", "SAV"):
    toutes = "KGS" if t == "RACC" else "KS"
    for m in complets[t]:
        # manquants, avec et sans montant
        for s in toutes:
            for i in range(R.randint(2, 6)):
                e, _ = normal(t, m, toutes.replace(s, ""), p=ZERO if i == 0 else prix(t)); plante("MANQUANT", e, t, s)
        # doublon dans le même mois
        for s in toutes:
            for i in range(R.randint(1, 3)):
                e, p = normal(t, m, toutes, p=prix(t)); poser(s, t, m, e, ZERO if i == 1 else p); plante("DOUBLON_FICHIER", e, t, s)
        # écart de montant
        for _ in range(R.randint(2, 5)):
            e, p = eps_neuf(), prix(t); s = R.choice(toutes)
            for x in toutes: poser(x, t, m, e, {**p, "total": round(p["total"] + (R.choice([13, 5, -10, .5]) if x == s else 0), 2)})
            plante("ECART_MONTANT", e, t, None)
        if m != MOIS[-1] and suivant(m) in complets[t]:
            # facturé deux mois de suite
            for s in toutes:
                e, p = normal(t, m, toutes, p=prix(t)); poser(s, t, suivant(m), e, p); plante("DOUBLON_PERIODE", e, t, s)
            # facturé par Kyntus en M, validé en M+1
            e, p = eps_neuf(), prix(t); poser("K", t, m, e, p)
            for x in toutes[1:]: poser(x, t, suivant(m), e, p)
            plante("PERIODE_DECALEE", e, t, None)
# en RACC partout, et aussi en SAV dans la synthèse
for m in complets["RACC"][::2]:
    e, p = normal("RACC", m, p=prix("RACC")); poser("S", "SAV", m, e, p)
    plante("RACC_ET_SAV", e, "RACC", None); plante("RACC_ET_SAV", e, "SAV", None)
# remarques de la synthèse
for t, m, r in (("RACC", "2025-M09", "Inter déjà présente dans le fichier validé de 2025_M08"), ("SAV", "2025-M09", "Inter déjà facturée dans le fichier de 2024_M12"),
                ("SAV", "2025-M11", "Inter déjà facturée dans la période 2024_M11"), ("SAV", "2025-M12", "Inter déjà facturée dans la période 2025_M02")):
    for _ in range(6):
        e = eps_neuf(); p = prix(t)
        for s in "KGS": poser(s, t, m, e, p, **({"remarque": r} if s == "S" else {}))
        plante("DEJA_FACTURE", e, t, "S")
# écart entre Gringotts recopié dans la synthèse et le montant validé
for m in ("2025-M07", "2025-M08"):
    for _ in range(3):
        e, p = eps_neuf(), prix("SAV"); poser("S", "SAV", m, e, p, vu=round(p["total"] + 19, 2)); plante("ECART_MONTANT", e, "SAV", None)

# ------------------------------------------- Technow contre Synthèse
# Chaque cas écrit à la main ce que la page doit dire : statut, période, origine de la période, Gringotts.
cas = {}
def technow(nom, poses, statut, periode, origine, gringotts, anomalies, n=3, montant=None):
    for i in range(n):
        e, p = eps_neuf(), ZERO if montant == 0 else prix(poses[0][1])
        for s, t, m in poses: assert poser(s, t, m, e, p), (nom, s, t, m)
        cas[e] = [nom, statut, periode, origine, gringotts]
        for cat, t, s in anomalies: plante(cat, e, t, s)
technow("Gringotts dans un autre mois", [("K", "RACC", "2026-M03"), ("G", "RACC", "2026-M04")], "PERDUE", "2026-M04", "GRINGOTTS", "TROUVE",
        [("MANQUANT", "RACC", "S"), ("PERIODE_DECALEE", "RACC", None)])
technow("Gringotts dans deux mois", [("K", "RACC", "2026-M02"), ("G", "RACC", "2026-M02"), ("G", "RACC", "2026-M05")], "PERDUE", "2026-M02", "GRINGOTTS", "TROUVE",
        [("MANQUANT", "RACC", "S"), ("DOUBLON_PERIODE", "RACC", "G")])
technow("absent de Gringotts", [("K", "RACC", "2026-M07")], "PERDUE", "2026-M07", "TECHNOW", "ABSENT", [("MANQUANT", "RACC", "S"), ("MANQUANT", "RACC", "G")])
technow("absent de Gringotts, à 0 €", [("K", "RACC", "2026-M07")], "PERDUE", "2026-M07", "TECHNOW", "ABSENT", [("MANQUANT", "RACC", "S"), ("MANQUANT", "RACC", "G")], montant=0)
technow("SAV sans fichier Gringotts", [("K", "SAV", "2026-M02")], "PERDUE", "2026-M02", "TECHNOW", "SANS_FICHIER", [("MANQUANT", "SAV", "S")])
technow("SAV fait deux mois de suite", [("K", "SAV", "2026-M03"), ("K", "SAV", "2026-M04")], "PERDUE", "2026-M03", "TECHNOW", "SANS_FICHIER", [("MANQUANT", "SAV", "S"), ("DOUBLON_PERIODE", "SAV", "K")])
technow("mois sans Synthèse, SAV", [("K", "SAV", "2026-M10")], "SANS_SYNTHESE", "2026-M10", "TECHNOW", "SANS_FICHIER", [])
technow("mois sans Synthèse, RACC", [("K", "RACC", "2025-M10"), ("G", "RACC", "2025-M10")], "SANS_SYNTHESE", "2025-M10", "GRINGOTTS", "TROUVE", [])
technow("Gringotts dans un mois sans Synthèse", [("K", "RACC", "2026-M09"), ("G", "RACC", "2026-M10")], "SANS_SYNTHESE", "2026-M10", "GRINGOTTS", "TROUVE",
        [("PERIODE_DECALEE", "RACC", None)])
technow("deux mois Gringotts, le deuxième a une Synthèse", [("K", "RACC", "2025-M10"), ("G", "RACC", "2025-M10"), ("G", "RACC", "2025-M11")], "PERDUE", "2025-M11", "GRINGOTTS", "TROUVE",
        [("DOUBLON_PERIODE", "RACC", "G")])
technow("payé dans un autre mois", [("K", "RACC", "2025-M12"), ("G", "RACC", "2025-M12"), ("S", "RACC", "2026-M02")], "DANS_SYNTHESE", "2025-M12", "GRINGOTTS", "TROUVE", [("PERIODE_DECALEE", "RACC", None)])
technow("payé côté SAV", [("K", "RACC", "2026-M01"), ("G", "RACC", "2026-M01"), ("S", "SAV", "2026-M01")], "DANS_SYNTHESE", "2026-M01", "GRINGOTTS", "TROUVE",
        [("RACC_ET_SAV", "RACC", None), ("RACC_ET_SAV", "SAV", None)])
technow("fait en RACC et en SAV", [("K", "RACC", "2026-M05"), ("G", "RACC", "2026-M05"), ("K", "SAV", "2026-M05")], "PERDUE", "2026-M05", "GRINGOTTS", "TROUVE",
        [("MANQUANT", "RACC", "S"), ("MANQUANT", "SAV", "S"), ("RACC_ET_SAV", "RACC", None), ("RACC_ET_SAV", "SAV", None)])
for l in lignes.values(): R.shuffle(l)

# ---------------------------------------------------------------- écriture
racine = os.path.join(a.sortie, "dossier"); shutil.rmtree(a.sortie, ignore_errors=True)
base = os.path.join(racine, "Projet croisement synthèses Ouail", "Projet croisement synthèses Ouail")
def chemin(*p):
    c = os.path.join(base, *p); os.makedirs(os.path.dirname(c), exist_ok=True); return c
hexa = lambda: "%032x" % R.getrandbits(128)
VILLES = [("MERS SUR INDRE", 36120, 36), ("CHABEUIL", 26064, 26), ("DIEPPE", 76200, 76), ("PONT ST MARTIN", 44860, 44), ("ANNONAY", 7100, 7)]
NOTES = ["PLP OK , Prise existante fonctionnelle  E1", "RACC complet OK", "#CL23 Refus Client cause travaux : création de la gaine à prévoir", "Code cloture : Changement de jarretière au PM"]

K_RACC = "CODE_INTER Coeff_jour CODE_TECH CODE_PARTENAIRE REF_PARTENAIRE REF_PTO_CRINST VILLE CODE_POSTAL DEPARTEMENT MODELE_INTER NOTES_DIAGNOSTICS DATE_RDV ETAT CODE_RESULTAT INTERNET_STATUS PHONE_STATUS TV_STATUS PTO_INSTALLED PTO_INSTALLED_TIC CATEG_RACC_LOGMNT_REAL CATEG_RACC_LOGMNT_REAL_TIC TYPE_EMPLCMNT_PM_REAL Coeff_zone SERVICE_SUPPLEMENTAIRE LIBELLE OI ZTD_ZMD GOULOTTES_EN_METRE PRIX_HT_GOULOTTE ETH_EN_METRE PRIX_HT_ETH INSTALLATION MES MATERIEL SUPPORT LOGISTIQUE DEPLACEMENT TOTAL REPETEUR DIAGWIFI TVC PREAPPEL DEVIS".split() + ["DATE S S"]
K_SAV = ["SAV ISC", "MC", "Nb MC"] + "CODE_INTER NB_FIBRE CODE_TECH NOM_TECH PRENOM_TECH CODE_PARTENAIRE REF_PARTENAIRE VILLE CODE_POSTAL DEPARTEMENT MODELE_INTER NOTES_DIAGNOSTICS DATE_RDV ETAT CODE_RESULTAT CODE_RESULTAT_TIC INTERNET_STATUS PHONE_STATUS TV_STATUS PTO_INSTALLED CAT_RACC_LOGEMENT_REALISE CAT_RACC_LOGEMENT_REALISE_TIC TYPE_EMPLCT_PM_REALISE NBR_CHAMBRE CHAMBRE_SC SERVICE_SUPPLEMENTAIRE LIBELLE OI ZTD_ZMD GOULOTTES_EN_METRE PRIX_HT_GOULOTTE ETH_EN_METRE PRIX_HT_ETH INSTALLATION MES MATERIEL SUPPORT LOGISTIQUE DEPLACEMENT TOTAL".split() + ["Non facturable", "SAV MC", "P_PBO_photo_nacelle"]
rejets = 0; sans_montant = 0; totaux = {}; sans_total = []

def ecrire_ligne(ws, n, cols, v):
    for c, h in enumerate(cols):
        x = v.get(h)
        if x is None: continue
        if isinstance(x, tuple): ws.write_formula(n, c, x[0], None, x[1])
        elif isinstance(x, bool): ws.write_boolean(n, c, x)
        elif isinstance(x, (int, float)): ws.write_number(n, c, x)
        else: ws.write_string(n, c, x)

def kyntus(t, m, rel, nom):
    global rejets, sans_montant
    wb = xlsxwriter.Workbook(chemin(*rel.split("/"), nom)); ws = wb.add_worksheet("A"); cols = K_RACC if t == "RACC" else K_SAV
    for c, h in enumerate(cols): ws.write(0, c, h)
    n = 0
    for l in lignes["K", t, m]:
        n += 1; v, cp, d = R.choice(VILLES)
        eps = l["eps"] if n % 97 else " " + l["eps"].lower() + " "      # écriture irrégulière de temps en temps
        e = {"CODE_INTER": eps, "CODE_TECH": f"KYN{R.randint(1000, 9999)}", "REF_PARTENAIRE": f"FYT{R.randint(10**8, 10**9)}", "VILLE": v,
             "CODE_POSTAL": cp, "DEPARTEMENT": d, "NOTES_DIAGNOSTICS": R.choice(NOTES), "DATE_RDV": l["date"].isoformat(),
             "ETAT": "TERMINEE_OK" if l["total"] else "TERMINEE_NOK", "INTERNET_STATUS": "OK", "PHONE_STATUS": "OK", "TV_STATUS": "OK",
             "GOULOTTES_EN_METRE": 0, "PRIX_HT_GOULOTTE": 0, "ETH_EN_METRE": 0, "PRIX_HT_ETH": 0, "INSTALLATION": l["inst"], "MES": l["mes"],
             "MATERIEL": l["mat"], "SUPPORT": 0, "LOGISTIQUE": 0, "DEPLACEMENT": l["dep"], "TOTAL": ("=SUM(1,1)", l["total"]) if n % 2 else l["total"]}
        if t == "RACC": e.update({"CODE_PARTENAIRE": R.randint(10**9, 2 * 10**9), "REF_PTO_CRINST": "BF-CIM3-0280", "MODELE_INTER": "RACC_PAVILLON",
             "CODE_RESULTAT": "CR_OK", "PTO_INSTALLED": "E1", "PTO_INSTALLED_TIC": "E1", "CATEG_RACC_LOGMNT_REAL": "AERIEN", "CATEG_RACC_LOGMNT_REAL_TIC": "AERIEN",
             "TYPE_EMPLCMNT_PM_REAL": "PMI", "Coeff_zone": 1.15, "LIBELLE": "BOUYGUES FTTH - INSTALLATION", "ZTD_ZMD": "ZMD", "DIAGWIFI": R.random() < .1})
        else: e.update({"SAV ISC": 0, "MC": 0, "Nb MC": 0, "NB_FIBRE": 1, "CODE_PARTENAIRE": "SAV-FTTH%010d" % R.randint(1, 10**9), "MODELE_INTER": "SAV",
             "CODE_RESULTAT": "RET4g", "Non facturable": ("=NA()", "#N/A"), "P_PBO_photo_nacelle": ("=NA()", "#N/A")})
        ecrire_ligne(ws, n, cols, e)
    # une ligne de total en bas, une saisie qui n'est pas un EPS, un EPS dont le total est #N/A
    s = round(sum(l["total"] for l in lignes["K", t, m]), 2); totaux[f"KYNTUS|{t}|{m}"] = [len(lignes["K", t, m]) + 1, s]
    ecrire_ligne(ws, n + 1, cols, {"CODE_INTER": "A VERIFIER", "TOTAL": 50}); ecrire_ligne(ws, n + 3, cols, {"TOTAL": s}); rejets += 2
    e = eps_neuf(); ecrire_ligne(ws, n + 2, cols, {"CODE_INTER": e, "TOTAL": ("=NA()", "#N/A"), "DATE_RDV": f"{m[:4]}-{m[6:]}-02"}); sans_montant += 1; sans_total.append((e, t, m))
    for x in "GS":
        if ok(x, t, m): poser(x, t, m, e, ZERO)
    annexes = {"MES": ["CODE_INTER", "DIAG WIFI", "MAT LIV", "MT", "CODE_INTER"], "TVC": ["Intervention", "Col_2", "Durée", "CODE_INTER", "TVC"],
               "DIAG WIFI": ["Intervention", "Diag Wifi Inclus"], "RPETEURS": ["Intervention", "Nombre de répéteurs installés"]} if t == "RACC" else \
              {"Taches": ["Tache", "Vérif"], "Non facturable": ["CODE_RESULTAT", "Description"], "SAV MC": ["Row Labels", "Count of Intervention"],
               "P_PBO_photo_nacelle": ["Intervention", "Question Label", "Question name", "Réponse"]}
    for i, (nf, h) in enumerate(annexes.items()):
        w = wb.add_worksheet(nf)
        for c, x in enumerate(h): w.write(0, c, x)
        for k in range(1, int((110_000 if t == "RACC" else 22_000) * a.gonfler) if a.gonfler and i == 0 else 40):
            w.write(k, 0, f"EPS-{R.randint(12_000_000, 19_000_000):010d}"); w.write(k, 1, hexa()); w.write(k, 2, hexa())
    wb.close()

for m, d in DOSSIER_RACC.items(): kyntus("RACC", m, "Facture KYNTUS TECNOW RACC 2025-2026/" + d, "FACTURE " + d.split(" - ")[1].rsplit(" ", 1)[0] + ".xlsx")
for m, d in DOSSIER_SAV.items(): kyntus("SAV", m, "Facture KYNTUS TECNOW SAV 2025-2026/" + d, f"Facture SAV M{m[6:]}-{m[:4]}.xlsx")

fr = lambda x: str(float(x)).replace(".", ",")
for m in MOIS:
    with open(chemin("Factures GRINGOTTS", f"RACC {m}.csv"), "w", encoding="cp1252", newline="") as f:
        f.write("idIntervention;etat;periode;SUPPORT;TOTAL;TOTAL_BRUT;TYPE_INSTALLATION\r\n")
        for l in lignes["G", "RACC", m]: f.write(f"{l['eps']};VALIDEE;{m};0,0;{fr(l['total'])};{fr(l['mat'])};E1\r\n")
    totaux[f"GRINGOTTS|RACC|{m}"] = [len(lignes["G", "RACC", m]), round(sum(l["total"] for l in lignes["G", "RACC", m]), 2)]

for an in ("2025", "2026"):
    wb = xlsxwriter.Workbook(chemin("Synthèses", f"Synthèse RACC & SAV {an}.xlsx")); jour = wb.add_format({"num_format": "dd/mm/yyyy"})
    for t in ("RACC", "SAV"):
        for m in (x for x in MOIS if x.startswith(an) and ok("S", t, x)):
            vieux = m in ("2025-M07", "2025-M08")
            if t == "RACC":
                cols = ([] if m in ("2025-M09", "2025-M10", "2025-M11") else ["CODE_FACTURE"]) + "ID_INTER INSTALLATEUR PERIODE DATE_RDV TYPE_INTER_VALIDE TYPE_RACC_VALIDE FLAG_COMPLEXE_VALIDE INSTALLATION_VALIDE MATERIEL_VALIDE DEPLACEMENT_VALIDE MES_VALIDE SUPPORT_VALIDE LOGISTIQUE_VALIDE GOULOTTES_VALIDE TOTAL_VALIDE".split()
                if vieux: cols += ["Materiel_final", "Total_final" if m.endswith("07") else "total_final"]
                if vieux or m == "2025-M09": cols += ["Remarque"]
            else:
                cols = "code_facture_ggt ID_INTER MAINTENEUR PERIODE DATE_RDV TYPE_INTER_VALIDE TYPE_PRST_VALIDE".split() + ("INSTALLATION_gringotts DEPLACEMENT_gringotts SUPPORT_gringotts TOTAL_gringotts".split() if vieux else []) + "INSTALLATION_VALIDE DEPLACEMENT_VALIDE SUPPORT_VALIDE TOTAL_VALIDE remarque".split()
            ws = wb.add_worksheet(f"{t}_{m[5:]}")
            for c, h in enumerate(cols): ws.write(0, c, h)
            for n, l in enumerate(lignes["S", t, m], 1):
                v = {"CODE_FACTURE": hexa(), "code_facture_ggt": hexa(), "ID_INTER": l["eps"], "INSTALLATEUR": "KYNTUS", "MAINTENEUR": "Kyntus", "PERIODE": m,
                     "TYPE_INTER_VALIDE": ("RACCORDEMENT" if t == "RACC" else "SAV_STD") if l["total"] else "NOK", "TYPE_RACC_VALIDE": "EXISTANTE", "TYPE_PRST_VALIDE": "SAV_STD",
                     "FLAG_COMPLEXE_VALIDE": 0, "INSTALLATION_VALIDE": l["inst"], "MATERIEL_VALIDE": l["mat"], "DEPLACEMENT_VALIDE": l["dep"], "MES_VALIDE": l["mes"],
                     "SUPPORT_VALIDE": 0, "LOGISTIQUE_VALIDE": 0, "GOULOTTES_VALIDE": 0, "TOTAL_VALIDE": l["total"], "Materiel_final": l["mat"], "Total_final": l["total"],
                     "total_final": l["total"], "INSTALLATION_gringotts": l["inst"], "DEPLACEMENT_gringotts": l["dep"], "SUPPORT_gringotts": 0,
                     "TOTAL_gringotts": l.get("vu", l["total"]), "Remarque": l.get("remarque"), "remarque": l.get("remarque")}
                ecrire_ligne(ws, n, cols, v); ws.write_datetime(n, cols.index("DATE_RDV"), dt.datetime.combine(l["date"], dt.time()), jour)
            totaux[f"SYNTHESE|{t}|{m}"] = [len(lignes["S", t, m]), round(sum(l["total"] for l in lignes["S", t, m]), 2)]
    if a.gonfler:
        ws = wb.add_worksheet("Feuil1")
        for k in range(int(180_000 * a.gonfler)): ws.write(k, 0, hexa()); ws.write(k, 1, hexa())
    wb.close()

open(chemin("Synthèses", "~$Synthèse RACC & SAV 2025.xlsx"), "wb").write(b"verrou"); open(chemin("Thumbs.db"), "wb").write(b"x")

class Cp850(zipfile.ZipInfo):      # comme un vieux zip Windows : accents en CP850, sans le drapeau UTF-8
    def _encodeFilenameFlags(self): return self.filename.encode("cp850"), self.flag_bits & ~0x800
for nom, cls in (("donnees.zip", zipfile.ZipInfo), ("donnees-cp850.zip", Cp850)):
    with zipfile.ZipFile(os.path.join(a.sortie, nom), "w") as z:
        for d, _, fs in os.walk(racine):
            for f in fs:
                p = os.path.join(d, f); i = cls(os.path.relpath(p, racine)); i.compress_type = zipfile.ZIP_DEFLATED
                with open(p, "rb") as src: z.writestr(i, src.read())

# La même règle que V2__interventions_perdues.sql, récrite ici EPS par EPS, pour comparer deux calculs séparés.
def interventions():
    ou = defaultdict(lambda: defaultdict(set)); total = {}
    for (s, t, m), ls in lignes.items():
        for l in ls:
            ou[l["eps"]][s].add((m, t))
            if s == "K": total[l["eps"]] = max(total.get(l["eps"], l["total"]), l["total"])
    for e, t, m in sans_total: ou[e]["K"].add((m, t)); total[e] = None
    r = {}
    for e, x in ou.items():
        if not x["K"]: continue
        choix = sorted(x["G"] or x["K"]); avec = [c for c in choix if ok("S", c[1], c[0])]
        m = (avec or choix)[0][0]
        r[e] = ["DANS_SYNTHESE" if x["S"] else "PERDUE" if avec else "SANS_SYNTHESE", m, "GRINGOTTS" if x["G"] else "TECHNOW",
                "TROUVE" if x["G"] else "ABSENT" if all(ok("G", t, k) for k, t in x["K"]) else "SANS_FICHIER", total[e], sorted({t for _, t in x["K"]})]
    return r
inter = interventions()
for e, (nom, *dit) in cas.items(): assert inter[e][:4] == dit, (nom, inter[e], dit)

tout = {l["eps"] for ls in lignes.values() for l in ls} | {e for e, _, _ in sans_total}
json.dump(dict(anomalies=attendu, interventions=inter, cas=cas, totaux=totaux, rejets=rejets, sans_montant=sans_montant, nb_eps=len(tout),
               nb_lignes=sum(v[0] for v in totaux.values())), open(os.path.join(a.sortie, "attendu.json"), "w"), indent=1)
print({k: len(v) for k, v in attendu.items()}, "eps", len(tout), "lignes", sum(v[0] for v in totaux.values()))
