# Definition of Done — Calma WorkSpace

Une story n'est **Done** que si tout ce qui suit est vrai. Pas "presque", pas "en cours".
Si une case manque, la story reste en cours et ne compte pas dans la vélocité.

Ce document est validé par l'équipe, pas imposé par le Scrum Master. Il se révise en rétrospective.

---

## 1. Le code

- [ ] Le code est sur une branche dédiée (`feat/`, `fix/`, `chore/`, `docs/`, `test/`), jamais poussé directement sur `main`.
- [ ] Il est mergé sur `main` via une Pull Request.
- [ ] La PR a été relue et approuvée par **au moins un autre membre** de l'équipe.
- [ ] Aucun secret, aucune donnée réelle, aucun fichier `.env` ou `*.db` dans le diff.
- [ ] Les identifiants sont en anglais, les libellés d'interface en français (convention du projet).

## 2. Les tests

- [ ] Les tests de la story ont été écrits **par la personne qui a codé la story**, pas après coup par quelqu'un d'autre.
- [ ] La logique métier a des tests unitaires (ex. `tests/unit/`).
- [ ] Chaque route API touchée a des tests d'intégration couvrant au minimum : succès, non authentifié (401), mauvais rôle (403), entrée invalide (400).
- [ ] Les cas limites de la story sont couverts (bornes, valeurs négatives, doublons, absence de données).
- [ ] `npm test` passe en local **et** dans la CI.

## 3. La qualité automatique

- [ ] `npm run lint` passe.
- [ ] `npm run typecheck` passe (TypeScript strict, aucune erreur).
- [ ] `npm run build` passe.
- [ ] Le job **CI** de la PR est vert. Un job rouge interdit le merge, sans exception.

## 4. La sécurité

- [ ] Toute route protégée vérifie la session **et** le rôle côté serveur, pas seulement dans l'interface.
- [ ] Les entrées sont validées avec Zod avant d'atteindre la base.
- [ ] Un utilisateur ne peut agir que sur ses propres données (filtrage par `userId` dans la requête, pas après coup).
- [ ] Aucun `passwordHash` ni donnée sensible ne sort d'une réponse API.

## 5. La base de données (si le schéma change)

- [ ] La migration est versionnée dans `prisma/migrations/` et commitée avec le changement de schéma.
- [ ] `npx prisma migrate deploy` fonctionne sur une base vide.
- [ ] Le `seed` reste idempotent : le lancer deux fois ne casse rien et ne duplique rien.
- [ ] L'équipe est prévenue du changement de schéma (fichier partagé, cf. `CONTRIBUTING.md`).

## 6. La démonstration

- [ ] La story est **démontrable en Sprint Review** : on peut la montrer dans le navigateur, avec un compte réel, sans manipulation en base.
- [ ] Le parcours heureux fonctionne de bout en bout.
- [ ] Les erreurs affichent un message utile en français, pas une page blanche ni une stack trace.
- [ ] Le ticket est mis à jour sur le board avec le lien de la PR.

---

## Ce qui n'est PAS Done

Pour éviter les malentendus qui ont coûté le Sprint 2 :

- « Ça compile » — non.
- « C'est sur ma machine » — non.
- « Le code est écrit mais pas poussé » — non. Un ticket `In Progress` sans aucun commit poussé est un ticket **To Do**.
- « Les tests passent chez moi » — non, il faut la CI verte.
- « Il ne reste que les tests » — non, les tests font partie de la story, pas d'une phase séparée.

## Qui vérifie quoi

| Rôle | Responsabilité |
|---|---|
| Auteur de la story | Écrit le code **et** ses tests, ouvre la PR, la rend démontrable |
| Relecteur (un pair) | Relit le code, lance les tests lui-même, approuve ou demande des changements |
| Scrum Master | Vérifie que la DoD est respectée, rend les écarts visibles, débloque. **Ne code pas et ne teste pas à la place de l'équipe** |
| Product Owner | Confirme que la story répond au besoin métier |

## Rythme de vérification

La DoD ne se vérifie pas à la fin du sprint. Elle se vérifie **à chaque daily** : un ticket
qui n'a pas bougé de commit depuis 24 h est signalé le jour même, pas découvert en review.
