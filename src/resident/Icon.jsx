import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChartColumn,
  ChevronDown,
  ClipboardList,
  CloudRain,
  Droplets,
  Hospital,
  Info,
  Layers,
  LocateFixed,
  Map,
  MapPin,
  Minus,
  Mountain,
  Phone,
  Plus,
  Rotate3d,
  Satellite,
  Search,
  SendHorizontal,
  TriangleAlert,
  Waves,
  X,
} from "lucide-react";

const icons = {
  search: Search,
  pin: MapPin,
  phone: Phone,
  hospital: Hospital,
  building: Building2,
  arrow: ArrowRight,
  back: ArrowLeft,
  chevron: ChevronDown,
  layers: Layers,
  map: Map,
  target: LocateFixed,
  warning: TriangleAlert,
  info: Info,
  rain: CloudRain,
  chart: ChartColumn,
  satellite: Satellite,
  flood: Droplets,
  mountain: Mountain,
  wave: Waves,
  clipboard: ClipboardList,
  plus: Plus,
  minus: Minus,
  tilt: Rotate3d,
  close: X,
  send: SendHorizontal,
};

export default function Icon({ name, size = 24, className = "" }) {
  const Glyph = icons[name] ?? Info;
  return (
    <Glyph size={size} strokeWidth={1.75} aria-hidden="true" className={className} />
  );
}
