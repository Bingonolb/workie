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

- **Ouverture par fiche.** Dans l'admin, onglet « Pro Max » : les entreprises ouvertes, leurs chiffres, la recherche d'une fiche à ouvrir, « Vue entreprise » et « Fermer ». Aussi sur la page d'une entreprise : « Candidatures sur Workie (pilote Pro Max) ». Fermer arrête la réception ; l'entreprise garde l'accès aux dossiers déjà reçus jusqu'à leur effacement.
- **Côté candidat.** Sur une offre d'entreprise pilote, « Postuler sur Workie » remplace le lien externe. Le formulaire demande prénom, nom, e-mail de contact, téléphone (facultatif), message (facultatif), le CV en PDF et, si on veut, une lettre de motivation en PDF (5 Mo chacun), par toucher ou glisser-déposer, et l'accord explicite. Le CV de la dernière candidature peut être repris sans le renvoyer (une copie : chaque candidature s'efface seule). « Mes candidatures » (depuis le profil) montre le suivi en quatre temps (Envoyée, En examen, Entretien, Réponse), la date à laquelle l'entreprise a ouvert le dossier, la date d'effacement, rouvre CV et lettre, et permet de retirer (documents effacés avec).
- **Côté entreprise.** Onglet « Candidatures » : la liste, les nouvelles signalées, un filtre par offre (offres fermées ou supprimées comprises, l'intitulé est gardé), contact, message, CV et lettre, et les étapes Reçue, En examen, Entretien, Retenue, Non retenue. Ouvrir le dossier depuis Workie le passe « En examen ».
- **E-mails.** Accusé de réception, alerte aux personnes qui gèrent la fiche, refus poli envoyé une seule fois. Les e-mails au candidat partent à l'adresse **vérifiée de son compte**, jamais à l'adresse saisie : Workie n'écrit pas à une adresse que personne n'a confirmée.
- **Effacement automatique.** Tâche de nuit (`/api/cron/purge-candidatures`, 2 h 15) : candidatures, CV et lettres **six mois après l'envoi**, quoi que fasse l'entreprise ensuite (changer l'étape ne prolonge rien) ; fichiers restés seuls ; journal des lectures au-delà d'un an.

### Comment un CV est protégé

- **Aucun lien public, aucun lien signé.** Un document ne sort du stockage que par `/api/cv/<id>`, qui revérifie la session à chaque lecture : le candidat, les comptes de la fiche (abonnement actif), ou l'admin confirmé par son code. Même réponse « introuvable » qu'un dossier n'existe pas ou ne soit pas à vous : rien ne se devine.
- **Servi sans aucun droit.** `Content-Security-Policy: sandbox` (le fichier s'ouvre comme une origine vide, sans accès à la session de workie.ch), `nosniff`, `no-store`, `noindex`, `no-referrer`. La règle d'en-têtes générale du site ne s'applique pas à ce chemin, sinon elle écraserait ces en-têtes (c'est arrivé, corrigé). Chrome affiche le PDF normalement.
- **Fichiers piégés refusés à l'envoi.** Vrai PDF (`%PDF-`), pas de JavaScript (y compris écrit en hexadécimal), d'ouverture de programme, de fichier glissé dedans, de formulaire XFA, ni de page web déguisée. La recherche ignore le contenu des flux compressés, sinon un CV sur trois de 5 Mo était refusé à tort (`src/__tests__/pdf-candidature.test.ts`).
- **Journal des lectures** (`cv_consultations`) : qui, quand, à quel titre (candidat, entreprise, admin), quel document. Gardé un an, même après le retrait. Une relecture dans les 10 minutes n'est pas recomptée. 400 lectures par jour et par compte au plus.
- **Tables, stockage et fonctions fermés** aux comptes et aux visiteurs ; seul le serveur y accède.

Testé le 16 décembre 2026 en local, en 375 px, par cinq rôles (codeur, relecteur, candidat, RH, pirate) : dépôts, refus de chaque fichier piégé, reprise du CV, lettre, lecture par le candidat et l'entreprise, accès refusé à un autre compte, au visiteur, au stockage et aux tables en direct, route du nettoyage fermée, page admin fermée aux autres comptes.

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
