/**
 * Le titre d'une page d'administration : même taille, même place partout.
 * `action` se range à droite sur ordinateur et passe dessous sur téléphone.
 */
export function AdminTitre({ titre, texte, action }: { titre: string; texte?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="admin-titre">
      <div style={{ minWidth: 0 }}>
        <h1>{titre}</h1>
        {texte && <p>{texte}</p>}
      </div>
      {action && <div className="admin-titre-action">{action}</div>}
    </div>
  );
}
