# Croisement des factures

L'app lit les dossiers de factures 2025-2026 (Kyntus RACC, Kyntus SAV, Gringotts, Synthèses), croise les EPS et montre ce qui manque, ce qui est en double et ce qui n'a pas le même montant.

- Front : Next.js, port **2909**
- Back : Spring Boot, port **2538**
- Base : PostgreSQL

## Lancer

Copier `.env.example` en `.env` et changer `DB_PASSWORD`.

**Avec Docker**

```
docker compose up --build
```

**À la main** (Java 17 ou plus, Maven, Node 20.9 ou plus, PostgreSQL)

```
psql -U postgres -c "create role facturation login password 'LE_MOT_DE_PASSE_DU_ENV'"
psql -U postgres -c "create database facturation owner facturation"

cd backend
mvn spring-boot:run

cd frontend
npm install
npm run dev
```

Puis ouvrir http://localhost:2909. Les tables se créent toutes seules au premier démarrage. L'app n'a pas de login et n'écoute que sur `localhost` par défaut.

## Mettre à jour (Docker)

```
git pull
docker compose up -d --build
```

Les données injectées restent : la base se met à jour toute seule au démarrage du backend. Ne pas lancer `docker compose down -v`, qui efface la base.

## Utiliser

1. **Injecter un dossier** : glisser le ZIP, ou le dossier entier.
2. L'app lit tout et montre ce qu'elle a reconnu, les mois sans fichier, les fichiers non compris et ce qui se contredit. Rien n'est encore dans le croisement.
3. **Valider et croiser**. Un mois déjà injecté est remplacé, jamais ajouté en double.

## Ce que l'app reconnaît

| Dossier | Fichiers | Clé | Montant |
|---|---|---|---|
| `Facture KYNTUS … RACC` | un dossier par mois, feuille `A` | `CODE_INTER` | `TOTAL` |
| `Facture KYNTUS … SAV` | un dossier par année puis par mois, feuille `A` | `CODE_INTER` | `TOTAL` |
| `Factures GRINGOTTS` | un CSV par mois, RACC (et SAV s'il y en a) | `idIntervention` | `TOTAL` |
| `Synthèses` | un Excel par année, feuilles `RACC_Mxx` et `SAV_Mxx` | `ID_INTER` | `TOTAL_VALIDE` |

La casse, les accents, les espaces et les `_` des noms de colonnes ne comptent pas. Une colonne inconnue est signalée et gardée avec la ligne.

La période vient du nom (feuille, fichier, puis dossiers). `DATE_RDV` sert à la vérifier : si plus de la moitié des rendez-vous sont dans un autre mois, l'app le dit et propose l'autre mois, sans rien changer seule.

## Interventions perdues (première page)

Technow est tout ce qui a été fait (Kyntus RACC et SAV), la Synthèse ce qui a été payé. La page liste les EPS Technow qui ne sont dans **aucune** Synthèse, et compte par période combien il y en a.

| Mot | Règle |
|---|---|
| Perdue | l'EPS est dans Technow et dans aucune Synthèse, quel que soit le mois ou le type. Un EPS présent à 0 € dans la Synthèse n'est pas perdu |
| Période | celle de Gringotts ; si Gringotts n'a pas l'EPS, celle de Technow, marquée « selon Technow » |
| Plusieurs périodes | l'EPS compte une fois, dans la première qui a une feuille de Synthèse. La somme des mois donne le total |
| Absent de Gringotts | Gringotts a un fichier pour les mois Technow de l'EPS, et l'EPS n'y est pas |
| Pas de fichier | il manque un fichier Gringotts pour le dire (le cas du SAV) |
| Sans feuille de Synthèse | la période de l'EPS n'a pas de feuille de Synthèse pour son type : compté à part, jamais comme perdu |
| Montant | celui de Technow, le plus grand si l'EPS y est plusieurs fois. Les interventions à 0 € ou sans montant lisible ont leur colonne |

Ce nombre n'est pas celui des « Manquants » de l'onglet Croisement : lui compte aussi les EPS connus de Gringotts seul et ce qui manque chez Kyntus ou Gringotts, et il demande une feuille pour **toutes** les périodes de l'EPS.

La règle est dans [`V2__interventions_perdues.sql`](backend/src/main/resources/db/migration/V2__interventions_perdues.sql), une vue matérialisée rafraîchie à chaque croisement.

## Les anomalies

| Anomalie | Règle |
|---|---|
| Manquant | l'EPS est dans au moins une source et nulle part dans une autre, qui a un fichier pour **toutes** ses périodes |
| Doublon entre périodes | le même EPS dans deux mois ou plus de la même source |
| Doublon même période | plusieurs lignes du même EPS dans la même source et le même mois |
| RACC et SAV | le même EPS des deux côtés |
| Déjà facturé | la remarque de la Synthèse dit « déjà facturée » ou « déjà présente » |
| Écart de montant | le total n'est pas le même entre les sources |
| Période décalée | l'EPS est dans les deux sources, mais jamais dans le même mois |

**Pas de fichier n'est pas un manquant.** Sans fichier Gringotts SAV, aucun SAV n'est compté comme manquant chez Gringotts.

**Montants.** Pour comparer, on prend le plus grand montant de l'EPS dans chaque source. Ce qu'un doublon ajoute est compté à part, dans l'anomalie doublon : 68 € + 68 € donne un doublon de 68 €, et 0 € + 68 € un doublon à 0 €.

Toutes les règles sont dans [`backend/src/main/resources/sql/croisement.sql`](backend/src/main/resources/sql/croisement.sql). Les colonnes reconnues sont dans [`Colonnes.java`](backend/src/main/java/com/kyntus/croisement/lecture/Colonnes.java).

## Réglages (`.env`)

| Variable | Défaut | |
|---|---|---|
| `APP_LECTEURS` | 3 | fichiers Excel lus en même temps |
| `JAVA_XMX` | 3g | mémoire Java, avec Docker |
| `APP_TOLERANCE` | 0.01 | écart ignoré, en euros |
| `BIND` | 127.0.0.1 | adresse d'écoute, avec Docker |
| `APP_ORIGINES` | localhost:2909 | adresses du front acceptées par le backend |

## Tester

```
cd backend && mvn test
cd frontend && npm test

# Bout en bout, sur une base de TEST : ces deux scripts vident la base
python3 -m pip install xlsxwriter
python3 tests/generer.py /tmp/jeu
python3 tests/verifier.py /tmp/jeu                  # --deja-injecte : compare sans réinjecter
cd frontend && API_TEST=/tmp/jeu npx vitest run tests/ecrans.test.tsx
```

`generer.py` fabrique un faux dossier avec la même arborescence et les mêmes colonnes, y plante des anomalies et en garde la liste. `verifier.py` l'injecte et compare.
