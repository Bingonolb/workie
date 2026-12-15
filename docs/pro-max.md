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

## Où on en est (16 décembre 2026)

**La première version est construite**, sur l'adresse d'essai seulement,
derrière l'interrupteur `NEXT_PUBLIC_CANDIDATURES_OUVERTES` (éteint sur
workie.ch). Même allumé, rien ne change pour une entreprise tant que
l'administration ne l'a pas ouverte comme pilote, fiche par fiche.

Ce qui existe :

- **Ouverture par fiche.** Dans l'admin, sur la page d'une entreprise : « Candidatures sur Workie (pilote Pro Max) ».
- **Côté candidat.** Sur une offre d'entreprise pilote, le bouton « Postuler sur Workie » remplace le lien externe. Le formulaire demande prénom, nom, e-mail, téléphone (facultatif), un message (facultatif), le CV en PDF (5 Mo au plus) et l'accord explicite. Une page « Mes candidatures », reliée depuis le profil, montre l'étape de chaque candidature, rouvre le CV et permet de la retirer (le CV est effacé avec).
- **Côté entreprise.** Un onglet « Candidatures » dans l'espace entreprise : la liste, un filtre par offre, le CV par lien signé valable cinq minutes, le contact et le message, et les étapes Reçue, En examen, Entretien, Retenue, Non retenue. Ouvrir le CV passe automatiquement la candidature de « Reçue » à « En examen ».
- **E-mails.** Accusé de réception au candidat, alerte aux personnes qui gèrent la fiche, et un refus poli envoyé une seule fois quand la candidature passe à « Non retenue ».
- **Effacement automatique.** Une tâche de nuit (`/api/cron/purge-candidatures`, 2 h 15) efface les candidatures et leurs CV six mois après leur dernière mise à jour, ainsi que les CV restés seuls (offre, fiche ou compte supprimés).
- **Protections.** Tables et stockage fermés à tous les comptes : seul le serveur lit et écrit, après avoir vérifié qui demande. Contrôle du vrai contenu PDF (pas seulement le nom du fichier), une seule candidature par offre et par compte, limites d'envoi par compte et par adresse IP.

Testé en local en 375 px, de bout en bout, avec des comptes d'essai supprimés ensuite : dépôt, refus d'un faux PDF, CV illisible par un visiteur ou par un autre compte, lecture par le candidat et par l'entreprise, changement d'étape, refus envoyé une seule fois, retrait.

Ce qui manque encore :

- **La formule payante.** Rien n'est vendu : l'ouverture se fait à la main pour les pilotes, et le prix se fixe avec eux.
- **Les textes juridiques**, ci-dessous, à faire relire.
- Plusieurs recruteurs par fiche, des notes internes, des modèles de réponse : à décider avec les pilotes.

## Protection des données : ce que dit la loi

**Correction par rapport à la première version de ce document : un CV n'est
pas en soi une donnée « sensible ».** C'est une donnée personnelle ordinaire
(nom, coordonnées, parcours, diplômes). La loi suisse sur la protection des
données (nLPD) réserve le mot « sensible » à certaines informations (santé,
religion, opinions, origine, condamnations…). Elles peuvent figurer dans un
CV, par exemple un candidat qui mentionne un handicap : ce n'est pas interdit,
cela demande seulement plus de soin. Recevoir et transmettre des CV est
parfaitement permis : c'est ce que font tous les sites d'emploi.

Ce que Workie fait déjà, dans le code :

- **Stockage privé**, lisible seulement par le candidat et l'entreprise visée, par liens qui expirent.
- **Effacement automatique** après 6 mois, qui ne dépend pas de l'entreprise.
- **Le candidat garde la main** : il voit ses candidatures et peut les retirer.
- **Aucune lecture par Workie** : pas d'analyse automatique ni de tri par intelligence artificielle.
- **Hébergement** en Irlande (Union européenne), ce que la nLPD admet.

## Textes à faire relire avant d'ouvrir au public

Recommandation, pas obligation légale : une relecture d'une heure par un
juriste suisse avant l'ouverture générale. Pour les pilotes, on peut démarrer
avec ces textes. **Rien n'a été modifié sur les pages légales en ligne.**

**Ajout proposé à la politique de confidentialité :**

> **Candidatures envoyées sur Workie.** Quand vous postulez à une offre par
> Workie, nous transmettons à l'entreprise concernée les informations que vous
> saisissez (nom, e-mail, téléphone, message) et votre CV. Seule cette
> entreprise y a accès ; Workie ne les lit pas, ne les analyse pas et ne les
> transmet à personne d'autre. Votre CV est conservé dans un espace privé
> hébergé dans l'Union européenne. La candidature et le CV sont effacés
> automatiquement six mois après leur dernière mise à jour. Vous pouvez à tout
> moment retirer une candidature depuis « Mes candidatures » : elle est alors
> effacée, CV compris. L'entreprise reste responsable de l'usage qu'elle fait
> des informations qu'elle a consultées.

**Ajout proposé aux conditions d'utilisation pour les entreprises
(traitement des données) :**

> **Réception des candidatures.** Pour les candidatures reçues par Workie,
> l'entreprise est responsable du traitement et Workie agit pour son compte
> comme sous-traitant, au sens de la loi fédérale sur la protection des
> données. Workie héberge les candidatures, les met à disposition des
> personnes qui gèrent la fiche et les efface au terme de la durée de
> conservation. Workie ne les utilise à aucune autre fin. L'entreprise
> s'engage à ne traiter les candidatures que pour le recrutement concerné, à
> en limiter l'accès aux personnes qui en ont besoin et à répondre aux
> demandes des candidats qui la concernent. Workie informe l'entreprise sans
> délai de toute violation de la sécurité des données touchant ses
> candidatures.

## Le prix

À fixer avec les entreprises pilotes. Les logiciels de gestion des
candidatures se vendent en général bien plus cher qu'un abonnement de fiche
(chiffres à vérifier avant de décider). Une première idée : **49 à 79 CHF par
mois**, qui reste accessible à une PME et cohérent avec le Pro à 16.90.
