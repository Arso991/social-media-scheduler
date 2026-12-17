import { Link } from "react-router-dom";
import LegalLayout, { LegalList, LegalSection } from "./LegalLayout";
import { APP_NAME, LEGAL, LEGAL_ROUTES } from "../../config/brand";

export default function TermsOfService() {
  return (
    <LegalLayout title="Conditions d'utilisation">
      <p>
        Ces conditions encadrent l'utilisation de {APP_NAME}, édité par{" "}
        {LEGAL.publisher}, {LEGAL.address} ({LEGAL.registration}). En créant un
        compte, vous les acceptez.
      </p>

      <LegalSection title="Le service">
        <p>
          {APP_NAME} vous permet de rédiger, de générer avec l'aide de l'IA et
          de programmer des publications sur les réseaux sociaux que vous
          connectez. Le service est actuellement en version bêta, proposé
          gratuitement : des fonctionnalités peuvent changer ou être
          interrompues.
        </p>
      </LegalSection>

      <LegalSection title="Votre compte">
        <LegalList
          items={[
            "Vous fournissez des informations exactes et gardez votre mot de passe confidentiel.",
            "Vous êtes responsable des actions effectuées depuis votre compte.",
            "Vous ne connectez que des comptes de réseaux sociaux que vous avez le droit de gérer.",
          ]}
        />
      </LegalSection>

      <LegalSection title="Vos contenus">
        <p>
          Vous restez propriétaire de vos contenus et seul responsable de ce
          que vous publiez. Vous accordez à {APP_NAME} le droit de les
          stocker et de les transmettre aux réseaux choisis, uniquement pour
          les publier à votre demande.
        </p>
        <p>Il est interdit de publier via {APP_NAME} des contenus :</p>
        <LegalList
          items={[
            "illégaux, haineux, diffamatoires ou portant atteinte aux droits d'autrui ;",
            "trompeurs, ou relevant du spam ou de la manipulation ;",
            "contraires aux règles des réseaux sociaux utilisés.",
          ]}
        />
      </LegalSection>

      <LegalSection title="Contenus générés par l'IA">
        <p>
          Les textes et images générés par l'IA sont des propositions. Ils
          peuvent contenir des erreurs ou ressembler à des contenus existants :
          relisez-les avant de les publier. Vous en êtes responsable une fois
          publiés.
        </p>
      </LegalSection>

      <LegalSection title="Réseaux sociaux tiers">
        <p>
          La publication dépend des services de LinkedIn, Meta, Zernio et des
          autres réseaux connectés. {APP_NAME} ne peut garantir une
          publication si l'un d'eux est indisponible, modifie ses règles ou
          révoque votre accès. L'utilisation de ces réseaux reste soumise à
          leurs propres conditions.
        </p>
      </LegalSection>

      <LegalSection title="Disponibilité et responsabilité">
        <p>
          {APP_NAME} est fourni en l'état, sans garantie de disponibilité
          continue. Dans les limites permises par la loi, l'éditeur n'est pas
          responsable des dommages indirects, notamment d'une publication
          retardée, échouée ou d'une perte d'audience.
        </p>
      </LegalSection>

      <LegalSection title="Suspension et résiliation">
        <p>
          Vous pouvez cesser d'utiliser {APP_NAME} et supprimer votre compte
          à tout moment depuis la page Paramètres (voir{" "}
          <Link to={LEGAL_ROUTES.dataDeletion} className="text-brand-600 underline">
            Suppression des données
          </Link>
          ). L'éditeur peut suspendre un compte qui enfreint ces conditions.
        </p>
      </LegalSection>

      <LegalSection title="Données personnelles">
        <p>
          Leur traitement est décrit dans la{" "}
          <Link to={LEGAL_ROUTES.privacy} className="text-brand-600 underline">
            politique de confidentialité
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="Modifications, droit applicable et contact">
        <p>
          Ces conditions peuvent évoluer ; la date de mise à jour figure en
          haut de la page. Elles sont soumises au droit de : {LEGAL.governingLaw}.
          Pour toute question : {LEGAL.contactEmail}.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
