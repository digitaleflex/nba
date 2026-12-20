# Webhook de confirmation de paiement

Endpoint public appelé par le fournisseur de paiement quand un checkout est
confirmé. Il crée (ou retrouve) la demande d'accès correspondante et prévient
le membre et les administrateurs.

## Requête

```
POST /api/public/webhooks/payment
Content-Type: application/json
x-payment-signature: <PAYMENT_WEBHOOK_SECRET>
```

### En-têtes

| En-tête | Requis | Description |
|---|---|---|
| `Content-Type` | oui | `application/json` |
| `x-payment-signature` | oui | Doit être strictement égal à `PAYMENT_WEBHOOK_SECRET` (comparé en clair, secret partagé avec le fournisseur) |

### Payload

```json
{
  "userId": "0f0a6c1e-…",
  "planId": "9a3b7d2c-…",
  "reference": "checkout_ABC123"
}
```

`userId` peut être remplacé par `email` :

```json
{ "email": "membre@example.com", "planId": "9a3b7d2c-…", "reference": "checkout_ABC123" }
```

| Champ | Requis | Description |
|---|---|---|
| `userId` | l'un des deux | Identifiant du compte |
| `email` | l'un des deux | E-mail du compte (utilisé si `userId` absent) |
| `planId` | oui | Plan souscrit |
| `reference` | non | Référence du checkout, recopiée dans la note et l'audit |

### Réponses

| Code | Cas |
|---|---|
| `200` | `{ ok: true, requestId, duplicate }` ( `duplicate: true` si un PENDING existait déjà) |
| `400` | JSON invalide, ou `planId` + (`userId` ou `email`) manquant |
| `401` | Signature invalide |
| `404` | Utilisateur ou plan introuvable |
| `429` | Trop de requêtes (30/min/IP) |
| `500` | `PAYMENT_WEBHOOK_SECRET` non configuré |

## Comportement

1. **Rate limit** : 30 requêtes par minute et par IP.
2. **Signature** vérifiée avant toute lecture en base.
3. **Idempotence** : si une demande `PENDING` existe déjà pour (utilisateur,
   plan), elle est réutilisée (`duplicate: true`) ; aucun doublon créé.
4. **Création** d'une `AccessRequest` `PENDING` (la validation reste
   manuelle côté admin), dans une transaction avec re-vérification.
5. **Audit** : événement `payment.confirmed` (email, plan, référence, doublon).
6. **Notifications** : le membre est notifié (`ACCESS`, « Paiement confirmé »),
   et chaque admin reçoit un e-mail de nouvelle demande.

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `PAYMENT_WEBHOOK_SECRET` | Secret partagé attendu dans `x-payment-signature` |

Voir `.env.example` pour la déclaration.
