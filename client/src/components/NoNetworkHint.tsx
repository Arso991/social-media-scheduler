import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

// Shown instead of the network buttons when none is connected
const NoNetworkHint = () => {
  const { t } = useTranslation();
  return (
    <p className="text-sm text-slate-500">
      {t("networks.none")}{" "}
      <Link to="/accounts" className="text-brand-700 underline underline-offset-2 hover:text-brand-800">
        {t("networks.connect")}
      </Link>
    </p>
  );
};

export default NoNetworkHint;
