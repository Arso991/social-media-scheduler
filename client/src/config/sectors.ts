import {
  BriefcaseIcon,
  Building2Icon,
  GraduationCapIcon,
  HammerIcon,
  HeartPulseIcon,
  LaptopIcon,
  MegaphoneIcon,
  MoreHorizontalIcon,
  PartyPopperIcon,
  ScissorsIcon,
  ShirtIcon,
  StoreIcon,
  UtensilsCrossedIcon,
} from "lucide-react";

// Same keys as SECTORS in server/services/ai/businessContext.ts;
// labels in fr.json under "business.sectors".
export const SECTORS = [
  { id: "food", icon: UtensilsCrossedIcon },
  { id: "fashion", icon: ShirtIcon },
  { id: "beauty", icon: ScissorsIcon },
  { id: "retail", icon: StoreIcon },
  { id: "services", icon: BriefcaseIcon },
  { id: "health", icon: HeartPulseIcon },
  { id: "education", icon: GraduationCapIcon },
  { id: "realEstate", icon: Building2Icon },
  { id: "tech", icon: LaptopIcon },
  { id: "marketing", icon: MegaphoneIcon },
  { id: "events", icon: PartyPopperIcon },
  { id: "crafts", icon: HammerIcon },
  { id: "other", icon: MoreHorizontalIcon },
] as const;

export const MAX_DESCRIPTION = 300;
export const MAX_CUSTOM_SECTOR = 60;
