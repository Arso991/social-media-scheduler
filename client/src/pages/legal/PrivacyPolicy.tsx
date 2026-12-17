import { Link } from "react-router-dom";
import LegalLayout, { LegalList, LegalSection } from "./LegalLayout";
import { APP_NAME, LEGAL, LEGAL_ROUTES } from "../../config/brand";

export default function PrivacyPolicy() {
  return (
    <LegalLayout title="Politique de confidentialité">
      <p>
        Cette politique explique quelles données {APP_NAME} collecte, pourquoi,
        avec qui elles sont partagées et comment exercer vos droits.
      </p>

      <LegalSection title="Responsable du traitement">
        <p>
          {LEGAL.publisher}, {LEGAL.address}. Contact : {LEGAL.contactEmail}.
        </p>
      </LegalSection>

      <LegalSection title="Données collectées">
        <LegalList
          items={[
            "Votre compte : nom, adresse e-mail et mot de passe, conservé uniquement sous forme chiffrée (hachage).",
            "Les réseaux sociaux que vous connectez : identifiant du compte sur le réseau, nom affiché, photo de profil et jetons d'accès. Les jetons d'accès sont chiffrés et ne sont jamais renvoyés à votre navigateur.",
            "Votre activité, si vous la renseignez : secteur et description, utilisés pour que l'IA rédige à votre place.",
            "Vos contenus : textes des publications, images et vidéos importées, dates de programmation, demandes faites à l'IA et textes générés.",
            "Le nombre de demandes faites à l'IA chaque jour, pour appliquer le quota quotidien. Ces compteurs sont effacés après 40 jours.",
            "L'historique d'activité : publications effectuées ou échouées, avec la raison de l'échec.",
          ]}
        />
        <p>
          {APP_NAME} ne lit pas vos messages privés, vos contacts ni les
          publications des autres membres de vos réseaux.
        </p>
      </LegalSection>

      <LegalSection title="Utilisation des données">
        <LegalList
          items={[
            "Publier vos contenus sur les réseaux que vous avez connectés, aux dates que vous avez choisies.",
            "Générer des propositions de textes et d'images à votre demande.",
            "Vous afficher votre historique et l'état de vos publications.",
            "Assurer la sécurité du service et corriger les erreurs.",
          ]}
        />
        <p>
          Vos données ne sont ni vendues ni utilisées à des fins publicitaires.
        </p>
      </LegalSection>

      <LegalSection title="Services tiers">
        <p>
          Pour fonctionner, {APP_NAME} transmet certaines données aux services
          suivants, chacun pour sa seule fonction :
        </p>
        <LegalList
          items={[
            "LinkedIn et Meta (Facebook, Instagram) : publication de vos contenus sur les comptes que vous avez connectés.",
            "Zernio : publication sur certains réseaux, pour les comptes connectés par son intermédiaire.",
            "Google (Gemini), puis Groq et OpenRouter si Gemini est indisponible : génération de textes à partir de vos demandes et de la description de votre activité. Sur leurs offres gratuites, ces services peuvent utiliser les demandes pour améliorer leurs produits ; n'y saisissez pas d'informations confidentielles.",
            "Cloudflare (Workers AI) : génération d'images à partir de vos demandes.",
            "Pixabay : recherche de photos libres à partir des mots-clés que vous saisissez. La photo choisie est copiée chez Cloudinary ; Pixabay ne reçoit pas vos contenus.",
            "Cloudinary : stockage de vos images et vidéos.",
            "MongoDB Atlas : hébergement de la base de données.",
          ]}
        />
        <p>
          Ces services peuvent être situés hors de votre pays, notamment aux
          États-Unis et dans l'Union européenne.
        </p>
      </LegalSection>

      <LegalSection title="Durée de conservation">
        <p>
          Vos données sont conservées tant que votre compte existe. Les jetons
          d'accès d'un réseau sont supprimés dès que vous le déconnectez. Quand
          vous supprimez votre compte depuis la page Paramètres, toutes vos
          données sont effacées immédiatement ; sur demande par e-mail, dans un
          délai de 30 jours.
        </p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>
          {APP_NAME} n'utilise aucun cookie publicitaire ni de mesure
          d'audience. Votre session est conservée dans le stockage local de
          votre navigateur et disparaît à la déconnexion.
        </p>
      </LegalSection>

      <LegalSection title="Vos droits">
        <p>
          Vous pouvez à tout moment demander l'accès à vos données, leur
          correction ou leur suppression en écrivant à {LEGAL.contactEmail}. La
          marche à suivre pour supprimer vos données est détaillée sur la page{" "}
          <Link to={LEGAL_ROUTES.dataDeletion} className="text-brand-600 underline">
            Suppression des données
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="Modifications">
        <p>
          Cette politique peut évoluer. La date de dernière mise à jour figure
          en haut de cette page ; en cas de changement important, vous en serez
          informé par e-mail.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
