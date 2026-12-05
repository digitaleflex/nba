# Feuille de route « Registre » : ordre de résolution

Épique : #401. Audit de départ : 5,6 / 10, 131 violations axe graves (112 admin, 17 membre, 2 public).
Objectif : **8 / 10**, 0 violation grave, `design-scan` dans les cibles (6 tailles de texte, 4 hauteurs de bouton, 4 tailles d'icône, 4 rayons, 1 ombre).

## Principes de l'ordre

1. **Rapport gain / effort d'abord.** Par exemple, 8 occurrences dans deux composants produisent 76 des 98 nœuds de contraste (#402).
2. **Les jetons avant les écrans.** On fixe l'échelle (texte, boutons) avant de remplacer les valeurs écran par écran, sinon on le fait deux fois.
3. **Les fichiers partagés se traitent dans l'ordre.** Les onglets `features/*Tab.tsx` sont touchés par #404, #405, #407 et #413 : les petits correctifs passent avant la migration des gabarits.
4. **Les décisions se débloquent tôt.** Elles coûtent peu et bloquent des issues en aval (#421 → #425 et #426 ; #372 → #427).
5. **Petites PR, une issue chacune.** `main` reçoit des pushs toutes les 15 à 30 minutes et chaque fusion déploie : une PR courte se rebase sans douleur.

## Vagues

### Vague 0 : fait
- #397 identité, #398 migrations, #400 outil `design-scan`.

### Vague 1 : gains rapides, parallélisables (aucun conflit de fichiers)
| Ordre | Issue | Pourquoi maintenant |
|---|---|---|
| 1 | #402 contraste fil d'Ariane et états vides | 76 nœuds axe pour 8 lignes |
| 2 | #418 FingerprintJS | 1 ligne, supprime le bruit de console |
| 3 | #419 `nativeButton` | accessibilité clavier, quelques lignes |
| 4 | #416 hydratation `/admin/tracker` | 1 fichier |
| 5 | #417 « Connexion… » sans fin | 1 composant, ajouter un test |
| 6 | #404 boutons-icônes sans nom | 15 nœuds ; rend `aria-label` obligatoire par typage |
| 7 | #405 interrupteurs sans nom | 12 nœuds, un seul onglet |
| 8 | #406 zones défilables | 6 écrans, correctif mécanique |
| 9 | #421 / #422 décisions D-4, D-5 | à poser au client dès maintenant (réponse asynchrone) |

Sortie de vague : axe passe de 131 à ≈ 15 violations.

### Vague 2 : les jetons (séquentiel, chaque PR bloque la suivante)
| Ordre | Issue | Dépend de |
|---|---|---|
| 1 | #409 échelle typographique | |
| 2 | #408 texte sous 12 px | #409 (utilise l'échelle) |
| 3 | #410 boutons : 4 hauteurs | |
| 4 | #407 zones tactiles | #410 (les tailles de bouton fixent les zones) |
| 5 | #403 vert Signal en texte | indépendant, à faire ici pour regrouper les captures clair / sombre |
| 6 | #411 icônes : 4 tailles | |
| 7 | #412 rayons et ombres | |

Sortie de vague : 0 violation axe grave, `design-scan` aux cibles sur les écrans membre.

### Vague 3 : gabarits et ton
| Ordre | Issue | Remarque |
|---|---|---|
| 1 | #413 gabarit admin | par lots de 4 à 5 onglets |
| 2 | #414 gabarit membre, auth, onboarding | |
| 3 | #415 tutoiement | peut se faire en parallèle |
| 4 | #420 filtres coupés, bouton Support | après #410 (taille du bouton) |
| 5 | #428 `design-scan` en CI | fixe les acquis avant la vague 4 |

### Vague 4 : signature
| Ordre | Issue | Dépend de |
|---|---|---|
| 1 | #426 pages système | #421 (nom) |
| 2 | #425 e-mails | #421 (nom) |
| 3 | #423 sections numérotées | #414 |
| 4 | #424 listes en filets | #413, #414 |
| 5 | #427 éditeur de signal structuré | décision #372 |

## Mesure de l'avancement

À la fin de chaque vague, relancer :

```bash
cd scripts/audit
node a11y.cjs --who admin && node a11y.cjs --who member && node a11y.cjs --who public
node design-scan.cjs --who member && node design-scan.cjs --who admin
```

| Fin de vague | Axe graves | Tailles de texte | Hauteurs de bouton (admin) | Score cible |
|---|---|---|---|---|
| Départ | 131 | 10 | 15 | 5,6 |
| 1 | ≈ 15 | 10 | 15 | 6,3 |
| 2 | 0 | ≤ 6 | ≤ 4 | 7,3 |
| 3 | 0 | ≤ 6 | ≤ 4 | 7,8 |
| 4 | 0 | ≤ 6 | ≤ 4 | 8,0 |

## Définition de « terminé » pour une PR

- Avant / après de la commande de mesure collé dans la PR.
- Clair et sombre, 390 px et 1366 px.
- Aucune couleur ni taille en dur ajoutée.
- CI verte, une seule issue fermée (`Closes #…`).

## Qui prend quoi

- Les issues `good first issue` de la vague 1 (#418, #419, #416) sont de bons points d'entrée.
- Les vagues 2 et 3 touchent des fichiers communs : **une seule personne à la fois** par vague, ou découpage par dossier (`(admin)` / `(dashboard)` / `(auth)`).
- Les décisions (#421, #422, #372, #373, #374) reviennent au client.
