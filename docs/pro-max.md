# Pro Max : recevoir et traiter les candidatures sur Workie

Note de réflexion, 2026-12-14. Rien n'est construit : la formule est annoncée
« Bientôt » sur la page Pour les entreprises, et son bouton « Être prévenu »
ouvre un e-mail à contact@workie.ch.

## Ce que Pro Max ajoute à Pro

Aujourd'hui, une offre sur Workie renvoie toujours vers le formulaire de
l'employeur. Pro Max garde le candidat sur Workie, jusqu'au bout :

1. **Un bouton « Postuler » sur l'offre.** Le candidat envoie son CV (PDF) et
   quelques lignes, depuis son compte Workie. Un CV déjà déposé se réutilise
   d'un toucher.
2. **Une boîte de réception pour l'entreprise.** Les candidatures arrivent
   rangées par offre, avec le CV lisible dans la page.
3. **Un suivi par étapes.** Reçue, à examiner, entretien, retenue, non retenue.
   Le candidat voit où en est sa candidature, sans relancer personne.
4. **Les réponses.** Un message type pour « non retenue » (envoyé par Workie,
   jamais un silence), et une réponse libre pour le reste.
5. **Plusieurs recruteurs.** Un même compte entreprise, plusieurs personnes,
   chacune avec son accès.

## Peut-on le proposer dès maintenant ?

**Pas tout de suite, mais rien ne bloque vraiment.** La base existe : les
comptes entreprise, l'abonnement Stripe, la publication d'offres par
l'entreprise (déjà dans Pro), le stockage de fichiers et les règles d'accès par
ligne. Il manque le cœur : le dépôt de CV et la boîte de réception.

Estimation honnête : **2 à 3 semaines de travail** pour une première version
propre, dont une bonne partie sur la protection des données, qui ne se bâcle
pas.

Ma recommandation : ouvrir Pro Max d'abord à **3 à 5 entreprises pilotes**,
choisies parmi celles qui publient leurs offres elles-mêmes sur Workie, à un
prix fixé avec elles. Les vrais usages diront ce qui manque avant d'ouvrir à
tous.

## Le point le plus important : les CV sont des données sensibles

Un CV contient un nom, une adresse, une date de naissance, parfois une photo,
un permis de séjour, un état de santé. La loi suisse sur la protection des
données (nLPD, en vigueur depuis 2023) s'applique pleinement.

Ce que ça impose, concrètement :

- **Workie devient sous-traitant de l'entreprise.** Il faut un contrat de
  traitement des données (une annexe aux CGU entreprise) qui dit ce que Workie
  fait des CV, et rien d'autre.
- **Stockage privé.** Les CV vont dans un espace de stockage fermé, jamais
  public, lisible seulement par le candidat et l'entreprise visée. Les liens de
  lecture expirent après quelques minutes.
- **Durée de conservation.** Un CV non retenu est effacé après 6 mois, sauf
  accord du candidat. C'est automatique, pas laissé à l'entreprise.
- **Le candidat garde la main.** Il voit à qui il a envoyé quoi, retire une
  candidature, efface son CV.
- **Aucune lecture par Workie.** Pas d'analyse automatique des CV, pas de tri
  par intelligence artificielle tant que le cadre juridique n'est pas vérifié
  par un juriste.
- **Hébergement.** La base est en Irlande (Union européenne), ce que la nLPD
  admet. À mentionner dans la politique de confidentialité.

**Avant d'ouvrir au public : faire relire le contrat de traitement et la
politique de confidentialité par un juriste suisse.** C'est le seul point que
je ne peux pas régler seul.

## Comment je le construirais

1. **Tables.** `candidatures` (offre, candidat, entreprise, étape, dates) et
   `cv` (fichier, propriétaire). Règles d'accès par ligne : le candidat voit les
   siennes, l'entreprise voit celles de ses offres, personne d'autre. Testées
   aussi en visiteur non connecté.
2. **Stockage.** Un espace privé `cv/{candidat}/{fichier}.pdf`, PDF seulement,
   5 Mo au plus. Lecture uniquement par lien signé de courte durée.
3. **Côté candidat.** Le bouton « Postuler » sur les offres des entreprises
   Pro Max, et une page « Mes candidatures » dans le profil.
4. **Côté entreprise.** Un onglet « Candidatures » dans l'espace entreprise :
   liste par offre, CV dans la page, étapes, réponses.
5. **E-mails.** Accusé de réception au candidat, alerte à l'entreprise, réponse
   « non retenue ».
6. **Effacement automatique.** Une tâche de nuit qui supprime les CV arrivés à
   échéance.
7. **Paiement.** Une troisième formule dans `tarifs.ts`, avec le même parcours
   Stripe que Pro.

## Le prix

À fixer avec les entreprises pilotes. Les logiciels de gestion des
candidatures se vendent en général bien plus cher qu'un abonnement de fiche
(chiffres à vérifier avant de décider). Une première idée : **49 à 79 CHF par
mois**, qui reste accessible à une PME et cohérent avec le Pro à 16.90.
