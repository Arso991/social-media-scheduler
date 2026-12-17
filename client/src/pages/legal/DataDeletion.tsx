import LegalLayout, { LegalList, LegalSection } from "./LegalLayout";
import { APP_NAME, LEGAL } from "../../config/brand";

// Meta's app review asks for a "data deletion instructions" URL: this page.
export default function DataDeletion() {
  return (
    <LegalLayout title="Suppression des données">
      <p>
        Vous pouvez à tout moment retirer l'accès de {APP_NAME} à un réseau
        social, ou faire supprimer toutes vos données.
      </p>

      <LegalSection title="Déconnecter un réseau social">
        <p>
          Dans {APP_NAME}, ouvrez la page des comptes et cliquez sur l'icône de
          déconnexion à côté du réseau. Ses jetons d'accès sont supprimés
          immédiatement.
        </p>
        <p>Vous pouvez aussi retirer l'accès depuis le réseau lui-même :</p>
        <LegalList
          items={[
            "LinkedIn : Préférences > Confidentialité des données > Autres applications > Services autorisés.",
            "Facebook : Paramètres et confidentialité > Paramètres > Applications et sites web.",
            "Instagram : Paramètres > Applications et sites web.",
          ]}
        />
      </LegalSection>

      <LegalSection title="Supprimer votre compte et toutes vos données">
        <p>
          Dans {APP_NAME}, ouvrez la page Paramètres, cliquez sur « Supprimer
          mon compte » et confirmez avec votre mot de passe. La suppression est
          immédiate et définitive. Sont effacés :
        </p>
        <LegalList
          items={[
            "votre compte et vos informations de connexion ;",
            "les réseaux connectés et leurs jetons d'accès ;",
            "vos publications, images, vidéos et générations par l'IA ;",
            "votre historique d'activité.",
          ]}
        />
        <p>
          Si vous ne pouvez plus vous connecter, écrivez à {LEGAL.contactEmail}{" "}
          depuis l'adresse e-mail de votre compte, avec pour objet « Suppression
          de compte » : la suppression est alors faite dans un délai de 30 jours
          et une confirmation vous est envoyée.
        </p>
        <p>
          Les publications déjà parues sur vos réseaux sociaux n'y sont pas
          retirées : supprimez-les directement sur chaque réseau.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
